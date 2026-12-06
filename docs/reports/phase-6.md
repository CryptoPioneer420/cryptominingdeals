# Abschlussbericht Phase 6: Zcash (Equihash) Hub (`phase-6-zcash`)

**Datum:** 2026-12-06  
**Branch:** `phase-6-zcash` (abgezweigt von `main` / `fcac4d9`)  
**Commits (vor diesem Report):** `d98d56c` (Gates), `af2d63b` (Equihash-Formel, Migration, 2-Quellen-ZEC-Oracle), `6f90be4` (hydroContract, Katalog, Islands), `814f4f5` (Hub-Seiten, FAQ-Loader, `FAQPage` JSON-LD, Sitemap), `5b55531` (Phase-6-Tests & Referenztest).

---

## 1. Umgesetzte Änderungen im Scope

### a) Gates (`src/config/gates.ts`)
- **[Sicher]** `'ZEC'` und `'Equihash'` aus `BLOCKED_ALTCOIN_COINS` bzw. `BLOCKED_ALTCOIN_ALGORITHMS` entfernt.
- **[Sicher]** `COIN_PROFIT_LANE_REGISTRY.ZEC` (`coinSemanticsPass`, `qualifiedInputsAndFallbacksPass`, `freshnessPass`, `licensePass`) aktiviert und `isAlgorithmProfitLaneEnabled('Equihash')` geöffnet.
- **[Sicher]** `ALEO` (`zkSNARK`), `XMR` (`RandomX`) und `ALPH` (`Blake3`) bleiben weiterhin hart auf `false` / `unsupported`.

### b) Rechenkern (`src/core/profitability.ts`)
- **[Sicher]** Equihash-(200,9)-Formel implementiert (`EQUIHASH_DIFFICULTY_FACTOR = 8192` = $2^{13}$, dokumentiert in `src/core/profitability.ts`):
  $$\text{ZEC/Tag} = \frac{H_{\text{Sol/s}} \times 86.400 \times R_{\text{Miner}}}{\text{Difficulty} \times 8.192}$$
- **[Sicher]** Im Live-Netzwerk (Blockhöhe `~3.649.264`) leitet `getZecMinerBlockSubsidy` automatisch den effektiven 80-%-Miner-Anteil nach Funding-Abzug ab (`1,25 ZEC` bei 75 s Ziel-Blockzeit bzw. `0,41666667 ZEC` bei beobachteter ~25-s-Blockzeit, wodurch die tägliche Miner-Emission bei ca. `1.440 ZEC/Tag` identisch bleibt).
- **[Sicher]** Unabhängiger Referenztest (Antminer Z15 Pro: `840 kSol/s`, `2.780 W`) gegen **WhatToMine Coin #166** (`difficulty = 120.537.126,168`, `nethash = 41.143.339.065 Sol/s`, `block_time = 24,0 s`, `block_reward = 0,41666668 ZEC`, `ZEC = $842,76`) bestätigt **`< 0,01 %` Abweichung** (`<= 3 %` erfüllt) sowie exakte Äquivalenz zur klassischen 75 s / `1,25 ZEC`-Formel.

### c) ZEC-Oracle (Migration + 2-Quellen Cross-Check)
- **[Sicher]** Migration [`supabase/migrations/20261206210500_phase6_zcash_oracle.sql`](../../supabase/migrations/20261206210500_phase6_zcash_oracle.sql) ergänzt `oracle_snapshots` um `zec_price_usd`, `zec_difficulty`, `zec_block_reward`, `zec_block_height`, `zec_nethash`.
- **[Sicher]** `src/services/oracles/liveFetcher.ts` fragt für ZEC je **2 Quellen** parallel ab und prüft auf Plausibilität:
  - **ZEC-USD-Preis (Toleranz ≤ 5 %):** **CoinGecko** (`/api/v3/simple/price?ids=zcash`, Demo/Commercial Attribution beachten) + **Kraken Public Ticker** (`https://api.kraken.com/0/public/Ticker?pair=ZECUSD`, öffentliche Marktdaten ohne Key).
  - **ZEC-Netzwerkdaten (Toleranz ≤ 10 %):** **Blockchair** (`https://api.blockchair.com/zcash/stats`) + **2Miners** (`https://zec.2miners.com/api/stats`).
