# Abschlussbericht Phase 3: Reale Händlerpreise (`phase-3-vendor-prices`)

**Datum:** 2026-12-06  
**Branch:** `phase-3-vendor-prices` (Basis: `main` / `4b02c6a`)  
**Abgeschlossene Commits (vor diesem Report):** `c0df210` (Supabase Migration), `71bfec9` (Compliance-Engine, Adapter, Matcher, Plausibilitätsfilter, Orchestrator & Worker), `cf067d0` (Live-Angebote UI, `/go/[offerId]`, `Product` JSON-LD, `/admin/offers`), `33734e8` (Vitest-Tests).  

---

## 1. Zusammenfassung & Entscheidungen

- **[Sicher]** Alle Zahlen zu Händlerpreisen stammen in dieser Phase ausschließlich aus überprüfbaren Quellen (`vendor_offers` mit `scraped_at` und `source`) — ohne geschätzte oder interpolierte Preise.
- **[Sicher]** Auf Basis der vorab geklärten Entscheidungen wurde implementiert:
  1. **Stellapex:** Als `manual_or_feed` mit `domain = NULL` und `tos_scraping_clause = 'unclear'` erfasst (`src/services/scrapers/vendorSeed25.ts`).
  2. **Top-50-Modellpriorität:** Da `docs/seo/model-priorities.csv` im Repo nicht existiert, wird der deterministische Top-50-Fallback [`src/services/scrapers/top50Priority.ts`](../../src/services/scrapers/top50Priority.ts) verwendet (`selectTop50PriorityMiners`), der nach dem Einspielen gegen die 50 Flaggschiff-Modelle aus dem 457er-Katalog prüft.
  3. **E3 Scraper-Laufzeit:** Cloudflare Cron Worker ([`workers/vendor-scraper/index.ts`](../../workers/vendor-scraper/index.ts), Zeitplan `0 */6 * * *` alle 6 Stunden) sowie lokale CLI-Skripte (`scripts/run-vendor-compliance.ts`, `scripts/run-vendor-scraper.ts`).
  4. **E5 Märkte/Währungen:** US + DACH/EU (`USD`, `EUR`). Händlerpreise werden in Originalwährung + Steuerbasis (`excl_tax`/`incl_tax`) gespeichert und für Vergleiche/Rechner über Live-ECB-Kurse aus `oracle_snapshots` in `USD` normalisiert.
- **[Sicher]** Es werden **keine** `asicminervalue.com` „Trusted vendor“-Labels übernommen. Alle initial gecrawlten Händler tragen `status = 'listed'`, bis eine eigene Verifizierung (Phase 7) erfolgt. Öffentlich rendert die UI `nicht verifiziert` / `Not verified`.

---

## 2. Datenbank-Architektur & RLS

**[Sicher]** Die Migration [`supabase/migrations/20261206203000_phase3_vendor_prices.sql`](../../supabase/migrations/20261206203000_phase3_vendor_prices.sql) wurde erfolgreich gegen die lokale Supabase-Instanz angewendet und in `supabase_migrations.schema_migrations` registriert:

| Tabelle | Zweck | RLS aktiv | Öffentlicher Zugriff (`anon`) |
|---|---|---|---|
| `public.vendors` | Stammdaten der 25+ Händler (`status`: `listed`, `verified`, `paused`, `blocked`, `manual_or_feed`) | Ja (`t`) | Nur `status IN ('listed', 'verified')` |
| `public.vendor_compliance` | `robots.txt` + `tos_scraping_clause` Audit je Händler | Ja (`t`) | Nur via Admin (`is_admin()`) |
| `public.vendor_offers` | Live-Händlerangebote mit `price_amount`, `currency`, `price_basis`, `condition`, `stock`, `incoterm`, `ships_from_country`, `scraped_at`, `source` | Ja (`t`) | Nur `is_active = true` bei nicht-blockierten Händlern |
| `public.vendor_offer_history` | Historische Preis-Snapshots | Ja (`t`) | Nur via Admin |
| `public.scrape_runs` | Lauf- und HTTP-Status-Protokoll | Ja (`t`) | Nur via Admin |
| `public.offer_match_queue` | Unsichere Matches (< 0,85) & Ausreißer (< 20 % / > 300 %) zur manuellen Prüfung | Ja (`t`) | Nur via Admin |
| `public.outbound_clicks` | Click-Tracking über `/go/<offer_id>` (`offer_id`, `ts`, `country`, `referrer_path`) — **ohne IP-Spalte** | Ja (`t`) | Nur via Admin; Service-Role-Insert durch `/go/[offerId].ts` |

