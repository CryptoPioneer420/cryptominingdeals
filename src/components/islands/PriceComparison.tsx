import React, { useState, useMemo } from 'react';
import { ArrowUpRight, AlertTriangle, ExternalLink } from 'lucide-react';
import {
  resolveOfferPresentation,
  sortOrganicOffersM2,
  findVendorByDomainOrName,
  type OfferWithMonetization,
} from '@/data/uiTrustBadges';
import { PUBLIC_RENDER_VENDOR_LABELS } from '@/config/gates';

export interface PriceComparisonProps {
  minerId: string;
  offers?: OfferWithMonetization[];
  lang?: 'de' | 'en';
  officialManufacturerUrl?: string;
  forceShowFixtureBadges?: boolean;
}

type SortBy = 'price' | 'delivery';
type DestinationRegion = 'DE_EU' | 'CH' | 'US';

const DESTINATION_PROFILES: Record<
  DestinationRegion,
  { labelDe: string; labelEn: string; vatRatePct: number; airFreightUsd: number }
> = {
  DE_EU: {
    labelDe: '🇩🇪 DE / EU (19% EUSt.)',
    labelEn: '🇩🇪 DE / EU (19% Import VAT)',
    vatRatePct: 19,
    airFreightUsd: 165,
  },
  CH: {
    labelDe: '🇨🇭 Schweiz (8,1% MwSt.)',
    labelEn: '🇨🇭 Switzerland (8.1% VAT)',
    vatRatePct: 8.1,
    airFreightUsd: 175,
  },
  US: {
    labelDe: '🇺🇸 USA (Handelszoll)',
    labelEn: '🇺🇸 USA (Import Tariff)',
    vatRatePct: 2.6,
    airFreightUsd: 185,
  },
};

