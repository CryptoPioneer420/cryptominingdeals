# Staging-Deploy- & Übergabebericht (`docs/reports/staging-deploy.md`)

Stand: `2026-12-07 10:38 +02:00` · Aktiver Branch: `main` (`4db94f8` vor diesem Bericht) · `PRODUCTION_RELEASE=false` (kein Live-Publish).

---

## Zusammenfassung & Kennzahlen

| Kennzahl | Wert | Status |
| --- | --- | --- |
| **Commits gepusht** | `0` | Gestoppt in Schritt 0/3 (kein `origin` konfiguriert, Repo-Auswahl durch Betreiber nötig) |
| **Branches gepusht** | `0` | Alle `10` lokalen Branches bereit zum Push nach Festlegung von `origin` |
| **Verbleibende `{{TODO_LEGAL}}`** | `12` Treffer in `6` Dateien | Nur für die `4` nicht gelieferten Felder (E-Mail, Telefon, Director, Aufsichtsbehörde) |
| **Migrationen angewendet** | `15` lokal / `0` Remote | Remote-Supabase-Projekt für `cryptominingdeals` existiert noch nicht |
| **Tests (`npx vitest run`)** | `67` bestanden / `0` fehlgeschlagen | `10 / 10` Testdateien grün nach Oracle-Aktualisierung und nach Merge in `main` |
| **Typecheck (`npm run typecheck`)** | `0` Fehler (`138` Dateien, `1` Hint) | Grün auf `security-hardening-e2e` vor Merge (`FormEvent`-Hint in `ProfitAlertModal.tsx:112`) |
| **DB-Lint (`npx supabase db lint --local`)** | `0` Fehler | `No schema errors found` |
| **Staging-URL** | *noch nicht erstellt* | Gestoppt bei Schritt 4.1 (kein Remote-Supabase-/Cloudflare-Pages-/Worker-Projekt angelegt) |

---

## SCHRITT 0 – Code sichern

### Befund & Secret-Prüfung (erledigt)

1. **`git remote -v`:** Keine Remotes konfiguriert (Ausgabe leer).
2. **Secret-Scan (`git ls-files` & Historie):**
   - Versionierte Env-Dateien: nur `.env.example` (ausschließlich Platzhalter wie `your-service-role-key`, `re_xxxxxxxxxxxx`). `.env.local` wurde nie getrackt (`git log --all --stat -- .env .env.local .env.production .dev.vars` ohne Treffer).
   - Muster-Scan über alle Commits auf JWTs (`eyJ...`), Service-Role-Keys, CoinGecko-, Resend-, Stripe-, GitHub- oder AWS-Keys: **0 echte Secrets gefunden** (einziger Treffer von `SUPABASE_SERVICE_ROLE_KEY=` war der Platzhalter in `.env.example` aus Commit `0e6b70d`).
3. **`gh auth status` & vorhandene GitHub-Repos:**
   - Zwei authentifizierte Accounts in `gh`: `aitransitionrocks-lab` (aktiv, nutzt überwiegend `private` Repos) und `CryptoPioneer420` (Commit-Autor).
   - Unter `CryptoPioneer420` existieren bereits zwei leere **öffentliche** Repos: `https://github.com/CryptoPioneer420/cryptominingdeals` (`private: false`, `size: 0`) und `https://github.com/CryptoPioneer420/CMD` (`private: false`, `size: 0`).

### Beleg (Befehlsausgaben)

```text
=== GIT REMOTE ===
(leer)

=== SECRET SCAN: TRACKED ENV FILES ===
.env.example

=== HISTORY CHECK FOR .env.local ===
(keine Treffer)

=== HISTORY CHECK FOR REAL JWT/KEYS ===
(keine Treffer)

=== GH AUTH ===
Logged in to github.com account aitransitionrocks-lab (active: true)
Logged in to github.com account CryptoPioneer420 (active: false)
```

### Status & Stopp-Grund

- **Gestoppt vor `git remote add origin` und `git push --all`:** Da die beiden gefundenen GitHub-Repos öffentlich (`private: false`) sind und zwei GitHub-Accounts vorliegen, darf nicht ohne ausdrückliche Freigabe entschieden werden, in welchen Account/welches Repo und mit welcher Sichtbarkeit (`private` vs. `public`) gepusht wird.

---

## SCHRITT 1 – Impressum-Platzhalter ersetzen (E1)

### Durchgeführte Änderungen (Commit `434abc0` auf `security-hardening-e2e`)

In allen `10` Rechts-, Methodik- und Bot-Seiten (EN + DE) wurden die vorhandenen Betreiberangaben eingetragen und `Draft status — pending legal review` bzw. `Entwurfsstand — vor Produktivschaltung juristisch zu prüfen` vermerkt (keine Rechtsberatung vorgetäuscht):

