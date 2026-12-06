# Technisches & fachliches Launch-Audit: cryptominingdeals.com

- **Audit-Datum:** 2026-12-06 `[Sicher]`
- **Geprüftes Repository:** `/Users/petermarggraff/AI-projekte/cryptominingdeals/cryptominingdeals_NEU` `[Sicher]`
- **Git-Status:** Branch `main` enthält noch **keine Commits** (`fatal: your current branch 'main' does not have any commits yet`); der gesamte Codebestand liegt uncommittet im Arbeitsverzeichnis `[Sicher]`.
- **Ziel-Kontext:** Deal- und Preisvergleichsportal für Mining-Hardware (Wettbewerber `asicminervalue.com`) mit Schwerpunkt auch auf Zcash-Mining (`ZEC` / `Equihash`) `[Sicher]`.

## Executive Summary

- **Aktueller Reifegrad:** Der Stand ist ein Astro-5-SSR-Staging-Prototyp („Phase 1.5–1.8“), der in `src/config/gates.ts` über `PRODUCTION_RELEASE = false` (hart per `&& false` gesperrt) bewusst fail-closed blockiert ist (`noindex, nofollow`, `robots.txt: Disallow: /`, unterdrückte Händler-Trust-Labels) `[Sicher]`.
- **Kernfunktion Preis- & Deal-Portal:** Das System ist **nicht launch-fähig**, weil aktuell **keine echten Live-Händlerpreise** existieren: Alle 457 Miner im Katalog tragen `price: 0`, alle Händlerangebote in `getOffersForMiner()` liefern `price: null` („Preis auf Anfrage“), und es laufen **keine Live-Scraper- oder Händler-Feeds** `[Sicher]`.
- **Live-Daten & Rechenkerne:** Es gibt zur Laufzeit **kein Live-Orakel-Polling** — sämtliche Kurs- und Netzwerkdaten stammen aus dem eingefrorenen Offline-Fixture `src/data/latest-oracle-snapshot.json` vom `2026-11-05`, während aktive UI-Islands (`MinerList.tsx`, `Calculator.tsx`, `InvestmentOptimizer.tsx`) auf inkonsistente Legacy-Faktoren ohne Einheiten-Normalisierung (Faktor-1000-Fehler bei Scrypt `Gh/s` vs. `Mh/s`) zurückgreifen `[Sicher]`.
- **Zcash-Schwerpunkt:** Zcash (`ZEC` / `Equihash`) ist im Codebase faktisch **nicht umgesetzt und aktiv blockiert**: Es gibt nur 8 Equihash-Miner (mit doppelter ID `innosilicon-a9-zmaster` und Einheit `kh/s` statt `kSol/s`), keine ZEC-Netzwerk-/Preisdaten und eine harte Sperre in `src/config/gates.ts` (`WIDE_SEMANTICS_GATE = 'FAIL_BLOCKED'`) `[Sicher]`.
- **Rechtliches & Sicherheit:** Impressum, Datenschutzerklärung, Cookie-Consent und deutsche Rechtshinweise fehlen komplett; zudem existieren ein hartcodiertes Admin-Preview-Fallback-Secret (`cmd-local-audit-2026`), fehlende RLS-Policies auf `profitability_alerts` und `hydro_spec_quarantine_log` sowie ein veralteter `dist/`-Build `[Sicher]`.

---

## 1. Tech-Stack, Hosting, Repo-Struktur, Build- und Deploy-Weg

### Tech-Stack
- **Core-Framework:** Astro `^5.16.0` im vollständigen SSR-Modus (`output: 'server'`) mit integrierter i18n-Konfiguration (`defaultLocale: 'en'`, `locales: ['en', 'de']`, `prefixDefaultLocale: false`) in `astro.config.mjs` `[Sicher]`.
- **UI & Interaktivität:** `@astrojs/react ^4.3.0`, `react ^19.2.1`, `react-dom ^19.2.1`, `lucide-react ^0.556.0` und TypeScript `^5.8.2` (`extends: "astro/tsconfigs/strict"` in `tsconfig.json`) `[Sicher]`.
- **Styling:** Tailwind CSS `^4.2.0` über `@tailwindcss/postcss ^4.2.0`, `postcss ^8.5.6`, `autoprefixer ^10.4.24` sowie Custom-Theme-Overrides (Light „Nordic Birch“ / Dark „Deep Fjord Night“ via `.dark`-Klasse und `!important`-Regeln) in `src/styles/global.css` `[Sicher]`.
- **Validierung & Daten-Clients:** `zod ^3.24.0` für API-Payload-Validierung (`src/pages/api/alerts.ts`) und `@supabase/supabase-js ^2.87.1` für Datenbankzugriffe (zur Laufzeit in aktiven Seiten ungenutzt) `[Sicher]`.
- **Script-/ETL-Abhängigkeiten:** `tsx ^4.21.0`, `csv-parse ^6.1.0`, `cloudinary ^2.9.0`, `postgres ^3.4.8`, `dotenv ^17.3.1` (`devDependencies` in `package.json`) `[Sicher]`.
- **Qualitätssicherung & Tests:** `vitest ^5.1.0` und `@astrojs/check ^0.9.4`; `npx vitest run` läuft mit 2 Testdateien (`tests/phase15-compliance.test.ts`: 21 Tests, `tests/phase16-staging.test.ts`: 12 Tests) und 33/33 bestandenen Tests (~0,7 s), und `npx astro check` meldet `0 errors`, `0 warnings` sowie 5 Deprecation-Hints zu `React.FormEvent` `[Sicher]`.

### Hosting
- **Adapter-Konfiguration:** `@astrojs/cloudflare ^12.6.0` mit `imageService: 'passthrough'`, `platformProxy: { enabled: true }` und `react-dom/server` → `react-dom/server.edge`-Alias für Produktionsbuilds (`astro.config.mjs`) `[Sicher]`.
- **Ziel-Plattform:** Vorgesehen ist Cloudflare Pages oder Cloudflare Workers, erkennbar am Build-Output (`dist/_worker.js`, `dist/_routes.json`) und dem lokalen Cache-Verzeichnis `.wrangler/state/v3` `[Wahrscheinlich]`.
- **Fehlende Infrastruktur-Konfiguration:** Im Repo fehlen `wrangler.toml` / `wrangler.jsonc` / `wrangler.json`, Cron-Trigger-Definitionen (für Oracles, Scraper oder Profit-Alerts), ein Deploy-Script in `package.json` sowie CI/CD-Workflows (`.github/workflows/` existiert nicht) `[Sicher]`.