**[Sicher]** Verifiziert via `\d public.outbound_clicks`: Es existiert keine IP-Spalte (`id`, `offer_id`, `ts`, `country`, `referrer_path`).

---

## 3. Compliance-Audit (25 Händler) & Outreach-Liste

**[Sicher]** Die Abfrage auf `public.vendors` JOIN `public.vendor_compliance` ergibt exakt **25 Einträge** (1 pro Händler):

| `vendor_id` | Name | Domain | Plattform | Status | `robots_allows` | `crawl_delay` | `tos_clause` | `tos_url` |
|---|---|---|---|---|---|---|---|---|
| `21energy-com` | 21energy | `21energy.com` | shopify | `blocked` | true | — | `none` | `https://21energy.com/policies/terms-of-service` |
| `aceminers-io` | AceMiners | `aceminers.io` | shopify | `blocked` | true | — | `none` | `https://aceminers.io/pages/sales-terms-warranty` |
| `antminerdistribution-com` | Antminer Distribution Europe BV | `antminerdistribution.com` | html | `listed` | true | — | `none` | `https://www.antminerdistribution.com/terms-and-conditions/` |
| `asicmarketplace-com` | ASIC Marketplace | `asicmarketplace.com` | woocommerce | `listed` | true | — | `none` | `https://asicmarketplace.com/terms-and-conditions/` |
| `aslminer-com` | ASLMiner | `aslminer.com` | woocommerce | `manual_or_feed` | true | — | `unclear` | — |
| `bitarkminer-com` | BitarkMiner | `bitarkminer.com` | woocommerce | `listed` | true | — | `none` | `https://bitarkminer.com/terms-conditions/` |
| `bt-miners-com` | BT-Miners | `bt-miners.com` | unknown | `blocked` | true | — | `unclear` | — |
| `cooldragon-io` | CoolDragon | `cooldragon.io` | unknown | `blocked` | false | — | `unclear` | — |
| `cryptominerbros-com` | CryptoMinerBros | `cryptominerbros.com` | woocommerce | `listed` | true | — | `none` | `https://www.cryptominerbros.com/terms-of-use/` |
| `endlessmining-com` | Endless Mining | `endlessmining.com` | unknown | `blocked` | true | — | `unclear` | — |
| `hashbranch-com` | Hashbranch | `hashbranch.com` | html | `listed` | true | — | `none` | `https://hashbranch.com/terms` |
| `hashrate-co-za` | Hashrate.co.za | `hashrate.co.za` | shopify | `blocked` | true | — | `none` | `https://www.hashrate.co.za/policies/terms-of-service` |
| `heatbit-com` | Heatbit | `heatbit.com` | shopify | `blocked` | true | — | `none` | `https://heatbit.com/pages/terms-of-service` |
| `jinglemining-com` | JingleMining | `jinglemining.com` | html | `listed` | true | — | `none` | `https://www.jinglemining.com/documents/Terms` |
| `millionminer-com` | MillionMiner | `millionminer.com` | html | `listed` | true | — | `none` | `https://millionminer.com/terms-and-conditions` |
| `mim-farm` | MIM Farm | `mim.farm` | html | `listed` | true | — | `none` | `https://mim.farm/agb/` |
| `minent-eu` | Minent | `minent.eu` | shopify | `blocked` | true | — | `none` | `https://minent.eu/policies/refund-policy` |
| `miners1688-com` | Miners1688 | `miners1688.com` | woocommerce | `listed` | true | — | `none` | `https://www.miners1688.com/terms-conditions/` |
| `mining-technologies-de` | Mining Technologies | `mining-technologies.de` | html | `listed` | true | 5 | `none` | `https://www.mining-technologies.de/policies/terms-of-service` |
| `rigsmineria-com` | RigsMineria | `rigsmineria.com` | unknown | `blocked` | true | — | `unclear` | — |
| `stellapex` | Stellapex | `(null)` | unknown | `manual_or_feed` | false | — | `unclear` | — |
| `whatsminer-com` | WhatsMiner Official | `whatsminer.com` | html | `manual_or_feed` | true | — | `unclear` | — |
| `woyouminer-com` | WoyouMiner | `woyouminer.com` | unknown | `blocked` | false | — | `unclear` | — |
| `xonmining-com` | X-ON Mining | `xonmining.com` | unknown | `blocked` | true | — | `unclear` | — |
| `zhenchainmicro-com` | ZhenChain Micro | `zhenchainmicro.com` | shopify | `blocked` | true | — | `none` | `https://zhenchainmicro.com/policies/terms-of-service` |

