# UI Trust-Badges — DE/EN Kurztexte (P1-BRIEF-02 Disclaimer-Teil)

- **Ticket:** P1-BRIEF-02 (Disclaimer-Teil) · Rework nach Checker FAIL (`checks/P1-BRIEF-02-check.md`)
- **Owner:** Side Desk → Gate: CMD Checker
- **Stand:** 2026-11-05 22:48 Asia/Nicosia · F4b + Badge-Label-Pflicht (R3 open_note)
- **Zweck:** Finale UI-Badge-Kurztexte DE/EN. Die Keys sind **UI-Badge-Keys, abgeleitet aus §5/P1-PUB-02** (Status `legit|suspect|scam` + Unterkategorie) — **nicht** das P1-PUB-02-Statusmodell selbst.
- **Scope:** Draft für Antigravity-UI; **kein Publish**, keine Live-Freigabe
- **Kanonische Copy-Quelle:** **diese Datei allein.** `phase1-antigravity-brief.md` §5a ist nur Spec/Pointer (keine zweite UI-Copy).
- **Regeln:** Keine Abmahn-/Garantie-Formulierungen; keine Liefer-, Escrow-, Refund-, Garantie-/Gewährleistungs- oder Qualitätszusage; Status = interne/evidenzgebundene Warnstufe, kein Rechtsurteil; Formulierungen als Hinweis/Bericht, keine Tatsachenbehauptung über Betrug ohne Primärbeleg; **keine Statusänderung der Vendor-Matrix** durch diesen Text.

---

## Schema: `badge_key` (F5)

Erweiterung der Vendor-Darstellung (Spec; Matrix-JSON unverändert in diesem Ticket):

```
vendor {
  …,
  status: legit | suspect | scam,   // bestehend (§5)
  badge_key: enum unten,            // NEU — UI-Unterkategorie
  evidence_urls[≥1],
  verified_at,                      // Asia/Nicosia
  …
}
```

**Erlaubte `badge_key`-Werte:**

| badge_key | status-Präfix-Regel |
|---|---|
| `legit` | nur wenn `status = legit` |
| `suspect:brand_auth_dispute` | nur wenn `status = suspect` |
| `suspect:unverified_official_claim` | nur wenn `status = suspect` |
| `suspect:unresolved_delivery_or_legal_claim` | nur wenn `status = suspect` |
| `scam:manufacturer_impersonation_warning` | nur wenn `status = scam` |

**Validierung:** Präfix vor dem ersten `:` (bzw. ganzer Key bei `legit`) **muss** zu `status` passen. Abweichung = ungültig → Badge nicht rendern, Label „unverifiziert“.  
**legit:** Badge `Geprüft`/`Checked` **nur zusammen mit dem sichtbaren Kurztext-Caveat** anzeigen (kein isoliertes Gütesiegel).

---

## Zuordnungsregel Vendor → `badge_key` (F4)

Keine neuen Fakten; nur Mapping aus bereits dokumentierten Notes/Belegen:

1. **`legit`** — `status=legit`; Caveat immer sichtbar.
2. **`suspect:brand_auth_dispute`** — **nur** wenn ein **direkt lesbarer** Hersteller- oder Rechteinhaber-Beleg die **exakte Domain** als unautorisierte Namens-/Logo-Nutzung bzw. bestrittene Autorisierung benennt. Ohne diesen Beleg **nicht** verwenden.
3. **`suspect:unverified_official_claim`** — (a) ungeklärter „Official“-/Autorisierungsanspruch **oder** (b) Fake-Listung in Community-Quellen, jeweils **ohne** direkt lesbaren Hersteller-/Rechteinhaber-Beleg zur exakten Domain. Label/Copy nennen beide Fälle („oder“); UI behauptet **keinen** Herstellerwiderspruch und schreibt **keinen** Official-Anspruch zu, wo die Matrix keinen gefunden hat (z. B. IceRiver.eu = nur Community-Fake-Listung).
4. **`suspect:unresolved_delivery_or_legal_claim`** — berichtete, ungeklärte Liefer-, Zustands- oder Rechtsvorwürfe (Nutzer-, Presse- oder Aggregatorberichte); Gegenposition anzeigen, soweit bekannt.
5. **`scam:manufacturer_impersonation_warning`** — nur bei originärer Hersteller-Fake-Domain-Warnung zur exakten Domain (§5-Obergrenze).

**Interne Mapping-Beispiele (Fixtures, keine Publikationsfreigabe, keine Matrix-Änderung):**