### Repo-Struktur
- **Root-Konfigurationen (8 Dateien):** `.env.example`, `.gitignore`, `astro.config.mjs`, `package.json`, `package-lock.json`, `postcss.config.mjs`, `tsconfig.json`, `vitest.config.ts` `[Sicher]`.
- **`src/` (93 Dateien):**
  - `src/pages/` (22 Dateien): 16 HTML-Seitenrouten (8 EN + 8 DE), 5 SEO-/Crawler-Routen (`robots.txt.ts`, 4 Sitemap-Endpoints), 1 API-Route (`src/pages/api/alerts.ts`) `[Sicher]`.
  - `src/layouts/` (1 Datei): `src/layouts/BaseLayout.astro` `[Sicher]`.
  - `src/components/astro/` (2 Dateien): `Breadcrumbs.astro` und `TrustBadge.astro` — **beide in keiner aktiven Seite verwendet** `[Sicher]`.
  - `src/components/islands/` (28 Dateien): **Nur 10 Islands sind aktiv** in Seiten/Layout gemountet (`Calculator`, `GlobalParamBar`, `HostingDirectory`, `InvestmentOptimizer`, `MinerList`, `PriceComparison`, `ProductTurntableShowcase`, `ProfitAlertModal`, `ProvenanceFooter`, `ScamProtectionBoard`); **18 Islands sind ungenutzter Legacy-/Dead-Code** (`CTASection`, `ClaimStatus`, `CompareBar`, `CompareView`, `DccCalculator`, `EquipmentGrid`, `ErrorBoundary`, `ExitPopup`, `FAQAccordion`, `HeatRecoveryHero`, `HeatRecoveryPage`, `LoadingSpinner`, `MinerGrid`, `PortfolioManager`, `RequestQuoteModal`, `SettingsModal`, `SimpleLineChart`, `SubmitClaimPage`) `[Sicher]`.
  - `src/config/gates.ts` (1 Datei) & `src/middleware.ts` (1 Datei): Zentrale Publish-/Lizenz-/Altcoin-Gates und Admin-Preview-Middleware `[Sicher]`.
  - `src/lib/` (5 Dateien): `catalog.ts`, `cloudinary.ts`, `error-reporting.ts`, `supabase.ts`, `validators/hydroContract.ts` `[Sicher]`.
  - `src/utils/` (6 Dateien): `calculations.ts`, `formatting.ts`, `i18n.ts`, `index.ts`, `schemaOrg.ts`, `sitemaps.ts` `[Sicher]`.
  - `src/services/` (2 Dateien): `oracles/index.ts`, `scrapers/index.ts` `[Sicher]`.
  - `src/data/` (16 Dateien): `coins.ts`, `exchange-rates.ts`, `hosting-providers.ts`, `latest-oracle-snapshot.json`, `uiTrustBadges.ts`, `vendors-v2-seed.json`, `translations/{de,en,index}.ts`, `index.ts` sowie ungenutzte Legacy-Dateien (`miners.ts`, `vendors.ts`, `equipment.ts`, `events.ts`, `repair-centers.ts`, `resources.ts`) `[Sicher]`.
  - `src/context/` (4 Dateien): `AuthContext.tsx`, `CashbackContext.tsx`, `MinerContext.tsx`, `WatchlistContext.tsx` — **keiner der Provider ist in `BaseLayout.astro` gemountet** `[Sicher]`.
  - `src/hooks/` (2 Dateien): `usePageTitle.ts`, `useVisibility.ts` `[Sicher]`.
  - `src/styles/global.css` (1 Datei), `src/types/index.ts` (1 Datei), `src/env.d.ts` (1 Datei) `[Sicher]`.
- **`scripts/` (12 Dateien):** ETL-, Seed-, Image-, Oracle-, Alert- und Legacy-Sitemap-Skripte plus 3 JSON-Dateien (`normalized-data-v2.json` 1,08 MB, `normalized-data.json` 891 KB, `cloudinary-mapping.json` 58 KB) `[Sicher]`.
- **`supabase/migrations/` (10 Dateien):** `00001`–`00008`, `20261115_profitability_alerts.sql` und `combined_00003_to_00006.sql` `[Sicher]`.
- **`public/data/` (2 Dateien):** `miners-data.json` (18 KB) und `comparison-data.json` (11 KB) — statische Legacy-Dateien `[Sicher]`.
- **`docs/` (5 Dateien) & `tests/` (2 Dateien):** Briefings, Vendor-Matrix, Trust-Badge-Texte, Dry-Run-Report sowie 2 Vitest-Suiten `[Sicher]`.

### Build- und Deploy-Weg
- **NPM-Scripts (`package.json`):** `dev` (`astro dev`), `build` (`astro check && astro build`), `preview` (`astro preview`), `test` (`vitest run`), `typecheck` (`astro check && tsc --noEmit`) sowie 6 manuelle `scripts:*`-Kommandos (`prepare-v2-seed`, `download-images`, `upload-cloudinary`, `normalize-csv`, `import-supabase`, `generate-sitemap`); ein `deploy`-Script fehlt `[Sicher]`.
- **Veralteter `dist/`-Stand:** Das vorhandene `dist/`-Verzeichnis (3,9 MB gesamt; `dist/_worker.js` = 3,2 MB, `dist/_astro` = 628 KB) stammt vom `6. Nov 07:51` und ist veraltet: Es enthält nur 5 statt 10 Islands (`Calculator`, `GlobalParamBar`, `MinerList`, `PriceComparison`, `ProvenanceFooter`), liefert statische Altdateien (`dist/robots.txt` mit `Allow: /` und Verweis auf `/sitemap.xml` sowie `dist/sitemap.xml` 86 KB) und schließt diese in `dist/_routes.json` aus (`exclude: ["/_astro/*", "/robots.txt", "/sitemap.xml", "/data/*"]`) `[Sicher]`.
- **Bundle-Größen-Risiko:** `dist/_worker.js` ist bereits **3,2 MB** groß, maßgeblich weil `src/lib/catalog.ts` die 1,08 MB große `scripts/normalized-data-v2.json` direkt statisch bündelt; je nach Cloudflare-Workers-Plan (Free: 1 MB bzw. 3 MB komprimiert) droht ein Deployment-Limit-Problem `[Wahrscheinlich]`.

---

## 2. Alle Routen und Seitentypen

Das Portal umfasst **22 Route-Dateien** in `src/pages/` (16 HTML-Seitenrouten, 5 SEO-/Crawler-Routen, 1 API-Route), die zusammen rund **1.032 auflösbare URLs** abbilden `[Sicher]`.

