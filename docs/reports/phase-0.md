# Abschlussbericht Phase 0: Foundation (`phase-0-foundation`)

- **Datum:** 2026-12-06 `[Sicher]`
- **Repository:** `/Users/petermarggraff/AI-projekte/cryptominingdeals/cryptominingdeals_NEU` `[Sicher]`
- **Basis-Commit (`main`):** `0e6b70d` (`chore: baseline before phase 0`) `[Sicher]`
- **Arbeits-Branch:** `phase-0-foundation` `[Sicher]`

---

## 1. Umgesetzte Maßnahmen (Zusammenfassung)

### a) Git-Baseline & `.gitignore`
- Ein neues, isoliertes Git-Repository wurde direkt in `cryptominingdeals_NEU` auf Branch `main` initialisiert (`git init -b main`), nachdem das veraltete `dist/`-Verzeichnis gelöscht wurde `[Sicher]`.
- Der Baseline-Stand wurde als `0e6b70d chore: baseline before phase 0` auf `main` gesichert und anschließend der Branch `phase-0-foundation` ausgecheckt `[Sicher]`.
- `.gitignore` schließt `dist/`, `.astro/`, `node_modules/`, `.env`, `.env.*` (außer `!.env.example`), `.DS_Store` und `.wrangler/` zuverlässig aus `[Sicher]`.

### b) Veraltetes `dist/`
- Vor dem Baseline-Commit entfernt (`rm -rf dist`); nach dem späteren Verifikationsbuild bleibt `dist/` durch `.gitignore` vollständig ungetrackt (`git ls-files dist` gibt leer zurück) `[Sicher]`.

### c) Entfernung toter Dateien (Commit `673bed5`)
- Per `grep` wurde vorab belegt, dass keine der aktiven Astro-Seiten oder `BaseLayout.astro` die entfernten Dateien importiert `[Sicher]`.
- **Entfernte Islands (18 Dateien):** `CTASection.tsx`, `ClaimStatus.tsx`, `CompareBar.tsx`, `CompareView.tsx`, `DccCalculator.tsx`, `EquipmentGrid.tsx`, `ErrorBoundary.tsx`, `ExitPopup.tsx`, `FAQAccordion.tsx`, `HeatRecoveryHero.tsx`, `HeatRecoveryPage.tsx`, `LoadingSpinner.tsx`, `MinerGrid.tsx`, `PortfolioManager.tsx`, `RequestQuoteModal.tsx`, `SettingsModal.tsx`, `SimpleLineChart.tsx`, `SubmitClaimPage.tsx` `[Sicher]`.
- **Entfernte Legacy-Daten & Scripts:** `src/data/{miners,vendors,equipment,events,repair-centers,resources}.ts`, `public/data/{miners-data,comparison-data}.json`, `scripts/generate-sitemap.ts` (inkl. Entfernung von `scripts:generate-sitemap` aus `package.json` und Re-Exports in `src/data/index.ts`) `[Sicher]`.
- **Beibehaltene Contexts (nicht gelöscht, für Phase 5/7 vorgesehen):**
  1. `src/context/AuthContext.tsx` `[Sicher]`
  2. `src/context/CashbackContext.tsx` `[Sicher]`
  3. `src/context/MinerContext.tsx` (bereinigt: `MINERS`-Mock-Import entfernt, Initialzustand auf `[]` gesetzt, sodass keine Mock-Daten ausgeliefert werden) `[Sicher]`
  4. `src/context/WatchlistContext.tsx` `[Sicher]`

