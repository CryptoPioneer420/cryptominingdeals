import type { Miner } from '@/types';

/**
 * Deterministic Top-50 Priority Miner Model List (Phase 3 fallback until docs/seo/model-priorities.csv is provided).
 * Matches against catalog miner `id` or `model_slug` normalized lowercase.
 */
export const TOP_50_PRIORITY_MINER_IDS: readonly string[] = [
  'bitmain-antminer-s21-pro-234th',
  'bitmain-antminer-s21-200th',
  'bitmain-antminer-s21-xp-270th',
  'bitmain-antminer-s21-xp-hyd-473th',
  'bitmain-antminer-s21e-xp-hyd-3u',
  'bitmain-antminer-s21-hyd-335th',
  'bitmain-antminer-s21-plus-216th',
  'bitmain-antminer-s21-plus-235th',
  'bitmain-antminer-s21-plus-hyd-358th',
  'bitmain-antminer-l9-17gh',
  'bitmain-antminer-l9-16gh',
  'bitmain-antminer-l7-9500mh',
  'bitmain-antminer-l7-9050mh',
  'bitmain-antminer-s19k-pro-120th',
  'bitmain-antminer-s19j-xp-151th',
  'bitmain-antminer-s19-xp-141th',
  'bitmain-antminer-s19-xp-hyd-255th',
  'bitmain-antminer-t21-190th',
  'bitmain-antminer-ks5-pro-21th',
  'bitmain-antminer-ks5-20th',
  'bitmain-antminer-d9-1770gh',
  'bitmain-antminer-z15-pro',
  'bitmain-antminer-z15',
  'bitmain-antminer-al1-pro-16.6th',
  'microbt-whatsminer-m60s-plus-plus',
  'microbt-whatsminer-m60s-plus',
  'microbt-whatsminer-m60s-186th',
  'microbt-whatsminer-m60-172th',
  'microbt-whatsminer-m63s-plus-plus',
  'microbt-whatsminer-m63s-plus',
  'microbt-whatsminer-m63s-390th',
  'microbt-whatsminer-m66s-plus-plus',
  'microbt-whatsminer-m66s-310th',
  'microbt-whatsminer-m50s-126th',
  'microbt-whatsminer-m50s-plus-plus',
  'canaan-avalon-a1566-185th',
  'canaan-avalon-a1566i-249th',
  'canaan-avalon-a1466-150th',
  'canaan-avalon-nano-3',
  'iceriver-ks5m-15th',
  'iceriver-ks5l-12th',
  'iceriver-ks3m-6th',
  'iceriver-al3-15th',
  'elphapex-dg1-plus',
  'elphapex-dg1-11000mh',
  'elphapex-dg-home-1',
  'goldshell-ae-box-ii',
  'goldshell-al-box-ii-plus',
  'jasminer-x16-q',
  'bitaxe-gamma-601',
];

export function selectTop50PriorityMiners(catalog: readonly Miner[]): Miner[] {
  const byId = new Map<string, Miner>();
  for (const m of catalog) {
    byId.set(m.id.toLowerCase(), m);
  }

  const selected: Miner[] = [];
  const seen = new Set<string>();

  for (const targetId of TOP_50_PRIORITY_MINER_IDS) {
    const exact = byId.get(targetId.toLowerCase());
    if (exact && !seen.has(exact.id)) {
      selected.push(exact);
      seen.add(exact.id);
      continue;
    }
    const prefix = catalog.find(
      (m) =>
        !seen.has(m.id) &&
        (m.id.toLowerCase().includes(targetId.toLowerCase()) ||
          (m.model_slug && targetId.toLowerCase().includes(m.model_slug.toLowerCase())))
    );
    if (prefix) {
      selected.push(prefix);
      seen.add(prefix.id);
    }
  }

  // Fill remaining slots up to 50 with active highest-hashrate SHA-256 / Scrypt models
  if (selected.length < 50) {
    const extras = [...catalog]
      .filter(
        (m) =>
          !seen.has(m.id) &&
          (m.algorithm.toLowerCase() === 'sha-256' || m.algorithm.toLowerCase() === 'scrypt')
      )
      .sort((a, b) => (b.hashrateBase ?? 0) - (a.hashrateBase ?? 0));

    for (const m of extras) {
      if (selected.length >= 50) break;
      selected.push(m);
      seen.add(m.id);
    }
  }

  return selected.slice(0, 50);
}
