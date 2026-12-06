import { toBaseHashrate } from '@/core/profitability';
import type { Miner } from '@/types';

export interface ProductMatchResult {
  matched: boolean;
  minerId: string | null;
  confidence: number;
  reason: string;
}

const ACCESSORY_EXCLUSION_PATTERNS: readonly RegExp[] = [
  /\bpsu\b/i,
  /\bpower\s*supply\b/i,
  /\bhash\s*board\b/i,
  /\bcontrol\s*board\b/i,
  /\bfan\s*(replacement|kit|shroud)?\b/i,
  /\brepair\b/i,
  /\bhosting\s*(deposit|fee|slot|plan)\b/i,
  /\bpre[-\s]?order\s*deposit\b/i,
  /\bsilencer\b/i,
  /\bwater\s*block\b/i,
  /\bcable\b/i,
  /\brack\s*shelf\b/i,
  /\bcoupon\b/i,
];

const SHORTHAND_HASHRATE_UNIT_MAP: Record<string, string> = {
  t: 'TH/s',
  th: 'TH/s',
  'th/s': 'TH/s',
  g: 'GH/s',
  gh: 'GH/s',
  'gh/s': 'GH/s',
  m: 'MH/s',
  mh: 'MH/s',
  'mh/s': 'MH/s',
  k: 'KH/s',
  kh: 'KH/s',
  'kh/s': 'KH/s',
  ph: 'PH/s',
  'ph/s': 'PH/s',
  ksol: 'kSol/s',
  'ksol/s': 'kSol/s',
  sol: 'Sol/s',
  'sol/s': 'Sol/s',
};

export interface ExtractedTitleHashrate {
  value: number;
  unit: string;
  baseHashrate: number;
}

export function extractHashratesFromTitle(rawTitle: string): ExtractedTitleHashrate[] {
  const results: ExtractedTitleHashrate[] = [];
  const regex =
    /(\d+(?:\.\d+)?)\s*(ksol\/s|ksol|sol\/s|th\/s|gh\/s|mh\/s|kh\/s|ph\/s|th|gh|mh|kh|ph|t|g|m)(?![a-z0-9])/gi;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(rawTitle)) !== null) {
    const val = Number.parseFloat(match[1]);
    const unitKey = match[2].toLowerCase();
    const mappedUnit = SHORTHAND_HASHRATE_UNIT_MAP[unitKey];
    if (!mappedUnit || !Number.isFinite(val) || val <= 0) continue;
    const base = toBaseHashrate(val, mappedUnit);
    if (base) {
      results.push({ value: val, unit: mappedUnit, baseHashrate: base });
    }
  }
  return results;
}

const STOP_TOKENS = new Set([
  'asic',
  'miner',
  'mining',
  'machine',
  'crypto',
  'bitcoin',
  'btc',
  'ltc',
  'doge',
  'scrypt',
  'sha256',
  'sha',
  'brand',
  'new',
  'used',
  'refurbished',
  'refurb',
  'in',
  'stock',
  'shipping',
  'free',
  'warranty',
  'eu',
  'us',
  'with',
  'psu',
]);