| Route / Datei | Seitentyp | Sprache | URL-Anzahl | Status | Begründung & Befunde |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `/` (`src/pages/index.astro`) & `/de` (`src/pages/de/index.astro`) | Startseite / Katalog-Hub | EN & DE | 2 | **Mockdaten** `[Sicher]` | Katalog (457 Modelle) aus statischem JSON, aber Profit/ROI via Legacy-`calculateFinancials` (`src/data/coins.ts`), hartcodierte Ticker-Werte (`FPPS HASHPRICE: ~$0.0542`, `Colocation from $0.048`), statischer `fixtureFetchedAt` (`2026-11-05`), hartcodierte 3 Hosts `[Sicher]`. |
| `/miners/[brand]` (`src/pages/miners/[brand]/index.astro`) & `/de/miners/[brand]` | Marken-Katalogseite | EN & DE | 84 (42 Brands × 2) | **Mockdaten** `[Sicher]` | Daten aus `normalized-data-v2.json`, statischer `fixtureFetchedAt`, keine Live-Preise; **Soft-404-Bug**: unbekannter `brand`-Slug liefert HTTP 200 mit `(0)` Treffern statt 404 `[Sicher]`. |
| `/miners/[brand]/[slug]` (`src/pages/miners/[brand]/[slug].astro`) & `/de/miners/[brand]/[slug]` | Produkt- & Deal-Detailseite | EN & DE | 914 (457 × 2, inkl. ID-Duplikate) | **Mockdaten** `[Sicher]` | Zeigt Datenblatt & F04-Specs, aber alle Offers haben `price: null` („Preis auf Anfrage“), Incoterms/Versand/MwSt. `unbekannt`, Badges ohne Admin-Preview `unverifiziert`; `Calculator.tsx` links rechnet mit hartcodierten Faktoren und widerspricht der F03-Box rechts; unbekannter Slug macht 302-Redirect statt 404 `[Sicher]`. |
| `/investment-calculator` (`src/pages/investment-calculator/index.astro`) & `/de/investment-calculator` | CapEx & ROI Optimizer | EN & DE | 2 | **Mockdaten** `[Sicher]` | Erfindet Hardware-Preise (`$16.5–18/TH` bzw. `$420 × hashrate`), nutzt Legacy-`COINS`, doppelzählt Hydro-PUE, ignoriert Hashrate-Einheiten bei Scrypt, kein ZEC, Alerts nur in `localStorage` `[Sicher]`. |
| `/hosting` (`src/pages/hosting/index.astro`) & `/de/hosting` | Colocation-Verzeichnis | EN & DE | 2 | **Mockdaten** `[Sicher]` | Zeigt 6 hartcodierte Anbieter aus `src/data/hosting-providers.ts` mit statischen Strompreisen/SLAs; Outbound-Click ruft `useCashback()` ohne gemounteten `CashbackProvider` auf `[Sicher]`. |
| `/scam-protection` (`src/pages/scam-protection/index.astro`) & `/de/scam-protection` | Scam Audit Desk & Forum | EN & DE | 2 | **Mockdaten** `[Sicher]` | 4 statische Beispielberichte (`INITIAL_COMMUNITY_REPORTS`), neue Reports landen nur in `localStorage`, 32-Händler-Matrix aus JSON-Seed, Substring-Scanner `[Sicher]`. |
| `/solo-mining` (`src/pages/solo-mining/index.astro`) & `/de/solo-mining` | BTC Solo-Lottery Übersicht | EN & DE | 2 | **Mockdaten** `[Sicher]` | Poisson-Formel (`-Math.expm1`) ist mathematisch korrekt, nutzt aber fest verdrahtete `BTC_SOLO_REFERENCE_DIFFICULTY = 148364561003867.4` (Block `#922371`) statt Live-Difficulty `[Sicher]`. |
| `/solo-mining/[device]` (`src/pages/solo-mining/[device].astro`) & `/de/solo-mining/[device]` | Solo-Miner Detailseite | EN & DE | 24 (12 Slugs × 2) | **Mockdaten** `[Sicher]` | Statische Referenz-Difficulty (`2026-11-05`), enthält 2 Quasi-Duplikate (`bitaxe-gamma-601` + `gamma-601`, `nerdqaxe-plus-plus-bm1370` + `nerdqaxe-plus-plus`), unbekanntes Device leitet per 302 um `[Sicher]`. |
| `/robots.txt` (`src/pages/robots.txt.ts`) | Crawler-Steuerung | — | 1 | **fertig (Staging-Lock)** `[Sicher]` | Generiert dynamisch `Disallow: /`, da `PUBLIC_LIVE_PUBLISH = false` (im veralteten `dist/` jedoch noch durch statische `dist/robots.txt` überschrieben) `[Sicher]`. |
| `/sitemap-index.xml`, `/sitemap-hubs.xml`, `/sitemap-models.xml`, `/sitemap-solo.xml` | XML-Sitemaps | EN + DE (`xhtml:link`) | 4 | **fertig (mit Lücken)** `[Sicher]` | Sauberes bilinguales XML, aber `/investment-calculator` (+ `/de/investment-calculator`) fehlt in `sitemap-hubs.xml`; zudem existiert widersprüchliches Legacy-Script `scripts/generate-sitemap.ts` `[Sicher]`. |
| `POST /api/alerts` (`src/pages/api/alerts.ts`) | API-Endpoint (Profit-Alerts) | — | 1 | **Mockdaten** `[Sicher]` | Zod-Validierung und F03-Fixture-Evaluation funktionieren, aber **keine DB-Persistenz** in Supabase und **kein E-Mail-Versand** (`mode: 'staging_local_verified'`) `[Sicher]`. |
| `/impressum`, `/datenschutz`, `/agb`, `/cookie-policy`, Affiliate-Offenlegung | Rechtliche Pflichtseiten | EN & DE | 0 | **fehlt** `[Sicher]` | Keine einzige Rechtspflichtseite oder Link im Footer vorhanden `[Sicher]`. |
| `404.astro`, `500.astro` | Fehlerseiten | EN & DE | 0 | **fehlt** `[Sicher]` | Nicht implementiert; ungültige Modell-/Device-Slugs triggern 302-Redirects, ungültige Brands HTTP 200 `[Sicher]`. |
| `/zcash-mining`, `/algorithms/equihash` o. ä. | Zcash-Hub / -Rechner | EN & DE | 0 | **fehlt** `[Sicher]` | Kein einziger Zcash-spezifischer Einstiegspunkt, obwohl Zcash als Schwerpunkt vorgesehen ist `[Sicher]`. |
| `/compare`, `/portfolio`, `/heat-recovery`, `/equipment`, `/resources`, `/cashback`, `/api/cashback/*`, Auth/Admin/Merchant | Portal-Kernfunktionen & Backend-UI | EN & DE | 0 | **fehlt** `[Sicher]` | 18 ungenutzte Islands (z. B. `CompareView.tsx`, `PortfolioManager.tsx`, `HeatRecoveryPage.tsx`) und Migrationen `00003`–`00006` ohne Seiten/API-Routen; `CashbackContext.tsx` postet auf fehlendes `/api/cashback/outbound` `[Sicher]`. |