### d) Sicherheits-Härtung, Env-Handling, CSP, Cloudinary & Supabase RLS (Commit `59f2920`)
- **Admin-Preview & `src/config/gates.ts`:** `DEFAULT_LOCAL_ADMIN_PREVIEW_SECRET` (`cmd-local-audit-2026`) vollständig entfernt (auch aus dem UI-Hinweistext in `src/components/islands/ScamProtectionBoard.tsx`) `[Sicher]`. Fehlt `ADMIN_PREVIEW_SECRET` in Runtime-Env/`import.meta.env`/`process.env`, liefert `getAdminPreviewSecret()` `null` und `evaluateAdminPreviewRequest()` deaktiviert Admin-Preview fail-closed (selbst bei gesetztem Cookie) `[Sicher]`. Der Secret-Vergleich nutzt `timingSafeEqualString()` (Constant-Time-XOR über UTF-8-Bytes) `[Sicher]`.
- **Middleware (`src/middleware.ts`):**
  - Cookie `cmd_admin_preview` wird mit `httpOnly: true`, `secure: true`, `sameSite: 'strict'`, `maxAge: 28800` (8 Stunden) gesetzt `[Sicher]`.
  - Alle 5 Security-Header werden auf jede Response gesetzt: `Content-Security-Policy` (Allowlist `'self'`, `https://res.cloudinary.com`, dynamischer Supabase-Origin aus `SUPABASE_URL`/`PUBLIC_SUPABASE_URL` sowie Google Fonts für die bestehenden Stylesheet-Links), `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `X-Frame-Options: DENY` und `Strict-Transport-Security: max-age=31536000; includeSubDomains; preload` `[Sicher]`.
- **Env-Bereinigung & Runtime-Binding:** `astro.config.mjs` nutzt nur noch `envPrefix: ['PUBLIC_']` `[Sicher]`. `.env.example` enthält keine `NEXT_PUBLIC_*`- und keine `VITE_*`-Variablen mehr; Server-Secrets (`SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `ADMIN_PREVIEW_SECRET`, `COINGECKO_API_KEY`, `CLOUDINARY_*`, `RESEND_API_KEY`, `IP_SALT`, `CLOUDFLARE_ACCOUNT_ID`) stehen ohne `PUBLIC_`-Präfix `[Sicher]`. `src/env.d.ts` erweitert `App.Locals` um `Runtime<AppEnv>` aus `@astrojs/cloudflare` `[Sicher]`. `scripts/import-to-supabase.ts` liest `SUPABASE_URL || PUBLIC_SUPABASE_URL` statt `VITE_SUPABASE_URL` `[Sicher]`.
- **Supabase Fail-Fast (`src/lib/supabase.ts`):** Stiller Fallback auf `placeholder.supabase.co` entfernt `[Sicher]`. `assertSupabaseUrlConfigured(runtimeEnv)` und `createSupabaseClient(runtimeEnv)` prüfen `context.locals.runtime.env` (mit Fallback `import.meta.env` / `process.env`) und brechen bei fehlender URL mit `Missing required environment variable: SUPABASE_URL (or PUBLIC_SUPABASE_URL) must be set. Application startup aborted.` ab `[Sicher]`.
- **Supabase RLS (`supabase/migrations/20261206_enable_rls_alerts_quarantine.sql`):** Aktiviert `ENABLE ROW LEVEL SECURITY` auf `public.profitability_alerts` und `public.hydro_spec_quarantine_log` mit Admin-Only-Policies (`TO authenticated USING (is_admin()) WITH CHECK (is_admin())`) und ohne `anon`-SELECT-Policy auf E-Mail-Spalten `[Sicher]`.
- **Cloudinary-Vereinheitlichung:** Nach Nutzerbestätigung wurde `dluwgr5op` einheitlich in `src/lib/cloudinary.ts` (`PUBLIC_CLOUDINARY_CLOUD_NAME || 'dluwgr5op'`) und `.env.example` gesetzt `[Sicher]`.
- **Tests:** `tests/phase16-staging.test.ts` auf `'test-admin-preview-secret'` & neue Cookie-Flags angepasst sowie 5 neue Unit-Tests in `tests/phase0-security.test.ts` ergänzt `[Sicher]`.

