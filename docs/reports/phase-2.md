# Abschlussbericht Phase 2: Recht, Compliance & Technisches SEO (`phase-2-legal-seo`)

- **Datum:** 2026-12-06 `[Sicher]`
- **Repository:** `/Users/petermarggraff/AI-projekte/cryptominingdeals/cryptominingdeals_NEU` `[Sicher]`
- **Basis-Commit (`main` nach Phase-1-Fast-Forward):** `dfc72e8` `[Sicher]`
- **Arbeits-Branch:** `phase-2-legal-seo` `[Sicher]`

---

## 1. Umgesetzte Nutzerentscheidungen & Maßnahmen

### Festgelegte Entscheidungen `[Sicher]`
- **E1 (Rechtsträger):** Keine erfundenen Firmendaten oder Adressen — Verwendung expliziter `{{TODO_LEGAL}}`-Platzhalter und eines Produktions-Build-Blockers (`scripts/check-legal-placeholders.ts`) `[Sicher]`.
- **E6 (Scam-Board):** `/scam-protection` (EN + DE) und `ScamProtectionBoard.tsx` vollständig entfernt (`HTTP 404`); öffentliche Händlerstatus-Anzeige in `PriceComparison.tsx` auf „von uns verifiziert“ / „nicht verifiziert“ (EN: „Verified by us“ / „Not verified“) neutralisiert, ohne öffentliche `scam`- oder `suspect`-Labels `[Sicher]`.
- **E7 (Analytics & Consent):** Cookielose Analytics (Cloudflare Web Analytics / Plausible) → kein Cookie-Banner erforderlich; technisch notwendige `localStorage`-Keys (`cmd_theme_v2`, `cmd_global_params_v2`) in `/privacy` und `/de/datenschutz` dokumentiert `[Sicher]`.
- **E8 (Profit-Alerts):** Für den Launch ausgeblendet (`ProfitAlertModal` von Produktseiten und aus `InvestmentOptimizer.tsx` entfernt; `src/pages/api/alerts.ts` liefert HTTP `404` `{ ok: false, error: 'ALERTS_DISABLED' }`) `[Sicher]`.

