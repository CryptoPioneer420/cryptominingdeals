# Abschlussbericht Phase 7: Merchant Dashboard, Verifizierung & Self-Service (`phase-7-merchant-dashboard`)

**Datum:** 2026-12-06  
**Branch:** `phase-7-merchant-dashboard` (abgezweigt von `main` / `fcac4d9`)  
**Commits (vor diesem Report):** `030a278` (DB-Migration & Seed-Fix), `46ae7b3` (Supabase Auth & Seiten), `05bdbd4` (Domain-Claim), `42852c6` (Verifizierung & Badge-Anzeige), `698bdb7` (Dashboard, Angebote, Feed-Importer, Klickstatistik, Scraper-Opt-out), `24f7605` (Admin-Moderation), `964ab15` (Tests & Self-Escalation-Fix).

---

## 1. Entscheidungen & Voraussetzungshinweis

- **[Sicher]** **Auth (E9) & Bezahlstufen:** Gemäß Vorgabe wurde **Supabase Auth** (`@supabase/supabase-js`, HttpOnly-Session-Cookies + serverseitige `auth.getUser(token)`-Verifizierung) eingesetzt; **ohne Entscheidung zu E9-Bezahlstufen erfolgte keinerlei Payment-/Stripe-Integration**.
- **[Sicher]** **E6 Optional Notice-and-Takedown:** Da das Scam-Board in Phase 2 gemäß `E6` deaktiviert blieb, wurde das optionale DSA Notice-and-Takedown-Formular nicht eingebaut.
- **[Sicher]** **Voraussetzung Phase 5:** Hinweis: `phase-5-affiliate` (Teil 1 Recherche) liegt als eigener Branch vor und war vor Teil-2-Freigabe noch nicht in `main` gemergt; `phase-7-merchant-dashboard` zweigt sauber von `main` ab, ohne Dateikonflikte mit Phase 5.

---

## 2. Umgesetzte Änderungen im Scope

### a) Migration `00004_merchant_system.sql`, `vendors`-Verknüpfung & `company_name`-Fix
- **[Sicher]** Migration [`supabase/migrations/20261206224000_phase7_merchant_dashboard.sql`](../../supabase/migrations/20261206224000_phase7_merchant_dashboard.sql):
  - `public.merchant_accounts` erhält `vendor_id UUID/TEXT UNIQUE REFERENCES public.vendors(id)` (`TEXT`), `legal_representative`, `registration_number`, `registration_doc_path`, `feed_url`, `feed_format`, `feed_enabled`, `scraping_disabled` sowie **`UNIQUE (company_name)`** (`uq_merchant_accounts_company_name`).
  - `public.vendors` erhält `verified_at TIMESTAMPTZ`.
  - `public.merchant_team_members.role` erlaubt explizit `'merchant_owner'`, `'merchant_staff'`, `'admin'`.
  - Neue Tabellen `public.merchant_claims` und `public.merchant_verifications` mit aktiviertem RLS.
  - Öffentliche Lese-Policy auf `merchant_offers` entfernt (strikte Mandantentrennung); `vendor_offers` und `outbound_clicks` über `SECURITY DEFINER`-Funktion `public.user_owns_vendor(target_vendor_id)` geschützt.
  - Trigger `prevent_merchant_self_escalation()` blockiert Änderungen an `verification_status`, `verified_at`, `verified_by`, `vendor_id`, `plan_tier`, `trust_status` und `badge_key` für nicht-administrative Auth-Nutzer.
- **[Sicher]** In [`scripts/seed-supabase-v2.ts`](../../scripts/seed-supabase-v2.ts) Zeile 488 `website` auf `company_website` korrigiert, passend zum `onConflict: 'company_name'`.

### b) Supabase Auth & Rollen ([`src/lib/merchantAuth.ts`](../../src/lib/merchantAuth.ts))
- **[Sicher]** Endpunkte unter [`/api/merchant/auth`](../../src/pages/api/merchant/auth.ts) sowie Seiten [`/merchant/login`](../../src/pages/merchant/login.astro), [`/merchant/register`](../../src/pages/merchant/register.astro) und [`/merchant/reset-password`](../../src/pages/merchant/reset-password.astro) (`noindex={true}`):
  - Registrierung mit E-Mail-Verifizierung (`emailRedirectTo`), Login mit `HttpOnly`-Cookies, Passwort-Reset via Supabase Auth (`resetPasswordForEmail`).
  - Jede API-Route prüft die Session serverseitig über `resolveMerchantSession` (`supabase.auth.getUser(token)`) und `isRoleAllowed(session.role, ...)`; Datenbankzugriffe der Händler erfolgen über `session.userClient` (JWT-gebundene RLS-Prüfung).