- **Fehlende mobile Navigation:** In `src/layouts/BaseLayout.astro` (Zeile 231) ist das `<nav>`-Element mit `hidden lg:flex` ausgeblendet, ohne dass ein mobiles Menü/Burger-Drawer existiert — auf Mobilgeräten und Tablets ist die Hauptnavigation vollständig unsichtbar `[Sicher]`.

---

## 3. Datenquellen, Preise, Feeds, Profit-Berechnung & Hartcodiertes

### Echte Hardware-Preise & Händler-Feeds
- **Hardware-Preise:** Es gibt **0 echte Live-Preise** im Portal: `mapRawMiner()` in `src/lib/catalog.ts` (Zeile 242) setzt pauschal `price: 0`, und `getOffersForMiner()` (Zeilen 397–425) setzt bei jedem Angebot `price: null` („Preis auf Anfrage“), `in_stock: true` (ungeprüft hartcodiert), `incoterm: 'unknown'`, `shipping_from_country: 'unbekannt'` und `vat_included: null` `[Sicher]`.
- **Katalog- & Händler-Quellen:** Die App lädt zur Laufzeit ausschließlich statische JSON-Dateien: `scripts/normalized-data-v2.json` (1,08 MB; 457 Miner, 196 davon mit statischen `vendor_links`, 456 Cloudinary-Bild-URLs auf Account `dluwgr5op` + 1 externe URL) sowie `src/data/vendors-v2-seed.json` (32 manuell auditierte Händler: 16 `legit`, 15 `suspect`, 1 `scam`) `[Sicher]`.
- **Händler-Feeds / Scraper:** `src/services/scrapers/index.ts` enthält lediglich reine Parsing-/Compliance-Funktionen für `bt-miners.com` (parameterlose WooCommerce Store API für 10 Items + XML-Sitemap-Parser), aber **keinen HTTP-Runner, keinen Scheduler, keinen DB-Write und keine Feeds für die übrigen 31 Händler** `[Sicher]`.
- **Laufzeit-Datenbank:** Supabase (`src/lib/supabase.ts`) wird von **keiner einzigen aktiven Astro-Seite oder API-Route** abgefragt (`MinerContext`, `AuthContext`, `WatchlistContext` sind nirgends gemountet) `[Sicher]`.
- **Schema-Inkompatibilitäten in CLI-Skripten:** `scripts/run-oracle-snapshot.ts` (Zeilen 576–585) versucht ein `upsert` auf `oracle_snapshots` mit Spalten (`snapshot_id`, `mode`, `payload`, `created_at`), die in `supabase/migrations/00007_v2_audit_extensions.sql` gar nicht definiert sind; ebenso nutzt `scripts/seed-supabase-v2.ts` (Zeile 507) `onConflict: 'company_name'` auf `merchant_accounts`, obwohl `company_name` laut `00004_merchant_system.sql` keinen `UNIQUE`-Constraint besitzt `[Sicher]`.

### Profit-Berechnung: Formel, Strompreis-Eingabe & Netzwerkdaten
Im Codebase laufen **drei widersprüchliche Rechenmodelle** parallel `[Sicher]`:

1. **F03-Snapshot-Engine (`calculatePhase1Profitability` in `src/utils/calculations.ts`, Zeilen 196–368):**
   - **Einsatzort:** Rechte Spalte auf `/miners/[brand]/[slug]` (via `evaluateMinerSnapshotProfitability`) und `POST /api/alerts` `[Sicher]`.
   - **Formel:** `coins_per_day = (H_Hs * 86400 * R) / (D * 2^32)`; für Scrypt wird die volle `H_Hs` sowohl für LTC als auch DOGE (Merged-Mining) angesetzt; Abzug von `poolFeeRatio` `(1 - poolFeeRatio)`; effektiver Tagesverbrauch `((powerWatts * 24) / 1000) * (1 + pueOverhead)` (bei Hydro Pflicht-PUE von `0.05`); Break-Even = `revenueUsdPerDay / dailyKwhEffective`; stationärer ROI = `knownCapexUsd / currentNetProfit` `[Sicher]`.
   - **Einschränkung:** Unterstützt ausschließlich `SHA-256` (BTC) und `Scrypt` (LTC+DOGE); alle übrigen 23 Katalog-Algorithmen (darunter **Equihash/ZEC**) sind über `WIDE_SEMANTICS_GATE = 'FAIL_BLOCKED'` und `isAlgorithmProfitLaneEnabled()` hart deaktiviert `[Sicher]`.
2. **Legacy-v1-Engine (`calculateFinancials` in `src/utils/calculations.ts`, Zeilen 453–527):**
   - **Einsatzort:** **Aktiv in `MinerList.tsx` (Startseite / Katalogtabelle) und `InvestmentOptimizer.tsx`!** `[Sicher]`
   - **Fehler 1 (Einheiten-Bug):** Multipliziert direkt `miner.hashrate * coin.revenuePerUnit` aus `src/data/coins.ts` ohne `hashrateUnit` zu normalisieren — bei Scrypt stehen in `normalized-data-v2.json` aber 31 Miner in `Gh/s` und 15 Miner in `Mh/s` (`coins.ts` erwartet `MH/s`), was bei `Gh/s`-Modellen zu einem **Faktor-1000-Fehler** führt `[Sicher]`.
   - **Fehler 2 (Doppel-PUE):** `InvestmentOptimizer.tsx` (Zeilen 141–146) multipliziert bereits `electricityCost * pueMultiplier` und übergibt dies an `calculateFinancials`, welches den Stromverbrauch für Hydro-Miner intern erneut mit `(1 + pueOverhead)` skaliert (`~1,05²`) `[Sicher]`.
   - **Fehler 3 (Kein Merged-Mining & falsche Basis):** Nutzt statische `COINS`-Faktoren statt Oracle-Daten und berechnet für Scrypt nur LTC ohne DOGE `[Sicher]`.
