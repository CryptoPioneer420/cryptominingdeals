/**
 * Canonical UI Trust Badges & M1–M4 Monetization Engine (Phase 1.5 — §5, §5a, §6)
 *
 * Canonical Copy Source: docs/_scratch/ui-trust-badges-de-en.md
 * Rules:
 * - Raw `badge_key` strings (e.g. 'suspect:unverified_official_claim') MUST NEVER be rendered in visible DOM/HTML.
 * - Prefix of `badge_key` must match `status` ('legit' -> 'legit', 'suspect' -> 'suspect:*', 'scam' -> 'scam:*').
 * - At least 1 readable URL in `evidence_urls` is required; otherwise suppress badge and render as "unverifiziert".
 * - `legit` badge MUST NEVER be rendered without its visible short-text caveat.
 * - Enforces strict neutral phrasing across all badges, tooltips, and disclosures.
 */

import vendorsSeed from './vendors-v2-seed.json';

export type VendorStatus = 'legit' | 'suspect' | 'scam';

export type VendorBadgeKey =
  | 'legit'
  | 'suspect:brand_auth_dispute'
  | 'suspect:unverified_official_claim'
  | 'suspect:unresolved_delivery_or_legal_claim'
  | 'scam:manufacturer_impersonation_warning';

export interface TrustBadgeCopy {
  badgeDe: string;
  shortTextDe: string;
  badgeEn: string;
  shortTextEn: string;
}

export const ALLOWED_BADGE_KEYS: readonly VendorBadgeKey[] = [
  'legit',
  'suspect:brand_auth_dispute',
  'suspect:unverified_official_claim',
  'suspect:unresolved_delivery_or_legal_claim',
  'scam:manufacturer_impersonation_warning',
] as const;

/**
 * Verbatim canonical DE/EN strings from docs/_scratch/ui-trust-badges-de-en.md
 */
export const UI_TRUST_BADGES: Readonly<Record<VendorBadgeKey, TrustBadgeCopy>> = {
  legit: {
    badgeDe: 'Geprüft · kein Vorwurf',
    shortTextDe:
      'Status „geprüft“ heißt nur: identifizierbarer Anbieter ohne uns vorliegenden offenen Vorwurf. Keine Liefer-, Escrow-, Refund-, Garantie-/Gewährleistungs- oder Qualitätszusage. Eigene Prüfung vor Kauf.',
    badgeEn: 'Checked · no open claim',
    shortTextEn:
      '“Checked” only means: identifiable seller with no open claim in our sources. No delivery, escrow, refund, warranty, or quality guarantee. Do your own due diligence.',
  },
  'suspect:brand_auth_dispute': {
    badgeDe: 'Verdacht · Marken-/Autorisierung',
    shortTextDe:
      'Hersteller oder Markeninhaber bestreitet Autorisierung bzw. Namens-/Logo-Nutzung (direkt lesbarer Beleg zur exakten Domain). Das ist kein belegter Betrug und keine Kaufempfehlung. Belege im Badge verlinken.',
    badgeEn: 'Suspect · brand/auth dispute',
    shortTextEn:
      'Maker/rights holder disputes authorization or name/logo use (directly readable evidence for the exact domain). Not proven fraud and not a buying recommendation. Link evidence on the badge.',
  },
  'suspect:unverified_official_claim': {
    badgeDe: 'Verdacht · ungeklärte Autorisierung/Fake-Listung',
    shortTextDe:
      'Zu dieser Domain liegt ein ungeklärter „Official“-/Autorisierungsanspruch oder eine Listung als Fake in Community-Quellen vor; ein direkt lesbarer Hersteller- oder Rechteinhaber-Beleg fehlt in unseren Quellen. Das ist kein belegter Betrug und keine Kaufempfehlung. Wir behaupten keine Herstellerwarnung und schreiben keinen Official-Anspruch zu, wo keiner belegt ist.',
    badgeEn: 'Suspect · unresolved auth/fake listing',
    shortTextEn:
      'An unresolved “official”/authorization claim or a community fake listing exists for this domain; our sources lack a directly readable maker/rights-holder statement. Not proven fraud and not a buying recommendation. We do not assert a manufacturer warning or an official claim where none is evidenced.',
  },
  'suspect:unresolved_delivery_or_legal_claim': {
    badgeDe: 'Verdacht · ungeklärter Vorwurf',
    shortTextDe:
      'Es liegen berichtete, noch ungeklärte Liefer-, Zustands- oder Rechtsvorwürfe vor (Nutzer-, Presse- oder Aggregatorberichte). Gegenposition, soweit bekannt, anzeigen. Kein festgestellter Betrug; keine Garantie.',
    badgeEn: 'Suspect · unresolved claim',
    shortTextEn:
      'Reported delivery, condition, or legal claims remain unresolved (user, press, or aggregator reports). Show the counter-position when known. Not adjudicated fraud; no guarantee.',
  },
  'scam:manufacturer_impersonation_warning': {
    badgeDe: 'Warnung · Hersteller-Fake-Domain',
    shortTextDe:
      'Der Hersteller warnt vor dieser Domain als unautorisierte Markenimitation. Kein Affiliate-Link. Wir behaupten damit weder Nichtlieferung noch Opferzahlen. Offizielle Domain des Herstellers bevorzugen.',
    badgeEn: 'Warning · maker fake-domain',
    shortTextEn:
      'The manufacturer warns that this domain impersonates its brand. No affiliate link. We do not assert non-delivery or victim counts. Prefer the maker’s official domain.',
  },
} as const;