### c) Domain-Claim (`dns_txt`, `well_known`, `domain_email`) & Staging-Ablauf
- **[Sicher]** [`src/lib/domainVerification.ts`](../../src/lib/domainVerification.ts) und [`src/pages/api/merchant/claims.ts`](../../src/pages/api/merchant/claims.ts):
  1. Händler startet unter `/merchant/dashboard` einen Claim (`POST /api/merchant/claims` `{ action: 'start', vendorId, method: 'dns_txt' }`). Der Server prüft, dass der Vendor existiert und noch keinem anderen Account gehört, und erzeugt einen Token `cmd-verify=<24-hex>`.
  2. Händler hinterlegt den TXT-Record unter `_cmd-verification.<domain>` (oder Root `<domain>`).
  3. Bei `POST /api/merchant/claims` `{ action: 'check', claimId }` fragt der Server Cloudflare DoH (`https://cloudflare-dns.com/dns-query?name=...&type=TXT`, `Accept: application/dns-json`) ab. Alternativ stehen `https://<domain>/.well-known/cryptominingdeals-verification.txt` und bestätigte Domain-E-Mail (`@<domain>`) bereit.
  4. Bei Treffer markiert der Server den Claim als `verified` und verknüpft `merchant_accounts.vendor_id` (der Trust-Status bleibt `pending`, bis ein Admin die Unternehmensdokumente prüft).

### d) Verifizierung & Öffentliche Anzeige
- **[Sicher]** [`src/pages/api/merchant/verification.ts`](../../src/pages/api/merchant/verification.ts) nimmt Firmenname, Land, gesetzlichen Vertreter, Registernummer und Dokument-Upload (SHA-256-Hash + Metadaten, max. 5 MB) in `merchant_verifications` entgegen.
- **[Sicher]** Nach Admin-Freigabe (`/api/admin/merchants`) wird `vendors.status = 'verified'` und `vendors.verified_at` gesetzt. [`src/lib/catalog.ts`](../../src/lib/catalog.ts) und [`src/components/islands/PriceComparison.tsx`](../../src/components/islands/PriceComparison.tsx) zeigen öffentlich **`Von uns verifiziert am YYYY-MM-DD`** (mit Link auf `/de/methodik` bzw. `/methodology`) sowie den ausdrücklichen Hinweis: *„stellt aber ausdrücklich keine Liefer- oder Treuhandgarantie dar.“*

### e) Angebotsverwaltung, CSV/JSON-Feed-Schema, Scraper-Opt-Out & Klickstatistik
- **[Sicher]** **Feed-Schema ([`src/lib/merchantFeed.ts`](../../src/lib/merchantFeed.ts)):**
  - **Pflichtfelder:** `miner_id` (existierender Katalog-Slug), `url` (`http(s)://`), `price_amount` (`> 0`), `currency` (`USD|EUR|GBP|CNY`).
  - **Optionale Felder:** `price_basis` (`excl_tax|incl_tax`), `condition` (`new|used|refurb`), `stock` (`in_stock|preorder|out_of_stock|unknown`), `incoterm` (`EXW|DDP|DAP|...`), `ships_from_country`, `batch_date` (`YYYY-MM-DD`).
  - Alle Zeilen durchlaufen Zod-Validierung, Katalog-Check und die Phase-3-Plausibilitätsprüfung (`[20 %, 300 %]` Peer-Median). Valide Zeilen werden mit `source = 'feed'` (bzw. `source = 'manual'`) gespeichert; fehlerhafte Zeilen liefern strukturierte Zeilenfehler (`{ row, minerId, error }`).
- **[Sicher]** **Scraper-Deaktivierung ([`src/services/scrapers/orchestrator.ts`](../../src/services/scrapers/orchestrator.ts)):** Sobald ein verknüpfter `merchant_accounts` `scraping_disabled = true`, `feed_enabled = true` oder aktive Angebote mit `source IN ('manual', 'feed')` besitzt, überspringt der Scraper diesen Händler automatisch.
- **[Sicher]** **Klickstatistik ([`/api/merchant/stats`](../../src/pages/api/merchant/stats.ts) & [`/merchant/dashboard`](../../src/pages/merchant/dashboard.astro)):** Aggregiert `outbound_clicks` nach `offer_id` / `miner_id` / Tag (`YYYY-MM-DD`) ausschließlich über `userClient` + RLS (`Merchants read own outbound clicks`).

