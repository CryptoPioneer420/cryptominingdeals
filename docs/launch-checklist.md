# Go-Live Checkliste — cryptominingdeals.com

**Stand:** 2026-12-06 (`phase-4-launch`)  
**Aktueller Standardwert `PRODUCTION_RELEASE`:** `false` (Deploy auf Produktion gesperrt bis alle offenen `[ ]`-Blocker gelöst sind und ausdrückliches OK im Chat vorliegt).

---

## 1. Technik, Sicherheit & Compliance

- [x] **`PRODUCTION_RELEASE` über Env steuerbar (ohne `&& false` Lock)**  
  Beleg: [`src/config/gates.ts`](../src/config/gates.ts) (`isProductionRelease(runtimeEnv)`), verifiziert durch Unit-Test [`tests/phase4-launch.test.ts`](../tests/phase4-launch.test.ts) und `wrangler pages dev` mit `false` und `true`.
- [x] **`robots.txt` umschaltbar (`false` → `Disallow: /`, `true` → `Allow: /` + Private Disallows + Sitemap)**  
  Beleg: Live-`curl` gegen `http://127.0.0.1:4323/robots.txt` (`false`: `Disallow: /`) und `http://127.0.0.1:4324/robots.txt` (`true`: `Allow: /`, `Disallow: /admin/`, `/go/`, `/api/`, `Sitemap: https://cryptominingdeals.com/sitemap-index.xml`).
- [x] **`noindex` / `X-Robots-Tag` Verhalten korrekt**  
  Beleg: Bei `PRODUCTION_RELEASE=true` entfallen `X-Robots-Tag` und `<meta name="robots" content="noindex, nofollow">` auf `/`; `/admin/offers` und geschützte Routen (`/admin`, `/go/`, `/api/`) behalten `X-Robots-Tag: noindex, nofollow`.
- [x] **Sitemaps gefiltert (nur Modelle mit Datenblatt + Rechner-Ergebnis)**  
  Beleg: [`src/utils/sitemaps.ts`](../src/utils/sitemaps.ts) (`generateSitemapModelsXml`): `curl /sitemap-models.xml` liefert `468` `<url>`-Einträge (234 SHA-256/Scrypt-Modelle in EN + DE statt 457 ungefiltert). Modelle ohne Angebote bleiben indexierbar ohne `Product`-Schema.
- [x] **Security-Header live auf allen SSR-Antworten**  
  Beleg: `curl -sI` liefert `Content-Security-Policy`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `X-Frame-Options: DENY`, `Strict-Transport-Security: max-age=31536000; includeSubDomains; preload`.
- [x] **HTTP `404` Seite live**  
  Beleg: `curl -o /dev/null -s -w "%{http_code}" http://127.0.0.1:4323/non-existent-route` → `HTTP 404`.
- [x] **RLS aktiv auf allen `public`-Tabellen (0 Security-Warnungen)**  
  Beleg: `psql` auf `pg_tables WHERE schemaname = 'public'` → `29` Tabellen, `tables_without_rls = 0`; `npx supabase db lint --local` → `No schema errors found`.
- [x] **Oracle-Snapshot frisch (< 6 h)**  
  Beleg: `SELECT fetched_at, ROUND(EXTRACT(EPOCH FROM (now() - fetched_at))/3600.0, 2) AS age_hours FROM public.oracle_snapshots ORDER BY fetched_at DESC LIMIT 6;` → aktuellster Snapshot `1.75 h` alt.
- [x] **Core Web Vitals & Mobile Lighthouse Ziele erfüllt (Perf ≥ 80, SEO ≥ 95, Best Practices ≥ 90)**  
  Beleg ([`docs/reports/lighthouse/`](./reports/lighthouse/)):
  - Startseite (`/`): **Performance 90 · SEO 100 · Best Practices 92** (LCP `1.6 s`, CLS `0`, TBT `340 ms`)
  - Produktseite (`/miners/bitmain/bitmain-antminer-l9-17gh`): **Performance 88 · SEO 100 · Best Practices 92** (LCP `3.3 s`, CLS `0`, TBT `240 ms`)
- [x] **Typecheck, Unit-Tests & Build fehlerfrei**  
  Beleg: `npm run typecheck` (`0` Fehler über `116` Dateien), `npx vitest run` (`7` Dateien, `55/55` Tests grün), `npm run build` erfolgreich.

---

## 2. Offene Blocker vor Produktiv-Freigabe (`PRODUCTION_RELEASE=true`)

- [ ] **Rechtsseiten ohne Platzhalter (`{{TODO_LEGAL}}` entfernen)**  
  Status: **BLOCKIERT** — `grep -rn "{{TODO_LEGAL}}" src/` findet aktuell **10 Dateien** ([`imprint.astro`](../src/pages/imprint.astro), [`de/impressum.astro`](../src/pages/de/impressum.astro), [`privacy.astro`](../src/pages/privacy.astro), [`de/datenschutz.astro`](../src/pages/de/datenschutz.astro), [`affiliate-disclosure.astro`](../src/pages/affiliate-disclosure.astro), [`de/affiliate-offenlegung.astro`](../src/pages/de/affiliate-offenlegung.astro), [`methodology.astro`](../src/pages/methodology.astro), [`de/methodik.astro`](../src/pages/de/methodik.astro), [`bot.astro`](../src/pages/bot.astro), [`de/bot.astro`](../src/pages/de/bot.astro)). `scripts/check-legal-placeholders.ts` blockiert Produktiv-Builds mit `PRODUCTION_RELEASE=true`.
- [ ] **Scraper-Runs der letzten 24 h mit Fehlerrate ≤ 20 %**  
  Status: **OFFEN (`37,5 %`)** — In den letzten 24h gab es `16` Läufe mit `6` HTTP-`429`-Fehlern (`37,5 %`). Die betroffenen 6 Shopify-Händler wurden auf `blocked` gesetzt; ein frischer Lauf auf die aktiven 10 Händler bzw. Entzerrung ist nötig, um den 24h-Schnitt unter 20 % zu bringen.
- [ ] **Remote-Staging-Verifikation & ausdrückliches Deploy-OK durch Inhaber**  
  Status: **OFFEN** — Alle Tests in Phase 4 wurden lokal gegen `wrangler pages dev` und die lokale Supabase-Instanz durchgeführt. Kein Remote-Deploy ohne ausdrückliches OK im Chat.