| Vendor (Matrix) | status | badge_key |
|---|---|---|
| CryptoMinerBros, Cryptohall24, MiningStore | legit | `legit` |
| Antminer Distribution Europe | suspect | `suspect:brand_auth_dispute` |
| OneMiners; Compass Mining | suspect | `suspect:unresolved_delivery_or_legal_claim` |
| goldshell.company; IceRiver.company | suspect | `suspect:unverified_official_claim` (Official-Claim belegt, kein Herstellerbeleg) |
| IceRiver.eu | suspect | `suspect:unverified_official_claim` (nur Community-Fake-Listung; **kein** Official-Claim in Matrix) |
| bitmain.us.com | scam | `scam:manufacturer_impersonation_warning` |

---

## Matrix (UI-Pflicht) — kanonische Strings

| badge_key | Badge DE | Badge EN | Kurztext DE (UI) | Kurztext EN (UI) | Beispiel (intern) |
|---|---|---|---|---|---|
| `legit` | Geprüft · kein Vorwurf | Checked · no open claim | Status „geprüft“ heißt nur: identifizierbarer Anbieter ohne uns vorliegenden offenen Vorwurf. **Keine** Liefer-, Escrow-, Refund-, Garantie-/Gewährleistungs- oder Qualitätszusage. Eigene Prüfung vor Kauf. | “Checked” only means: identifiable seller with no open claim in our sources. **No** delivery, escrow, refund, warranty, or quality guarantee. Do your own due diligence. | CryptoMinerBros, Cryptohall24, MiningStore |
| `suspect:brand_auth_dispute` | Verdacht · Marken-/Autorisierung | Suspect · brand/auth dispute | Hersteller oder Markeninhaber bestreitet Autorisierung bzw. Namens-/Logo-Nutzung (direkt lesbarer Beleg zur exakten Domain). Das ist **kein** belegter Betrug und **keine** Kaufempfehlung. Belege im Badge verlinken. | Maker/rights holder disputes authorization or name/logo use (directly readable evidence for the exact domain). **Not** proven fraud and **not** a buying recommendation. Link evidence on the badge. | Antminer Distribution Europe (`antminerdistribution.com`) |
| `suspect:unverified_official_claim` | Verdacht · ungeklärte Autorisierung/Fake-Listung | Suspect · unresolved auth/fake listing | Zu dieser Domain liegt ein ungeklärter „Official“-/Autorisierungsanspruch **oder** eine Listung als Fake in Community-Quellen vor; ein direkt lesbarer Hersteller- oder Rechteinhaber-Beleg fehlt in unseren Quellen. Das ist **kein** belegter Betrug und **keine** Kaufempfehlung. Wir behaupten **keine** Herstellerwarnung und schreiben keinen Official-Anspruch zu, wo keiner belegt ist. | An unresolved “official”/authorization claim **or** a community fake listing exists for this domain; our sources lack a directly readable maker/rights-holder statement. **Not** proven fraud and **not** a buying recommendation. We do **not** assert a manufacturer warning or an official claim where none is evidenced. | goldshell.company; IceRiver.company (Official-Claim); IceRiver.eu (Community-Fake-Listung, kein Official-Claim) |
| `suspect:unresolved_delivery_or_legal_claim` | Verdacht · ungeklärter Vorwurf | Suspect · unresolved claim | Es liegen berichtete, noch ungeklärte Liefer-, Zustands- oder Rechtsvorwürfe vor (Nutzer-, Presse- oder Aggregatorberichte). Gegenposition, soweit bekannt, anzeigen. **Kein** festgestellter Betrug; **keine** Garantie. | Reported delivery, condition, or legal claims remain unresolved (user, press, or aggregator reports). Show the counter-position when known. **Not** adjudicated fraud; **no** guarantee. | OneMiners; Compass Mining (Hosting-Streit, ungeklärt) |
| `scam:manufacturer_impersonation_warning` | Warnung · Hersteller-Fake-Domain | Warning · maker fake-domain | Der Hersteller warnt vor dieser Domain als unautorisierte Markenimitation. **Kein** Affiliate-Link. Wir behaupten damit weder Nichtlieferung noch Opferzahlen. Offizielle Domain des Herstellers bevorzugen. | The manufacturer warns that this domain impersonates its brand. **No** affiliate link. We do not assert non-delivery or victim counts. Prefer the maker’s official domain. | `bitmain.us.com` (BITMAIN Statement Regarding Fraudulent Websites) |

---

## UI-Copy Blocks (copy-paste; wortgleich zur Matrix)

### 1) `legit`

