# Abschlussbericht Phase 4: Launch-Vorbereitung (`phase-4-launch`)

**Datum:** 2026-12-06  
**Branch:** `phase-4-launch` (abgezweigt von `main` nach Merge von `phase-3-vendor-prices`)  
**Commits (vor diesem Report):** `5f52c4d` (Production-Gate, `robots.txt`, `X-Robots-Tag`, gefilterte Sitemaps), `67a2327` (Core Web Vitals Optimierungen), `6f22db6` (Phase-4-Unit-Tests).  

---

## 1. Executive Decision: Warum `PRODUCTION_RELEASE` noch auf `false` bleibt

- **[Sicher]** Gemäß Arbeitsregel 2 (*„PRODUCTION_RELEASE erst auf true setzen, wenn ALLE Kriterien unten mit Beleg erfüllt sind. Sonst stoppen und berichten.“*) und Arbeitsregel 3 (*„Kein Deploy auf Produktion ohne mein ausdrückliches OK im Chat.“*) bleibt der Standardwert von `PRODUCTION_RELEASE` in dieser Phase **`false`**, und es fand **kein** Produktions-Deploy statt.
- **[Sicher]** Alle technischen Gates, CWV-Optimierungen, Lighthouse-Ziele, RLS-Checks und Staging/Production-Umschalttests (`false` vs. `true`) sind umgesetzt und belegt. Die noch offenen Blocker liegen in [`docs/launch-checklist.md`](../launch-checklist.md):
  1. `{{TODO_LEGAL}}` existiert noch in **10 Rechts-/Methodik-Dateien** (der Build-Blocker `scripts/check-legal-placeholders.ts` blockiert `PRODUCTION_RELEASE=true` absichtlich, solange ein Platzhalter existiert).
  2. Die 24h-Scraper-Fehlerrate liegt aufgrund der 6 initialen Shopify-`429`-Antworten bei **`37,5 %` (> 20 %)**; diese Händler sind nun auf `blocked` gesetzt, ein nachfolgender sauberer Zyklus (bzw. Outbound-Klärung) steht noch aus.
  3. Das ausdrückliche Deploy-OK im Chat sowie die Remote-Staging-URL fehlen noch (Tests erfolgten gegen lokales `wrangler pages dev`).

---

## 2. Umgesetzte Änderungen im Scope

### a) Gates, `robots.txt` & `X-Robots-Tag`
- **[Sicher]** [`src/config/gates.ts`](../../src/config/gates.ts): Hartcodiertes `&& false` entfernt. `PRODUCTION_RELEASE` und neu `isProductionRelease(runtimeEnv)` lesen `PRODUCTION_RELEASE` dynamisch aus Cloudflare-Runtime-Env bzw. `process.env` (Default fail-closed `false`).
- **[Sicher]** [`src/pages/robots.txt.ts`](../../src/pages/robots.txt.ts) & [`src/utils/sitemaps.ts`](../../src/utils/sitemaps.ts): Bei `PRODUCTION_RELEASE=false` → `User-agent: *\nDisallow: /`. Bei `PRODUCTION_RELEASE=true` → `Allow: /`, explizite Disallows für `/admin/`, `/go/`, `/api/`, Query-Sortierungen/Preview sowie `Sitemap: https://cryptominingdeals.com/sitemap-index.xml`.
- **[Sicher]** [`src/middleware.ts`](../../src/middleware.ts) & [`src/layouts/BaseLayout.astro`](../../src/layouts/BaseLayout.astro): `X-Robots-Tag: noindex, nofollow` und `<meta name="robots" content="noindex, nofollow">` werden bei `PRODUCTION_RELEASE=true` für öffentliche Seiten entfernt, bleiben aber auf `/admin*`, `/go/*`, `/api/*` und in Admin-Preview-Sessions aktiv.

### b) Sitemaps (`sitemap-models.xml`)
- **[Sicher]** [`src/utils/sitemaps.ts`](../../src/utils/sitemaps.ts) (`generateSitemapModelsXml`): Filtert auf Modelle mit gültigem Datenblatt (`hashrate > 0`, `power > 0`, `algorithm`) **und** aktivem Rechner-Ergebnis (`isAlgorithmProfitLaneEnabled` + `evaluateMinerSnapshotProfitability(...) === 'ok'` gegen `oracle_snapshots`). Modelle ohne Händlerangebote bleiben indexierbar (ohne `Product`-JSON-LD).
- **[Sicher]** Live-Verifikation `curl -s http://127.0.0.1:4324/sitemap-models.xml | grep -c "<url>"` ergab **`468`** Einträge (`234` berechenbare Modelle × EN/DE, gegenüber zuvor `914`).