### e) Deploy- & CI-Konfiguration (Commit `e7917de`)
- `wrangler.jsonc` angelegt (`name: "cryptominingdeals"`, `pages_build_output_dir: "./dist"`, `compatibility_date: "2026-12-06"`, `compatibility_flags: ["nodejs_compat"]`, ohne hartcodierte `account_id`) `[Sicher]`.
- `package.json` um `"deploy": "npm run build && wrangler pages deploy ./dist"` ergänzt `[Sicher]`.
- `.github/workflows/ci.yml` angelegt: `npm ci` → `npm run typecheck` → `npx vitest run` → `npm run build` auf `push` (`main`, `phase-*`) und `pull_request` (`main`), ohne Auto-Deploy auf Produktion `[Sicher]`.

### f) Fehlerbehandlung & Catch-Blöcke (Commit `7cf7289`)
- **Entscheidung zu `src/lib/error-reporting.ts`:** **Eingebunden** (statt entfernt), da eine zentrale Fehler-Abstraktion für Edge/API-Endpunkte benötigt wird; `process.env.NODE_ENV` wurde durch `import.meta.env?.DEV` ersetzt (edge- und browser-kompatibel), und `reportError` ist in `src/pages/api/alerts.ts` eingebunden `[Sicher]`.
- **Bereinigte Catch-Blöcke:** Alle stillen `catch {}`-Blöcke in `src/pages/api/alerts.ts`, `src/config/gates.ts`, `src/components/islands/GlobalParamBar.tsx`, `src/components/islands/ProfitAlertModal.tsx`, `src/components/islands/ScamProtectionBoard.tsx`, `src/context/MinerContext.tsx`, `src/layouts/BaseLayout.astro` und `src/services/scrapers/index.ts` loggen nun mit `console.error` und Kontext-Präfix `[Sicher]`. `grep -rnE "catch\s*(\([^)]*\))?\s*\{\s*(//[^\n]*)?\s*\}" src/` liefert `0` Treffer `[Sicher]`.

---

## 2. Prüfung der Abnahmekriterien

| Abnahmekriterium | Status | Beleg / Kommando & beobachtete Ausgabe |
| :--- | :--- | :--- |
| `git log --oneline` zeigt Baseline-Commit + ≥3 thematische Commits auf `phase-0-foundation` | **Erfüllt** `[Sicher]` | `git log --oneline`: `0e6b70d chore: baseline before phase 0` + 5 thematische Commits (`673bed5`, `59f2920`, `e7917de`, `7cf7289`, plus Report-Commit) `[Sicher]`. |
| `git ls-files dist` liefert nichts | **Erfüllt** `[Sicher]` | `git ls-files dist` → leere Ausgabe (Exit-Code 0) `[Sicher]`. |
| `grep -r "cmd-local-audit-2026" src/` liefert nichts | **Erfüllt** `[Sicher]` | `grep -r "cmd-local-audit-2026" src/` → `(keine Treffer)` `[Sicher]`. |
| `npm run typecheck`, `npx vitest run`, `npm run build` laufen ohne Fehler | **Erfüllt** `[Sicher]` | `npm run typecheck`: `Result (81 files): 0 errors, 0 warnings, 2 hints` (`FormEvent` deprecated); `npx vitest run`: `Test Files 3 passed (3), Tests 38 passed (38)`; `npm run build`: `Server built in 5.32s. Complete!` `[Sicher]`. |
| `curl -I` auf den lokalen Preview-Server zeigt alle 5 Security-Header | **Erfüllt** `[Sicher]` | `npx wrangler pages dev ./dist --port 4322 --binding PUBLIC_SUPABASE_URL=https://example.supabase.co` → `curl -I -sS http://127.0.0.1:4322/` liefert `HTTP/1.1 200 OK` inkl. `Content-Security-Policy`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `X-Frame-Options: DENY`, `Strict-Transport-Security: max-age=31536000; includeSubDomains; preload` (sowie `X-Robots-Tag: noindex, nofollow`) `[Sicher]`. |
| Neue Migration enthält `ENABLE ROW LEVEL SECURITY` für beide Tabellen | **Erfüllt** `[Sicher]` | `grep -n "ENABLE ROW LEVEL SECURITY" supabase/migrations/20261206_enable_rls_alerts_quarantine.sql` → Zeile 6 (`public.profitability_alerts`) und Zeile 7 (`public.hydro_spec_quarantine_log`), ohne `anon`-SELECT-Policies `[Sicher]`. |
| Start ohne `SUPABASE_URL` bricht mit verständlicher Fehlermeldung ab | **Erfüllt** `[Sicher]` | Unit-Test in `tests/phase0-security.test.ts` + `npx wrangler pages dev ./dist --port 4322` ohne Env: `HTTP/1.1 500 Internal Server Error` und Server-Log `Error: Missing required environment variable: SUPABASE_URL (or PUBLIC_SUPABASE_URL) must be set. Application startup aborted.` `[Sicher]`. |
| Workflow-Datei liegt unter `.github/workflows/ci.yml` | **Erfüllt** `[Sicher]` | `.github/workflows/ci.yml` angelegt mit `npm ci` → `npm run typecheck` → `npx vitest run` → `npm run build`, ohne Auto-Deploy `[Sicher]`. |
| Bericht `docs/reports/phase-0.md` vollständig mit Sicherheitsstufen | **Erfüllt** `[Sicher]` | Diese Datei unter `docs/reports/phase-0.md` mit `[Sicher]`-Belegen zu jedem Schritt und Kriterium `[Sicher]`. |

