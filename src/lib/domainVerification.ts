export type ClaimVerificationMethod = 'dns_txt' | 'well_known' | 'domain_email';

export type VerificationFetchFn = (
  input: string | URL,
  init?: RequestInit
) => Promise<Response>;

export interface DomainVerificationOutcome {
  verified: boolean;
  method: ClaimVerificationMethod;
  checkedTargets: string[];
  matchedValue?: string;
  reason?: string;
}

export function normalizeDomainHost(rawDomain: string): string {
  const cleaned = rawDomain
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, '')
    .split('/')[0]
    .replace(/^www\./, '');
  return cleaned;
}

export function generateVerificationToken(): string {
  const bytes = new Uint8Array(12);
  crypto.getRandomValues(bytes);
  const hex = Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
  return `cmd-verify=${hex}`;
}

function stripTxtQuotes(raw: string): string {
  return raw.replace(/^"|"$/g, '').replace(/"\s*"/g, '').trim();
}

/**
 * Verifies domain ownership via Cloudflare DNS-over-HTTPS TXT lookup on
 * `_cmd-verification.<domain>` and `<domain>`.
 */
export async function verifyDnsTxt(
  domain: string,
  expectedToken: string,
  fetchFn: VerificationFetchFn = fetch
): Promise<DomainVerificationOutcome> {
  const cleanDomain = normalizeDomainHost(domain);
  if (!cleanDomain || !expectedToken.trim()) {
    return {
      verified: false,
      method: 'dns_txt',
      checkedTargets: [],
      reason: 'Missing domain or verification token',
    };
  }

  const names = [`_cmd-verification.${cleanDomain}`, cleanDomain];
  const checkedTargets: string[] = [];

  for (const name of names) {
    const dohUrl = `https://cloudflare-dns.com/dns-query?name=${encodeURIComponent(name)}&type=TXT`;
    checkedTargets.push(name);
    try {
      const res = await fetchFn(dohUrl, {
        headers: { Accept: 'application/dns-json' },
      });
      if (!res.ok) continue;
      const body = (await res.json()) as {
        Answer?: Array<{ type?: number; data?: string }>;
      };
      const answers = body.Answer ?? [];
      for (const ans of answers) {
        if (!ans.data) continue;
        const txt = stripTxtQuotes(ans.data);
        if (txt.includes(expectedToken)) {
          return {
            verified: true,
            method: 'dns_txt',
            checkedTargets,
            matchedValue: txt,
          };
        }
      }
    } catch {
      // Continue trying fallback TXT record name
    }
  }

  return {
    verified: false,
    method: 'dns_txt',
    checkedTargets,
    reason: `TXT record containing "${expectedToken}" not found on ${checkedTargets.join(' or ')}`,
  };
}

/**
 * Verifies domain ownership via `https://<domain>/.well-known/cryptominingdeals-verification.txt`.
 */
export async function verifyWellKnownFile(
  domain: string,
  expectedToken: string,
  fetchFn: VerificationFetchFn = fetch
): Promise<DomainVerificationOutcome> {
  const cleanDomain = normalizeDomainHost(domain);
  const url = `https://${cleanDomain}/.well-known/cryptominingdeals-verification.txt`;
  try {
    const res = await fetchFn(url, {
      headers: { Accept: 'text/plain' },
      redirect: 'follow',
    });
    if (!res.ok) {
      return {
        verified: false,
        method: 'well_known',
        checkedTargets: [url],
        reason: `HTTP ${res.status} fetching ${url}`,
      };
    }
    const content = (await res.text()).trim();
    if (content.includes(expectedToken)) {
      return {
        verified: true,
        method: 'well_known',
        checkedTargets: [url],
        matchedValue: expectedToken,
      };
    }
    return {
      verified: false,
      method: 'well_known',
      checkedTargets: [url],
      reason: `Verification token "${expectedToken}" not present in ${url}`,
    };
  } catch (err) {
    return {
      verified: false,
      method: 'well_known',
      checkedTargets: [url],
      reason: err instanceof Error ? err.message : 'Network error',
    };
  }
}

/**
 * Verifies domain ownership when the user signs in with a confirmed email address
 * at `<user>@<vendor-domain>` (or subdomain thereof).
 */
export function verifyDomainEmail(
  userEmail: string | null | undefined,
  emailConfirmedAt: string | null | undefined,
  vendorDomain: string
): DomainVerificationOutcome {
  const cleanDomain = normalizeDomainHost(vendorDomain);
  const normalizedEmail = (userEmail ?? '').trim().toLowerCase();
  const atIdx = normalizedEmail.lastIndexOf('@');
  const emailHost = atIdx > 0 ? normalizeDomainHost(normalizedEmail.slice(atIdx + 1)) : '';

  if (!emailConfirmedAt) {
    return {
      verified: false,
      method: 'domain_email',
      checkedTargets: [cleanDomain],
      reason: 'User email address has not been confirmed via Supabase Auth yet',
    };
  }

  const hostMatches =
    emailHost === cleanDomain || emailHost.endsWith(`.${cleanDomain}`);
  if (!hostMatches || !emailHost) {
    return {
      verified: false,
      method: 'domain_email',
      checkedTargets: [cleanDomain],
      reason: `Signed-in email domain "${emailHost || 'none'}" does not match vendor domain "${cleanDomain}"`,
    };
  }

  return {
    verified: true,
    method: 'domain_email',
    checkedTargets: [normalizedEmail],
    matchedValue: normalizedEmail,
  };
}