export const UNVERIFIED_BADGE_COPY = {
  badgeDe: 'unverifiziert',
  shortTextDe:
    'Für diesen Anbieter liegt kein konsistenter, belegter Prüfstatus vor. Eigene Prüfung vor Kauf erforderlich.',
  badgeEn: 'unverified',
  shortTextEn:
    'No consistent, evidenced verification status is available for this seller. Perform your own due diligence before purchasing.',
} as const;

export interface VendorTrustRecord {
  id?: string;
  name: string;
  url: string;
  domain?: string;
  status?: VendorStatus | string;
  badge_key?: VendorBadgeKey | string;
  evidence_urls?: string[];
  notes?: string;
  verified_at?: string;
  snapshot_ref?: string;
  snapshot_sha256?: string;
  criteria_version?: string;
  // Any monetization fields passed on the object MUST be ignored by M3
  is_sponsored?: boolean;
  is_affiliate?: boolean;
}

export interface ResolvedVendorBadge {
  isValid: boolean;
  effectiveStatus: VendorStatus | 'unverified';
  badgeLabel: string;
  shortText: string;
  evidenceUrls: string[];
  verifiedAt: string | null;
  notes: string | null;
}

function isValidHttpUrl(value: unknown): value is string {
  if (typeof value !== 'string' || value.trim().length === 0) return false;
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function isBadgePrefixConsistent(
  status: unknown,
  badgeKey: unknown
): badgeKey is VendorBadgeKey {
  if (typeof status !== 'string' || typeof badgeKey !== 'string') return false;
  if (!(ALLOWED_BADGE_KEYS as readonly string[]).includes(badgeKey)) return false;

  if (status === 'legit') {
    return badgeKey === 'legit';
  }
  if (status === 'suspect') {
    return badgeKey.startsWith('suspect:');
  }
  if (status === 'scam') {
    return badgeKey.startsWith('scam:');
  }
  return false;
}

/**
 * M3 & §5a Validator:
 * Computes the UI Trust Badge strictly from `status`, `badge_key`, `evidence_urls`, `verified_at`, and `notes`.
 * Ignores any `is_sponsored` or `is_affiliate` flags (M3: Trust badges are not purchasable).
 * If prefix mismatches or evidence_urls is empty -> returns "unverifiziert" (never raw badge_key).
 */
export function resolveVendorTrustBadge(
  vendor: VendorTrustRecord | null | undefined,
  lang: 'de' | 'en' = 'de'
): ResolvedVendorBadge {
  if (!vendor) {
    return {
      isValid: false,
      effectiveStatus: 'unverified',
      badgeLabel: 'unverifiziert',
      shortText: lang === 'de' ? UNVERIFIED_BADGE_COPY.shortTextDe : UNVERIFIED_BADGE_COPY.shortTextEn,
      evidenceUrls: [],
      verifiedAt: null,
      notes: null,
    };
  }

  const validEvidenceUrls = Array.isArray(vendor.evidence_urls)
    ? vendor.evidence_urls.filter(isValidHttpUrl)
    : [];

  const prefixOk = isBadgePrefixConsistent(vendor.status, vendor.badge_key);

  if (!prefixOk || validEvidenceUrls.length === 0) {
    return {
      isValid: false,
      effectiveStatus: 'unverified',
      badgeLabel: 'unverifiziert',
      shortText: lang === 'de' ? UNVERIFIED_BADGE_COPY.shortTextDe : UNVERIFIED_BADGE_COPY.shortTextEn,
      evidenceUrls: validEvidenceUrls,
      verifiedAt: vendor.verified_at ?? null,
      notes: vendor.notes ?? null,
    };
  }

  const copy = UI_TRUST_BADGES[vendor.badge_key as VendorBadgeKey];

  return {
    isValid: true,
    effectiveStatus: vendor.status as VendorStatus,
    badgeLabel: lang === 'de' ? copy.badgeDe : copy.badgeEn,
    shortText: lang === 'de' ? copy.shortTextDe : copy.shortTextEn,
    evidenceUrls: validEvidenceUrls,
    verifiedAt: vendor.verified_at ?? null,
    notes: vendor.notes ?? null,
  };
}

// ============================================================================
// M1–M4 Monetization & Link Hygiene Rules + E.9 Landed Cost Metadata
// ============================================================================

const AFFILIATE_QUERY_PARAMS = [
  'ref',
  'aff',
  'affiliate',
  'utm_source',
  'utm_medium',
  'utm_campaign',
  'utm_term',
  'utm_content',
  'clickid',
  'subid',
  'partner',
  'tag',
] as const;

export function stripAffiliateParams(rawUrl: string): string {
  try {
    const parsed = new URL(rawUrl);
    for (const param of AFFILIATE_QUERY_PARAMS) {
      parsed.searchParams.delete(param);
    }
    return parsed.toString();
  } catch {
    return rawUrl;
  }
}

export function extractHostname(rawUrl: string): string {
  try {
    return new URL(rawUrl).hostname;
  } catch {
    return 'unbekannt';
  }
}

export interface OfferWithMonetization {
  id: string;
  vendorName: string;
  url: string;
  price: number | null;
  currency: string;
  is_sponsored?: boolean;
  is_affiliate?: boolean;
  in_stock?: boolean;
  condition?: 'new' | 'used' | 'refurb' | string;
  stock?: 'in_stock' | 'preorder' | 'out_of_stock' | 'unknown' | string;
  scraped_at?: string;
  source?: 'scrape' | 'feed' | 'manual' | 'api' | string;
  vendor_status?: 'listed' | 'verified' | string;
  vendor_verified_at?: string | null;
  delivery_days?: number | null;
  officialManufacturerUrl?: string;
  landed_cost_profile?: {
    incoterm?: 'DDP' | 'DAP' | 'EXW' | 'unknown' | string;
    shipping_from_country?: string;
    vat_included?: boolean | null;
  };
  vendorTrust?: VendorTrustRecord | null;
}

export interface ResolvedOfferPresentation {
  offerId: string;
  vendorName: string;
  targetDomain: string;
  allowOutboundLink: boolean;
  outboundHref: string | null;
  officialManufacturerFallbackUrl: string | null;
  isAffiliateActive: boolean;
  affiliateDisclosureLabel: string | null;
  isSponsored: boolean;
  sponsoredHeaderLabel: string | null;
  monetizationDisabled: boolean;
  badge: ResolvedVendorBadge;
  landedCostPills: {
    incoterm: string;
    shippingFrom: string;
    vatStatus: string;
  };
}

/**
 * Enforces M1, M2, M3, M4 and E.9 for a single offer:
 * - M1: Affiliate disclosure label ("Affiliate-Link" / "Affiliate link") + visible hostname if affiliate is active.
 * - M2: Sponsored header ("Anzeige / bezahlte Platzierung" / "Sponsored / Paid placement").
 * - M3: Badge resolution strictly ignores `is_sponsored` and `is_affiliate`.
 * - M4:
 *   - If vendor is `scam`: `allowOutboundLink = false`, `outboundHref = null`, `isAffiliateActive = false`, points user to `officialManufacturerFallbackUrl`.
 *   - If vendor is `suspect` or `unverified`: `monetizationDisabled = true`, `isAffiliateActive = false`, affiliate params stripped from `outboundHref`.
 */
export function resolveOfferPresentation(
  offer: OfferWithMonetization,
  lang: 'de' | 'en' = 'de'
): ResolvedOfferPresentation {
  // M3: Pass a clean copy without monetization flags to badge resolver
  const badge = resolveVendorTrustBadge(offer.vendorTrust, lang);
  const targetDomain = extractHostname(offer.url);

  const isScam = badge.effectiveStatus === 'scam' || offer.vendorTrust?.status === 'scam';
  const isSuspectOrUnverified =
    badge.effectiveStatus === 'suspect' ||
    badge.effectiveStatus === 'unverified' ||
    offer.vendorTrust?.status === 'suspect';

  // M4: Scam -> NO clickable outbound link at all; Suspect -> strip affiliate params & disable monetization
  let allowOutboundLink = true;
  let outboundHref: string | null = offer.url;
  let monetizationDisabled = false;
  let isAffiliateActive = Boolean(offer.is_affiliate);

  if (isScam) {
    allowOutboundLink = false;
    outboundHref = null;
    monetizationDisabled = true;
    isAffiliateActive = false;
  } else if (isSuspectOrUnverified) {
    allowOutboundLink = true;
    outboundHref = stripAffiliateParams(offer.url);
    monetizationDisabled = true;
    isAffiliateActive = false;
  }

  // M1: Affiliate disclosure label
  const affiliateDisclosureLabel = isAffiliateActive
    ? lang === 'de'
      ? 'Affiliate-Link'
      : 'Affiliate link'
    : null;

  // M2: Sponsored header label
  const isSponsored = Boolean(offer.is_sponsored);
  const sponsoredHeaderLabel = isSponsored
    ? lang === 'de'
      ? 'Anzeige / bezahlte Platzierung'
      : 'Sponsored / Paid placement'
    : null;

  // E.9: Landed-Cost Metadata Pills
  const rawIncoterm = offer.landed_cost_profile?.incoterm;
  const incoterm =
    rawIncoterm === 'DDP' || rawIncoterm === 'DAP' || rawIncoterm === 'EXW'
      ? rawIncoterm
      : lang === 'de'
      ? 'unbekannt'
      : 'unknown';

  const rawCountry = offer.landed_cost_profile?.shipping_from_country?.trim();
  const shippingFrom =
    rawCountry && rawCountry.length > 0
      ? rawCountry
      : lang === 'de'
      ? 'unbekannt'
      : 'unknown';

  const rawVat = offer.landed_cost_profile?.vat_included;
  const vatStatus =
    rawVat === true
      ? lang === 'de'
        ? 'inkl. MwSt.'
        : 'incl. VAT'
      : rawVat === false
      ? lang === 'de'
        ? 'exkl. MwSt.'
        : 'excl. VAT'
      : lang === 'de'
      ? 'unbekannt'
      : 'unknown';

  return {
    offerId: offer.id,
    vendorName: offer.vendorName,
    targetDomain,
    allowOutboundLink,
    outboundHref,
    officialManufacturerFallbackUrl: offer.officialManufacturerUrl ?? 'https://shop.bitmain.com/',
    isAffiliateActive,
    affiliateDisclosureLabel,
    isSponsored,
    sponsoredHeaderLabel,
    monetizationDisabled,
    badge,
    landedCostPills: {
      incoterm,
      shippingFrom,
      vatStatus,
    },
  };
}

/**
 * M2 Organic Sorting Function:
 * `is_sponsored` and `is_affiliate` have 0% influence on organic ordering.
 * Offers with `price: null` ("Price on request") sort after valid numeric prices.
 */
export function sortOrganicOffersM2<T extends Pick<OfferWithMonetization, 'id' | 'price' | 'delivery_days'>>(
  offers: readonly T[],
  sortBy: 'price' | 'delivery' = 'price'
): T[] {
  return [...offers].sort((a, b) => {
    if (sortBy === 'delivery') {
      const dA = typeof a.delivery_days === 'number' ? a.delivery_days : Number.POSITIVE_INFINITY;
      const dB = typeof b.delivery_days === 'number' ? b.delivery_days : Number.POSITIVE_INFINITY;
      if (dA !== dB) return dA - dB;
    }

    const pA = typeof a.price === 'number' && Number.isFinite(a.price) && a.price > 0 ? a.price : Number.POSITIVE_INFINITY;
    const pB = typeof b.price === 'number' && Number.isFinite(b.price) && b.price > 0 ? b.price : Number.POSITIVE_INFINITY;
    if (pA !== pB) return pA - pB;

    return a.id.localeCompare(b.id);
  });
}

export const VENDOR_MATRIX_SEED: readonly VendorTrustRecord[] =
  vendorsSeed.vendors as unknown as VendorTrustRecord[];

export function findVendorByDomainOrName(domainOrName: string): VendorTrustRecord | undefined {
  const needle = (domainOrName || '').trim().toLowerCase().replace(/^www\./, '');
  if (!needle) return undefined;

  return VENDOR_MATRIX_SEED.find((v) => {
    const vDomain = (v.domain || extractHostname(v.url)).toLowerCase().replace(/^www\./, '');
    const vName = v.name.toLowerCase();
    return vDomain === needle || vName === needle || vName.startsWith(needle);
  });
}
