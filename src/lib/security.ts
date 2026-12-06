const IPV4_REGEX = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/;

function isPrivateOrBlockedIpv4(host: string): boolean {
  const m = IPV4_REGEX.exec(host);
  if (!m) return false;
  const parts = [Number(m[1]), Number(m[2]), Number(m[3]), Number(m[4])];
  if (parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) {
    return true;
  }
  const [a, b] = parts;
  if (a === 0 || a === 10 || a === 127) return true; // 0.0.0.0/8, 10/8, 127/8 loopback
  if (a === 169 && b === 254) return true; // link-local & cloud metadata 169.254.169.254
  if (a === 172 && b >= 16 && b <= 31) return true; // 172.16/12 private
  if (a === 192 && b === 168) return true; // 192.168/16 private
  if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT 100.64/10
  if (a >= 224) return true; // multicast / reserved
  return false;
}

function isPrivateOrBlockedIpv6(rawHost: string): boolean {
  const host = rawHost.toLowerCase().replace(/^\[|\]$/g, '');
  if (!host.includes(':')) return false;
  if (host === '::' || host === '::1') return true;
  if (host.startsWith('fe8') || host.startsWith('fe9') || host.startsWith('fea') || host.startsWith('feb')) {
    return true; // fe80::/10 link-local
  }
  if (host.startsWith('fc') || host.startsWith('fd')) {
    return true; // fc00::/7 ULA private
  }
  const mappedIdx = host.lastIndexOf(':');
  if (host.startsWith('::ffff:') && mappedIdx >= 0) {
    const tail = host.slice(mappedIdx + 1);
    if (IPV4_REGEX.test(tail) && isPrivateOrBlockedIpv4(tail)) {
      return true;
    }
    return true;
  }
  return false;
}

/**
 * Validates that a URL points strictly to a public HTTP(S) host (blocks SSRF targets:
 * localhost, private RFC1918/ULA ranges, link-local / AWS+GCP metadata 169.254.169.254,
 * embedded credentials, numeric IPs, and non-HTTP schemes).
 */
export function assertSafePublicUrl(
  rawUrl: string,
  opts: { requireHttps?: boolean } = {}
): URL {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    throw new Error('INVALID_URL');
  }

  const allowedProtocols = opts.requireHttps ? ['https:'] : ['https:', 'http:'];
  if (!allowedProtocols.includes(parsed.protocol)) {
    throw new Error('UNSUPPORTED_URL_PROTOCOL');
  }

  if (parsed.username || parsed.password) {
    throw new Error('URL_CREDENTIALS_FORBIDDEN');
  }

  const host = parsed.hostname.toLowerCase().replace(/\.+$/, '');
  if (!host) {
    throw new Error('EMPTY_HOSTNAME');
  }

  if (
    host === 'localhost' ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    host.endsWith('.home.arpa') ||
    host === 'metadata' ||
    host === 'metadata.google.internal'
  ) {
    throw new Error('BLOCKED_INTERNAL_HOSTNAME');
  }

  // Block bare decimal/octal/hex integer IP bypasses like http://2130706433/ or http://0x7f000001/
  if (/^\d+$/.test(host) || /^0x[0-9a-f]+$/i.test(host)) {
    throw new Error('BLOCKED_NUMERIC_IP');
  }

  if (isPrivateOrBlockedIpv4(host) || isPrivateOrBlockedIpv6(host)) {
    throw new Error('BLOCKED_PRIVATE_IP');
  }

  return parsed;
}

/**
 * Bounded external fetch with SSRF validation, manual redirect refusal,
 * timeout enforcement, and streaming byte-size cap.
 */
export async function safeExternalFetch(
  rawUrl: string,
  opts: {
    maxBytes?: number;
    timeoutMs?: number;
    accept?: string;
    requireHttps?: boolean;
    fetchFn?: (input: string | URL, init?: RequestInit) => Promise<Response>;
  } = {}
): Promise<string> {
  const safeUrl = assertSafePublicUrl(rawUrl, { requireHttps: opts.requireHttps });
  const maxBytes = opts.maxBytes ?? 2_000_000;
  const timeoutMs = opts.timeoutMs ?? 10_000;
  const fetchFn = opts.fetchFn ?? fetch;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const res = await fetchFn(safeUrl.toString(), {
      method: 'GET',
      redirect: 'manual',
      signal: controller.signal,
      headers: {
        Accept: opts.accept ?? 'text/plain,application/json,text/csv,*/*;q=0.5',
        'User-Agent': 'CryptoMiningDealsBot/1.0 (+https://cryptominingdeals.com/bot)',
      },
    });

    if (res.status >= 300 && res.status < 400) {
      throw new Error(`REDIRECT_NOT_ALLOWED (HTTP ${res.status})`);
    }

    if (!res.ok) {
      throw new Error(`HTTP_${res.status}`);
    }

    const contentLenHeader = res.headers.get('content-length');
    if (contentLenHeader) {
      const len = Number(contentLenHeader);
      if (Number.isFinite(len) && len > maxBytes) {
        throw new Error(`RESPONSE_TOO_LARGE_MAX_${maxBytes}_BYTES`);
      }
    }

    if (!res.body) {
      const txt = await res.text();
      if (new TextEncoder().encode(txt).byteLength > maxBytes) {
        throw new Error(`RESPONSE_TOO_LARGE_MAX_${maxBytes}_BYTES`);
      }
      return txt;
    }

    const reader = res.body.getReader();
    const chunks: Uint8Array[] = [];
    let totalBytes = 0;

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value) {
        totalBytes += value.byteLength;
        if (totalBytes > maxBytes) {
          await reader.cancel();
          throw new Error(`RESPONSE_TOO_LARGE_MAX_${maxBytes}_BYTES`);
        }
        chunks.push(value);
      }
    }

    const merged = new Uint8Array(totalBytes);
    let offset = 0;
    for (const c of chunks) {
      merged.set(c, offset);
      offset += c.byteLength;
    }
    return new TextDecoder().decode(merged);
  } finally {
    clearTimeout(timer);
  }
}

/**
 * CSRF defense-in-depth on cookie-authenticated POST routes:
 * rejects mismatched Origin or cross-site Sec-Fetch-Site headers.
 */
export function assertSameOrigin(
  request: Request
): { ok: true } | { ok: false; reason: string } {
  const originHeader = request.headers.get('origin')?.trim();
  if (originHeader) {
    try {
      const reqOrigin = new URL(request.url).origin;
      const incomingOrigin = new URL(originHeader).origin;
      if (incomingOrigin !== reqOrigin) {
        return {
          ok: false,
          reason: `CSRF_ORIGIN_MISMATCH (${incomingOrigin} != ${reqOrigin})`,
        };
      }
    } catch {
      return { ok: false, reason: 'INVALID_ORIGIN_HEADER' };
    }
  }

  const fetchSite = request.headers.get('sec-fetch-site')?.trim().toLowerCase();
  if (fetchSite === 'cross-site') {
    return { ok: false, reason: 'CSRF_CROSS_SITE_BLOCKED' };
  }

  return { ok: true };
}