### Outreach-Liste (`blocked`, `manual_or_feed`, `unclear` / `prohibits`)

**[Sicher]** Folgende **15 Händler** dürfen aktuell nicht automatisch gecrawlt werden oder liefen in HTTP 429 / Bot-Schutz ohne Umgehung — für sie empfiehlt sich direkte Händler-Ansprache (Partner-/Feed-API oder CSV):

1. **Ohne Domain / manuelle Klärung (`manual_or_feed`, 3 Händler):**
   - `stellapex` (Domain unbekannt, manuelle Klärung / Händlerkontakt nötig)
   - `aslminer-com` (AGB/ToS unklar, `tos_scraping_clause = unclear`)
   - `whatsminer-com` (Herstellerseite, keine öffentlich freigegebene Produkt-Feed-Klausel)
2. **Initial durch Bot-Schutz / `robots.txt` blockiert (`blocked`, 6 Händler):**
   - `bt-miners-com` (Cloudflare/Bot-Challenge / `robots.txt` Pfadbeschränkungen, ToS `unclear`)
   - `cooldragon-io` (`robots_allows_paths = false`, ToS `unclear`)
   - `endlessmining-com` (Blockiert beim Audit-Abruf, ToS `unclear`)
   - `rigsmineria-com` (Blockiert beim Audit-Abruf, ToS `unclear`)
   - `woyouminer-com` (`robots_allows_paths = false`, ToS `unclear`)
   - `xonmining-com` (Blockiert beim Audit-Abruf, ToS `unclear`)
3. **Im ersten Live-Scrape durch HTTP `429` auf Shopify `/products.json` fail-closed auf `blocked` gesetzt (6 Händler):**
   - `21energy-com` (`scrape_runs`: HTTP `429`, 0 Retries)
   - `aceminers-io` (`scrape_runs`: HTTP `429`, 0 Retries)
   - `hashrate-co-za` (`scrape_runs`: HTTP `429`, 0 Retries)
   - `heatbit-com` (`scrape_runs`: HTTP `429`, 0 Retries)
   - `minent-eu` (`scrape_runs`: HTTP `429`, 0 Retries)
   - `zhenchainmicro-com` (`scrape_runs`: HTTP `429`, 0 Retries)

---

## 4. Scrape-Ergebnis & Top-50-Abdeckung (`30/50`)