- **[Wahrscheinlich]** Für den laufenden Produktivbetrieb der kostenlosen Blockchair-/CoinGecko-Endpoints im Cron-Worker müssen die jeweiligen Commercial-/Rate-Limit-Bedingungen vor Produktionsfreigabe (`LICENSE_GATE`) vertraglich abgesichert werden.
- **[Sicher]** Live-Run `npx tsx scripts/run-oracle-snapshot.ts` persistierte Snapshot `live-cron-1796583746990`:
  - `zec_price_usd`: **`846.275` USD** (`"CoinGecko + Kraken public Ticker (cross-checked)"`)
  - `zec_difficulty`: **`121224023.9798`** (`"Blockchair /zcash/stats + 2Miners /api/stats (cross-checked)"`)
  - `zec_block_reward`: **`0.41666667` ZEC**, `zec_block_height`: **`3649264`**, `zec_nethash`: **`45.66 GSol/s`**.

### d) Katalog-Prüfung (8 Equihash-Modelle + fehlende aktuelle Modelle)
- **[Sicher]** Alle **8** bestehenden Equihash-Modelle in `public.miners` sind in `kSol/s` mit berechneter `hashrate_base` (`Sol/s`) und eindeutigen Slugs erfasst und besitzen aktuell insgesamt **9 aktive Händlerangebote** in `vendor_offers`:

| ID / Slug | Modell | Hashrate | `hashrate_base` (Sol/s) | Leistung | Brand / Model Slug | Live-Angebote (`vendor_offers`) |
|---|---|---|---|---|---|---|
| `bitmain-antminer-z15-pro` | Bitmain Antminer Z15 Pro | `840 kSol/s` | `840000` | `2780 W` | `bitmain` / `antminer-z15-pro` | `7.050 USD` (`miners1688-com`) |
| `bitmain-antminer-z15` | Bitmain Antminer Z15 | `420 kSol/s` | `420000` | `1510 W` | `bitmain` / `antminer-z15` | `5.500–9.500 USD` (`bitarkminer`, `millionminer`) |
| `bitmain-antminer-z11` | Bitmain Antminer Z11 | `135 kSol/s` | `135000` | `1418 W` | `bitmain` / `antminer-z11` | `1.254 USD` (`bitarkminer`) |
| `bitmain-antminer-z9` | Bitmain Antminer Z9 | `42 kSol/s` | `42000` | `970 W` | `bitmain` / `antminer-z9` | `199 USD` (`bitarkminer`) |
| `bitmain-antminer-z9-mini` | Bitmain Antminer Z9 Mini | `10 kSol/s` | `10000` | `300 W` | `bitmain` / `antminer-z9-mini` | `80 USD` (`bitarkminer`) |
| `innosilicon-a9-plus-plus-zmaster` | Innosilicon A9++ ZMaster | `140 kSol/s` | `140000` | `1550 W` | `innosilicon` / `a9-plus-plus-zmaster` | `1.299 USD` (`bitarkminer`) |
| `innosilicon-a9-plus-zmaster` | Innosilicon A9+ ZMaster | `120 kSol/s` | `120000` | `1550 W` | `innosilicon` / `a9-plus-zmaster` | `899 USD` (`bitarkminer`) |
| `innosilicon-a9-zmaster` | Innosilicon A9 ZMaster | `50 kSol/s` | `50000` | `620 W` | `innosilicon` / `a9-zmaster` | `799 USD` (`bitarkminer`) |

- **Fehlende aktuelle Equihash-Modelle (aufgelistet, wie vorgegeben NICHT angelegt):**
  1. **Bitmain Antminer Z15k** (`~525–565 kSol/s`, `~2.500–2.672 W` — per `search_web` auf `whattomine.com` beobachtet `[Wahrscheinlich]`).
  2. **Bitmain Antminer Z15e** (ältere/Variante aus der Z15-Reihe, im `search_web`-Überblick genannt `[Wahrscheinlich]`).
  3. **Bitmain Antminer Z15 Pro Batch-Variante `2.560 W`** (abweichende Leistungsangabe bei Händlern wie `bt-miners.com` neben dem 2.780-W-Katalogwert `[Sicher]`).
  *(Hinweis: Bitte freigeben, falls diese Modelle per Migration in `miners` ergänzt werden sollen.)*