3. **Hardcoded-Calculator (`src/components/islands/Calculator.tsx`, Zeilen 82–98):**
   - **Einsatzort:** Linke Spalte auf `/miners/[brand]/[slug]` `[Sicher]`.
   - **Fehler:** Nutzt fest verdrahtete Konstanten (`revenuePerUnit = isScrypt ? (ltcOnlyMode ? 0.004 : 0.017) : 0.085`), ignoriert `latest-oracle-snapshot.json`, ignoriert `hashrateUnit` und ignoriert Hydro-PUE — dadurch zeigt dieselbe Produktseite links **andere Gewinne und Break-Even-Werte** als die F03-Box rechts daneben `[Sicher]`.

- **Strompreis-Eingabe & Währungen:** `GlobalParamBar.tsx` erlaubt Strompreis (`Default $0.045/kWh`) und Währung (`USD`/`EUR`) mit Speicherung in `localStorage` (`cmd_global_params_v2`) und Event-Sync (`cmd:global-params-change`); `Calculator.tsx` startet jedoch mit `$0.10/kWh`, `InvestmentOptimizer.tsx` mit `$0.08/kWh`, und Wechselkurse stammen hartcodiert aus `src/data/exchange-rates.ts` (`EUR: 0.92`, `GBP: 0.79`, `CNY: 7.23`) `[Sicher]`.
- **Netzwerkdaten & Oracles:** `src/services/oracles/index.ts` implementiert zwar detaillierte Cross-Check-Regeln (CoinGecko vs. Kraken USD ≤ 5 % Drift; mempool.space vs. WhatToMine ≤ 0,001 %; litecoinspace vs. WhatToMine + BlockCypher; Blockchair vs. BlockCypher nBits für DOGE; 2-Runden-State-Transition-Lock), aber zur Laufzeit finden **0 Live-API-Calls** statt: `ORACLE_POLLING_MODE` steht auf `'OFFLINE_FIXTURE'`, `LICENSE_GATE` auf `'FAIL_BLOCKED'`, und alle Seiten lesen das statische JSON `src/data/latest-oracle-snapshot.json` vom `2026-11-05T19:16:00.000Z` (BTC `$69.450`, Block `#922371`, Diff `148,36 T`; LTC `$72,40`; DOGE `$0,162`) `[Sicher]`.

### Sonderprüfung Zcash-Mining (ZEC / Equihash)
- **Katalogbestand:** `scripts/normalized-data-v2.json` enthält lediglich **8 Equihash-Miner** (Antminer Z9 Mini, Z9, Z11, Z15, Z15 Pro sowie Innosilicon A9, A9+, A9++ ZMaster), alle mit Einheit `kh/s` statt `kSol/s` `[Sicher]`.
- **Doppelte IDs:** Alle drei Innosilicon-Equihash-Modelle (`A9`, `A9+`, `A9++`) teilen sich exakt dieselbe `id`: `'innosilicon-a9-zmaster'` `[Sicher]`.
- **Harte Blockade & fehlende Unterstützung:** In `src/config/gates.ts` ist `ZEC` / `Equihash` explizit gesperrt (`BLOCKED_ALTCOIN_COINS`, `BLOCKED_ALTCOIN_ALGORITHMS`, alle Flags in `COIN_PROFIT_LANE_REGISTRY.ZEC` auf `false`); zudem fehlt `ZEC`/`Equihash` in `src/data/coins.ts`, in `latest-oracle-snapshot.json`, im Coin-Filter von `MinerList.tsx`, im `InvestmentOptimizer.tsx`, in `scripts/run-oracle-snapshot.ts` und wird in `hydroContract.ts` nicht als gültige `hashrate_unit` (`kh/s`/`kSol/s`) anerkannt `[Sicher]`.

### Übersicht: Was ist hartcodiert oder erfunden?
- **Erfundene/synthetische Preise:** `InvestmentOptimizer.tsx` schätzt Hardwarepreise per Formel (`$16.5/TH` Hydro bzw. `$18.0/TH` Air für SHA-256; `hashrate * $420` für Scrypt; `$2.800` Fallback); `/api/alerts` und `scripts/evaluate-profit-alerts.ts` nutzen `$3.200` als Fallback-CapEx; `PriceComparison.tsx` rechnet EXW-Aufschläge gegen einen Standardwert `$3.500` + statische Frachtpauschalen (`$165–185`) `[Sicher]`.
- **Hartcodierte Header-/Hero-/Ticker-Kennzahlen:** `BaseLayout.astro` zeigt hart `FPPS HASHPRICE: ~$0.0542 / TH / DAY`, `COLOCATION FROM $0.048/kWh` und `457`; mehrere `.astro`-Seiten setzen `fixtureFetchedAt = '2026-11-05T19:15:30Z'` und `blockHeight = 922371` direkt im Template `[Sicher]`.
- **Hartcodierte Hydro-Infrastruktur-Defaults:** `enrichHydroInfraSpec()` in `src/lib/catalog.ts` (Zeilen 122–147) ergänzt fehlende Felder automatisch mit Annahmen (`inlet_temp_range_c: [20, 50]`, `flow_rate_l_min: [8, 12]`, `pue_overhead_factor: 0.05`, `heat_reuse_potential_kw: power * 0.95`) `[Sicher]`.
- **Weitere statische/fiktive Bestände:** 6 Hosting-Anbieter (`src/data/hosting-providers.ts`), 4 Beispiel-Scam-Berichte (`INITIAL_COMMUNITY_REPORTS` in `ScamProtectionBoard.tsx`), 2 Sample-Alerts (`scripts/evaluate-profit-alerts.ts`), Legacy-Mock-Dateien (`src/data/miners.ts`, `vendors.ts`, `public/data/*.json`) `[Sicher]`.

---

## 4. SEO-Technik