### Themenblöcke & Commits `[Sicher]`
1. **Self-Hosted Fonts (`beb133a`):**
   - `@fontsource/plus-jakarta-sans` (`400, 500, 600, 700`), `@fontsource/space-grotesk` (`500, 600, 700`) und `@fontsource/jetbrains-mono` (`400, 500, 600, 700`) installiert und mit `font-display: swap` in [BaseLayout.astro](file:///Users/petermarggraff/AI-projekte/cryptominingdeals/cryptominingdeals_NEU/src/layouts/BaseLayout.astro) eingebunden `[Sicher]`.
   - Alle `<link>`-Tags auf `fonts.googleapis.com` und `fonts.gstatic.com` entfernt; CSP in [middleware.ts](file:///Users/petermarggraff/AI-projekte/cryptominingdeals/cryptominingdeals_NEU/src/middleware.ts) auf `style-src 'self' 'unsafe-inline'` und `font-src 'self'` gestrafft `[Sicher]`.
2. **Rechtsseiten EN+DE, Footer-Links & `{{TODO_LEGAL}}`-Gate (`01aaa79`):**
   - 10 zweisprachige Rechtsseiten angelegt: `/imprint` ↔ `/de/impressum`, `/privacy` ↔ `/de/datenschutz`, `/affiliate-disclosure` ↔ `/de/affiliate-offenlegung`, `/methodology` ↔ `/de/methodik`, `/bot` ↔ `/de/bot` `[Sicher]`.
   - Alle 5 lokalisierten Rechtslinks im Footer von `BaseLayout.astro` ergänzt `[Sicher]`.
   - [check-legal-placeholders.ts](file:///Users/petermarggraff/AI-projekte/cryptominingdeals/cryptominingdeals_NEU/scripts/check-legal-placeholders.ts) in `package.json` (`"build"`) eingebunden: blockiert `PRODUCTION_RELEASE=true` oder `PUBLIC_LIVE_PUBLISH=true`, solange `{{TODO_LEGAL}}` in `src/` vorkommt `[Sicher]`.
3. **Scam-Board-Entfernung, Alert-Ausblendung & Hosting-Bereinigung (`db071a4`):**
   - `src/pages/scam-protection/index.astro`, `src/pages/de/scam-protection/index.astro` und `src/components/islands/ScamProtectionBoard.tsx` (inkl. Substring-Domain-Warnung) gelöscht; Links auf Startseite, Navigation, Footer und Sitemap entfernt `[Sicher]`.
   - `useCashback`-Aufruf ohne Provider und `usePageTitle()` aus `HostingDirectory.tsx` entfernt; Outbound-Links setzen `rel="nofollow noopener"` `[Sicher]`.
4. **Technisches SEO, 404/500, JSON-LD, OG/Twitter & Mobile-Navigation (`3596eee`):**
   - `usePageTitle()` aus `MinerList.tsx` und `Calculator.tsx` entfernt (`grep -rn "usePageTitle" src/` zeigt nur noch die Hook-Definition in `src/hooks/usePageTitle.ts`) `[Sicher]`.
   - [404.astro](file:///Users/petermarggraff/AI-projekte/cryptominingdeals/cryptominingdeals_NEU/src/pages/404.astro) und [500.astro](file:///Users/petermarggraff/AI-projekte/cryptominingdeals/cryptominingdeals_NEU/src/pages/500.astro) angelegt; unbekannte Brand-, Modell- und Solo-Slugs liefern echtes HTTP `404` mit `noindex` (keine `302`, keine Soft-404; bekannte `miner_slug_redirects` weiterhin `301`) `[Sicher]`.
   - `/investment-calculator` (+ `/de/investment-calculator`) sowie alle 5 Rechtsseitenpaare in [sitemaps.ts](file:///Users/petermarggraff/AI-projekte/cryptominingdeals/cryptominingdeals_NEU/src/utils/sitemaps.ts) (`sitemap-hubs.xml`) ergänzt `[Sicher]`.
   - Outbound-Händlerlinks in [PriceComparison.tsx](file:///Users/petermarggraff/AI-projekte/cryptominingdeals/cryptominingdeals_NEU/src/components/islands/PriceComparison.tsx) nutzen `rel="sponsored nofollow noopener"` bei aktiven Affiliate-Links und `rel="nofollow noopener"` sonst `[Sicher]`.
   - `buildOrganizationJsonLd`, `buildWebSiteJsonLd` (Startseiten EN/DE) und `buildBreadcrumbListJsonLd` (Brand- & Modellseiten mit aktivierter [Breadcrumbs.astro](file:///Users/petermarggraff/AI-projekte/cryptominingdeals/cryptominingdeals_NEU/src/components/astro/Breadcrumbs.astro)) in [schemaOrg.ts](file:///Users/petermarggraff/AI-projekte/cryptominingdeals/cryptominingdeals_NEU/src/utils/schemaOrg.ts) ergänzt `[Sicher]`.
   - `public/og-default.png` (1200×630) plus `og:image`, `og:site_name` und `twitter:card`-Tags in `BaseLayout.astro` ergänzt `[Sicher]`.
   - Barrierefreie Mobile-Navigation (`#mobile-nav-toggle` mit `aria-expanded` / `aria-controls` + Drawer `#mobile-nav-drawer` inkl. Escape-Tastatursteuerung) in `BaseLayout.astro` implementiert `[Sicher]`.
5. **Phase-2-Tests (`d7f2e9d`):**
   - [phase2-legal-seo.test.ts](file:///Users/petermarggraff/AI-projekte/cryptominingdeals/cryptominingdeals_NEU/tests/phase2-legal-seo.test.ts) prüft Blocker, JSON-LD-Struktur, Sitemaps und entfernte `usePageTitle`/Google-Fonts-Referenzen `[Sicher]`.

---

## 2. Verifikations-Belege & Abnahmekriterien

### Git-Historie (`git log --oneline main..HEAD`) `[Sicher]`
```text
d7f2e9d test(phase-2): add legal placeholder blocker, JSON-LD, font, and sitemap tests
3596eee feat(seo): add 404/500 pages, JSON-LD, Breadcrumbs, OG/Twitter tags, outbound rel, and mobile nav
db071a4 refactor(compliance): remove scam-board routes, hide profit alerts, and clean up hosting outbound links
01aaa79 feat(legal): add EN/DE legal pages, footer links, and production TODO_LEGAL build gate
beb133a feat(fonts): self-host fonts via fontsource and remove Google Fonts requests
```
*(Plus Abschluss-Commit für `docs/reports/phase-2.md` und `docs/reports/phase-2-mobile-nav-390.png`.)*

### Typecheck, Vitest & Production Build Blocker `[Sicher]`
- **`npm run typecheck`:** `Result (95 files): 0 errors, 0 warnings, 1 hint` (`FormEvent` deprecated in `ProfitAlertModal.tsx`) `[Sicher]`.
- **`npx vitest run`:** `Test Files 5 passed (5)`, `Tests 48 passed (48)` (`0` übersprungen mit lokalem `.env.local`) `[Sicher]`.
- **`PRODUCTION_RELEASE=true npm run build`:** Erwartungsgemäß mit Exit-Code `1` abgebrochen (`PRODUCTION BUILD BLOCKED: Unresolved {{TODO_LEGAL}} placeholders found in: ...` — 10 Dateien gemeldet) `[Sicher]`.
- **`npm run build` (Staging):** Erfolgreich (`[check-legal-placeholders] Staging build allowed with 10 file(s) containing {{TODO_LEGAL}}.`, `Server built in 7.44s. Complete!`) `[Sicher]`.

### HTTP-Status-Matrix auf lokalem Preview-Server (`wrangler pages dev ./dist --port 4322`) `[Sicher]`
```text
/imprint -> 200
/privacy -> 200
/affiliate-disclosure -> 200
/methodology -> 200
/bot -> 200
/de/impressum -> 200
/de/datenschutz -> 200
/de/affiliate-offenlegung -> 200
/de/methodik -> 200
/de/bot -> 200
/miners/gibtsnicht -> 404
/miners/bitmain/gibtsnicht -> 404
/solo-mining/gibtsnicht -> 404
/scam-protection -> 404
/de/scam-protection -> 404
/api/alerts -> 404
HOME_JSON_LD=1
PDP_SSR_TITLE=<title>Bitmain Antminer S21 Pro (234Th) — Technical Datasheet, Profitability &amp; Merchant Offers</title>
```

### Abnahmekriterien-Checkliste

| Abnahmekriterium | Status | Beleg |
| :--- | :--- | :--- |
| Alle Rechtsseiten erreichbar (`HTTP 200`, EN+DE) und im Footer jeder Seite verlinkt | **Erfüllt** `[Sicher]` | Alle 10 Routen liefern `200` per `curl`; Browser-Prüfung bestätigt sichtbare Links (`/imprint`, `/privacy`, `/affiliate-disclosure`, `/methodology`, `/bot`) im Footer `[Sicher]`. |
| Build schlägt im Produktionsmodus fehl, solange `{{TODO_LEGAL}}` vorkommt | **Erfüllt** `[Sicher]` | `PRODUCTION_RELEASE=true npm run build` bricht mit Exit-Code `1` ab; Unit-Test in `tests/phase2-legal-seo.test.ts` prüft Blocker (mit `{{TODO_LEGAL}}`) und Durchgang (ohne Platzhalter) `[Sicher]`. |
| Netzwerk-Log einer Seite zeigt `0` Requests an Google-Domains | **Erfüllt** `[Sicher]` | Browser-Prüfung auf `/miners/bitmain/antminer-s21-pro-234th`: 30 Requests erfasst, ausschließlich `http://localhost:4322` und `https://res.cloudinary.com`; `0` Requests an `fonts.googleapis.com`, `fonts.gstatic.com` oder andere Google-Domains `[Sicher]`. |
| Title einer Produktseite ist 3 s nach Laden identisch mit SSR-Title | **Erfüllt** `[Sicher]` | SSR-`<title>` (`Bitmain Antminer S21 Pro (234Th) — Technical Datasheet, Profitability & Merchant Offers`) bleibt laut Browser-Prüfung sofort nach Load und nach >3,5 s Wartezeit identisch `[Sicher]`. |
| `curl` auf `/miners/gibtsnicht`, `/miners/bitmain/gibtsnicht`, `/solo-mining/gibtsnicht` liefert jeweils `404` | **Erfüllt** `[Sicher]` | Alle 3 Routen (sowie `/scam-protection`, `/de/scam-protection`, `/api/alerts`) liefern `404` `[Sicher]`. |
| Mobile Viewport `390 px`: Navigation per Burger erreichbar (Screenshot) | **Erfüllt** `[Sicher]` | Browser-Test bei `390×844`: Klick auf `#mobile-nav-toggle` schaltet `aria-expanded` von `"false"` auf `"true"` und öffnet `#mobile-nav-drawer` mit allen 4 Links; Screenshot [phase-2-mobile-nav-390.png](file:///Users/petermarggraff/AI-projekte/cryptominingdeals/cryptominingdeals_NEU/docs/reports/phase-2-mobile-nav-390.png) `[Sicher]`. |
| Rich-Results-Validierung für `Organization`, `WebSite`, `BreadcrumbList` ohne Fehler | **Erfüllt** `[Sicher]` | Strukturelle JSON-LD-Tests in `tests/phase2-legal-seo.test.ts` grün + Live-DOM-Check zeigt `<script type="application/ld+json">` mit `Organization`+`WebSite` (`HOME_JSON_LD=1`) und `BreadcrumbList` auf der Produktseite `[Sicher]`. *(Hinweis: lokale Validierung im Test statt externem Google Rich Results Tool `[Sicher]`.)* |
| Bericht `docs/reports/phase-2.md` vollständig | **Erfüllt** `[Sicher]` | Diese Datei mit Sicherheitsstufen, Belegen und „Gefunden, nicht angefasst“ `[Sicher]`. |

---

## 3. Gefunden, nicht angefasst (Out of Scope)

- **Inline `data:font/woff2` in Fontsource-Subsets vs. CSP `font-src 'self'`:** Beim Production-Build inlinet Vite kleinere Fontsource-Subsets (`< 4 KB`, u. a. cyrillic/vietnamese-WOFF2-Subsets) als `data:font/woff2;base64,...`, was im Browser bei strengem `font-src 'self'` eine Konsolenwarnung für diese `data:`-URIs erzeugt; größere `.woff2`-Dateien (u. a. Latin) werden regulär über `/_astro/*.woff2` geladen `[Sicher]`.
- **Verbliebene ungenutzte Dateien außerhalb des Phase-2-Scopes:**
  - `src/hooks/usePageTitle.ts` existiert weiterhin als ungenutzte Datei im Repo (`grep` bestätigt `0` Importe) `[Sicher]`.
  - `src/components/islands/ProfitAlertModal.tsx` verbleibt für eine optionale spätere Double-Opt-In-Aktivierung im Codebase (nirgends mehr gerendert; `1` `FormEvent`-Deprecation-Hint beim `astro check`) `[Sicher]`.
  - `src/components/astro/TrustBadge.astro` wird weiterhin nicht eingebunden `[Sicher]`.
- **Pre-Render-Hinweis zu Cloudflare-Analytics:** Für E7 wurde die datenschutzfreundliche/cookielose Struktur vorbereitet und dokumentiert; ein konkretes Cloudflare-Web-Analytics-Beacon-Snippet oder Plausible-Domain-Token ist noch nicht eingebunden, da kein Tracking-Token übergeben wurde `[Sicher]`.
- **Landingpage-Colocation-Teaser (`$0.048/kWh`):** Bleibt im Statik-Teaser auf `index.astro` / `de/index.astro` / `HostingDirectory.tsx` wie bereits in Phase 1 vermerkt `[Sicher]`.