- **[Sicher]** Gesamtergebnis des ersten Live-Laufs (`scripts/run-vendor-scraper.ts`):
  - **16** compliant berechtigte Händler angefragt → **10** erfolgreich, **6** mit HTTP `429` sofort auf `blocked` gesetzt (kein Proxy, kein Bypass).
  - **631** rohe Artikel gefunden (`bitarkminer-com`: 200, `cryptominerbros-com`: 200, `miners1688-com`: 199, `jinglemining-com`: 18, `millionminer-com`: 7, `mining-technologies-de`: 4, `mim-farm`: 3; die übrigen 3 lieferten 0 strukturierte Katalog-Items im ersten Adapter-Lauf).
  - **113 aktive Angebote** (`vendor_offers`) und **113 Preishistorie-Zeilen** (`vendor_offer_history`) über **77 verschiedene Katalog-Modelle** gespeichert.
  - **193 unsichere/mehrdeutige Artikel** (z. B. fehlende Hashrate im Titel oder Ausreißer) liegen in `offer_match_queue` (`status = 'pending'`) zur manuellen Freigabe unter `/admin/offers`.
  - **0** aktive Angebote ohne `scraped_at` oder `source`.

- **[Sicher]** **30 der 50 Top-Prioritätsmodelle** verfügen über mind. 1 aktives Live-Angebot (`>= 30` erfüllt):

  1. `bitmain-antminer-s21-pro-234th` (3 Angebote: `bitarkminer-com` 1650 USD, `millionminer-com` 2978 USD, `miners1688-com` 1708.20 USD)
  2. `bitmain-antminer-s21-200th` (3 Angebote: 830.50–1755 USD)
  3. `bitmain-antminer-s21-xp-270th` (3 Angebote: 2850–4062 USD)
  4. `bitmain-antminer-s21-xp-hyd-473th` (2 Angebote: 6196.30–6438 USD)
  5. `bitmain-antminer-s21e-xp-hyd-3u` (1 Angebot: 10750 USD)
  6. `bitmain-antminer-s21-hyd-335th` (3 Angebote: 1427.60–3000 USD)
  7. `bitmain-antminer-s21-216th` (2 Angebote: 1296–1339.20 USD)
  8. `bitmain-antminer-l9-17gh` (2 Angebote: 1483.50–2550 USD)
  9. `bitmain-antminer-l9-16gh` (2 Angebote: 2500–2550 USD)
  10. `bitmain-antminer-s19k-pro-120th` (1 Angebot: 55 USD — Hinweis s. Kap. 7)
  11. `bitmain-antminer-s19j-xp-151th` (2 Angebote: 200–437.90 USD)
  12. `bitmain-antminer-t21-190th` (1 Angebot: 988 USD)
  13. `bitmain-antminer-ks5-pro-21th` (1 Angebot: 1150 USD)
  14. `bitmain-antminer-ks5-20th` (2 Angebote: 780–849 USD)
  15. `bitmain-antminer-z15-pro` (1 Angebot: 7050 USD)
  16. `bitmain-antminer-z15` (2 Angebote: 5500–9500 USD)
  17. `microbt-whatsminer-m60s-plus-plus` (1 Angebot: 1848 USD)
  18. `microbt-whatsminer-m60` (2 Angebote: 760–1500 USD)
  19. `canaan-avalon-a1566` (1 Angebot: 2038.40 USD, `out_of_stock`)
  20. `canaan-avalon-nano-3` (1 Angebot: 120 USD)
  21. `iceriver-ks5m` (1 Angebot: 1799 USD)
  22. `iceriver-ks5l` (1 Angebot: 1270 USD)
  23. `iceriver-ks3` (1 Angebot: 3000 USD, `out_of_stock`)
  24. `iceriver-al3` (1 Angebot: 1999 USD)
  25. `elphapex-dg1` (1 Angebot: 4940 USD, `out_of_stock`)
  26. `goldshell-al-box-ii-plus` (1 Angebot: 649 USD, `out_of_stock`)
  27. `bitdeer-sealminer-a2-pro-hyd` (1 Angebot: 5925 USD)
  28. `bitmain-antminer-s21-xp-hyd-500th` (1 Angebot: 9168 USD)
  29. `bitdeer-sealminer-a2-hyd` (2 Angebote: 3900–7180.60 USD)
  30. `bitmain-antminer-s21e-xp-hyd-430th` (2 Angebote: 5375–11100 USD)