- **Title & Meta-Description (SSR vs. Hydration-Bug):** `BaseLayout.astro` setzt pro Seite saubere EN/DE `<title>`-, `<meta name="description">`- und OpenGraph-Tags (`og:type`, `og:title`, `og:description`, `og:url`, `og:locale`; `og:image` und Twitter-Cards fehlen) `[Sicher]`. **Kritischer Defekt:** `usePageTitle()` (`src/hooks/usePageTitle.ts`) wird in `MinerList.tsx` (`'ASIC Miners'`), `Calculator.tsx` (`'Mining Calculator'`) und `HostingDirectory.tsx` aufgerufen und **überschreibt nach Hydration den SSR-Title im Browser** — aus jeder Produktseite wird clientseitig `Mining Calculator | Cryptominingdeals` `[Sicher]`.
- **Canonical & `hreflang`:** `BaseLayout.astro` (Zeilen 45–51, 75–78) generiert kanonische URLs und `hreflang="en"`, `"de"`, `"x-default"` korrekt auf Basis von `https://cryptominingdeals.com`; ungültige Brand-Slugs (`/miners/xyz`) erzeugen jedoch ein selbstreferenzierendes Canonical bei HTTP 200 (Soft-404) `[Sicher]`.
- **Crawling-Sperren, `robots.txt` & Sitemaps:** Solange `PRODUCTION_RELEASE = false` greift, erzwingen `BaseLayout.astro` (`<meta name="robots" content="noindex, nofollow" />`), `src/middleware.ts` (`X-Robots-Tag: noindex, nofollow`) und `src/pages/robots.txt.ts` (`Disallow: /`) eine Komplettsperre `[Sicher]`. Die 4 dynamischen XML-Sitemaps (`sitemap-index.xml`, `-hubs.xml`, `-models.xml`, `-solo.xml`) liefern `xhtml:link hreflang`, lassen aber `/investment-calculator` (+ `/de/investment-calculator`) aus; zusätzlich existieren das veraltete v1-Script `scripts/generate-sitemap.ts` sowie im alten `dist/` eine statische `robots.txt` (`Allow: /`) und `sitemap.xml` `[Sicher]`.
- **Schema.org (`Product`, `FAQPage`, `BreadcrumbList`):**
  - `Product` / `AggregateOffer`: `buildConditionalProductJsonLd()` (`src/utils/schemaOrg.ts`) gibt bei `validOfferCount === 0` bewusst `null` zurück; da alle Offers `price: null` haben, wird aktuell auf **0 von 457 Produktseiten** Product-JSON-LD gerendert `[Sicher]`.
  - `FAQPage`: Nur in der ungenutzten Komponente `src/components/islands/FAQAccordion.tsx` vorhanden — **0 aktive Seiten** enthalten FAQ-Schema `[Sicher]`.
  - `BreadcrumbList` / `Organization` / `WebSite`: Nicht implementiert (`Breadcrumbs.astro` ist ungenutzt und ohne JSON-LD) `[Sicher]`.
- **Rendering-Modus:** Vollständiges Server-Side Rendering (`output: 'server'` über Cloudflare-Worker) mit React Islands, die durchgängig via `client:load` hydriert werden (`client:visible`/`client:idle` wird nirgends verwendet) `[Sicher]`.
- **Core Web Vitals (Code-Analyse):**
  - **LCP / TBT / INP:** `BaseLayout.astro` lädt 3 externe Google-Font-Familien render-blockierend per `<link rel="stylesheet">` `[Sicher]`; auf `/` und `/de` rendert `MinerList.tsx` (`client:load`) alle **457 Tabellenzeilen auf einmal** ohne Pagination/Virtualisierung und mit rechenintensivem JS-Bundle (`MinerList` 240 KB + `client` 211 KB im letzten Build), plus permanente 3D-Hover-Animationen (`will-change: transform` auf Hunderten Produktbildern in `src/styles/global.css`), was LCP, TBT und INP spürbar verschlechtern dürfte `[Wahrscheinlich]`.
  - **CLS & Bildoptimierung:** `<img>`-Tags haben überwiegend keine `width`/`height`-Attribute; `imageService: 'passthrough'` optimiert keine Bilder lokal, und für 48×48-px-Tabellen-Thumbnails werden Cloudinary-URLs mit Transformation `w_1200` geladen `[Sicher]`.

---

## 5. Rechtliches und Tracking

- **Impressum (§ 5 DDG / ehem. TMG):** **Fehlt komplett.** Weder eine Route (`/impressum` / `/imprint`) noch ein Footer-Link noch Unternehmens-/Kontaktangaben existieren im Code `[Sicher]`.
- **Datenschutzerklärung (DSGVO Art. 13/14):** **Fehlt komplett.** Route und Footer-Verlinkung fehlen (lediglich ungenutzte Keys `footer.privacy` in `src/data/translations/`). Gleichzeitig finden datenschutzrelevante Zugriffe statt:
  - Client-seitiger Abruf externer Google Fonts (`fonts.googleapis.com` / `fonts.gstatic.com`) ohne Einwilligung `[Sicher]`.
  - E-Mail-Erfassung in `ProfitAlertModal.tsx` / `POST /api/alerts` ohne Datenschutzerklärung, ohne Double-Opt-In-Versand (trotz Spalte `verified_opt_in` in SQL) und ohne funktionierende Abmelde-Route `[Sicher]`.
  - Externe Bild-Requests an `res.cloudinary.com` `[Sicher]`.
- **Cookie-Consent & Client-Storage (§ 25 TDDDG / DSGVO):** Es existiert **kein Cookie-Banner / CMP** `[Sicher]`. Verwendet werden `localStorage`-Keys (`cmd_theme_v2`, `cmd_global_params_v2`, `cmd_profit_alerts_v2`, `cmd_community_scam_reports_v2`) sowie das `HttpOnly`-Cookie `cmd_admin_preview=1` in `src/middleware.ts` `[Sicher]`. Externe Analytics-/Tracking-Tools (`gtag`, Plausible, Matomo, PostHog, Sentry) sind nicht eingebunden (nur ein auskommentierter `gtag`-Hinweis im ungenutzten `CTASection.tsx`) `[Sicher]`.
- **Affiliate-Kennzeichnung & Äußerungsrecht (UWG § 5a / MStV / DSA):**
  - **Positiv:** `src/data/uiTrustBadges.ts` und `PriceComparison.tsx` setzen M1–M4 konsequent um (`Affiliate-Link` + Zieldomain am Button, getrennte Box `Anzeige / bezahlte Platzierung`, Affiliate-Sperre und Parameter-Stripping bei `scam`/`suspect`-Händlern, Pflicht-Caveats bei Trust-Badges) `[Sicher]`.
  - **Lücken:** Outbound-Links tragen nur `rel="noopener noreferrer nofollow"` (ohne `rel="sponsored"`); ein genereller Footer-Affiliate-Hinweis und eine Offenlegungs-/Methodik-Seite fehlen; in `HostingDirectory.tsx` fehlt jede Partner-/Affiliate-Kennzeichnung trotz `handleOutboundClick`-Hook `[Sicher]`.
  - **Haftungsrisiko Scam-Board:** In `ScamProtectionBoard.tsx` laufen öffentliche `suspect`/`scam`-Bewertungen und Community-Meldungen ohne Impressum, ohne DSA-Notice-and-Take-Down-/Gegendarstellungs-Workflow, und die Substring-Domain-Erkennung (Zeilen 209–221) prüft Markennamen **vor** dem Vendor-Matrix-Lookup — legitime Reseller mit z. B. `antminer` oder `bitmain` im Domainnamen lösen dadurch sofort eine pauschale „AKUTE WARNUNG: Verdacht auf Hersteller-Klon-Domain“ aus `[Sicher]`.