### c) Core Web Vitals Optimierungen
- **[Sicher]** **50-Zeilen-Pagination in [`src/components/islands/MinerList.tsx`](../../src/components/islands/MinerList.tsx):** Initial maximal `50` Zeilen (`PAGE_SIZE = 50`), automatischer Reset auf Seite 1 bei Filter-/Such-/Sortieränderung, Vor/Zurück-Buttons.
- **[Sicher]** **Verzögerte Island-Hydration:** Sämtliche `client:load`-Direktiven in `src/pages/` und `src/layouts/` entfernt (`grep -rn "client:load" src/` = 0 Treffer). Primäre Controls (`GlobalParamBar`, `MinerList`, `ProductTurntableShowcase`, `InvestmentOptimizer`, `HostingDirectory`) nutzen `client:idle`, sekundäre/Below-the-Fold-Komponenten (`Calculator`, `PriceComparison`, `ProvenanceFooter`) nutzen `client:visible`.
- **[Sicher]** **Bilder & Cloudinary ([`src/utils/cloudinary.ts`](../../src/utils/cloudinary.ts)):** `optimizeCloudinaryUrl(url, width)` erzwingt `w_96` für Tabellen-/Karten-Thumbnails (`MinerList`, `InvestmentOptimizer`, Brand-Hub, Solo-Mining-Index) und `w_800` für Detail-/LCP-Bilder (`ProductTurntableShowcase`, Solo-Device-Detail), jeweils mit expliziten `width`/`height`-Attributen, `decoding="async"` und `loading="lazy"` (LCP-Detailbild mit `loading="eager"` und `fetchpriority="high"`).
- **[Sicher]** **3D-Hover / `will-change` ([`src/styles/global.css`](../../src/styles/global.css)):** Globales `will-change: transform` aus `.animate-turntable-360` und `.hover-turntable-360` entfernt und ausschließlich auf `:hover`-Selektoren begrenzt; `ProductTurntableShowcase` startet standardmäßig mit `autoRotate = false`.

---

## 3. Verifikation & Messergebnisse

### Mobile Lighthouse-Audits (gegen `wrangler pages dev ./dist` mit `PRODUCTION_RELEASE=true`)

| Seite | Performance (Ziel ≥ 80) | SEO (Ziel ≥ 95) | Best Practices (Ziel ≥ 90) | LCP | CLS | TBT | Report-Dateien |
|---|---|---|---|---|---|---|---|
| Startseite (`/`) | **90** `[Sicher]` | **100** `[Sicher]` | **92** `[Sicher]` | `1.6 s` | `0` | `340 ms` | [`home-mobile.report.html`](./lighthouse/home-mobile.report.html) · [`json`](./lighthouse/home-mobile.report.json) |
| Produktseite (`/miners/bitmain/bitmain-antminer-l9-17gh`) | **88** `[Sicher]` | **100** `[Sicher]` | **92** `[Sicher]` | `3.3 s` | `0` | `240 ms` | [`pdp-mobile.report.html`](./lighthouse/pdp-mobile.report.html) · [`json`](./lighthouse/pdp-mobile.report.json) |

### Supabase RLS & Advisor / Lint
- **[Sicher]** `SELECT COUNT(*) FROM pg_tables WHERE schemaname = 'public' AND rowsecurity = false;` → **`0`** (`29/29` Tabellen im `public`-Schema haben aktives RLS).
- **[Sicher]** `npx supabase db lint --local` → **`No schema errors found`**.
- **[Wahrscheinlich]** Im gehosteten Supabase Dashboard-Advisor dürfte bei identischen Migrationen ebenfalls keine „RLS disabled“-Warnung entstehen (gegen lokales Postgres direkt geprüft, remote Advisor konnte ohne Live-Projekt-Zugang nicht abgefragt werden).

