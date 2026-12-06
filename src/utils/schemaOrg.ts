/**
 * Conditional Schema.org Product & AggregateOffer Builder (Phase 1.5 — §6)
 *
 * Rules:
 * - Only output Product + AggregateOffer JSON-LD when at least 1 verified offer
 *   with a valid numeric price (> 0) exists (`validOfferCount > 0`).
 * - NEVER include `aggregateRating` without verified real user ratings.
 * - Exclude `scam` vendors from valid offer counts and schema offers.
 */

import type { OfferWithMonetization } from '@/data/uiTrustBadges';

export interface ProductSchemaInput {
  name: string;
  brand: string;
  description?: string;
  imageUrl?: string;
  sku?: string;
  url: string;
  offers: OfferWithMonetization[];
}

export function buildConditionalProductJsonLd(
  input: ProductSchemaInput
): Record<string, unknown> | null {
  const validOffers = input.offers.filter(
    (o) =>
      typeof o.price === 'number' &&
      Number.isFinite(o.price) &&
      o.price > 0 &&
      o.vendorTrust?.status !== 'scam'
  );

  const validOfferCount = validOffers.length;
  if (validOfferCount === 0) {
    return null;
  }

  const prices = validOffers.map((o) => o.price as number);
  const lowPrice = Math.min(...prices);
  const highPrice = Math.max(...prices);
  const priceCurrency = validOffers[0]?.currency ?? 'USD';

  // Strictly NO aggregateRating property
  return {
    '@context': 'https://schema.org',
    '@type': 'Product',
    name: input.name,
    brand: {
      '@type': 'Brand',
      name: input.brand,
    },
    ...(input.description ? { description: input.description } : {}),
    ...(input.imageUrl ? { image: input.imageUrl } : {}),
    ...(input.sku ? { sku: input.sku } : {}),
    url: input.url,
    offers: {
      '@type': 'AggregateOffer',
      offerCount: validOfferCount,
      lowPrice: Number(lowPrice.toFixed(2)),
      highPrice: Number(highPrice.toFixed(2)),
      priceCurrency,
    },
  };
}
