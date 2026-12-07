# Staging-Deploy- & Übergabebericht (`docs/reports/staging-deploy.md`)

Stand: `2026-12-07 11:36 +02:00` · Aktiver Branch: `main` · Remote: `https://github.com/CryptoPioneer420/cryptominingdeals.git` · `PRODUCTION_RELEASE=false` (kein Live-Publish).

---

## Zusammenfassung & Kennzahlen

| Kennzahl | Wert | Status |
| --- | --- | --- |
| **Staging-URL (Cloudflare Pages)** | `https://cryptominingdeals.pages.dev` (Preview: `https://d86ed5d1.cryptominingdeals.pages.dev`) | **Live (`noindex, nofollow`)** |
| **Remote-Supabase-Projekt** | `cryptominingdeals-staging` (`gudmsbiuvtgbkxofqwty`, Region `eu-west-1`) | **`ACTIVE_HEALTHY`** |
| **Commits gepusht (`main`)** | `54` Commits auf `origin/main` (inkl. Abschlussbericht) | **Gepusht ohne `--force`** |
| **Branches gepusht** | `10 / 10` Branches | **Alle auf `origin` (`CryptoPioneer420/cryptominingdeals`)** |
| **Verbleibende `{{TODO_LEGAL}}`** | `4` Treffer in `4` Dateien | Nur **zuständige Aufsichtsbehörde** |
| **Migrationen angewendet** | `15` lokal / `15` Remote | **`31 / 31` Tabellen mit aktivem RLS bestätigt** |
| **Tests (`npx vitest run`)** | `67` bestanden / `0` fehlgeschlagen | `10 / 10` Testdateien grün |
| **Typecheck (`npm run typecheck`)** | `0` Fehler (`138` Dateien, `1` Hint) | Grün |
| **DB-Lint (`--local` & `--linked`)** | `0` Fehler | `No schema errors found` |
| **Cron-Worker (`oracle-cron`, `vendor-scraper`)** | **Teilweise / blockiert** (`[code: 10072]`) | Skript `oracle-cron` hochgeladen + `3` Secrets gesetzt; **Cron-Schedules blockiert**, da `5/5` Free-Cron-Trigger im Cloudflare-Account belegt sind |

---

## SCHRITT 0 – Code sichern & SCHRITT 3 – Push zu GitHub

### Erledigt & Belege

1. **Secret-Scan vor Push:**
   - `git ls-files | grep -i '\.env'` -> nur `.env.example` (keine `.env.local` in Git-Historie, `0` echte Keys/JWTs im Commit-Log).
2. **Remote angelegt & alle `10` Branches gepusht:**
   - `gh auth switch --user CryptoPioneer420 && gh auth setup-git`
   - `git remote add origin https://github.com/CryptoPioneer420/cryptominingdeals.git`
   - `git push -u origin --all` (ohne `--force`) -> anschließend `git push origin main` für Folge-Commits (`0c41bc2`, Abschlussbericht).
3. **`git ls-remote --heads origin` (10 Branches bestätigt):**
   - `main` (`348f784` -> `0c41bc2` -> Bericht-Commit), `phase-0-foundation` (`8ffc459`), `phase-1-data-core` (`dfc72e8`), `phase-2-legal-seo` (`4b02c6a`), `phase-3-vendor-prices` (`17b40ca`), `phase-4-launch` (`130fd1d`), `phase-5-affiliate` (`7f61e82`), `phase-6-zcash` (`b23d057`), `phase-7-merchant-dashboard` (`a6c077e`), `security-hardening-e2e` (`434abc0`).

---

## SCHRITT 1 – Impressum-Platzhalter ersetzen (E1)

### Erledigt (Commits `434abc0` & `348f784`)

Alle vom Betreiber gelieferten Angaben sind in den `10` Rechts-, Methodik- und Bot-Seiten (EN + DE) eingetragen; **Entwurfsstatus** bleibt ohne vorgetäuschte Rechtsberatung vermerkt:

- **Firma:** `AC Zyra Partners Group ltd.`
- **Anschrift:** `Anthypolochagou Georgiou M. Savva, 26, Shop 1–2, 8201 Paphos, Zypern` (EN: `Cyprus`)
- **Handelsregister-Nr.:** `HE478573 (Zypern)` / `HE478573 (Cyprus)`
- **USt-IdNr.:** `CY60212842T`
- **Vertretungsberechtigter Director:** `P. Marggraff`
- **Kontakt-E-Mail:** `support(at)cryptominingdeals.com` (exakt so geschrieben; Telefonnummer gemäß Vorgabe entfernt)