### `robots.txt`, Header & `404` (`PRODUCTION_RELEASE` = `false` vs. `true`)
- **[Sicher]** `curl http://127.0.0.1:4323/robots.txt` (`PRODUCTION_RELEASE=false`):
  ```text
  User-agent: *
  Disallow: /
  ```
- **[Sicher]** `curl http://127.0.0.1:4324/robots.txt` (`PRODUCTION_RELEASE=true`):
  ```text
  User-agent: *
  Allow: /
  Disallow: /admin/
  Disallow: /go/
  Disallow: /api/
  Disallow: /*?sort=
  Disallow: /*?admin_preview=

  Sitemap: https://cryptominingdeals.com/sitemap-index.xml
  ```
- **[Sicher]** `curl -sI http://127.0.0.1:4324/` (`PRODUCTION_RELEASE=true`): liefert `Strict-Transport-Security`, `Content-Security-Policy`, `Referrer-Policy`, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY` und **kein** `X-Robots-Tag`; gleichzeitig liefert `/admin/offers` weiterhin `HTTP 403` + `X-Robots-Tag: noindex, nofollow`.
- **[Sicher]** `curl /non-existent-route` liefert `HTTP 404`.

### Tests & Build
- **[Sicher]** `npm run typecheck`: `0 errors` über `116` Dateien.
- **[Sicher]** `npx vitest run`: **`7` Testdateien, `55/55` Tests bestanden** (inkl. [`tests/phase4-launch.test.ts`](../../tests/phase4-launch.test.ts)).
- **[Sicher]** `npm run build`: Staging-Build erfolgreich (`[check-legal-placeholders] Staging build allowed with 10 file(s) containing {{TODO_LEGAL}}`).

---

## 4. Abnahmekriterien im Überblick

| Abnahmekriterium | Status | Beleg |
|---|---|---|
| Lighthouse mobil (Startseite + 1 PDP): Perf ≥ 80, SEO ≥ 95, Best Practices ≥ 90 | **Erfüllt** `[Sicher]` | Home: `90 / 100 / 92`; PDP: `88 / 100 / 92` ([`docs/reports/lighthouse/`](./lighthouse/)). |
| Supabase-Advisor: `0` Security-Warnungen „RLS disabled“ | **Erfüllt (lokal)** `[Sicher]` | `pg_tables` (`public`): `29` Tabellen, `0` ohne RLS; `supabase db lint --local`: `No schema errors found`. |
| `curl .../robots.txt` zeigt Allow + Sitemap bei `true`, Disallow bei `false` | **Erfüllt (lokal `wrangler pages dev`)** `[Sicher]` | Beide Varianten per `curl` auf Port `4323` (`false`) & `4324` (`true`) belegt. |
| Alle Punkte der `launch-checklist.md` abgehakt mit Beleg | **Teilweise offen (Blocker dokumentiert)** `[Sicher]` | Technisch alles grün; `{{TODO_LEGAL}}` (10 Dateien), 24h-Scrape-Fehlerrate (`37,5 %`) und Deploy-OK sind in [`docs/launch-checklist.md`](../launch-checklist.md) als Blocker markiert. |
| Deploy auf Produktion erst nach ausdrücklichem OK | **Eingehalten** `[Sicher]` | Kein Produktions-Deploy durchgeführt; `PRODUCTION_RELEASE` Default bleibt `false`. |

---

## 5. Gefunden, nicht angefasst

1. **[Sicher]** **Rechtsseiten-Platzhalter (`{{TODO_LEGAL}}`):** 10 Dateien unter `src/pages/` warten auf die finalen Betreiberdaten (`E1`), bevor `PRODUCTION_RELEASE=true` im Produktiv-Build freigeschaltet werden kann.
2. **[Sicher]** **24h-Scraper-Fehlerrate (`37,5 %`):** Stammt ausschließlich aus dem Initial-Lauf (6 Shopify HTTP `429`), nachdem diese 6 Händler bereits auf `blocked` gesetzt wurden.
3. **[Sicher]** **Lokal vs. Remote Staging:** Alle Live-Checks (`robots.txt`, Security-Header, `404`, Lighthouse) liefen gegen `wrangler pages dev` (`localhost`), da keine Remote-Staging-URL/Deploy-Credentials vorgegeben waren.