### e) Hub-Seiten, FAQ-CSV, Islands, Validator & Sitemaps
- **[Sicher]** [`src/pages/zcash-mining/index.astro`](../../src/pages/zcash-mining/index.astro) und [`src/pages/de/zcash-mining/index.astro`](../../src/pages/de/zcash-mining/index.astro):
  - Pre-selected Equihash-Calculator (`Bitmain Antminer Z15 Pro`), Live-ZEC-KPI-Strip, 8-Modelle-Katalogtabelle mit Live-Profit (`0.03045 ZEC/Tag`), Live-Händlerangebote aus `vendor_offers` mit `/go/<offer_id>`, FAQ + `[BreadcrumbList, FAQPage]`-JSON-LD.
  - Da `docs/seo/zcash-questions.csv` im Repo noch nicht vorliegt, nutzt [`src/lib/zcashFaq.ts`](../../src/lib/zcashFaq.ts) sauber einen 5-Punkte-Fallback und liest die CSV automatisch über `import.meta.glob`, sobald du `docs/seo/zcash-questions.csv` bereitstellst.
- **[Sicher]** [`src/lib/validators/hydroContract.ts`](../../src/lib/validators/hydroContract.ts), [`src/lib/catalog.ts`](../../src/lib/catalog.ts), [`src/components/islands/MinerList.tsx`](../../src/components/islands/MinerList.tsx) (`ZEC` im Coin-Filter), [`src/components/islands/Calculator.tsx`](../../src/components/islands/Calculator.tsx) (`kSol/s`-Label), [`src/components/islands/InvestmentOptimizer.tsx`](../../src/components/islands/InvestmentOptimizer.tsx) (`ZEC`-Fokus-Option) und [`src/utils/sitemaps.ts`](../../src/utils/sitemaps.ts) (`/zcash-mining` & `/de/zcash-mining` in `sitemap-hubs.xml`) vollständig integriert.

---

## 2. Abnahmekriterien & Belege

| Kriterium | Status | Beleg |
|---|---|---|
| Unit-Test Z15 Pro (`<= 3 %` zum Referenzrechner bei identischen Eingaben) | **Erfüllt** `[Sicher]` | [`tests/phase6-zcash.test.ts`](../../tests/phase6-zcash.test.ts): Abweichung `< 0,01 %` gegen WhatToMine #166 Snapshot (und `0 %` gegen 75 s / 1,25 ZEC). |
| `/zcash-mining` & `/de/zcash-mining` HTTP `200`, valides `FAQPage`- und `BreadcrumbList`-JSON-LD | **Erfüllt** `[Sicher]` | Live-Check unter `wrangler pages dev` (Port 4325): beide Routen `HTTP 200`, beide `<script type="application/ld+json">` enthalten `BreadcrumbList` + `FAQPage`. |
| Equihash-Miner mit Profit im Coin-Filter, gesperrte Algorithmen weiterhin `unsupported` | **Erfüllt** `[Sicher]` | `ZEC` im `MinerList`-Coin-Filter + `InvestmentOptimizer`; `phase6-zcash.test.ts` + `phase15-compliance.test.ts` (`56/56` Tests bestanden). |
| `oracle_snapshots` enthält ZEC-Werte aus 2 Quellen | **Erfüllt** `[Sicher]` | `psql` auf `oracle_snapshots`: `zec_price_usd = 846.275` (`CoinGecko + Kraken`), `zec_difficulty = 121224023.9798` (`Blockchair + 2Miners`), `zec_block_reward = 0.41666667`, `zec_nethash = 45.66 GSol/s`. |
| Typecheck, Vitest & Build nach letztem Edit | **Erfüllt** `[Sicher]` | `npm run typecheck` (`0` Fehler, 118 Dateien), `npx vitest run` (`7` Dateien, `56/56` Tests bestanden), `npm run build` abgeschlossen. |

---

## 3. Gefunden, nicht angefasst

1. **[Sicher] Fehlende `docs/seo/zcash-questions.csv`:** Sobald geliefert, automatisch ohne Codeänderung über `import.meta.glob` in `src/lib/zcashFaq.ts` aktiv.
2. **[Sicher] Zweiter Z15 Pro / Z15k Bedarf:** `Bitmain Antminer Z15k` und `Z15e` wurden wie gewünscht nur aufgelistet und nicht eigenmächtig in `public.miners` angelegt.
3. **[Sicher] `Phase 4` & `Phase 5` Branches parallel offen:** `phase-6-zcash` wurde sauber von `main` (`fcac4d9`) abgezweigt und modifiziert keine Phase-4- oder Phase-5-Dateien (z. B. `utils/cloudinary.ts` wurde bewusst nicht dupliziert).
