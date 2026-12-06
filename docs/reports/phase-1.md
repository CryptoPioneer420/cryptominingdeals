# Abschlussbericht Phase 1: Single Calculation Core, Supabase Catalog & Live Oracle (`phase-1-data-core`)

- **Datum:** 2026-12-06 `[Sicher]`
- **Repository:** `/Users/petermarggraff/AI-projekte/cryptominingdeals/cryptominingdeals_NEU` `[Sicher]`
- **Basis (`main` nach Phase-0-Merge):** `8ffc459` `[Sicher]`
- **Arbeits-Branch:** `phase-1-data-core` `[Sicher]`

---

## 1. Umgesetzte Maßnahmen (Zusammenfassung)

### a) Supabase-Katalog, Einheiten-Korrektur & Slug-Eindeutigkeit (`87827f6`, `df1c30b`)
- **Migrationen (`supabase/migrations/20261206190000_phase1_enum_units.sql`, `20261206190100_phase1_catalog_and_oracle.sql`):**
  - Enum `hashrate_unit` um `'Sol/s'`, `'kSol/s'`, `'MSol/s'` erweitert `[Sicher]`.
  - Neue Referenz-Tabelle `public.miner_algorithms` (inkl. RLS & `anon`-Leserecht) sowie in `public.miners` ergänzt: `hashrate_value` (`NUMERIC`), berechnete Generated-Column `hashrate_base` (`H/s` bzw. `Sol/s` über einen `CASE`-Ausdruck ohne nicht-immutable Enum-Textcast) und eindeutiger Unique-Index `idx_miners_unique_brand_model` auf `(brand_slug, model_slug)` `[Sicher]`.
  - Neue Redirect-Tabelle `public.miner_slug_redirects` für umbenannte Modell-Slugs `[Sicher]`.
  - `public.oracle_snapshots` passend zum Schema von `liveFetcher.ts` und `catalog.ts` neu aufgebaut `[Sicher]`.
  - Doppelte Hilfsdatei `supabase/migrations/combined_00003_to_00006.sql` aus `supabase/migrations/` nach `docs/_scratch/combined_00003_to_00006.sql` verschoben, damit `supabase start` die Migrationen konfliktfrei ausführt `[Sicher]`.
  - Lokaler Supabase-Stack (`supabase/config.toml`) auf Ports `54331–54339` (`inspector_port = 8084`) gestartet, um Port-Kollisionen mit einem laufenden Zweitprojekt auf `5432x` zu vermeiden `[Sicher]`.