const PriceComparison: React.FC<PriceComparisonProps> = ({
  offers = [],
  lang = 'de',
  officialManufacturerUrl = 'https://shop.bitmain.com/',
  forceShowFixtureBadges = false,
}) => {
  const [sortBy, setSortBy] = useState<SortBy>('price');
  const [destination, setDestination] = useState<DestinationRegion>('DE_EU');
  const [sampleUnitPriceUsd, setSampleUnitPriceUsd] = useState<number | null>(null);

  const showTrustLabels = PUBLIC_RENDER_VENDOR_LABELS || forceShowFixtureBadges;
  const destProfile = DESTINATION_PROFILES[destination];
  const estExwImportCostsUsd =
    sampleUnitPriceUsd !== null && sampleUnitPriceUsd > 0
      ? Math.round(sampleUnitPriceUsd * (destProfile.vatRatePct / 100) + destProfile.airFreightUsd)
      : null;

  // Enrich offers with vendor matrix lookup if vendorTrust is not already attached
  const enrichedOffers = useMemo(() => {
    return offers.map((offer) => ({
      ...offer,
      officialManufacturerUrl: offer.officialManufacturerUrl ?? officialManufacturerUrl,
      vendorTrust:
        offer.vendorTrust !== undefined
          ? offer.vendorTrust
          : findVendorByDomainOrName(offer.vendorName) ??
            findVendorByDomainOrName(offer.url) ??
            null,
    }));
  }, [offers, officialManufacturerUrl]);

  // M2: Separate sponsored placements into a visually distinct box;
  // organic list is sorted purely by price/delivery with 0% influence from is_sponsored or is_affiliate
  const sponsoredOffers = useMemo(
    () => enrichedOffers.filter((o) => o.is_sponsored === true),
    [enrichedOffers]
  );

  const organicSortedOffers = useMemo(
    () => sortOrganicOffersM2(enrichedOffers, sortBy),
    [enrichedOffers, sortBy]
  );

  if (enrichedOffers.length === 0) {
    return (
      <div className="bg-[#111827] rounded-xl shadow-sm border border-slate-800/80 p-6 text-slate-100">
        <h3 className="text-lg font-bold text-slate-100 mb-2">
          {lang === 'de' ? 'Angebotsvergleich' : 'Offer Comparison'}
        </h3>
        <p className="text-sm text-slate-400">
          {lang === 'de'
            ? 'Aktuell keine verifizierten Angebote mit Preisangabe verfügbar.'
            : 'Currently no verified offers with price data available.'}
        </p>
      </div>
    );
  }

  const renderOfferCard = (offer: OfferWithMonetization, isSponsoredBox: boolean) => {
    const presentation = resolveOfferPresentation(offer, lang);
    const { badge, landedCostPills } = presentation;

    const badgeColorClass =
      badge.effectiveStatus === 'legit'
        ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/40'
        : badge.effectiveStatus === 'suspect'
        ? 'bg-amber-500/15 text-amber-300 border border-amber-500/40'
        : badge.effectiveStatus === 'scam'
        ? 'bg-rose-500/15 text-rose-300 border border-rose-500/40'
        : 'bg-slate-800 text-slate-300 border border-slate-700';

    return (
      <div
        key={`${isSponsoredBox ? 'sp' : 'org'}-${offer.id}`}
        className={`p-4 border rounded-xl transition space-y-3 ${
          isSponsoredBox
            ? 'border-amber-500/50 bg-amber-950/20'
            : 'border-slate-800/90 bg-[#0B0F17]'
        }`}
      >
        <div className="flex flex-col sm:flex-row justify-between items-start gap-4">
          <div className="flex-1 space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-bold text-slate-100">
                {presentation.vendorName}
              </span>
              <span className="text-xs font-mono text-slate-400">
                ({presentation.targetDomain})
              </span>

              {showTrustLabels ? (
                <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${badgeColorClass}`}>
                  {badge.badgeLabel}
                </span>
              ) : badge.effectiveStatus === 'legit' ? (
                <a
                  href={lang === 'de' ? '/de/methodik' : '/methodology'}
                  className="px-2 py-0.5 rounded-full text-xs font-mono bg-emerald-500/15 text-emerald-300 border border-emerald-500/40 hover:bg-emerald-500/25 transition-colors"
                >
                  {lang === 'de'
                    ? `Von uns verifiziert${
                        offer.vendor_verified_at
                          ? ` am ${new Date(offer.vendor_verified_at).toISOString().slice(0, 10)}`
                          : ''
                      }`
                    : `Verified by us${
                        offer.vendor_verified_at
                          ? ` on ${new Date(offer.vendor_verified_at).toISOString().slice(0, 10)}`
                          : ''
                      }`}
                </a>
              ) : (
                <span className="px-2 py-0.5 rounded-full text-xs font-mono bg-slate-800 text-slate-300 border border-slate-700">
                  {lang === 'de' ? 'nicht verifiziert' : 'Not verified'}
                </span>
              )}
            </div>

            {badge.effectiveStatus === 'legit' && (
              <p className="text-[11px] text-slate-400">
                {lang === 'de' ? (
                  <>
                    Hinweis: Verifizierung bestätigt unsere Domain- und Firmenprüfung gemäß{' '}
                    <a href="/de/methodik" className="text-emerald-400 underline">
                      Methodik
                    </a>
                    , stellt aber ausdrücklich keine Liefer- oder Treuhandgarantie dar.
                  </>
                ) : (
                  <>
                    Note: Verification reflects domain and entity checks under our{' '}
                    <a href="/methodology" className="text-emerald-400 underline">
                      methodology
                    </a>{' '}
                    and is strictly not a delivery or escrow guarantee.
                  </>
                )}
              </p>
            )}

            {/* Price Display ("Price on request" when price is null) */}
            <div className="text-lg font-bold font-mono tabular-nums text-slate-100">
              {typeof offer.price === 'number' && Number.isFinite(offer.price) && offer.price > 0
                ? `${offer.price.toLocaleString()} ${offer.currency}`
                : lang === 'de'
                ? 'Preis auf Anfrage'
                : 'Price on request'}
            </div>

            {/* E.9: Mandatory Landed-Cost Metadata Pills + Phase 3 Condition/Stock/Timestamp */}
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="px-2 py-0.5 rounded border border-slate-800 bg-slate-900 text-slate-300 font-mono">
                Incoterm: {landedCostPills.incoterm}
              </span>
              <span className="px-2 py-0.5 rounded border border-slate-800 bg-slate-900 text-slate-300">
                {lang === 'de' ? 'Versand aus:' : 'Ships from:'} {landedCostPills.shippingFrom}
              </span>
              <span className="px-2 py-0.5 rounded border border-slate-800 bg-slate-900 text-slate-300">
                MwSt./VAT: {landedCostPills.vatStatus}
              </span>
              {offer.condition && (
                <span className="px-2 py-0.5 rounded border border-slate-800 bg-slate-900 text-slate-300">
                  {offer.condition === 'new'
                    ? lang === 'de'
                      ? 'Neu'
                      : 'New'
                    : offer.condition === 'used'
                    ? lang === 'de'
                      ? 'Gebraucht'
                      : 'Used'
                    : 'Refurbished'}
                </span>
              )}
              {offer.stock && (
                <span className="px-2 py-0.5 rounded border border-slate-800 bg-slate-900 text-slate-300">
                  {offer.stock === 'in_stock'
                    ? lang === 'de'
                      ? 'Auf Lager'
                      : 'In stock'
                    : offer.stock === 'preorder'
                    ? lang === 'de'
                      ? 'Vorbestellung'
                      : 'Pre-order'
                    : offer.stock === 'out_of_stock'
                    ? lang === 'de'
                      ? 'Ausverkauft'
                      : 'Out of stock'
                    : lang === 'de'
                    ? 'Lager unbekannt'
                    : 'Stock unknown'}
                </span>
              )}
              {offer.scraped_at && (
                <span className="px-2 py-0.5 rounded border border-slate-800 bg-slate-950 text-slate-400 font-mono">
                  {lang === 'de' ? 'Stand:' : 'Updated:'}{' '}
                  {new Date(offer.scraped_at).toISOString().slice(0, 16).replace('T', ' ')} UTC
                </span>
              )}
            </div>
          </div>

          {/* M1 & M4 Outbound Action Area */}
          <div className="flex flex-col items-end gap-1">
            {presentation.allowOutboundLink && presentation.outboundHref ? (
              <>
                <a
                  href={
                    /^[0-9a-f]{8}-[0-9a-f]{4}-/i.test(offer.id)
                      ? `/go/${encodeURIComponent(offer.id)}`
                      : presentation.outboundHref
                  }
                  target="_blank"
                  rel={
                    presentation.isAffiliateActive
                      ? 'sponsored nofollow noopener'
                      : 'nofollow noopener'
                  }
                  className="bg-emerald-600 text-white px-4 py-2 rounded-lg text-sm font-medium hover:bg-emerald-500 transition flex items-center gap-1.5 whitespace-nowrap shadow-sm"
                >
                  <span>{lang === 'de' ? 'Zum Shop' : 'Visit Store'}</span>
                  <span className="font-mono text-xs opacity-90">
                    ({presentation.targetDomain})
                  </span>
                  <ArrowUpRight size={14} />
                </a>
                {presentation.isAffiliateActive && presentation.affiliateDisclosureLabel && (
                  <span className="text-[11px] font-mono text-amber-400">
                    {presentation.affiliateDisclosureLabel} · {presentation.targetDomain}
                  </span>
                )}
              </>
            ) : (
              <div className="text-right space-y-1">
                <span className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-rose-500/15 border border-rose-500/40 text-rose-300 text-xs font-bold">
                  <AlertTriangle size={14} />
                  {lang === 'de' ? 'Kein Outbound-Link (Warnung)' : 'No Outbound Link (Warning)'}
                </span>
                {presentation.officialManufacturerFallbackUrl && (
                  <div>
                    <a
                      href={presentation.officialManufacturerFallbackUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-xs text-emerald-400 hover:underline inline-flex items-center gap-1"
                    >
                      {lang === 'de'
                        ? 'Offizielle Hersteller-Domain öffnen'
                        : 'Open official manufacturer domain'}
                      <ExternalLink size={11} />
                    </a>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Mandatory Visible Caveat & Evidence Links (§5a & M4) */}
        {showTrustLabels && (
          <div className="pt-2 border-t border-slate-800/80 text-xs text-slate-300 space-y-1">
            <p>{badge.shortText}</p>
            {badge.notes && badge.effectiveStatus !== 'legit' && (
              <p className="text-[11px] text-slate-400 italic">{badge.notes}</p>
            )}
            <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-400 pt-0.5">
              {badge.verifiedAt && (
                <span className="font-mono tabular-nums">
                  {lang === 'de' ? 'Prüfstand:' : 'Verified at:'} {badge.verifiedAt}
                </span>
              )}
              {badge.evidenceUrls.length > 0 && (
                <div className="flex items-center gap-1.5">
                  <span>{lang === 'de' ? 'Quellenbelege:' : 'Evidence:'}</span>
                  {badge.evidenceUrls.map((evUrl, i) => (
                    <a
                      key={evUrl}
                      href={evUrl}
                      target="_blank"
                      rel="noopener noreferrer nofollow"
                      className="text-emerald-400 hover:underline font-mono tabular-nums"
                    >
                      [{i + 1}]
                    </a>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="bg-[#111827] rounded-xl shadow-sm border border-slate-800/80 p-6 space-y-6 text-slate-100">
      <div className="flex justify-between items-center">
        <h3 className="text-lg font-bold text-slate-100">
          {lang === 'de' ? 'Angebotsvergleich' : 'Price Comparison'}
          <span className="ml-2 text-sm font-mono tabular-nums font-normal text-slate-400">
            ({enrichedOffers.length})
          </span>
        </h3>
        <div className="flex gap-1 text-xs font-mono">
          {(['price', 'delivery'] as SortBy[]).map((s) => (
            <button
              key={s}
              onClick={() => setSortBy(s)}
              className={`px-3 py-1 rounded-md transition-colors ${
                sortBy === s
                  ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 font-semibold'
                  : 'bg-slate-900 text-slate-400 border border-slate-800 hover:text-slate-200'
              }`}
            >
              {s === 'price'
                ? lang === 'de'
                  ? 'Preis'
                  : 'Price'
                : lang === 'de'
                ? 'Lieferzeit'
                : 'Delivery'}
            </button>
          ))}
        </div>
      </div>

      {/* Interactive Landed-Cost (DDP vs. EXW) Destination Simulator */}
      <div className="rounded-xl border border-slate-800 bg-[#0B0F17] p-3.5 space-y-2.5 text-xs font-mono">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-slate-400 uppercase tracking-wider font-semibold">
            {lang === 'de'
              ? 'Landed-Cost Zielregion (DDP vs. EXW):'
              : 'Landed-Cost Destination (DDP vs. EXW):'}
          </span>
          <div className="flex flex-wrap gap-1">
            {(Object.keys(DESTINATION_PROFILES) as DestinationRegion[]).map((reg) => (
              <button
                key={reg}
                type="button"
                onClick={() => setDestination(reg)}
                className={`px-2 py-0.5 rounded border text-[11px] transition-colors cursor-pointer ${
                  destination === reg
                    ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40 font-semibold'
                    : 'bg-slate-900 text-slate-400 border-slate-800 hover:text-slate-200'
                }`}
              >
                {lang === 'de'
                  ? DESTINATION_PROFILES[reg].labelDe
                  : DESTINATION_PROFILES[reg].labelEn}
              </button>
            ))}
          </div>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2 pt-1.5 border-t border-slate-800/80 text-[11px] text-slate-300">
          <div className="flex items-center gap-1.5">
            <span>{lang === 'de' ? 'Referenz-Gerätewert ($):' : 'Ref. Hardware Value ($):'}</span>
            <input
              type="number"
              min="500"
              step="100"
              placeholder={lang === 'de' ? 'Preis ($)' : 'Price ($)'}
              value={sampleUnitPriceUsd ?? ''}
              onChange={(e) => {
                const raw = e.target.value.trim();
                if (!raw) {
                  setSampleUnitPriceUsd(null);
                  return;
                }
                const parsed = Number(raw);
                setSampleUnitPriceUsd(Number.isFinite(parsed) && parsed > 0 ? parsed : null);
              }}
              className="w-24 px-1.5 py-0.5 rounded bg-slate-950 border border-slate-700 text-slate-100 tabular-nums"
            />
          </div>
          <span className="text-amber-300">
            {estExwImportCostsUsd !== null && sampleUnitPriceUsd !== null
              ? lang === 'de'
                ? `EXW-Aufschlag (${destProfile.vatRatePct}% + Fracht): +$${estExwImportCostsUsd.toLocaleString('en-US')} → Total ~$${(sampleUnitPriceUsd + estExwImportCostsUsd).toLocaleString('en-US')}`
                : `EXW Surcharge (${destProfile.vatRatePct}% + Freight): +$${estExwImportCostsUsd.toLocaleString('en-US')} → Total ~$${(sampleUnitPriceUsd + estExwImportCostsUsd).toLocaleString('en-US')}`
              : lang === 'de'
              ? `Frachtpauschale + ${destProfile.vatRatePct}% EUSt. — Gerätepreis eingeben`
              : `Freight + ${destProfile.vatRatePct}% Import VAT — enter unit price`}
          </span>
        </div>
      </div>

      {/* M2: Visually Separated Sponsored Placement Box */}
      {sponsoredOffers.length > 0 && (
        <div className="p-4 rounded-xl border-2 border-amber-500/40 bg-amber-950/15 space-y-3">
          <div className="text-xs font-bold font-mono uppercase tracking-wider text-amber-300">
            {lang === 'de'
              ? 'Anzeige / bezahlte Platzierung'
              : 'Sponsored / Paid placement'}
          </div>
          <div className="space-y-3">
            {sponsoredOffers.map((offer) => renderOfferCard(offer, true))}
          </div>
        </div>
      )}

      {/* Organic Offer List (Sorted purely by price/delivery, unaffected by sponsorship) */}
      <div className="space-y-3">
        {organicSortedOffers.map((offer) => renderOfferCard(offer, false))}
      </div>
    </div>
  );
};

export default PriceComparison;