- **Firma:** `AC Zyra Partners Group ltd.`
- **Anschrift:** `Anthypolochagou Georgiou M. Savva, 26, Shop 1–2, 8201 Paphos, Zypern` (bzw. `Cyprus`)
- **Handelsregister-Nr.:** `HE478573 (Zypern)` / `HE478573 (Cyprus)`
- **USt-IdNr.:** `CY60212842T`

Betroffene Dateien (`11` insgesamt):
- Vollständig ersetzt (`0` `{{TODO_LEGAL}}` verbleibend):
  - `src/pages/affiliate-disclosure.astro`
  - `src/pages/de/affiliate-offenlegung.astro`
  - `src/pages/methodology.astro`
  - `src/pages/de/methodik.astro`
- Teilweise ersetzt (nur fehlende Pflichtangaben behalten `{{TODO_LEGAL}}`):
  - `src/pages/imprint.astro` (`3`x `{{TODO_LEGAL}}`)
  - `src/pages/de/impressum.astro` (`3`x `{{TODO_LEGAL}}`)
  - `src/pages/privacy.astro` (`2`x `{{TODO_LEGAL}}`)
  - `src/pages/de/datenschutz.astro` (`2`x `{{TODO_LEGAL}}`)
  - `src/pages/bot.astro` (`1`x `{{TODO_LEGAL}}`)
  - `src/pages/de/bot.astro` (`1`x `{{TODO_LEGAL}}`)
- Test-Anpassung:
  - `tests/phase2-legal-seo.test.ts`: Mindestanzahl von Dateien mit `{{TODO_LEGAL}}` von `>= 10` auf `>= 6` angepasst (da `4` Seiten nun vollständig befüllt sind und weiterhin `6` Dateien `PRODUCTION_RELEASE=true` blockieren).

### Verbleibende `{{TODO_LEGAL}}`-Stellen (`12` Treffer)

```text
src/pages/bot.astro:38:        <p><strong>Feed / Opt-Out Contact (Email / Telephone):</strong> {'{{TODO_LEGAL}}'}</p>
src/pages/privacy.astro:28:        <p><strong>Privacy Contact (Email / Telephone):</strong> {'{{TODO_LEGAL}}'}</p>
src/pages/privacy.astro:63:        Competent Data Protection Supervisory Authority: {'{{TODO_LEGAL}}'} — Draft status pending legal review.
src/pages/imprint.astro:29:        <p><strong>Authorized Representative (Director):</strong> {'{{TODO_LEGAL}}'}</p>
src/pages/imprint.astro:30:        <p><strong>Email / Telephone Contact:</strong> {'{{TODO_LEGAL}}'}</p>
src/pages/imprint.astro:32:        <p><strong>Competent Supervisory Authority:</strong> {'{{TODO_LEGAL}}'}</p>
src/pages/de/bot.astro:39:        <p><strong>Kontakt für Feeds / Opt-Out (E-Mail / Telefon):</strong> {'{{TODO_LEGAL}}'}</p>
src/pages/de/datenschutz.astro:28:        <p><strong>Datenschutz-Kontakt (E-Mail / Telefon):</strong> {'{{TODO_LEGAL}}'}</p>
src/pages/de/datenschutz.astro:63:        Zuständige Datenschutz-Aufsichtsbehörde: {'{{TODO_LEGAL}}'} — Entwurfsstand vorbehaltlich juristischer Prüfung.
src/pages/de/impressum.astro:29:        <p><strong>Vertretungsberechtigter Director:</strong> {'{{TODO_LEGAL}}'}</p>
src/pages/de/impressum.astro:30:        <p><strong>Kontakt (E-Mail / Telefon):</strong> {'{{TODO_LEGAL}}'}</p>
src/pages/de/impressum.astro:32:        <p><strong>Zuständige Aufsichtsbehörde:</strong> {'{{TODO_LEGAL}}'}</p>
```

---

## SCHRITT 3 – Oracle-Nachweis, Tests & Merge nach `main`

### 1. Einordnung des roten Tests `tests/phase16-staging.test.ts:322`

- Ursache des Fehlschlags am `2026-12-07 09:36 +02:00`: Der vorherige lokale Oracle-Snapshot (`2026-12-06 19:02:26 UTC`) war älter als `6` Stunden (`expired`). Dadurch blockiert der Fail-Closed-Guard alle Live-Rentabilitätsberechnungen, und `generateSitemapModelsXml` liefert folgerichtig `0` berechenbare Modelle (`expected 0 to be greater than 200`).
- **Nachweis ohne Abschwächung von Test oder 6h-Limit:** Nach Ausführen von `npx tsx scripts/run-oracle-snapshot.ts` bestand `tests/phase16-staging.test.ts` sofort mit `12/12` Tests.