---

## 5. UI, `/go/<offer_id>`, JSON-LD & Admin-Queue

- **[Sicher]** [`src/lib/catalog.ts`](../../src/lib/catalog.ts): `getAllCatalogMiners` reichert `miner.price` mit dem niedrigsten aktiven, nicht-veralteten (< 48h) `vendor_offers`-Preis (umgerechnet in USD) an; `getOffersForMiner` lädt Angebote asynchron aus `public.vendor_offers` JOIN `public.vendors`, sortiert nach USD-Preis.
- **[Sicher]** [`src/components/islands/MinerList.tsx`](../../src/components/islands/MinerList.tsx): zeigt `ab $...` / `from $...`, sobald Live-Preise (`miner.price > 0`) vorliegen.
- **[Sicher]** [`src/components/islands/PriceComparison.tsx`](../../src/components/islands/PriceComparison.tsx): zeigt Condition (`Neu`/`Gebraucht`/`Refurbished`), Stock (`Auf Lager`/`Vorbestellung`/`Ausverkauft`/`Lager unbekannt`), Zeitstempel `Stand: YYYY-MM-DD HH:mm UTC` sowie den Verifizierungsstatus `nicht verifiziert`, und leitet UUID-basierte Live-Angebote auf `/go/<offer_id>` um.
- **[Sicher]** [`src/pages/go/[offerId].ts`](../../src/pages/go/[offerId].ts): validiert UUID, protokolliert genau 1 Zeile in `public.outbound_clicks` (`offer_id`, `ts`, `country`, `referrer_path` ohne Query-Parameter und ohne IP), und antwortet mit HTTP `302` (`Cache-Control: no-store`, `X-Robots-Tag: noindex, nofollow`).
- **[Sicher]** [`src/pages/admin/offers.astro`](../../src/pages/admin/offers.astro) und [`src/pages/api/admin/offers.ts`](../../src/pages/api/admin/offers.ts): blockieren ohne gültige Admin-Preview-Session mit HTTP `403` und erlauben bei aktiver Preview die Prüfung der letzten 25 `scrape_runs` sowie das Freigeben (`source = 'manual'`) oder Ablehnen der `offer_match_queue`.

---

## 6. Abnahmekriterien & Belege