function normalizeTextForTokens(input: string): string {
  return input
    .toLowerCase()
    .replace(/\bhydro\b/g, 'hyd')
    .replace(/\bimmersion\b/g, 'imm')
    .replace(/\bpro\s*\+/g, 'pro plus ')
    .replace(/(\w)\+\+/g, '$1 plusplus ')
    .replace(/(\w)\+/g, '$1 plus ')
    .replace(/[^a-z0-9.\s-]/g, ' ')
    .replace(/(\d+(?:\.\d+)?)\s*(ksol\/s|ksol|sol\/s|th\/s|gh\/s|mh\/s|kh\/s|ph\/s|th|gh|mh|kh|ph|t|g)\b/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function getCoreModelTokens(miner: Miner): string[] {
  const combined = `${miner.manufacturer} ${miner.name}`;
  const norm = normalizeTextForTokens(combined);
  const tokens = norm
    .split(/\s+/)
    .map((t) => t.replace(/^-|-$/g, ''))
    .filter((t) => t.length >= 2 && !STOP_TOKENS.has(t));
  return Array.from(new Set(tokens));
}

function getStrictModelTokens(miner: Miner): string[] {
  const brandWords = new Set(
    normalizeTextForTokens(miner.manufacturer)
      .split(/\s+/)
      .filter(Boolean)
  );
  // Also skip series prefixes that alone aren't sufficient model identity
  const genericSeries = new Set(['antminer', 'whatsminer', 'avalon', 'avalonminer', 'iceriver']);
  return getCoreModelTokens(miner).filter(
    (t) => !brandWords.has(t) && !genericSeries.has(t)
  );
}

/**
 * Deterministically matches a merchant product title against the 457-miner catalog.
 * - Rejects parts/accessories/deposits immediately.
 * - Normalizes brand + model + hashrate variant + cooling type.
 * - Threshold >= 0.85 -> direct live match; 0.50..0.84 -> offer_match_queue.
 */
export function matchProductTitleToMiner(
  rawTitle: string,
  catalogMiners: readonly Miner[]
): ProductMatchResult {
  if (!rawTitle || rawTitle.trim().length < 4) {
    return { matched: false, minerId: null, confidence: 0, reason: 'empty_title' };
  }

  for (const pat of ACCESSORY_EXCLUSION_PATTERNS) {
    if (pat.test(rawTitle)) {
      return { matched: false, minerId: null, confidence: 0, reason: 'accessory_or_service' };
    }
  }

  const titleNorm = normalizeTextForTokens(rawTitle);
  const titleTokens = new Set(titleNorm.split(/\s+/).filter(Boolean));
  const compactTitle = titleNorm.replace(/[\s-]+/g, '');
  const extractedHashrates = extractHashratesFromTitle(rawTitle);
  const titleWantsHydro = /\b(hyd|hydro|3u)\b/i.test(titleNorm);
  const titleWantsImm = /\b(imm|immersion)\b/i.test(titleNorm);

  let bestMiner: Miner | null = null;
  let bestScore = 0;
  let secondBestScore = 0;
  let bestReason = 'no_candidate';

  for (const miner of catalogMiners) {
    const strictTokens = getStrictModelTokens(miner);
    if (strictTokens.length === 0) continue;

    // Every non-generic model token must match (either as token or compact token match)
    let matchedStrictCount = 0;
    for (const tok of strictTokens) {
      if (titleTokens.has(tok) || (tok.length >= 3 && compactTitle.includes(tok))) {
        matchedStrictCount++;
      }
    }
    const strictCoverage = matchedStrictCount / strictTokens.length;
    if (strictCoverage < 0.8) continue;

    // Avoid matching base model (e.g. "S21") when title specifically says "S21 XP" or "S21 Pro" or "S21+"
    const hasXpTitle = titleTokens.has('xp');
    const hasXpMiner = strictTokens.includes('xp');
    if (hasXpTitle !== hasXpMiner) continue;

    const hasProTitle = titleTokens.has('pro');
    const hasProMiner = strictTokens.includes('pro');
    if (hasProTitle !== hasProMiner) continue;

    const hasPlusPlusTitle = titleTokens.has('plusplus');
    const hasPlusPlusMiner = strictTokens.includes('plusplus');
    if (hasPlusPlusTitle !== hasPlusPlusMiner) continue;

    const hasPlusTitle = titleTokens.has('plus');
    const hasPlusMiner = strictTokens.includes('plus');
    if (hasPlusTitle !== hasPlusMiner) continue;

    // Cooling check
    const minerIsHydro = miner.cooling === 'Hydro';
    const minerIsImm = miner.cooling === 'Immersion';
    if (titleWantsHydro !== minerIsHydro) continue;
    if (titleWantsImm !== minerIsImm) continue;

    let score = 0.65;
    if (strictCoverage === 1) {
      score += 0.12;
    }

    // Manufacturer bonus
    const mfgNorm = normalizeTextForTokens(miner.manufacturer);
    if (titleNorm.includes(mfgNorm)) {
      score += 0.05;
    }

    // Hashrate variant check
    const minerBase =
      miner.hashrateBase ?? toBaseHashrate(miner.hashrate, miner.hashrateUnit) ?? 0;
    let hashrateMatched = false;
    let hashrateMismatch = false;

    if (extractedHashrates.length > 0 && minerBase > 0) {
      const closeMatch = extractedHashrates.some((eh) => {
        const diffRatio = Math.abs(eh.baseHashrate - minerBase) / minerBase;
        return diffRatio <= 0.025; // allow minor rounding like 234 vs 234.0
      });
      if (closeMatch) {
        hashrateMatched = true;
        score += 0.16;
      } else {
        hashrateMismatch = true;
        score -= 0.28;
      }
    }

    if (score > bestScore) {
      secondBestScore = bestScore;
      bestScore = score;
      bestMiner = miner;
      bestReason = hashrateMatched
        ? 'exact_model_and_hashrate'
        : hashrateMismatch
        ? 'hashrate_variant_mismatch'
        : 'model_match_no_title_hashrate';
    } else if (score > secondBestScore) {
      secondBestScore = score;
    }
  }

  if (!bestMiner || bestScore < 0.5) {
    return {
      matched: false,
      minerId: bestMiner?.id ?? null,
      confidence: Number(Math.max(0, bestScore).toFixed(3)),
      reason: bestReason,
    };
  }

  // If multiple hashrate variants tie closely without title hashrate, route to manual queue
  if (bestScore - secondBestScore < 0.04 && extractedHashrates.length === 0) {
    return {
      matched: false,
      minerId: bestMiner.id,
      confidence: Number(Math.min(0.78, bestScore).toFixed(3)),
      reason: 'ambiguous_hashrate_variant',
    };
  }

  const clamped = Number(Math.min(0.99, Math.max(0, bestScore)).toFixed(3));
  return {
    matched: clamped >= 0.85,
    minerId: bestMiner.id,
    confidence: clamped,
    reason: bestReason,
  };
}