### 2. Belege (Befehlsausgaben)

```text
=== [run-oracle-snapshot] Live Oracle Snapshot ===
Mode:             LIVE_CRON
Snapshot ID:      live-cron-1796632594467
Freshness:        fresh
Persisted to DB:  true
Response SHA-256: fffc01023dc7fe09224f7ca82d6385f91a209bd179b74cae9d4b5b0151f38085
BTC:  $48497 | D=145088938867954.3 | H=#979134 | R=3.125
LTC:  $35.44 | D=81274247.8009229 | H=#3225759 | R=6.25
DOGE: $0.050465 | D=37158532.53305804 | H=#6488358 | R=10000
FX (frankfurter.dev (ECB)): {"USD":1,"EUR":0.92584,"GBP":0.77227,"CNY":6.6706}

=== npx vitest run tests/phase16-staging.test.ts ===
Test Files  1 passed (1)
     Tests  12 passed (12)

=== npx vitest run (auf security-hardening-e2e) ===
Test Files  10 passed (10)
     Tests  67 passed (67)

=== npm run typecheck ===
Result (138 files): 0 errors, 0 warnings, 1 hint
(Hint in src/components/islands/ProfitAlertModal.tsx:112: React.FormEvent deprecated)

=== npx supabase db lint --local ===
No schema errors found
```

### 3. Merge nach `main` (erledigt) & Push (gestoppt)

- `git checkout main && git merge --no-ff security-hardening-e2e -m "merge: integrate phases 4-7, security hardening, and E1 legal details into main"` -> Merge-Commit **`4db94f8`** (83 geänderte Dateien, Phasen 4–7, Security-Hardening und E1-Rechtsdaten in `main` integriert).
- Geprüft auf `main`:
  - `src/config/gates.ts`: `PRODUCTION_RELEASE = readBoolEnv('PRODUCTION_RELEASE', false)` (`false` unverändert).
  - `npx vitest run` auf `main`: **`10/10` Testdateien, `67/67` Tests bestanden**.
- **`git push origin main`:** Nicht ausgeführt, da `origin` in Schritt 0 noch offen ist.

---

## SCHRITT 4 – Staging-Deploy (Status & fehlende Voraussetzungen)

### 4.1 Bestandsprüfung Cloudflare & Supabase (Stopp-Grund)

1. **Cloudflare (`npx wrangler`):**
   - Eingeloggt als `info.marggraff@gmail.com`, Account-ID `040dc1e474d6767988c15b7eb222452c`.
   - `npx wrangler pages project list`: Das Pages-Projekt **`cryptominingdeals` existiert noch nicht** (gelistet sind nur andere Projekte wie `zyra-partners`, `trnc-resale-hub`, etc.).
   - `npx wrangler deployments list` für `cryptominingdeals-oracle-cron` und `cryptominingdeals-vendor-scraper`: **Beide Worker existieren noch nicht** (`code: 10007 — This Worker does not exist on your account`).
2. **Supabase (`npx supabase`):**
   - Eingeloggt in Org `Nordstopp` (`egzzrfualpvizsuyisfn`).
   - `npx supabase projects list`: Nur das bestehende Projekt `nordstopp-app` (`gvrirlyqqwtywppudcvv`, West EU Ireland) existiert; **kein Remote-Supabase-Projekt für `cryptominingdeals` vorhanden**.

Gemäß Arbeitsregel („Lege keine kostenpflichtigen Ressourcen ohne meine Bestätigung an“) wurden **keine** neuen Supabase-Projekte, Pages-Projekte, KV-Namespaces oder Worker erstellt. Schritte 4.2 (Remote-Migrationen/Seed/RLS-Prüfung) und 4.4 (Live-Deploy + Staging-E2E/Lighthouse) konnten daher noch nicht ausgeführt werden.

### 4.3 Benötigte Secrets & Konfigurationsvariablen (nur Namen, keine Werte)