---

## 3. Gefunden, nicht angefasst (Out of Scope)

- **`astro preview` vs. `wrangler pages dev`:** `npx astro preview` bricht beim `@astrojs/cloudflare`-Adapter mit `The @astrojs/cloudflare adapter does not support the preview command` ab; für die lokale Preview-Verifikation von `./dist` wurde deshalb `npx wrangler pages dev ./dist` verwendet `[Sicher]`.
- **Wrangler-Konfigurationshinweise:** Installiertes `wrangler 4.59.2` meldet beim lokalen Start eine Warnung, dass `compatibility_date: "2026-12-06"` auf `"2026-01-14"` zurückfällt; zudem gibt `@astrojs/cloudflare` beim Build den Hinweis aus, dass für Sessions ein `SESSION`-KV-Binding nötig wäre (sofern Astro-Sessions genutzt werden) `[Sicher]`.
- **Ungenutzte Astro-Komponenten:** `src/components/astro/Breadcrumbs.astro` und `src/components/astro/TrustBadge.astro` sind in keiner Seite verwendet (nicht Teil der 18-Islands-Liste, daher unberührt) `[Sicher]`.
- **URL-Parser-Catches in Validatoren:** `src/data/uiTrustBadges.ts` (`isValidHttpUrl`, `stripAffiliateParams`, `extractHostname`) und `src/lib/validators/hydroContract.ts` (`isValidUri`) fangen erwartbare `new URL()`-Fehler bei ungültigen Eingabe-Strings ab und liefern sauber `false`/Fallback zurück (bewusst ohne `console.error`-Log-Rauschen belassen) `[Sicher]`.
- **Script-Schema-Mismatches & Alt-JSONs:** `scripts/run-oracle-snapshot.ts` (Spalten-Mismatch zu `oracle_snapshots`), `scripts/seed-supabase-v2.ts` (`onConflict: 'company_name'` ohne `UNIQUE`), `scripts/normalized-data.json` sowie `src/data/vendors-v2-seed.json` wurden nicht angefasst `[Sicher]`.
- **Inhaltliche/fachliche Themen (für nachfolgende Phasen):** `usePageTitle()`-Hydration-Bug, fehlende mobile Navigation (`hidden lg:flex`), Google-Fonts-Einbindung, fehlende Rechtspflichtseiten, Profit-Rechenfehler (`calculateFinancials` / `Calculator.tsx`), Live-Preise, Live-Oracles, Zcash/Equihash-Freischaltung und `tsconfig.json` `FormEvent`-Deprecation-Hints blieben streng out of scope `[Sicher]`.
- **GitHub-Actions-Ausführung:** Die syntaktische/inhaltliche Struktur von `.github/workflows/ci.yml` wurde lokal geprüft, ein tatsächlicher Lauf auf einem GitHub-Runner konnte lokal ohne Remote-Push nicht beobachtet werden `[Vermutung]`.