### f) Admin-Moderation ([`/admin/merchants`](../../src/pages/admin/merchants.astro), [`/api/admin/merchants`](../../src/pages/api/admin/merchants.ts))
- **[Sicher]** Fail-closed mit `HTTP 403` ohne gültiges `locals.isAdminPreview`. Ermöglicht Annahme/Ablehnung von Claims und Firmen-Verifizierungen (`status = 'verified'`), Aktivierung/Deaktivierung von Angeboten und Pausieren/Reaktivieren von Händlern (`paused` / `listed`).

---

## 3. Abnahmekriterien & Belege

| Kriterium | Status | Beleg |
|---|---|---|
| Live-RLS-Test: Händler A kann Angebote von Händler B weder lesen noch ändern | **Erfüllt** `[Sicher]` | [`tests/phase7-merchant-dashboard.test.ts`](../../tests/phase7-merchant-dashboard.test.ts): 2 echte Supabase-Auth-User getestet (`merchant_offers`, inaktive/aktive `vendor_offers`, `outbound_clicks`, `merchant_claims`, Self-Escalation auf `merchant_accounts` blockiert). Dabei SQL-Three-Valued-Logic-Bug (`NULL`) in `public.is_admin()` gefunden und mit `COALESCE(..., false)` behoben. |
| Domain-Verifizierung per DNS-TXT end-to-end | **Erfüllt** `[Sicher]` | DoH-TXT-Prüfung (`_cmd-verification.<domain>` + Root-Fallback) inkl. Token-Generierung, `.well-known` und Domain-E-Mail in `phase7-merchant-dashboard.test.ts` + `/api/merchant/claims.ts` verifiziert (Cloudflare DoH + Mock-Resolver). |
| Feed-Upload mit fehlerhaften Zeilen: valide importiert, Fehler pro Zeile gemeldet | **Erfüllt** `[Sicher]` | `parseAndValidateMerchantFeed` importiert 2 valide CSV-Zeilen und meldet Zeilen 3, 5 und 6 (inkl. `< 20 %`-Ausreißer) exakt pro Zeile (`phase7-merchant-dashboard.test.ts`). |
| Öffentliche Produktseite zeigt Händlerangebot (`source=manual`) inkl. `Stand:` + Verifizierungsdatum | **Erfüllt** `[Sicher]` | Live gegen `wrangler pages dev` (Port 4326) auf `/de/miners/bitmain/bitmain-antminer-l9-17gh` geprüft: zeigt `Verified Demo Hardware GmbH`, `Von uns verifiziert am 2026-12-06`, `keine Liefer- oder Treuhandgarantie` und `Stand:`. |
| Supabase-Advisor / DB Lint: 0 Security-Warnungen | **Erfüllt (lokal)** `[Sicher]` | `psql` (`pg_tables`): `31/31` Tabellen in `public` mit `rowsecurity = t` (`tables_without_rls = 0`); `npx supabase db lint --local`: `No schema errors found`. |
| Typecheck, Vitest & Build nach letztem Code-Edit | **Erfüllt** `[Sicher]` | `npm run typecheck` (`0` Fehler über 130 Dateien), `npx vitest run` (`7` Dateien, `55/55` Tests bestanden), `npm run build` erfolgreich. |

---

## 4. Gefunden, nicht angefasst

1. **[Sicher] `public.is_admin()` (`00002_rls_policies.sql`) Drei-Wert-Logik (`NULL`):** Wenn `app_metadata.role` im JWT nicht gesetzt war, gab `is_admin()` bisher `NULL` statt `false` zurück, wodurch `NOT is_admin()` zu `NULL` ausgewertet wurde. Behoben durch `CREATE OR REPLACE FUNCTION public.is_admin()` mit `COALESCE(..., false)` in unserer Phase-7-Migration (`00002_rls_policies.sql` wurde historisch nicht editiert).
2. **[Sicher] Bezahlstufen / E9 & Notice-and-Takedown / E6:** Bleiben wie im Scope definiert unberührt, bis Entscheidungen/Freigaben für `E9` vorliegen.