| Variable | Kategorie | Woher / Erstellung | Ziel (Pages / Worker) |
| --- | --- | --- | --- |
| `PUBLIC_SUPABASE_URL` | Öffentlich (Projekt-URL) | Vom neuen Remote-Supabase-Projekt | Pages + Beide Worker (als `SUPABASE_URL`) |
| `PUBLIC_SUPABASE_ANON_KEY` | Öffentlich (Anon-Key) | Vom neuen Remote-Supabase-Projekt | Pages |
| `SUPABASE_URL` | Server-Config | Identisch zu `PUBLIC_SUPABASE_URL` | Pages + `oracle-cron` + `vendor-scraper` |
| `SUPABASE_SERVICE_ROLE_KEY` | **Secret** (kritisch) | Vom neuen Remote-Supabase-Projekt | Pages + `oracle-cron` + `vendor-scraper` |
| `COINGECKO_API_KEY` | **Secret** | Von CoinGecko (Demo/Pro Key) | `oracle-cron` (+ optional Pages) |
| `CLOUDINARY_CLOUD_NAME` / `PUBLIC_CLOUDINARY_CLOUD_NAME` | Öffentlich | Bestehender Cloudinary-Account (`.env.local` prüfen / bestätigen) | Pages |
| `CLOUDINARY_API_KEY` | **Secret** | Cloudinary Dashboard (nur nötig für Media-Upload-Skripte) | Lokal / CI |
| `CLOUDINARY_API_SECRET` | **Secret** | Cloudinary Dashboard (nur nötig für Media-Upload-Skripte) | Lokal / CI |
| `RESEND_API_KEY` | **Secret** | Resend Dashboard (für E-Mail-Versand / Merchant-Auth-Alerts) | Pages |
| `ADMIN_PREVIEW_SECRET` | **Secret** | **Kann sicher generiert werden** (`openssl rand -hex 32`) | Pages (`wrangler pages secret put`) |
| `IP_SALT` | **Secret** | **Kann sicher generiert werden** (`openssl rand -hex 32`) | Pages (`wrangler pages secret put`) |
| `CLOUDFLARE_ACCOUNT_ID` | Account-ID | Bereits bekannt (`040dc1e474d6767988c15b7eb222452c`) | Lokal / CI |
| `PUBLIC_APP_URL` | Staging-Config | Staging-Pages-URL (z. B. `https://cryptominingdeals.pages.dev`) | Pages |
| `PRODUCTION_RELEASE` / `PUBLIC_LIVE_PUBLISH` | Gate-Flag | Für Staging fest auf `false` belassen (`noindex`) | Pages |
| `LICENSE_GATE` / `ORACLE_POLLING_MODE` | Gate-Flag | Optional (`PASS_APPROVED` / `BUDGET_300S` nach API-Lizenzklärung für Cron) | `oracle-cron` / Pages |
| KV Binding `SESSION` | Cloudflare Binding | Hinweis aus `astro check`: `@astrojs/cloudflare` erwartet optional KV-Binding `SESSION` in `wrangler.jsonc` bzw. Pages Settings | Pages |

---

## Was konkret von dir fehlt (Checkliste zur Fortsetzung)

1. **GitHub-Remote (Schritt 0 & 3):**
   - Soll ein **neues privates Repo** unter `aitransitionrocks-lab` oder `CryptoPioneer420` angelegt werden, oder soll eines der bestehenden öffentlichen Repos (`CryptoPioneer420/cryptominingdeals` bzw. `CryptoPioneer420/CMD`, ggf. nach Umstellung auf `private`) verwendet werden?
   - Gewünschte Repo-URL (SSH oder HTTPS) mitteilen oder direkt anlegen.
2. **Fehlende 4 Impressums-/Datenschutz-Angaben (Schritt 1, `12` verbliebene `{{TODO_LEGAL}}`):**
   - Vertretungsberechtigter **Director** von `AC Zyra Partners Group ltd.`
   - **Kontakt-E-Mail** und **Telefonnummer** (für Impressum, Datenschutz & `/bot` Opt-Out)
   - **Zuständige Aufsichtsbehörde** (z. B. zyprische Datenschutzbehörde / gewerbliche Aufsicht)
3. **Remote-Supabase-Projekt anlegen & verknüpfen (Schritt 4.1–4.2):**
   - In Supabase (Org `Nordstopp` oder eigene Org) ein Projekt `cryptominingdeals-staging` (Region z. B. `eu-west-1` / Frankfurt) anlegen und `project-ref`, `SUPABASE_URL`, `PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` bereitstellen (oder `supabase login` + Bestätigung zur Projektanlage über Org `egzzrfualpvizsuyisfn`, ggf. Kostenplan beachten).
4. **Cloudflare-Freigabe & Secrets (Schritt 4.1, 4.3, 4.4):**
   - Bestätigung, dass ich in Account `040dc1e474d6767988c15b7eb222452c` das Pages-Projekt `cryptominingdeals` sowie die beiden Cron-Worker `cryptominingdeals-oracle-cron` und `cryptominingdeals-vendor-scraper` (plus ggf. KV-Namespace für `SESSION`) erstellen und deployen darf.
   - Bereitstellung von `COINGECKO_API_KEY`, `RESEND_API_KEY` (und ggf. `CLOUDINARY_API_KEY` / `CLOUDINARY_API_SECRET`) per sicherer Eingabe / Cloudflare-Dashboard; `ADMIN_PREVIEW_SECRET` und `IP_SALT` kann ich per `openssl rand -hex 32` direkt in Wrangler setzen.