---

## 6. Sicherheit und Secrets

- **Secrets im Repository:** Im Repo sind keine produktiven API-Keys (Supabase Service Role, Resend, CoinGecko, Cloudinary Secret) hinterlegt; eine lokale `.env`-Datei existiert nicht und `.env*` (außer `.env.example`) ist per `.gitignore` ausgeschlossen `[Sicher]`.
- **Hartcodiertes Admin-Preview-Fallback-Secret:** `src/config/gates.ts` (Zeilen 338–353) definiert `DEFAULT_LOCAL_ADMIN_PREVIEW_SECRET = 'cmd-local-audit-2026'`. Fehlt `ADMIN_PREVIEW_SECRET` in der Laufzeitumgebung, fällt auch ein Live-/Staging-Deployment auf dieses öffentliche Secret zurück — jeder Besucher könnte via `?admin_preview=cmd-local-audit-2026` interne Audit-Labels freischalten; zudem erfolgt der Vergleich per `===` statt Constant-Time-Vergleich `[Sicher]`.
- **Admin-Cookie & HTTP-Security-Header:** `src/middleware.ts` setzt `cmd_admin_preview` mit `httpOnly: true, sameSite: 'strict'`, jedoch **ohne `secure: true`** und ohne `maxAge`; Sicherheits-Header (`Content-Security-Policy`, `X-Frame-Options`, `X-Content-Type-Options`, `Referrer-Policy`, `Strict-Transport-Security`) fehlen vollständig `[Sicher]`.
- **Env-Handling & Prefix-Risiko:** `.env.example` mischt `VITE_*`, `NEXT_PUBLIC_APP_URL`, `SUPABASE_URL` und serverseitige Keys; `astro.config.mjs` definiert `envPrefix: ['PUBLIC_', 'VITE_']`, wodurch ein in `VITE_COINGECKO_API_KEY` eingetragener Paid-Key bei Frontend-Nutzung ins Client-Bundle leaken würde `[Wahrscheinlich]`. Außerdem liest `src/config/gates.ts` nur `import.meta.env` / `process.env` (nicht `context.locals.runtime.env` für Cloudflare Workers) `[Wahrscheinlich]`, und `src/lib/supabase.ts` fällt still auf `'https://placeholder.supabase.co'` zurück `[Sicher]`. Inkonsistente Cloudinary-Cloud-Namen (`dyaz0m7r2` in `src/lib/cloudinary.ts` vs. `dluwgr5op` in `normalized-data-v2.json`) `[Sicher]`.
- **Supabase RLS-Lücken:** Die Migration `supabase/migrations/20261115_profitability_alerts.sql` legt `public.profitability_alerts` (inkl. Klartext-E-Mails und `unsubscribe_token`) **ohne `ENABLE ROW LEVEL SECURITY`** an; ebenso fehlt RLS auf `hydro_spec_quarantine_log` (`00008_phase15_contracts.sql`). Ohne aktiviertes RLS wären gespeicherte Nutzer-E-Mails über den öffentlichen Anon-Key auslesbar `[Sicher]`.
- **API-Absicherung (`POST /api/alerts`):** Zwar existiert eine saubere Zod-Validierung (`AlertSubscriptionSchema`), aber es fehlen Rate-Limiting, Origin-/CSRF-Prüfung und Bot-Schutz (z. B. Turnstile) `[Sicher]`.
- **Fehlerbehandlung & Logging:** `src/lib/error-reporting.ts` (inkl. Sentry-TODO) und `ErrorBoundary.tsx` werden in keiner aktiven Seite verwendet; `src/pages/api/alerts.ts` schluckt Exceptions im `catch {}`-Block ohne Log-Ausgabe, und zahlreiche Islands enthalten leere `catch {}`-Blöcke ohne Observability oder Monitoring `[Sicher]`.

---

## 7. Die 10 größten Risiken und Lücken (nach Launch-Relevanz sortiert)

1. **[Blocker] Keine echten Händlerpreise & keine Live-Händler-Feeds:** Alle 457 Miner haben `price: 0` / `price: null` („Preis auf Anfrage“), der Scraper ist nur ein unverbundener BT-Miners-Blueprint — das Kernversprechen als Preis-/Deal-Portal gegen `asicminervalue.com` existiert nicht, und Product-JSON-LD bleibt leer `[Sicher]`.
2. **[Blocker] Fehlendes Impressum, fehlende DSGVO-Datenschutzerklärung & Google-Fonts-Verstoß:** Sofortiges Abmahn- und Bußgeldrisiko in DE/EU; verschärft durch E-Mail-Erfassung ohne DOI/Datenschutz, fehlenden Cookie-Consent und rechtlich ungeschützte `scam`/`suspect`-Vorwürfe `[Sicher]`.
3. **[Blocker] Zcash-Schwerpunkt (`ZEC` / `Equihash`) nicht vorhanden & hart gesperrt:** Nur 8 Equihash-Einträge (3 mit doppelter ID `innosilicon-a9-zmaster`), Einheit `kh/s` statt `kSol/s` (in `hydroContract.ts` nicht unterstützt), harte Blockade in `src/config/gates.ts`, fehlend in Oracles, Coins, Filtern, Optimizer und Hub-Seiten `[Sicher]`.
4. **[Blocker] Produktiver Hard-Lock (`PRODUCTION_RELEASE = false`) + veraltetes `dist/` + fehlende Deploy-/Cron-Pipeline:** Gesamte Site steht auf `noindex, nofollow` & `Disallow: /`; es fehlen `wrangler.toml`/Cron-Trigger/CI-CD; vorhandenes `dist/` widerspricht `src/`; Git-Repo hat 0 Commits `[Sicher]`.
5. **[Blocker] Kein Live-Orakel-Betrieb & eingefrorener Snapshot (`2026-11-05`):** Kurse und Difficulties sind veraltet und statisch; `ProvenanceFooter` zeigt im Browser nach >600 s dauerhaft `hard_stale`, `LICENSE_GATE = FAIL_BLOCKED`, keine automatisierte Aktualisierung `[Sicher]`.
6. **[Hoch] Schwere Rechen-, Einheiten- & Konsistenzfehler in Profit-/ROI-Rechnern:** Drei widersprüchliche Rechenpfade auf denselben Seiten; Legacy-`calculateFinancials` rechnet Scrypt-`Gh/s`-Miner um Faktor 1.000 falsch; `InvestmentOptimizer.tsx` erfindet Preise und doppelzählt Hydro-PUE; `Calculator.tsx` nutzt starre Faktoren und ignoriert Hydro-PUE `[Sicher]`.
7. **[Hoch] Kritische RLS-Lücken, SQL-Schema-Mismatches & hartcodiertes Admin-Fallback-Secret:** `profitability_alerts` (PII/E-Mails) und `hydro_spec_quarantine_log` ohne RLS; `run-oracle-snapshot.ts` und `seed-supabase-v2.ts` passen nicht zu den Tabellen-Schemas; `cmd-local-audit-2026` Fallback-Secret + fehlendes Cookie-`Secure`-Flag + fehlende Security-Header `[Sicher]`.
8. **[Hoch] Vorgetäuschte Server-Persistenz bei Profit-Alerts & Scam-Meldungen:** `ProfitAlertModal` / `/api/alerts` speichern nichts in Supabase und versenden keine Mails; `ScamProtectionBoard` speichert neue Berichte nur lokal im Browser-`localStorage` statt in einer moderierten Datenbank `[Sicher]`.
9. **[Mittel–Hoch] SEO-, Routing- & UX-Defekte:** `usePageTitle()` überschreibt SSR-`<title>` nach Hydration; 0 Product- und 0 FAQ-JSON-LD aktiv; fehlende `404.astro` (Soft-404 bei `/miners/[brand]`, 302-Redirects bei Slugs); `/investment-calculator` fehlt in `sitemap-hubs.xml`; mobile Hauptnavigation fehlt komplett (`hidden lg:flex`) `[Sicher]`.
10. **[Mittel] Core-Web-Vitals-, Bundle- & Wartbarkeits-Schulden:** 457 unpaginierte Tabellenzeilen + `w_1200`-Bilder als 48px-Thumbnails + 3D-Hover-Animationen + 3 externe Font-Familien; `dist/_worker.js` durch 1,08-MB-JSON bereits 3,2 MB groß; 18 tote Islands, 4 ungemountete Contexts und 2 ungenutzte Astro-Komponenten `[Sicher]`/`[Wahrscheinlich]`.

