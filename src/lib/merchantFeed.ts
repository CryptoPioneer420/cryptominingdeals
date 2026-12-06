import { z } from 'zod';
import { assertSafePublicUrl } from '@/lib/security';
import {
  convertOfferPriceToUsd,
  evaluatePricePlausibility,
} from '@/services/scrapers/plausibility';

export const MerchantOfferRowSchema = z.object({
  miner_id: z.string().trim().min(2),
  url: z
    .string()
    .trim()
    .url()
    .refine(
      (u) => {
        try {
          assertSafePublicUrl(u);
          return true;
        } catch {
          return false;
        }
      },
      {
        message: 'URL must be a public http(s) URL without private/internal host',
      }
    ),
  price_amount: z.coerce.number().finite().positive().max(1_000_000),
  currency: z.enum(['USD', 'EUR', 'GBP', 'CNY']).default('USD'),
  price_basis: z.enum(['excl_tax', 'incl_tax']).default('excl_tax'),
  condition: z.enum(['new', 'used', 'refurb']).default('new'),
  stock: z
    .enum(['in_stock', 'preorder', 'out_of_stock', 'unknown'])
    .default('unknown'),
  incoterm: z.string().trim().min(1).max(20).default('unknown'),
  ships_from_country: z.string().trim().min(1).max(32).default('unknown'),
  batch_date: z
    .string()
    .trim()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'batch_date must be YYYY-MM-DD')
    .nullable()
    .optional()
    .default(null),
});

export type ValidatedMerchantOfferRow = z.infer<typeof MerchantOfferRowSchema>;

export interface FeedRowError {
  row: number;
  minerId: string | null;
  error: string;
}

export interface MerchantFeedParseResult {
  totalRows: number;
  validRows: ValidatedMerchantOfferRow[];
  rowErrors: FeedRowError[];
}

function splitCsvLine(line: string): string[] {
  const fields: string[] = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        cur += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      fields.push(cur.trim());
      cur = '';
    } else {
      cur += ch;
    }
  }
  fields.push(cur.trim());
  return fields;
}

function parseRawRows(
  content: string,
  format: 'csv' | 'json'
): { rows: Array<{ rowNumber: number; record: Record<string, unknown> }>; parseError?: string } {
  if (format === 'json') {
    try {
      const parsed = JSON.parse(content) as unknown;
      const list = Array.isArray(parsed)
        ? parsed
        : parsed && typeof parsed === 'object' && Array.isArray((parsed as { offers?: unknown[] }).offers)
        ? (parsed as { offers: unknown[] }).offers
        : null;
      if (!list) {
        return { rows: [], parseError: 'JSON feed must be an array or { "offers": [...] }' };
      }
      return {
        rows: list.map((item, idx) => ({
          rowNumber: idx + 1,
          record:
            item && typeof item === 'object'
              ? (item as Record<string, unknown>)
              : {},
        })),
      };
    } catch (err) {
      return {
        rows: [],
        parseError: `Invalid JSON: ${err instanceof Error ? err.message : String(err)}`,
      };
    }
  }

  const rawLines = content.split(/\r?\n/);
  const nonEmpty: Array<{ lineNum: number; text: string }> = [];
  rawLines.forEach((l, idx) => {
    if (l.trim().length > 0) {
      nonEmpty.push({ lineNum: idx + 1, text: l });
    }
  });
  if (nonEmpty.length < 2) {
    return { rows: [], parseError: 'CSV feed must contain a header row and at least 1 data row' };
  }

  const headers = splitCsvLine(nonEmpty[0].text).map((h) => h.toLowerCase());
  const rows: Array<{ rowNumber: number; record: Record<string, unknown> }> = [];

  for (let i = 1; i < nonEmpty.length; i += 1) {
    const vals = splitCsvLine(nonEmpty[i].text);
    const rec: Record<string, unknown> = {};
    headers.forEach((h, colIdx) => {
      const v = vals[colIdx];
      if (v !== undefined && v !== '') {
        rec[h] = v;
      }
    });
    rows.push({ rowNumber: nonEmpty[i].lineNum, record: rec });
  }
  return { rows };
}

export function parseAndValidateMerchantFeed(opts: {
  content: string;
  format: 'csv' | 'json';
  validMinerIds: ReadonlySet<string>;
  peerPricesUsdByMiner: ReadonlyMap<string, readonly number[]>;
  fxRates: Partial<Record<string, number>>;
}): MerchantFeedParseResult {
  const { content, format, validMinerIds, peerPricesUsdByMiner, fxRates } = opts;
  const parsed = parseRawRows(content, format);
  if (parsed.parseError) {
    return {
      totalRows: 0,
      validRows: [],
      rowErrors: [{ row: 0, minerId: null, error: parsed.parseError }],
    };
  }

  const validRows: ValidatedMerchantOfferRow[] = [];
  const rowErrors: FeedRowError[] = [];

  for (const { rowNumber, record } of parsed.rows) {
    const normalizedRecord: Record<string, unknown> = {
      ...record,
      currency:
        typeof record.currency === 'string'
          ? record.currency.trim().toUpperCase()
          : record.currency,
      price_basis:
        typeof record.price_basis === 'string'
          ? record.price_basis.trim().toLowerCase()
          : record.price_basis,
      condition:
        typeof record.condition === 'string'
          ? record.condition.trim().toLowerCase()
          : record.condition,
      stock:
        typeof record.stock === 'string'
          ? record.stock.trim().toLowerCase()
          : record.stock,
      batch_date:
        record.batch_date === '' || record.batch_date === undefined
          ? null
          : record.batch_date,
    };

    const zodRes = MerchantOfferRowSchema.safeParse(normalizedRecord);
    if (!zodRes.success) {
      const msg = zodRes.error.issues
        .map((iss) => `${iss.path.join('.') || 'row'}: ${iss.message}`)
        .join('; ');
      rowErrors.push({
        row: rowNumber,
        minerId:
          typeof record.miner_id === 'string' ? record.miner_id : null,
        error: msg,
      });
      continue;
    }

    const row = zodRes.data;
    if (!validMinerIds.has(row.miner_id)) {
      rowErrors.push({
        row: rowNumber,
        minerId: row.miner_id,
        error: `Unknown catalog miner_id "${row.miner_id}"`,
      });
      continue;
    }

    const usdPrice = convertOfferPriceToUsd(
      row.price_amount,
      row.currency,
      fxRates
    );
    if (usdPrice === null) {
      rowErrors.push({
        row: rowNumber,
        minerId: row.miner_id,
        error: `Cannot convert price (${row.price_amount} ${row.currency}) to USD`,
      });
      continue;
    }

    const peers = peerPricesUsdByMiner.get(row.miner_id) ?? [];
    const plausibility = evaluatePricePlausibility(usdPrice, peers);
    if (!plausibility.plausible) {
      rowErrors.push({
        row: rowNumber,
        minerId: row.miner_id,
        error: `Plausibility rejected (${plausibility.reason}, median=$${plausibility.medianUsd?.toFixed(2)})`,
      });
      continue;
    }

    validRows.push(row);
  }

  return {
    totalRows: parsed.rows.length,
    validRows,
    rowErrors,
  };
}
