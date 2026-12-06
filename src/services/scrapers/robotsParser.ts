export interface RobotsRule {
  type: 'allow' | 'disallow';
  pattern: string;
  regex: RegExp;
  length: number;
}

export interface ParsedRobots {
  rawText: string;
  matchedAgent: string;
  crawlDelaySec: number | null;
  rules: RobotsRule[];
}

function compileRobotsPattern(rawPattern: string): RegExp {
  const anchoredEnd = rawPattern.endsWith('$');
  const trimmed = anchoredEnd ? rawPattern.slice(0, -1) : rawPattern;
  const escaped = trimmed
    .replace(/[.+?^{}()|[\]\\]/g, '\\$&')
    .replace(/\*/g, '.*');
  return new RegExp(`^${escaped}${anchoredEnd ? '$' : ''}`);
}

/**
 * Parses robots.txt for the specific bot name first (e.g. CryptoMiningDealsBot),
 * falling back to `User-agent: *` per RFC 9309.
 */
export function parseRobotsTxt(
  rawText: string,
  botName = 'CryptoMiningDealsBot'
): ParsedRobots {
  const cleanBot = botName.trim().toLowerCase();
  const lines = rawText.split(/\r?\n/);

  interface AgentGroup {
    agents: string[];
    rules: RobotsRule[];
    crawlDelaySec: number | null;
  }

  const groups: AgentGroup[] = [];
  let current: AgentGroup | null = null;
  let lastDirectiveWasUserAgent = false;

  for (const rawLine of lines) {
    const commentIdx = rawLine.indexOf('#');
    const line = (commentIdx >= 0 ? rawLine.slice(0, commentIdx) : rawLine).trim();
    if (!line) continue;

    const colonIdx = line.indexOf(':');
    if (colonIdx <= 0) continue;

    const key = line.slice(0, colonIdx).trim().toLowerCase();
    const val = line.slice(colonIdx + 1).trim();

    if (key === 'user-agent') {
      const agent = val.toLowerCase();
      if (!current || !lastDirectiveWasUserAgent) {
        current = { agents: [agent], rules: [], crawlDelaySec: null };
        groups.push(current);
      } else {
        current.agents.push(agent);
      }
      lastDirectiveWasUserAgent = true;
      continue;
    }

    lastDirectiveWasUserAgent = false;
    if (!current) continue;

    if (key === 'disallow' || key === 'allow') {
      if (!val) continue; // Empty Disallow allows all
      current.rules.push({
        type: key,
        pattern: val,
        regex: compileRobotsPattern(val),
        length: val.length,
      });
    } else if (key === 'crawl-delay') {
      const parsedDelay = Number.parseFloat(val);
      if (Number.isFinite(parsedDelay) && parsedDelay >= 0) {
        current.crawlDelaySec = Math.ceil(parsedDelay);
      }
    }
  }

  const specificGroup = groups.find((g) =>
    g.agents.some((a) => a !== '*' && cleanBot.includes(a))
  );
  const wildcardGroup = groups.find((g) => g.agents.includes('*'));
  const selected = specificGroup ?? wildcardGroup;

  return {
    rawText,
    matchedAgent: specificGroup ? cleanBot : '*',
    crawlDelaySec: selected?.crawlDelaySec ?? null,
    rules: selected?.rules ?? [],
  };
}

/**
 * Evaluates whether a path or URL is allowed under parsed robots rules.
 * Follows RFC 9309 longest-match precedence (Allow wins ties).
 */
export function isPathAllowedByRobots(
  parsed: ParsedRobots,
  urlOrPath: string
): boolean {
  let pathWithQuery = urlOrPath;
  if (/^https?:\/\//i.test(urlOrPath)) {
    try {
      const u = new URL(urlOrPath);
      pathWithQuery = `${u.pathname}${u.search}`;
    } catch {
      return false;
    }
  }
  if (!pathWithQuery.startsWith('/')) {
    pathWithQuery = `/${pathWithQuery}`;
  }

  let bestRule: RobotsRule | null = null;
  for (const rule of parsed.rules) {
    if (!rule.regex.test(pathWithQuery)) continue;
    if (
      !bestRule ||
      rule.length > bestRule.length ||
      (rule.length === bestRule.length && rule.type === 'allow')
    ) {
      bestRule = rule;
    }
  }

  if (!bestRule) return true;
  return bestRule.type === 'allow';
}