Vollständig ohne `{{TODO_LEGAL}}` (`6` Dateien): `affiliate-disclosure.astro`, `de/affiliate-offenlegung.astro`, `methodology.astro`, `de/methodik.astro`, `bot.astro`, `de/bot.astro`.

### Verbleibende `{{TODO_LEGAL}}`-Stellen (`4` Treffer in `4` Dateien)

```text
src/pages/privacy.astro:63:        Competent Data Protection Supervisory Authority: {'{{TODO_LEGAL}}'} — Draft status pending legal review.
src/pages/imprint.astro:32:        <p><strong>Competent Supervisory Authority:</strong> {'{{TODO_LEGAL}}'}</p>
src/pages/de/datenschutz.astro:63:        Zuständige Datenschutz-Aufsichtsbehörde: {'{{TODO_LEGAL}}'} — Entwurfsstand vorbehaltlich juristischer Prüfung.
src/pages/de/impressum.astro:32:        <p><strong>Zuständige Aufsichtsbehörde:</strong> {'{{TODO_LEGAL}}'}</p>
```

Hinweis: `tests/phase2-legal-seo.test.ts` prüft nun `matches.length >= 4` und bestätigt weiterhin, dass `PRODUCTION_RELEASE=true` durch die `4` verbliebenen `{{TODO_LEGAL}}` blockiert wird.

---

## SCHRITT 3 – Oracle-Nachweis & Tests

1. **Roter Test `tests/phase16-staging.test.ts:322`:** Ursache war ein abgelaufener lokaler Oracle-Snapshot (`> 6h` alt). Nach Neulauf von `npx tsx scripts/run-oracle-snapshot.ts` (`live-cron-1796632594467`, `fresh`) bestand der Test sofort ohne Änderung des `6h`-Limits.
2. **Ergebnisse vor und nach `348f784`:**
   - `npx vitest run`: **`10 / 10` Dateien, `67 / 67` Tests bestanden, `0` fehlgeschlagen**.
   - `npm run typecheck`: **`0` Fehler, `0` Warnungen, `1` Hint** (`138` Dateien).
   - `npx supabase db lint --local` & `--linked`: **`No schema errors found`**.

---

## SCHRITT 4 – Remote-Supabase & Cloudflare-Staging-Deploy

### 4.1–4.2 Remote-Supabase (`gudmsbiuvtgbkxofqwty`)

```text
Creating project: cryptominingdeals-staging
ref:    gudmsbiuvtgbkxofqwty
region: eu-west-1
status: ACTIVE_HEALTHY

Finished supabase db push. (15 Migrationen: 00001_initial_schema.sql .. 20261206_enable_rls_alerts_quarantine.sql)
supabase db lint --linked: No schema errors found

Remote Schema Dump Verification:
- 31 Tabellen (CREATE TABLE IF NOT EXISTS "public".*)
- 31 / 31 mit ALTER TABLE ... ENABLE ROW LEVEL SECURITY

Remote Seed & Initial-Läufe:
- import-catalog-v2.ts:    457 Modelle importiert (Unique IDs: 457, Duplicate slugs: 0, Equihash unit fixes: 8)
- run-vendor-compliance.ts: 25 Händler geprüft (Scraping allowed: 16, Manual/Feed: 3, Blocked: 6)
- run-vendor-scraper.ts:   vendorsAttempted=16, vendorsSucceeded=11, vendorsBlocked=5, offersFound=642, offersMatchedLive=113, offersQueued=194
- run-oracle-snapshot.ts:  live-cron-1796635862943 (fresh, Persisted to DB: true)
```

### 4.3 Secrets & Bindings (nur Namen, keine Werte)

- **Cloudflare KV Namespace (`wrangler.jsonc`):** `cryptominingdeals-session` (Binding `SESSION`, ID `04043a80ada049f5acd1d30c5ab14a05`).
- **Pages Secrets (`wrangler pages secret bulk` -> `cryptominingdeals`, `10` hochgeladen):**
  `PUBLIC_SUPABASE_URL`, `PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `PUBLIC_CLOUDINARY_CLOUD_NAME`, `PUBLIC_APP_URL`, `ADMIN_PREVIEW_SECRET` (per `openssl rand -hex 32`), `IP_SALT` (per `openssl rand -hex 32`), `PRODUCTION_RELEASE` (`false`), `PUBLIC_LIVE_PUBLISH` (`false`).
- **Worker Secrets (`cryptominingdeals-oracle-cron`, `3` hochgeladen):**
  `SUPABASE_URL`, `PUBLIC_SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`.
- **Noch nicht gesetzte optionale API-Keys:** `COINGECKO_API_KEY`, `RESEND_API_KEY`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`.

### 4.4 Pages-Deploy, Live-Verifikation & Cron-Blocker