---

## 8. Was nicht geprüft werden konnte

- **Live-Deployment & Domain `cryptominingdeals.com`:** DNS-Konfiguration, TLS-Zertifikate, Cloudflare-Pages-/Workers-Projekteinstellungen, HTTP-Redirect-Regeln (`www`/HTTPS) und reale Live-Response-Header konnten mangels Zugriff auf die Live-Umgebung nicht geprüft werden `[Sicher]`.
- **Cloudflare- & Supabase-Laufzeitumgebung:** Tatsächlich gesetzte Environment-Variablen/Secrets in Cloudflare, Worker-CPU-/Memory-Verbrauch unter Last, aktive Cron-Trigger sowie der reale Zustand der Supabase-Instanz (angewendete Migrationen, Tabelleninhalte, Auth-Konten) sind im Repo nicht verifizierbar `[Sicher]`.
- **Externe API-Endpunkte, Lizenzen & Drittanbieter:** Live-Erreichbarkeit, Rate-Limits und kommerzielle Lizenzbedingungen der 7 Orakel-Quellen (CoinGecko, Kraken, mempool.space, WhatToMine, litecoinspace.org, BlockCypher, Blockchair), der Status beider Cloudinary-Accounts (`dluwgr5op`, `dyaz0m7r2`), Resend-DNS-Verifizierung (SPF/DKIM) sowie Erreichbarkeit/Rechtmäßigkeit der 32 externen Händler- und Beleg-URLs wurden nicht live getestet `[Sicher]`.
- **Reale Core Web Vitals & Browser-Rendering:** Echte Lighthouse-/PageSpeed-/CrUX-Messwerte, visuelle Kontrast-/Layout-Prüfung (Light/Dark Mode, mobile Darstellung) sowie Hydration-Warnungen im laufenden Browser wurden ohne Dev-Server/Browser-Test nicht gemessen `[Sicher]`.
- **Rechtliche Einzelfallprüfung:** Eine juristische Bewertung der `suspect`/`scam`-Einstufungen in `src/data/vendors-v2-seed.json` nach deutschem Äußerungsrecht, UWG und EU-DSA war im Rahmen eines technischen Audits nicht möglich `[Sicher]`.
- **Nachbarverzeichnisse außerhalb des Workspace:** Parallele Ordner wie `../cryptominingdeals_ALT/` und `../GrokBot-work/` lagen außerhalb des Audit-Scopes und wurden nicht untersucht `[Sicher]`.

---

## Abschluss-Kennzahlen

| Kennzahl | Wert | Aufschlüsselung |
| :--- | :--- | :--- |
| **Anzahl Dateien** `[Sicher]` | **132** | Projektdateien im Repo ohne `node_modules/`, `.git/`, `.astro/`, `.wrangler/`, `dist/` und `.DS_Store`: `src/` (93), `scripts/` (12), `supabase/migrations/` (10), Root-Configs (8), `docs/` (5), `tests/` (2), `public/` (2). |
| **Anzahl Routen** `[Sicher]` | **22** | Dateien in `src/pages/`: **16** HTML-Seitenrouten (8 EN + 8 DE), **5** SEO-/Crawler-Routen (`/robots.txt`, 4 Sitemaps), **1** API-Route (`POST /api/alerts`). Entspricht ca. **1.032 auflösbaren HTML-URLs** (10 Hub-URLs, 84 Brand-URLs, 914 Modell-URLs inkl. ID-Duplikaten, 24 Solo-URLs inkl. Slug-Duplikaten). |
| **Anzahl Datenquellen** `[Sicher]` | **6 aktiv (statisch) / 0 live / 10 inaktiv angelegt** | **Aktiv zur Laufzeit (statisch):** `scripts/normalized-data-v2.json`, `src/data/vendors-v2-seed.json`, `src/data/latest-oracle-snapshot.json`, `src/data/coins.ts`, `src/data/exchange-rates.ts`, `src/data/hosting-providers.ts` (+ Browser-`localStorage` sowie externe Assets über Cloudinary & Google Fonts). **Live zur Laufzeit aktiv:** `0`. **Als Code-/CLI-/Migrations-Anlage (zur Laufzeit inaktiv):** `10` (7 Orakel-APIs in `scripts/run-oracle-snapshot.ts`: CoinGecko, Kraken, mempool.space, WhatToMine, litecoinspace.org, BlockCypher, Blockchair; 1 Scraper-Blueprint `bt-miners.com`; 1 Supabase Postgres; 1 Resend-E-Mail-Stub) + `8` ungenutzte Legacy-Datendateien (`src/data/{miners,vendors,equipment,events,repair-centers,resources}.ts`, `public/data/{miners-data,comparison-data}.json`). |