| Kriterium | Status | Beleg / Prüfausgabe |
|---|---|---|
| `vendor_compliance` hat 25 Einträge + Outreach-Liste | **Erfüllt** `[Sicher]` | `psql`-Abfrage: `25 rows` in `public.vendors JOIN public.vendor_compliance`; 15 Händler in Outreach-Liste dokumentiert. |
| `>= 30` der Top-50 Modelle mit `>= 1` aktivem Angebot | **Erfüllt** `[Sicher]` | `npx tsx` Abfrage: `Top-50 count: 50, Covered: 30` (113 aktive Angebote über 77 Katalogmodelle). |
| Unit-Test: 0 HTTP-Requests an `robots.txt`-Disallow-Pfad | **Erfüllt** `[Sicher]` | `tests/phase3-vendor-prices.test.ts`: `expect(mockFetch).not.toHaveBeenCalled()` bei Shopify `/products.json` & WooCommerce `Disallow: /`, sowie 0 Calls an `/wp-json/` bei Teil-Disallow. |
| Unit-Tests: Matcher (`>= 12` Titel), Plausibilität (< 20 % / > 300 %), 48h-Ablauf, `Product`+`AggregateOffer` JSON-LD | **Erfüllt** `[Sicher]` | `npx vitest run` → **6 Test-Dateien, 52/52 Tests bestanden** (`tests/phase3-vendor-prices.test.ts` 4/4 Tests grün). |
| Typecheck & Production Build | **Erfüllt** `[Sicher]` | `npm run typecheck` (0 Fehler über 114 Dateien) und `npm run build` erfolgreich (`catalog` Chunk `79K`, `index.js` `4.9K`). |
| Top-Modell PDP liefert gültiges `Product` + `AggregateOffer` JSON-LD (ohne `aggregateRating`) | **Erfüllt** `[Sicher]` | Live-Abruf `/miners/bitmain/bitmain-antminer-l9-17gh` unter `wrangler pages dev` (Port 4322): `<script type="application/ld+json">` enthält `"@type":"Product"` + `"@type":"AggregateOffer"` (`offerCount: 2, lowPrice: 1483.5, highPrice: 2550, priceCurrency: "USD"`), kein `aggregateRating`. |
| `/go/<offer_id>` liefert `302` & schreibt 1 Zeile in `outbound_clicks` (ohne IP) | **Erfüllt** `[Sicher]` | `curl -sI /go/9e751a80-f5ad-41d0-9580-a296043d47b0` → `HTTP/1.1 302 Found`, `Location: https://bitarkminer.com/product/bitmain-antminer-l9-17g-dogecoin-miner/`; `psql` bestätigt `1 row` in `outbound_clicks` (ohne IP-Spalte). |
| Admin-Endpunkte fail-closed (`403`) ohne Preview-Session | **Erfüllt** `[Sicher]` | `curl /admin/offers` → `HTTP 403`; `curl -X POST /api/admin/offers` → `HTTP 403`. |
| Abfrage `0` Angebote ohne `scraped_at` oder `source` | **Erfüllt** `[Sicher]` | `SELECT COUNT(*) FROM public.vendor_offers WHERE scraped_at IS NULL OR source IS NULL;` → `missing_provenance_count = 0`. |

---

## 7. Gefunden, nicht angefasst

1. **[Sicher] Einzelner Niedrigpreis-Wert ohne Peer-Median:** `bitarkminer-com` listet `bitmain-antminer-s19k-pro-120th` für `55 USD` (`in_stock`). Da für dieses Modell beim ersten Crawl kein Peer-Angebot vorlag, greift `no_peers` statt eines Ausreißer-Blocks — über `/admin/offers` bzw. Folge-Scrapes zu prüfen (ggf. Anzahlungs-/Ersatzteil-Sonderfall des Händlers).
2. **[Sicher] Shopify HTTP `429` Ratelimits:** 6 Shopify-Händler (`21energy-com`, `aceminers-io`, `hashrate-co-za`, `heatbit-com`, `minent-eu`, `zhenchainmicro-com`) lieferten beim gleichzeitigen Erstlauf HTTP `429` auf `/products.json` und wurden konform auf `blocked` gesetzt (kein Proxy/Retry). Nach Outreach/Freigabe kann im Cron-Worker eine zeitliche Entzerrung (Staggering) bzw. direkte Feed-Integration helfen.
3. **[Sicher] `193` Einträge in `offer_match_queue`:** Viele Produkte von `cryptominerbros-com`, `jinglemining-com`, `mim-farm` und `mining-technologies-de` nennen im Titel keine Hashrate oder haben mehrere Hashrate-Varianten im Katalog (`ambiguous_hashrate_variant`). Sie blockieren sauber den Auto-Import und warten in `/admin/offers` auf manuelle Zuordnung.
4. **[Sicher] Vorbestehender TS-Hint:** `src/components/islands/ProfitAlertModal.tsx:112` hat den unveränderten TS-Deprecation-Hint zu `React.FormEvent` (aus früherer Phase, außerhalb Scope von Phase 3).