- **Pages Deploy:** `https://d86ed5d1.cryptominingdeals.pages.dev` -> Alias **`https://cryptominingdeals.pages.dev`** (`PRODUCTION_RELEASE=false`).
- **Build-Prüfung:** `0` Referenzen auf `127.0.0.1:54321` oder `127.0.0.1:54331` in `./dist/`.

```text
Live-Checks auf https://cryptominingdeals.pages.dev (2026-12-07 09:35–09:36 UTC):
- GET /robots.txt:             HTTP 200 | Disallow: / | X-Robots-Tag: noindex, nofollow
- GET /sitemap-models.xml:     HTTP 200 | 484 <url>-Einträge (> 0)
- GET /go/772b64e5-9839-...:   HTTP 302 -> https://bitarkminer.com/product/bitmain-antminer-s19j-xp-151th-s-3247w-bitcoin-miner/
  -> Remote outbound_clicks:  2 Testklicks ohne IP gespeichert (country: "CY")
- GET /merchant/login:         HTTP 200 | <title>Merchant Login | CryptoMiningDeals</title> | X-Robots-Tag: noindex, nofollow
- GET /de/impressum:           HTTP 200 | AC Zyra Partners Group ltd., P. Marggraff, support(at)cryptominingdeals.com, {{TODO_LEGAL}}
- GET /miners/bitmain/antminer-s19j-xp-151th: HTTP 200

Lighthouse-Stichprobe auf https://cryptominingdeals.pages.dev/miners/bitmain/antminer-s19j-xp-151th:
- Performance:    90  (LCP 3.5 s, CLS 0.001)
- Accessibility:  90
- Best Practices: 92
- SEO:            69  (isCrawlable = 0 durch Staging-noindex/robots.txt – erwartetes Verhalten!)
```

- **Blocker bei beiden Cron-Workern (`[code: 10072]`):**
  - `cryptominingdeals-oracle-cron` (`workers/oracle-cron/wrangler.jsonc`, `*/10 * * * *`): Worker-Code hochgeladen (`787.94 KiB`), `3` Secrets gesetzt, aber Registrierung des Cron-Triggers schlug fehl:
    `This account has reached the Workers Free limit of 5 cron triggers per account. Upgrade to Workers Paid to increase this limit to 1,000 [code: 10072]`.
  - `cryptominingdeals-vendor-scraper` (`workers/vendor-scraper/wrangler.jsonc`, `0 */6 * * *`): Deploy aus demselben Grund nicht aktiviert (hätte den 6./7. Cron-Trigger benötigt).
  - **Konsequenz:** Solange kein Cron-Trigger aktiv ist, läuft der Remote-Oracle-Snapshot nach `6` Stunden (`~15:31 UTC` / `17:31 +02:00` am `2026-12-07`) ab, sodass `sitemap-models.xml` dann wieder fail-closed `0` URLs ausliefert.

---

## Was jetzt noch offen ist / vom Betreiber entschieden werden muss

1. **Cloudflare Cron-Limit (`[code: 10072]` – höchster Betriebs-Blocker):**
   - *Option A (empfohlen):* Cloudflare Workers Paid ($5/Monat) im Dashboard aktivieren und danach `npx wrangler deploy --config workers/oracle-cron/wrangler.jsonc` sowie `npx wrangler deploy --config workers/vendor-scraper/wrangler.jsonc` + Secrets ausführen.
   - *Option B (kostenfrei):* Im Cloudflare-Account (`040dc1e474d6767988c15b7eb222452c`) 2 ungenutzte Cron-Trigger anderer Projekte entfernen, damit die beiden CryptoMiningDeals-Crons in das `5`-Trigger-Limit passen.
   - *Option C (Workaround ohne Worker-Crons):* Zeitgesteuerten GitHub-Actions-Workflow (`.github/workflows/`) mit Repository-Secrets (`SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`) anlegen, der `run-oracle-snapshot.ts` und `run-vendor-scraper.ts` zyklisch ausführt.
2. **Zuständige Aufsichtsbehörde (`4` verbliebene `{{TODO_LEGAL}}`):** Konkrete Behördenbezeichnung für Zypern/DSGVO bzw. Gewerbeaufsicht nennen und vor Produktiv-Launch juristisch prüfen lassen.
3. **Optionale API-Keys für Vollbetrieb:** `COINGECKO_API_KEY` (für stabile Rate-Limits), `RESEND_API_KEY` (für E-Mail-Zustellung im Händler-Portal).
4. **GitHub-Sichtbarkeit prüfen:** `CryptoPioneer420/cryptominingdeals` ist laut API aktuell `public` (`private: false`). Falls das Repo privat bleiben soll, in GitHub Settings auf `Private` umstellen (einzelne Commits enthalten keine Secrets).