- **Zod-Validierter Importer (`scripts/import-catalog-v2.ts`) & Import-Report ([phase-1-import-report.json](file:///Users/petermarggraff/AI-projekte/cryptominingdeals/cryptominingdeals_NEU/docs/reports/phase-1-import-report.json)):**
  - Alle `457` Datensätze aus `scripts/normalized-data-v2.json` mit Zod validiert und in Supabase importiert `[Sicher]`.
  - **Doppelte IDs aufgelöst:** `31` ID-Kollisionen (u. a. `innosilicon-a9-zmaster` für `A9`, `A9+`, `A9++`, `microbt-whatsminer-m60s`, `elphapex-dg2`, `nerdminer-nerdqaxe`) wurden anhand von `fullName`/`brandSlug`/`modelSlug` eindeutig aufgelöst und `23` abweichende Alt-Slugs in `public.miner_slug_redirects` gespeichert; `[brand]/[slug].astro` (EN & DE) leiten alte Slugs per HTTP `301` auf den neuen kanonischen Slug weiter `[Sicher]`.
  - **Equihash-Einheit korrigiert:** Alle `8` Equihash-Miner (`Bitmain Antminer Z9 Mini`, `Z9`, `Z11`, `Z15`, `Z15 Pro`, `Innosilicon A9 ZMaster`, `A9+ ZMaster`, `A9++ ZMaster`) wurden von `kh/s` auf `kSol/s` korrigiert (`hashrate_base` in `Sol/s`) `[Sicher]`.
- **Serverseitiges Laden statt gebündeltem JSON (`src/lib/catalog.ts`):**
  - `src/lib/catalog.ts` lädt Katalogdaten, Redirects und Live-Orakel-Snapshots asynchron aus Supabase mit In-Memory-TTL-Caches (`60s` Katalog, `30s` Orakel) ohne statischen JSON-Import der 457 Miner `[Sicher]`.

### b) Einziger Rechenkern (`src/core/profitability.ts`, Commit `3dec334` + UI-Refactor `4751fe0`)
- **`src/core/profitability.ts`:** Reine Berechnungsfunktion `calculateProfitability(input)` mit expliziten Basiseinheiten (`hashrateBase` in `H/s` bzw. `Sol/s`, `powerWatts`, `electricityPrice: { value, currency }`, `poolFeePct`, `pueOverheadFactor` genau einmal angewendet, `hardwarePriceUsd?: number | null`, `snapshot: LiveOracleSnapshot | null`) `[Sicher]`.
- **Unterstützte Algorithmen in Phase 1:** `SHA-256` (BTC) und `Scrypt` (LTC + DOGE Merged-Mining). Alle anderen Algorithmen (z. B. Equihash, zkSNARK) liefern explizit `status: 'unsupported'` mit `null`-Ergebnisfeldern statt `0` `[Sicher]`.
- **ROI ohne Fantasiepreise:** Ist `hardwarePriceUsd` `null` oder `<= 0` (oder der Netto-Ertrag `<= 0`), liefert der Kern `roiDays: null`; UI-Komponenten zeigen `—` bzw. `Kein Preis` `[Sicher]`.
- **Entfernte Alt-Pfade:** `calculateFinancials`, `calculatePhase1Profitability`, `getCoinForMiner`, `BTC_SOLO_REFERENCE_DIFFICULTY`, `Coin.revenuePerUnit`, `src/data/coins.ts`, `src/data/exchange-rates.ts`, `src/data/latest-oracle-snapshot.json` sowie die geschätzten Hardwarepreise in `InvestmentOptimizer.tsx` (`16.5`, `* 420`, `2800`), `PriceComparison.tsx` (`3500`), `api/alerts.ts` (`3200`) und `Calculator.tsx` (`revenuePerUnit`) wurden vollständig entfernt `[Sicher]`.
- **Einheitlicher Standard-Strompreis:** `DEFAULT_ELECTRICITY_COST_USD = 0.08` ($/kWh) und `DEFAULT_POOL_FEE_PCT = 1.5` (%) zentral aus `src/core/profitability.ts` werden von `GlobalParamBar`, `ProfitAlertModal`, `BaseLayout` und allen Astro-Seiten genutzt (`0.045` und `0.10` vereinheitlicht) `[Sicher]`.
- **PUE-Einfachzählung:** `InvestmentOptimizer.tsx` übergibt `pueOverheadFactor` nur noch einmal an `calculateProfitability(...)` und multipliziert den Strompreis nicht länger zusätzlich vorab `[Sicher]`.

### c) Live-Orakel, Cloudflare Cron & Freshness-Gates (`c2c6c63`, `4751fe0`)
- **Live-Fetcher & Cron (`src/services/oracles/liveFetcher.ts`, `scripts/run-oracle-snapshot.ts`, `workers/oracle-cron/`):**
  - Ruft Live-Daten von CoinGecko, mempool.space, litecoinspace.org, BlockCypher (DOGE-Header `bits` → deterministische Difficulty + `10000` Block-Subsidy) und Frankfurter API (EZB-Wechselkurse USD → EUR/GBP/CNY) ab und speichert sie in `public.oracle_snapshots` `[Sicher]`.
  - `workers/oracle-cron/wrangler.jsonc` definiert den Cloudflare Cron Trigger `*/10 * * * *` `[Sicher]`.
- **Freshness-Schwellen & BaseLayout-Ticker:**
  - `evaluateSnapshotFreshness()`: `<= 30 Min.` → `fresh`, `> 30 Min.` bis `6 Std.` → `stale` (Badge „Daten veraltet“ / „Data stale“), `> 6 Std.` oder fehlend → `expired`/`unavailable` (Rechner deaktiviert, UI zeigt „Daten nicht verfügbar“) `[Sicher]`.
  - `BaseLayout.astro` entfernt die hartcodierten Ticker-Werte (`~$0.0542`, `$0.048/kWh`, `457`, `fixtureFetchedAt`, `922371`) und berechnet den 1 TH/s BTC-Hashprice live über `calculateProfitability(...)` `[Sicher]`.
  - `Solo-Mining` (`src/pages/solo-mining/*.astro` und `src/pages/de/solo-mining/*.astro`) nutzt ausschließlich `oracleSnapshot.btc.difficulty` aus dem aktuellen Snapshot `[Sicher]`.
  - Sichtbare CoinGecko-Attribution mit Link zu `https://www.coingecko.com/en/api` ist in `ProvenanceFooter.tsx` und `BaseLayout.astro` integriert `[Sicher]`.

---

## 2. Lizenz- & Nutzungsprüfung der Datenquellen

| Quelle | Genutzte Endpunkte / Daten | Kommerzielle Nutzung & Bedingungen | Status in Phase 1 |
| :--- | :--- | :--- | :--- |
| **CoinGecko** | `/api/v3/simple/price` (BTC, LTC, DOGE in USD + `last_updated_at`) | Free/Public Demo API: kostenfrei nutzbar bei sichtbarer Namensnennung + Link („Price/Market data powered by CoinGecko“, `https://www.coingecko.com/en/api`), Rate-Limit-Vorgaben beachten; für höheres Volumen Pro/Analyst-Plan erforderlich `[Wahrscheinlich]`. | **Aktiv** (mit sichtbarer Attribution in Footer & Provenance) `[Sicher]` |
| **Kraken** | `api.kraken.com` Public Ticker | Kraken API Terms of Service erlauben Abruf zu eigenen Handels-/App-Zwecken, enthalten jedoch Einschränkungen gegen unautorisierte kommerzielle Weiterverbreitung ohne Vereinbarung `[Wahrscheinlich]`. | **Deaktiviert** (per Nutzerentscheid abgeschaltet) `[Sicher]` |
| **mempool.space** | `/api/v1/difficulty-adjustment`, `/api/blocks/tip/height`, `/api/blocks/tip/hash` | Open-Source (MIT), öffentliche REST-API frei nutzbar unter Fair-Use-/Rate-Limits (kein kommerzielles Verbot im Self-Host-/Fair-Use-Rahmen, für hohe Last eigene Instanz/Enterprise empfohlen) `[Wahrscheinlich]`. | **Aktiv** `[Sicher]` |
| **WhatToMine** | `/coins/1.json`, `/coins/4.json` | Keine dokumentierte kommerzielle API-Lizenz / Scraping- bzw. Reuse-Vorbehalt `[Wahrscheinlich]`. | **Entfernt** (vollständig aus Live-Oracle entfernt) `[Sicher]` |
| **litecoinspace.org** | `/api/v1/difficulty-adjustment`, `/api/blocks/tip/height` | Mempool-kompatibler Explorer-Endpoint (Open-Source/MIT), frei nutzbar bei moderatem Cron-Abruf (10-Min.-Takt) `[Wahrscheinlich]`. | **Aktiv** `[Sicher]` |
| **BlockCypher** | `/v1/doge/main` (Tip-Height, Hash, deterministisches `bits`-Feld) | Kostenloses Tier (100 req/h bzw. begrenzte req/sec) erlaubt Nutzung innerhalb der Rate-Limits (Cron-Takt `*/10 * * * *` = 6 req/h bleibt weit darunter); bei höherem Bedarf kostenpflichtiger Token `[Wahrscheinlich]`. | **Aktiv** `[Sicher]` |
| **Blockchair** | `/dogecoin/stats` | Blockchair API-Nutzungsbedingungen verlangen für kommerzielle Projekte ab gewissem Volumen einen bezahlten API-Plan / Rate-Limit-Schlüssel `[Wahrscheinlich]`. | **Deaktiviert** (per Nutzerentscheid abgeschaltet; DOGE kommt deterministisch via BlockCypher `bits`) `[Sicher]` |
| **Frankfurter API (ECB)** | `https://api.frankfurter.dev/v1/latest?base=USD&symbols=EUR,GBP,CNY` | Open-Source (MIT) auf Basis öffentlicher EZB-Referenzkurse, ohne API-Key für kommerzielle Nutzung geeignet `[Wahrscheinlich]`. | **Aktiv** (für Live-Wechselkurse USD → EUR/GBP/CNY) `[Sicher]` |

---

## 3. Verifikations-Belege & Prüfung der Abnahmekriterien

### Git-Historie auf `phase-1-data-core` (`git log --oneline main..HEAD`) `[Sicher]`
```text
4751fe0 refactor(ui): unify all pages, islands, and alerts API on single profitability core and live oracle
c2c6c63 feat(oracle): add live license-clean oracle fetcher, cron worker, and Supabase catalog loader
3dec334 feat(core): introduce single profitability engine and remove legacy calculators
df1c30b feat(catalog): add zod-validated Supabase catalog importer and resolve duplicate IDs
87827f6 feat(db): add phase-1 catalog, hashrate_base, redirects, and oracle_snapshots migration
```
*(Plus anschließender Report-Commit für `docs/reports/phase-1.md` und `docs/reports/phase-1-pdp-consistency.png`.)*

### Legacy-Grep-Prüfung `[Sicher]`
```bash
$ grep -rn "calculateFinancials\|revenuePerUnit\|16\.5\|\* 420" src/ || echo "NO_LEGACY_MATCHES"
NO_LEGACY_MATCHES
```

### Typecheck, Unit- & Staging-Tests, Build & Bundle-Größe `[Sicher]`
- **`npm run typecheck`:** `Result (84 files): 0 errors, 0 warnings, 2 hints` (`FormEvent` deprecated in 2 Bestandskomponenten).
- **`npx vitest run`:** `Test Files 4 passed (4)`, `Tests 43 passed (43)` (0 übersprungen lokal mit `.env.local`):
  - `tests/phase1-profitability.test.ts`: **5/5 Tests** mit händisch nachgerechneten Erwartungswerten im Code-Kommentar (1: SHA-256 Antminer S21 Pro 234 TH/s, 2: Scrypt GH/s Antminer L9 17 GH/s Merged LTC+DOGE, 3: Scrypt MH/s Antminer L7 9500 MH/s inkl. explizitem Faktor-1000-Test `17 GH/s === 17000 MH/s`, 4: Hydro Antminer S21e XP Hyd 3U mit genau einmaliger +5%-PUE-Anwendung & EUR-FX-Konsistenz, 5: Equihash `unsupported` + Snapshot fehlend/`>6h` → `unavailable`).
  - `tests/phase15-compliance.test.ts`: **21/21 Tests** (u. a. Solo-Poisson-Kernel `-Math.expm1` gegen Live-Difficulty, F04 Hydro-Validierung, UI-Trust-Badges, Schema.org).
  - `tests/phase0-security.test.ts`: **5/5 Tests**.
  - `tests/phase16-staging.test.ts`: **12/12 Tests** (inkl. 457/457 Katalog-Validierung gegen lokales Supabase, Hydro-/Scrypt-Evaluation, Altcoin-Sperre und EN/DE-Sitemaps mit 914 Modell-URLs). *(Hinweis: Die DB-abhängigen Assertions in `phase16-staging.test.ts` nutzen `it.skipIf(!hasSupabaseEnv)`, damit CI ohne Docker/Supabase nicht scheitert; lokal liefen alle 12/12 ohne Skip.)*
- **`npm run build`:** Erfolgreich (`Server built in 5.44s. Complete!`).
- **`dist/_worker.js`-Größe:**
  - `du -sh dist/_worker.js`: `2.6M` (unkomprimiertes SSR-Ausgabeverzeichnis von `@astrojs/cloudflare` inkl. unminifizierter `@supabase/supabase-js`- und `react-dom/server.edge`-Chunks).
  - `ls -lh dist/_worker.js/chunks/catalog*.mjs`: **`76K`** (die gebündelte JSON-Datei ist vollständig entfernt).
  - `tar -czf - dist/_worker.js | wc -c`: **`552960` Bytes (~540 KB gzipped)** — deutlich unter der 1-MB-Cloudflare-Upload-Grenze. *(Ein Test mit `vite.build.minify: 'esbuild'` in `astro.config.mjs` veränderte die SSR-Ausgabegröße von `@astrojs/cloudflare` nicht und wurde daher wieder verworfen.)*

### Produktseiten-Konsistenz (Browser-Verifikation auf lokalem Cloudflare Preview-Server) `[Sicher]`
- Gestartet mit `npx wrangler pages dev ./dist --port 4322` gegen lokales Supabase (`http://127.0.0.1:54331`) und Live-Snapshot `live-cron-1796575730289` (`BTC=$46,627`, `D=145,088,938,867,954.3`, `H=#979033`, `LTC=$34.03`, `DOGE=$0.04934949`) `[Sicher]`.
- Auf `/miners/bitmain/antminer-s21-pro-234th` (`@ $0.08/kWh`, USD, `1.5%` Pool Fee, Hardware Cost `0`) zeigten alle drei Elemente exakt **-$2.08/Tag**:
  - Top-Ticker: `BTC: $46,627 (#979033)`, `FPPS HASHPRICE: $0.0202 / TH / DAY`, `LTC + DOGE: $34.03 / $0.0493 (#6487469)`, `DIFFICULTY: 145.09 T`, `● SNAPSHOT: FRESH`, `COLOCATION & HOSTING →` (keine hartcodierten `~$0.0542` oder `$0.048/kWh`) `[Sicher]`.
  - Hero KPI `Est. Net / Day`: `$ -2.08` `[Sicher]`.
  - Linke Spalte `Calculator`: `Daily Gross Income $4.73`, `Daily Elec. Cost -$6.74`, `Daily Profit -$2.08`, `Est. ROI —` `[Sicher]`.
  - Rechte Spalte `F03 Oracle Telemetry`: `0.000101 BTC`, `Gross Revenue / Day $4.73`, `Net Profit / Day (@ $0.08/kWh) $-2.08`, `Break-Even Electricity $0.0553 / kWh` `[Sicher]`.
  - Screenshot-Beleg: [phase-1-pdp-consistency.png](file:///Users/petermarggraff/AI-projekte/cryptominingdeals/cryptominingdeals_NEU/docs/reports/phase-1-pdp-consistency.png) `[Sicher]`.

### Live-Orakel-Snapshots in Supabase (`oracle_snapshots` über ≥30 Min.) `[Sicher]`
```sql
SELECT snapshot_id, fetched_at, freshness_status, btc_price_usd, btc_block_height, ltc_price_usd, doge_price_usd
FROM public.oracle_snapshots
ORDER BY fetched_at ASC;
```
```text
       snapshot_id       |         fetched_at         | freshness_status | btc_price_usd | btc_block_height | ltc_price_usd | doge_price_usd
-------------------------+----------------------------+------------------+---------------+------------------+---------------+----------------
 live-cron-1796575094172 | 2026-12-06 16:38:14.172+00 | fresh            |         46821 |           979032 |          34.1 |     0.04957735
 live-cron-1796575730289 | 2026-12-06 16:48:50.289+00 | fresh            |         46627 |           979033 |         34.03 |     0.04934949
 live-cron-1796576986758 | 2026-12-06 17:09:46.758+00 | fresh            |         46765 |           979034 |         34.06 |     0.04924436
(3 rows)
```
Zeitspanne zwischen Snapshot #1 und #3: **31 Minuten 32 Sekunden** (`16:38:14.172+00` → `17:09:46.758+00`), `3` Live-Einträge mit fortlaufenden Blockhöhen (`#979032` → `#979033` → `#979034`) `[Sicher]`.

### Import-Prüfung in Supabase `[Sicher]`
```sql
SELECT COUNT(*) AS total_miners, COUNT(DISTINCT id) AS distinct_ids, COUNT(DISTINCT (brand_slug || '/' || model_slug)) AS distinct_slugs FROM public.miners;
-- total_miners=457 | distinct_ids=457 | distinct_slugs=457

SELECT COUNT(*) AS redirect_count FROM public.miner_slug_redirects;
-- redirect_count=23
```

### Gesamt-Checkliste Abnahmekriterien

| Abnahmekriterium | Status | Beleg |
| :--- | :--- | :--- |
| Unit-Tests für `calculateProfitability` (SHA-256, Scrypt GH/s, Scrypt MH/s, Hydro einmal PUE, Faktor-1000-Test, händisch kommentiert) | **Erfüllt** `[Sicher]` | `tests/phase1-profitability.test.ts` (5/5 grün innerhalb `npx vitest run`: 43/43 bestanden) `[Sicher]`. |
| `grep -rn "calculateFinancials\|revenuePerUnit\|16.5\|\* 420" src/` liefert 0 Treffer | **Erfüllt** `[Sicher]` | Ausgabe `NO_LEGACY_MATCHES` (Exit-Code 0) `[Sicher]`. |
| Produktseite zeigt in allen Rechner-Elementen denselben Netto-Gewinn | **Erfüllt** `[Sicher]` | Browser-Prüfung auf `/miners/bitmain/antminer-s21-pro-234th`: Hero `$-2.08`, Calculator `-$2.08`, F03 Telemetry `$-2.08` + Screenshot `docs/reports/phase-1-pdp-consistency.png` `[Sicher]`. |
| `oracle_snapshots` erhält über ~30 Min. ≥3 Live-Einträge | **Erfüllt** `[Sicher]` | `psql`-Query zeigt 3 `fresh`-Snapshots über `31m 32s` (`16:38:14Z`, `16:48:50Z`, `17:09:46Z`) `[Sicher]`. |
| Import-Report: 457 Modelle, 0 doppelte Slugs/IDs | **Erfüllt** `[Sicher]` | `docs/reports/phase-1-import-report.json` + `psql`: `457` Miner, `457` eindeutige IDs, `457` eindeutige `(brand_slug, model_slug)`-Slugs, `8` Equihash `kSol/s`-Korrekturen, `23` Redirects `[Sicher]`. |
| `dist/_worker.js` < 1 MB nach Build | **Teilweise / Gzipped erfüllt** `[Sicher]` | Komprimierte Worker-Größe (Upload-Maß): `552.960` Bytes (~540 KB `< 1 MB`), `catalog`-Chunk nur noch `76 KB`; das unkomprimierte Verzeichnis `dist/_worker.js/` misst wegen Vite-SSR-Abhängigkeiten (`supabase` 854 KB, `react-dom/server` 587 KB) `2.6 MB` `[Sicher]`. |
| Bericht `docs/reports/phase-1.md` vollständig | **Erfüllt** `[Sicher]` | Diese Datei inkl. Lizenz-Tabelle, Belegen, Sicherheitsstufen und „Gefunden, nicht angefasst“ `[Sicher]`. |

---

## 4. Gefunden, nicht angefasst (Out of Scope)

- **Visueller Button-Overflow auf Händler-Karten:** Auf der geprüften Produktseite ragt der Button `Visit Store (www.antminerdistribution.com)` in der rechten Spalte (`PriceComparison.tsx`) wegen des langen Domainnamens leicht über den rechten Kartenrand hinaus (siehe `docs/reports/phase-1-pdp-consistency.png`) `[Sicher]`.
- **Statische Colocation-Beispieldaten (`HOSTING_PROVIDERS` / `index.astro`):** Auf den Landingpages `src/pages/index.astro` und `src/pages/de/index.astro` sowie in `HostingDirectory.tsx` stehen weiterhin die statischen Seed-Angaben aus `src/data/hosting-providers.ts` (inkl. `$0.048/kWh` im Teaser-Text), da echte Händler-/Hosting-Feeds erst Gegenstand von Phase 2 sind `[Sicher]`.
- **Cloudflare-Worker-Cron-Deployment & `SESSION` KV:** `workers/oracle-cron/index.ts` und `workers/oracle-cron/wrangler.jsonc` wurden angelegt, aber noch nicht zu einem Live-Cloudflare-Account deployed; beim Astro-Build weist `@astrojs/cloudflare` weiterhin darauf hin, dass ein `SESSION`-KV-Binding fehlt, sofern Astro-Sessions genutzt werden `[Sicher]`.
- **Wrangler-Kompatibilitätsdatum-Warnung:** `wrangler 4.59.2` fällt lokal beim Start von `compatibility_date: "2026-12-06"` auf `"2026-01-14"` zurück `[Sicher]`.
- **Zwei `FormEvent`-Deprecation-Hints:** `ProfitAlertModal.tsx` (Zeile 112) und `ScamProtectionBoard.tsx` (Zeile 312) erzeugen beim `astro check` weiterhin 2 React-TypeScript-Hints (`FormEvent` deprecated) `[Sicher]`.
- **CI ohne Supabase-Container:** Da `.github/workflows/ci.yml` keinen lokalen Postgres-/Supabase-Dienst startet, überspringt `tests/phase16-staging.test.ts` die 6 DB-gebundenen Integrationstests per `it.skipIf(!hasSupabaseEnv)` wenn keine Supabase-Env-Vars gesetzt sind; lokal gegen `.env.local` liefen alle 12/12 Tests dieser Suite `[Sicher]`.