**DE — Badge:** `Geprüft · kein Vorwurf`  
**DE — Kurztext:** Status „geprüft“ heißt nur: identifizierbarer Anbieter ohne uns vorliegenden offenen Vorwurf. Keine Liefer-, Escrow-, Refund-, Garantie-/Gewährleistungs- oder Qualitätszusage. Eigene Prüfung vor Kauf.

**EN — Badge:** `Checked · no open claim`  
**EN — Kurztext:** “Checked” only means: identifiable seller with no open claim in our sources. No delivery, escrow, refund, warranty, or quality guarantee. Do your own due diligence.

### 2) `suspect:brand_auth_dispute`

**DE — Badge:** `Verdacht · Marken-/Autorisierung`  
**DE — Kurztext:** Hersteller oder Markeninhaber bestreitet Autorisierung bzw. Namens-/Logo-Nutzung (direkt lesbarer Beleg zur exakten Domain). Das ist kein belegter Betrug und keine Kaufempfehlung. Belege im Badge verlinken.

**EN — Badge:** `Suspect · brand/auth dispute`  
**EN — Kurztext:** Maker/rights holder disputes authorization or name/logo use (directly readable evidence for the exact domain). Not proven fraud and not a buying recommendation. Link evidence on the badge.

### 3) `suspect:unverified_official_claim`

**DE — Badge:** `Verdacht · ungeklärte Autorisierung/Fake-Listung`  
**DE — Kurztext:** Zu dieser Domain liegt ein ungeklärter „Official“-/Autorisierungsanspruch oder eine Listung als Fake in Community-Quellen vor; ein direkt lesbarer Hersteller- oder Rechteinhaber-Beleg fehlt in unseren Quellen. Das ist kein belegter Betrug und keine Kaufempfehlung. Wir behaupten keine Herstellerwarnung und schreiben keinen Official-Anspruch zu, wo keiner belegt ist.

**EN — Badge:** `Suspect · unresolved auth/fake listing`  
**EN — Kurztext:** An unresolved “official”/authorization claim or a community fake listing exists for this domain; our sources lack a directly readable maker/rights-holder statement. Not proven fraud and not a buying recommendation. We do not assert a manufacturer warning or an official claim where none is evidenced.

### 4) `suspect:unresolved_delivery_or_legal_claim`

**DE — Badge:** `Verdacht · ungeklärter Vorwurf`  
**DE — Kurztext:** Es liegen berichtete, noch ungeklärte Liefer-, Zustands- oder Rechtsvorwürfe vor (Nutzer-, Presse- oder Aggregatorberichte). Gegenposition, soweit bekannt, anzeigen. Kein festgestellter Betrug; keine Garantie.

**EN — Badge:** `Suspect · unresolved claim`  
**EN — Kurztext:** Reported delivery, condition, or legal claims remain unresolved (user, press, or aggregator reports). Show the counter-position when known. Not adjudicated fraud; no guarantee.

### 5) `scam:manufacturer_impersonation_warning`

**DE — Badge:** `Warnung · Hersteller-Fake-Domain`  
**DE — Kurztext:** Der Hersteller warnt vor dieser Domain als unautorisierte Markenimitation. Kein Affiliate-Link. Wir behaupten damit weder Nichtlieferung noch Opferzahlen. Offizielle Domain des Herstellers bevorzugen.

**EN — Badge:** `Warning · maker fake-domain`  
**EN — Kurztext:** The manufacturer warns that this domain impersonates its brand. No affiliate link. We do not assert non-delivery or victim counts. Prefer the maker’s official domain.

---

## Pflichtverhalten (UI)

1. Jedes Badge verlinkt `evidence_urls` + Prüfdatum (`verified_at`).
2. `scam:*` → keine Affiliate-/Monetarisierungs-Weiterleitung.
3. `suspect:*` → Phase 1 ohne Monetarisierung; **Unterkategorie sichtbar als DE/EN-Badge-Label** (nicht als Roh-`badge_key`-String).
4. Fehlende Evidenz → Label „unverifiziert“, kein positives Badge.
5. `legit`-Badge nur mit **sichtbarem** Kurztext-Caveat.
6. Keine Wörter wie „garantiert“, „trusted/verified purchase“, „sicherer Kauf“, „Escrow durch uns“, „wir haften“.

## Nicht-Ziele

- Kein Rechtsgutachten, keine Abmahnvorlage, kein Publish.
- Keine Änderung der Vendor-Matrix-Status durch diesen Text.
- Beispiele sind interne Fixtures aus P1-PUB-02 / Matrix, keine Publikationsfreigabe.
