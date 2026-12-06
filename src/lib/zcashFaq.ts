export interface ZcashFaqEntry {
  question: string;
  answer: string;
}

const RAW_CSV_MODULES = import.meta.glob('/docs/seo/zcash-questions.csv', {
  query: '?raw',
  import: 'default',
  eager: true,
}) as Record<string, string>;

const FALLBACK_ZCASH_FAQ_EN: ZcashFaqEntry[] = [
  {
    question: 'What is the Zcash (Equihash) mining reward formula?',
    answer:
      'Zcash uses Equihash (n=200, k=9) where difficulty 1 equals 2^13 (8,192) solutions per block. Expected daily ZEC output is calculated as (Hashrate_Sol_s × 86,400 × Miner_Block_Reward_ZEC) / (Difficulty × 8,192), using the live post-funding miner share (80% of block subsidy after 20% lockbox and grants allocation).',
  },
  {
    question: 'Why are Zcash hashrates measured in Sol/s and kSol/s?',
    answer:
      'Unlike SHA-256 or Scrypt miners that count hashes per second, Equihash ASICs search for solutions to the generalized birthday problem, so performance is measured in Solutions per second (Sol/s or kSol/s = 1,000 Sol/s). For example, the Bitmain Antminer Z15 Pro is rated at 840 kSol/s (840,000 Sol/s).',
  },
  {
    question: 'Which Antminer and Innosilicon ASIC miners support Zcash (Equihash)?',
    answer:
      'Verified Equihash catalog models include the Bitmain Antminer Z15 Pro (840 kSol/s, 2,780 W), Antminer Z15 (420 kSol/s, 1,510 W), Antminer Z11 (135 kSol/s), Antminer Z9 (42 kSol/s), Antminer Z9 Mini (10 kSol/s), and the Innosilicon A9, A9+, and A9++ ZMaster series (50–140 kSol/s).',
  },
  {
    question: 'Where do the Zcash network difficulty and ZEC price data come from?',
    answer:
      'Live ZEC spot pricing is cross-checked between CoinGecko and Kraken Public Ticker, while live Zcash difficulty, block height, and network hashrate are cross-checked between Blockchair and 2Miners before snapshot storage.',
  },
  {
    question: 'Does the calculator deduct the Zcash funding allocation from block rewards?',
    answer:
      'Yes. The oracle stores only the effective miner block reward after the 20% Zcash funding deduction (80% miner share of subsidy), so daily gross and net profitability reflect actual miner block payouts rather than total protocol issuance.',
  },
];

const FALLBACK_ZCASH_FAQ_DE: ZcashFaqEntry[] = [
  {
    question: 'Wie berechnet sich die Rentabilität beim Zcash-Mining (Equihash)?',
    answer:
      'Zcash nutzt Equihash (n=200, k=9) mit einem Difficulty-Faktor von 2^13 (8.192 Solutions). Die erwartete Tagesausbeute lautet (Hashrate_Sol_s × 86.400 × Miner_Block_Reward_ZEC) / (Difficulty × 8.192), basierend auf dem effektiven Miner-Anteil von 80 % nach Abzug der 20 %-Funding-Quote.',
  },
  {
    question: 'Warum wird bei Zcash in Sol/s bzw. kSol/s statt TH/s gemessen?',
    answer:
      'Equihash-ASICs berechnen keine klassischen SHA-256-Hashes, sondern Lösungen (Solutions) pro Sekunde (1 kSol/s = 1.000 Sol/s). Der Bitmain Antminer Z15 Pro liefert beispielsweise 840 kSol/s (840.000 Sol/s) bei 2.780 W.',
  },
  {
    question: 'Welche Equihash-ASIC-Miner sind im Katalog für Zcash gelistet?',
    answer:
      'Im Katalog sind alle 8 bekannten Modelle mit bereinigter kSol/s-Einheit hinterlegt: Bitmain Antminer Z15 Pro (840 kSol/s), Antminer Z15 (420 kSol/s), Antminer Z11 (135 kSol/s), Z9 (42 kSol/s), Z9 Mini (10 kSol/s) sowie Innosilicon A9, A9+ und A9++ ZMaster (50–140 kSol/s).',
  },
  {
    question: 'Woher stammen ZEC-Kurs und Netzwerk-Difficulty?',
    answer:
      'Der ZEC-USD-Kurs wird per Cross-Check aus CoinGecko und Kraken bezogen; Difficulty, Blockhöhe und Netzwerk-Hashrate werden über Blockchair und 2Miners gegengeprüft im Oracle-Snapshot gespeichert.',
  },
  {
    question: 'Ist der 20 %-Funding-Abzug bei der Block-Belohnung berücksichtigt?',
    answer:
      'Ja. Unser Oracle speichert ausschließlich die um die 20 % Lockbox-/Community-Grants-Quote bereinigte Miner-Block-Belohnung (80 % Anteil), damit Brutto- und Netto-Erträge pro Tag realistisch bleiben.',
  },
];

function splitCsvLine(line: string): string[] {
  const fields: string[] = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if ((ch === ',' || ch === ';') && !inQuotes) {
      fields.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  fields.push(current.trim());
  return fields;
}

export function parseZcashFaqCsv(
  rawCsv: string,
  lang: 'en' | 'de' = 'en'
): ZcashFaqEntry[] {
  const lines = rawCsv
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length < 2) return [];

  const header = splitCsvLine(lines[0]).map((h) => h.toLowerCase());
  const qDeIdx = header.findIndex((h) => h === 'question_de' || h === 'frage');
  const aDeIdx = header.findIndex((h) => h === 'answer_de' || h === 'antwort');
  const qEnIdx = header.findIndex((h) => h === 'question_en' || h === 'question');
  const aEnIdx = header.findIndex((h) => h === 'answer_en' || h === 'answer');

  const qIdx = lang === 'de' && qDeIdx >= 0 ? qDeIdx : qEnIdx >= 0 ? qEnIdx : 0;
  const aIdx = lang === 'de' && aDeIdx >= 0 ? aDeIdx : aEnIdx >= 0 ? aEnIdx : 1;

  const entries: ZcashFaqEntry[] = [];
  for (let i = 1; i < lines.length; i += 1) {
    const cols = splitCsvLine(lines[i]);
    const question = cols[qIdx]?.trim() ?? '';
    const answer = cols[aIdx]?.trim() ?? '';
    if (question && answer) {
      entries.push({ question, answer });
    }
  }
  return entries;
}

export function getZcashFaqEntries(lang: 'en' | 'de'): {
  entries: ZcashFaqEntry[];
  source: 'csv' | 'fallback';
} {
  const rawCsv = Object.values(RAW_CSV_MODULES)[0];
  if (typeof rawCsv === 'string' && rawCsv.trim().length > 0) {
    const parsed = parseZcashFaqCsv(rawCsv, lang);
    if (parsed.length > 0) {
      return { entries: parsed, source: 'csv' };
    }
  }
  return {
    entries: lang === 'de' ? FALLBACK_ZCASH_FAQ_DE : FALLBACK_ZCASH_FAQ_EN,
    source: 'fallback',
  };
}
