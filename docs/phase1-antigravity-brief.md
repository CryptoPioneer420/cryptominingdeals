# Phase 1 — Antigravity Brief (Draft)

Status: ready for check (P1-BRIEF-02 Final REWORK RF1–RF4) · Owner: CMD Chief (Koordination) · Disclaimer/Hygiene: Side Desk · Stand: 2026-11-05 22:55 Asia/Nicosia · Brief-PASS ≠ Produktions-/Publikationsfreigabe · production_release=false
Phase-1 Brief Owner: CMD Chief (Koordination) · Abschnitte: Market Intel / Mining Math · Skeleton: CMD Ops · Delta P1-MATH-02 / P1-VEND-03 / Disclaimer: Side Desk (kein Full-Rewrite)
Quellen: Phase-0/1-Dossiers mit PASS (board.md, checks/); Delta-Checks P1-MATH-02, P1-VEND-03, P1-BRIEF-02.
Pfadbasis: dokumentrelativ zu dieser Datei unter `docs/` (Belegpfade ohne `docs/`-Präfix; Skripte als `../scripts/...`). Markdown-Links bleiben unverändert.
Hinweis: OPS schreibt Abschnitte nur gezielt; kein Full-Rewrite fremder Inhalte.

## Inhalt

0. Ziel & Scope (CMD Chief)
1. Ziele vs. AsicMinerValue (AMV) — Market Intel
2. Datenmodell + Hydro — Mining Math
3. API-Stack — Mining Math (+ P1-MATH-02 ENG Delta)
4. Formeln — Mining Math · Gate P1-PUB-01 (+ Solo-Poisson Delta)
5. Vendor-Trust — Market Intel · Gate P1-PUB-02 (+ Matrix 32 via P1-VEND-03)
5a. UI-Disclaimer-Matrix (Badges DE/EN) — Side Desk · P1-BRIEF-02 (Pointer/Spec; Copy nur Scratch)
6. Monetization — Market Intel
7. Scraper / Flow — Mining Math (+ P1-VEND-03 BT-Workaround)
8. Publish-Gates (+ MATH-02 / VEND-03 / BRIEF-02)
9. Definition of Done — CMD Chief / CMD Checker

## 0. Ziel & Scope
_Owner: CMD Chief · OPS-Hygiene Fix R3 2026-11-05 21:52 Asia/Nicosia (kein Research, Scope-Klarstellung)_

**Produkt:** cryptominingdeals.com — ASIC-Mining-Hardware-Marktplatz + Rentabilitätsrechner; Wettbewerbsbezug AsicMinerValue.com (AMV) nur als Benchmark, nicht als unveränderter Vollumfang.

**Phase-1-Ziel für Antigravity (Gemini) / Google Flow:** Aus den Phase-0-PASS-Dossiers ein **eng begrenztes, buildbares Spec** ableiten — keine neue Marktrecherche in diesem Brief.

### Änderung gegenüber R1 (explizit)
R1 formulierte den Build-Scope noch pauschal („AMV-Lücken schließen“, vier allgemeine Muss-Punkte). **R3 reduziert den Scope:** Phase-1-MUSS ist nur noch das, was in §1/§4/§6 als MUSS markiert ist — insbesondere Monetization **M1–M4**. Sensitivität, Lieferzeit-ROI und automatische Landed-Cost-Szenarien sind **nicht** stillschweigend Phase 1, sondern Phase 2 / out of Phase-1 Build.

### Phase-1-MUSS (verbindlich, abgestimmt auf §6 M1–M4 und Spec §§1–7)

**A. Rechner / Daten (Mining Math — §§2–4, §7)**
1. Profitability-Snapshot mit belegtem Formel-/API-Stack (BTC sowie Merged Mining LTC+DOGE; Hydro-Felder aus §2), inkl. Freshness-/fail-closed-Gates aus §3/§4.
2. Jede angezeigte Profit-/Netto-/ROI-Zahl nur bei gültigen Inputs; sonst keine aktuelle Zahl (siehe §4 F03).

**B. Trust / Vendor (Market Intel — §5; Gate P1-PUB-02)**
3. Deal-/Vendor-Layer mit Trust-Status `legit|suspect|scam`, Belegpflicht, Quellenlink, Prüfdatum, Caveat — keine Labels ohne Evidenz.

**C. Monetization-Darstellung — genau M1–M4 (§6)**
4. **M1** Affiliate-Outlink am Link selbst kennzeichnen („Affiliate-Link“); Ziel-Domain sichtbar; keine erfundene Vergütungshöhe.
5. **M2** Bezahlte Platzierung getrennt vom organischen Listing als „Anzeige / bezahlte Platzierung“; Zahlung beeinflusst organisches Ranking nicht.
6. **M3** Trust-Badges sind nicht kaufbar; Bezahl-/Affiliate-Felder ändern weder Trust-Status noch Warnung/Quellen.
7. **M4** Trust-/Warnhinweise nur evidenzgebunden nach §5; fehlende Evidenz = „unverifiziert“; `scam` ohne Affiliate-Weiterleitung; `suspect` in Phase 1 ohne Monetarisierung + quellengestützter Warnhinweis.

**D. ETL / Scraper (§7)**
8. ETL/Scraper-Blueprints (Google Flow) aus den Shop-Architektur-Vorlagen — im Rahmen der Phase-1-Datenfelder, ohne Publish-Freigabe.

**E. Landed-Cost-Metadaten (Darstellung, §1 Z4)**
9. Pro Angebot vorhandene Metadaten anzeigen: Incoterm (DDP/DAP/EXW/unbekannt), Versandland, VAT inkl./exkl.; fehlende Werte als „unbekannt“.

### Ausdrücklich AUS Phase 1 / Phase 2 (out of Phase-1 Build)
- Sensitivitätsinputs, -UI und -Berechnung (Difficulty-/Preis-/Stromtarif-Deltas).
- Lieferzeit-ROI inkl. Eingabefeld, UI und Berechnung; Downtime-/RMA-/Wiederverkaufswert-Szenarien.
- Automatische Landed-Cost-/Zollberechnung und Landed-Cost-Szenario-Rechner (Metadaten-Anzeige bleibt MUSS, siehe E.9).
- Vendor-Abos, Take-rate/Commission-Abrechnung, Checkout/Order/Escrow, Deal-Alerts, Self-Serve-Bannerverkauf (Roadmap §6).
- Frontend-Pixel-Polish, Live-Checkout, Rechtsgutachten, Publikation der R2-Händlerlabels, ungeprüfte Händler ohne Beleg.

### DoD dieses Briefs
Abschnitte 1–7 konsistent und belegt; Publish-Gates **P1-PUB-01, P1-PUB-02, P1-MATH-02, P1-VEND-03, P1-BRIEF-02 (Disclaimer)** Checker-PASS (Evidence/Policy bzw. jeweiliger Scope); **Brief-PASS ≠ Produktions-/Live-Publish-Freigabe** (§8/§9). Antigravity baut nur den oben genannten MUSS-Umfang.

**Quellenwurzel (dokumentrelativ):** `market-research.md`, `vendor-matrix.md`, `mining-math-and-apis.md`, `checks/`.


## 1. Ziele vs. AsicMinerValue (AMV)
Quelle: [Teardown](market-research.md#teardown), [Pain Points](market-research.md#pain-points) (P0-01, P0-02) · Owner: Market Intel
<!-- MI:BEGIN §1 (Market Intel) -->
_Owner: Market Intel · Bearbeitung: Fix F01–F03 zur erneuten Prüfung; kein Abschnitts-PASS · Stand: 2026-11-05 21:46 Asia/Nicosia_
Basis: [Teardown](market-research.md#teardown) (P0-01 PASS, [Check](checks/P0-01-check.md)), [Pain Points](market-research.md#pain-points) (P0-02 PASS, [Check](checks/P0-02-check.md)). Keine neue Recherche.

**Was AMV belegt kann (Benchmark, nicht unterbieten):** Live-Profit/ROI je Miner inkl. eigenem Strompreis/Währung („updated every minute“), tiefe Spec-Tabellen, Vendor-Offers mit Order-Workflow, Vendor-Directory mit „Trusted vendor“, Multilingual, FR-Legal/DSA-Oberfläche. Quellen: https://www.asicminervalue.com/ · https://www.asicminervalue.com/how-ordering-works · https://www.asicminervalue.com/legal

**Belegte Beobachtungen / Nutzerberichte → Ziele mit explizitem Scope:** „Ziel“ bedeutet nicht automatisch Phase-1-MUSS. Nur als Phase-1-MUSS markierte Anforderungen sind zu bauen; Roadmap-Ziele benötigen eine spätere freigegebene Spezifikation. Keine pauschalen Konkurrenzvorwürfe.

| # | Beobachtung / Quellenumfang | Scope / Build-Entscheidung |
|---|---|---|
| Z1 | Profit-Inputs ohne benannte Feed-Quelle (FAQ nennt nur Input-Arten; NiceHash nur als HTML-Indiz) — [Teardown](market-research.md#teardown) | **Phase-1-MUSS:** Jede Profit-Zahl zeigt Quelle, Abrufzeit, Blockhöhe/Snapshot-ID und Freshness-Status (Mechanik §3/§4, Mining Math). |
| Z2 | Nutzer melden springende/abweichende AMV-Profite (Pain Points #5–7, Reddit; Nutzeraussagen) | **Phase-1-MUSS:** Datenstand und Prognosevorbehalt anzeigen, keine Garantie-Sprache. **AUS Phase 1:** Sensitivitätsinputs, Szenario-Spanne/-UI und Sensitivitätsberechnung (Difficulty-/Preis-/Stromtarif-Deltas) sind ausschließlich Roadmap/Phase 2, keine Umsetzung in diesem Build. |
| Z3 | AMV-FAQ berücksichtigt Lieferzeit ausdrücklich: „ROI = Time to release date + Delivery time + Number of days to break even.“ Vorhandener Snapshot [vorhandener FAQ-Snapshot](_scratch/faq.html), Quelle https://www.asicminervalue.com/faq. Nutzerberichte #23–28/#31 betreffen Ausfall/RMA/Wertverfall, belegen keine pauschale AMV-Auslassung. | **AUS Phase 1 / nur Roadmap Phase 2:** Lieferzeit-ROI inkl. Eingabefeld, UI und Berechnung sowie Downtime-/RMA-/Wiederverkaufswert-Szenarien. Keine implizite Phase-1-Build-Anforderung aus dem historischen AMV-Zitat; keine Formelergänzung zu §4. Keine bewiesene AMV-Funktionslücke behauptet. |
| Z4 | Landed Cost unklar: Zoll/DDP/Versand nicht im Preis (Pain Points #12, #20, #32, #35) | **Phase-1-MUSS (Darstellung vorhandener Metadaten):** Pro Angebot: Incoterm (DDP/DAP/EXW/unbekannt), Versandland, VAT inkl./exkl.; Fehlende Werte als „unbekannt“. Automatische Landed-Cost-/Zollberechnung ist nur Phase-2-Roadmap, kein Phase-1-MUSS. |
| Z5 | „Trusted/Verified“ ohne öffentlich verlinkten Labelbeleg und ohne Escrow; laut Nutzern bleiben Scam-Händler gelistet (#1–3; AMV: Verified = Identitäts-/Zahlungsdetail-Check, keine Liefergarantie) | **Phase-1-MUSS:** Vendor-Trust-Layer mit Belegpflicht und Statuskriterien (§5); kein Label ohne verlinkte Quelle. |
| Z6 | Marken-Klone/Fake-Shops, inkl. AMV-Klon asicminersvalue.com (#4, #9–10, #12–14) | **Phase-1-MUSS:** Evidenzgebundene Domain-/Impersonation-Warnungen auf Outbound-Links (§5), Hinweis „offizielle Domain laut Hersteller“. |
| Z7 | Paid „Recommended“ verschiebt Ranking (offengelegt) — [Monetization](market-research.md#monetization) | **Phase-1-MUSS:** Bezahlung verändert die organische Sortierung nicht; bezahlte Platzierung separat und klar gekennzeichnet (§6). |

**Positionierung (Ableitung, kein beobachteter Fakt):** cryptominingdeals.com = transparenter Rechner + belegter Händler-Trust + Landed-Cost-Ehrlichkeit statt reinem Katalog. Ob Nutzer das honorieren, ist nicht gemessen.

**Nicht aus den Dossiers ableitbar:** AMV-Traffic, Conversion, Vendor-Abo-Preise (hinter Login, P0-04-Lücke).
<!-- MI:END §1 -->

## 2. Datenmodell + Hydro
Quelle: [Mining-Math-Dossier #hydro](mining-math-and-apis.md#hydro), P0-07 PASS · Owner: Mining Math

_Mining Math Pflicht-Fixes F03/F04 (eigene Sektionen): ready for check · 2026-11-05 21:47 Asia/Nicosia; nur Spec, kein Implementierungs-/Produktions-PASS._

**Build-Spec (Destillat, keine neue Recherche):** Gerät/Variante und Händlerangebot getrennt modellieren. Hashrate mit expliziter Einheit/Algorithmus, Wall-Power in W, Efficiency samt Einheit; keine Verwechslung TH/GH/MH. Herkunft pro Spezifikationssatz (`source_urls`, `verified_at`); unbekannte Werte nach dem folgenden feldweisen Vertrag behandeln, niemals pauschal `null` oder erfundene Defaults einsetzen. Angebote brauchen Preis/Währung/Verfügbarkeit und eigenen Datenstand; Trust-Layer gehört ausschließlich §5.

**Hydro-Feldkatalog (nicht alle Felder sind Schema-required):** `cooling_type=air|hydro|immersion`, `hashrate_nominal`, `hashrate_unit`, `power_w`, `efficiency_j_per_th` + `efficiency_unit`, `inlet_temp_range_c`, `outlet_temp_c`, `flow_rate_l_min`, `coolant_type[]`, `pressure_bar`, `pipe_connector_spec`, `heat_reuse_potential_kw`, `dry_cooler_or_cdu_required`, `voltage`, `phase`, `noise_db`, `rack_form_factor`, `pue_overhead_factor`, Gewicht/Abmessungen. JSON-Schema Draft 2020-12 im Dossier übernehmen; für Scrypt keine SHA-256-Effizienz-Einheit suggerieren.

### F04 — feldweiser Hydro-Vertrag (Schema unverändert)

**Normative Übernahmeregel:** Draft-2020-12-JSON-Schema im [Dossier](mining-math-and-apis.md#hydro) ist der Basisvertrag. **R** = required/non-nullable: fehlt, unbekannt, `null`, falscher Typ oder verletzte Constraint → Datensatz **reject/quarantine**, nicht als valide Gerätespec weiterreichen. **O** = optional/non-nullable: unbekannt → Property **omit**; ausdrücklich geliefertes `null`, falscher Typ oder verletzte Constraint → **reject**, nicht still in omit umwandeln. **N** = optional/nullable: unbekannt → `null` oder omit (bevorzugt `null`, wenn explizit unbekannt erfasst); falscher Nicht-null-Typ/Constraint → **reject**. Zahlen müssen JSON-finite sein, bool ist kein number/integer; keine implizite String-zu-Zahl-Konvertierung. Rohdaten im Quarantänebeleg erhalten.

| Feld | Modus bei unbekannt | Schema-Typ / vorhandene Schema-Constraint | Einheit / Bedeutung |
|---|---|---|---|
| `model` | O: omit | string | Modellname |
| `manufacturer` | O: omit | string | Herstellername |
| `algorithm` | O: omit | string; enum SHA-256, Scrypt, other | Algorithmus |
| `cooling_type` | R: reject | string; enum air, hydro, immersion | Kühlung |
| `hashrate_nominal` | R: reject | number >0 | Nennwert; Einheit aus hashrate_unit |
| `hashrate_unit` | O: omit | string; enum H/s, TH/s, GH/s, MH/s | Hashrate-Einheit |
| `power_w` | R: reject | number >0 | W an der Wand |
| `efficiency_j_per_th` | R: reject | number >0 | historischer Feldname; tatsächliche Einheit aus efficiency_unit |
| `efficiency_unit` | O: omit | string; kein Schema-enum | J/TH für SHA-256 bzw. J/GH für Scrypt |
| `inlet_temp_range_c` | O: omit | array mit genau 2 number-Elementen | °C, [min,max] |
| `outlet_temp_c` | N: null/omit | number oder null | °C |
| `flow_rate_l_min` | O: omit | oneOf number oder array mit genau 2 number-Elementen | L/min, Einzelwert oder [min,max] |
| `coolant_type` | O: omit | array aus string; keine minItems im Schema | Kühlmittelbezeichnungen |
| `pressure_bar` | N: null/omit | number oder null | bar; Hersteller-Maximum, wenn so belegt |
| `pipe_connector_spec` | N: null/omit | string oder null | z. B. OD10 mm |
| `heat_reuse_potential_kw` | O: omit | number; keine Schema-Untergrenze | kW, Schätzung gesondert kennzeichnen |
| `dry_cooler_or_cdu_required` | O: omit | boolean | Externe Kühlung erforderlich; unbekannt ist nicht false |
| `voltage` | O: omit | string | V, Bereich als String; keine erfundene Nennspannung |
| `phase` | O: omit | integer ≥1 | Anzahl Phasen; kein maximales Schema-Limit |
| `noise_db` | N: null/omit | number oder null | dBA; Messbedingungen mitführen |
| `rack_form_factor` | N: null/omit | string oder null | z. B. 2U |
| `pue_overhead_factor` | O: omit | number ≥0 | additiver Anteil, 0.05 = 5 % |
| `net_weight_kg` | N: null/omit | number oder null | kg |
| `dimensions_mm` | N: null/omit | string oder null | L×B×H in mm |
| `source_urls` | O: omit | array aus string, format uri | Herkunfts-URLs |
| `verified_at` | O: omit | string; kein date-time-format im Schema | Prüfzeit |

**Zusätzliche Produktvalidierung, nicht bereits vorhandene Schema-Constraints:** Vor Berechnung sind `algorithm`, `hashrate_unit`, passende `efficiency_unit` und belegte Herkunft (`source_urls` nicht leer, URI-Prüfung aktivieren; `verified_at` als ISO-8601 mit Zone) erforderlich; nach Schema valides Omission ist sonst **incomplete/not_calculable**, nicht bereits schema-invalid. `other` hat bis zu explizitem Algorithmusadapter keine Profit-Rechnung. SHA-256-Effizienz in J/TH und Scrypt in J/GH normalisieren; Effizienz muss innerhalb der belegten Hersteller-Toleranz zu W/H passen, sonst Konflikt statt stiller Überschreibung. Ohne belegte Toleranz keine automatische Gleichheitszertifizierung.

Zusätzliche physikalische Plausibilitätsprüfung: Temperaturbereiche aufsteigend, Werte >−273.15 °C; Flow >0 und Bereiche aufsteigend; Druck, Wärmeleistung und Noise ≥0, Gewicht >0, Abmessungen als drei positive mm-Werte, bekannte Strings nicht leer. Diese Grenzen stehen **nicht** im Basisschema. `heat_reuse_potential_kw` bei Schätzung höchstens power_w/1000; höhere Werte benötigen abweichendes, ausdrücklich modelliertes System, nicht stille Übernahme. Keine universellen Hersteller-Grenzwerte erfinden. Hydro-Overhead unbekannt → keine „inkl. Kühlung“-Nettozahl; zusätzliche, sichtbar als Annahme deklarierte Nutzereingabe darf einen getrennten Szenarioinput liefern, nicht die Gerätespec fälschen. Fehlende optionale Temperatur-/Flowwerte blockieren nicht den ganzen Katalog, aber eine Infrastruktur-Eignungszusage. Herkunfts-/Annahmenmetadaten getrennt vom unveränderten Schema führen; dessen `additionalProperties` ist nicht verboten, dennoch kein unbekanntes Feld still für Berechnungen verwenden.

**Belegte Referenzvarianten:** S21 Hyd 335 TH/s / 5104 W, Einlass 20–50 °C, 8–10 L/min, ≤3.5 bar, OD10, 380–415 V dreiphasig; S19 XP Hyd 293 TH/s / 5567 W; L9 Hyd 2U 27 GH/s / 5670 W. Technische Betriebsbedingungen statt bloß Hashrate/Preis anzeigen. Externe CDU/Dry-Cooler-Kosten berücksichtigen.

**Modellierung Wärme/Kühlung:** additive Overhead-Konvention aus Dossier `energy_effective = W×24/1000×(1+overhead)`; dort `pue_overhead_factor=0.05` bedeutet 5 % Zusatz, nicht PUE=0.05. Wärmepotenzial `power_w×0.95/1000` kW ist eine Annahme, kein gemessener nutzbarer Wärmeverkauf; Wärmeerlös nur optional mit explizitem Tarif/Nutzungsgrad.

**Lücken:** M63S nicht gegen Hersteller-Primärseite verifiziert; S21 XP Hyd nur Distributor/WebSearch-Snapshot ohne gespeicherten Primärbeleg. Kein automatisches Übernehmen dieser Werte als „manufacturer_verified“; Outlet-Temperatur/Noise/Rackform häufig unbekannt.

## 3. API-Stack
Quelle: [Dossier #apis](mining-math-and-apis.md#apis), P0-05 PASS; [P1-PUB-01 Quellenentscheidung](mining-math-and-apis.md#doge-source-decision) · Owner: Mining Math

_Mining Math R2-Rest-Fixes §3: ready for check · 2026-11-05 21:53 Asia/Nicosia; nur Spec, kein Implementierungs-/Produktions-PASS._

| Zweck | Primäradapter / öffentliche Referenzen | Wichtige Einschränkung |
|---|---|---|
| USD-Coinpreise | CoinGecko; Kraken / Coinbase / CoinPaprika als Abgleich | Unterschiedliche Preisaggregation; Auth-/Lizenz-/Rate-Limits aus Dossier, Keyless nicht als Produktions-SLA |
| BTC Difficulty/Hashrate | mempool.space; Blockchair / blockchain.info als Abgleich | Difficulty und gemittelte Hashrate nicht vermischen |
| LTC Difficulty | litecoinspace.org; WTM / Blockchair zum Abgleich | Quellen-/Input-Snapshot beibehalten |
| DOGE Difficulty | **Blockchair Stats mit best_block_height/hash/time** | Verbindliche Fallback-/Freshness-Policy siehe §4; unabhängiger BlockCypher-Header-Abgleich |
| Rewards | WTM-Felder + blockbezogener DOGE-Subsidy-Beleg | Subsidy von optionalen Fees trennen; Höhe/Datenstand speichern |
| Referenzrechner | WhatToMine JSON; Blockchair als unabhängige Netzwerkdaten-Referenz | Blockchair ist kein eigenständiger Profit-Rechner; Formelvergleich und Quellenabweichung separat |

Pro Snapshot unveränderliche Rohantwort + SHA-256 sowie Abrufzeit, Quellenzeit, Höhe/Hash, Einheit/Semantik und Qualitätsstatus speichern. API erreichbar ≠ Freshness/kommerzielle Freigabe. USD/USDT nicht implizit identisch setzen. Gemeinsame Berechnungsinputs als versionierten Snapshot referenzieren.

### F03 — verbindliche Aktualisierung / Ausfallverhalten (Soll für Produktion)

**Statusabgrenzung:** Die folgenden Takte/TTLs sind neue normative **Phase-1-Build-Anforderungen**, keine gemessenen Provider-SLAs und **keine Behauptung bereits implementierter Poller, Überwachung oder Tests**. Nur schon im Dossier verifizierte Endpunkte verwenden. Zentral serverseitig pollen/cachen, nicht je Webseitenbesucher. Erneuter HTTP-200-Abruf setzt Quellenzeit/Cache-Alter nicht künstlich zurück.

| Pflichtinput | Primär / qualifizierter Fallback | Soll-Polltakt | Fresh-TTL | stale / hard stale |
|---|---|---:|---:|---|
| BTC/LTC/DOGE USD-Preise | CoinGecko Simple Price, gebündelt; dann Kraken Public Ticker derselben USD-Paare | 60 s; Kraken unabhängiger Abgleich alle 120 s | ≤180 s | >180 bis 600 s stale; >600 s hard stale |
| BTC Difficulty | mempool.space mining/hashrate/3d currentDifficulty; WTM coins/1.json | 180 s; WTM-Abgleich ebenfalls 180 s | ≤360 s | >360 bis 900 s stale; >900 s hard stale |
| LTC Difficulty | litecoinspace.org mining/hashrate/3d currentDifficulty; WTM coins/4.json | 180 s; WTM-Abgleich ebenfalls 180 s | ≤360 s | >360 bis 900 s stale; >900 s hard stale |
| BTC/LTC Block-Reward | WTM coins/1.json und coins/4.json im selben Abgleich | 180 s | ≤360 s | >360 bis 900 s stale; >900 s hard stale |
| DOGE Difficulty / Subsidy | Blockchair / BlockCypher und Policy in §4; DOGE-Subsidy höhenbezogen 10000, nicht als neu abgefragter Feed vortäuschen | 180 s gemäß P1-PUB-01 | 240 s und Höhenfenster §4 | 240/600 s und Blockgrenzen §4 bleiben maßgeblich |

TTLs prüfen **Abrufalter UND verfügbares Provider-/Cache-Alter**, älterer Wert entscheidet; bei Zeit in der Zukunft >30 s Qualitätsfehler/Quarantäne bis Uhr-/Quellenklärung. `source_updated_at` fehlt → als unbekannt zeigen, HTTP Date ist kein Ersatz. Ein Feed ohne Quellenzeit (z. B. Ticker) ist nur **fresh-observed** qualifiziert: innerhalb seiner Fresh-TTL erneut erfolgreich abgerufen **und** unabhängige zweite Quelle innerhalb derselben TTL bestätigt den Wert/Kontext; sonst unconfirmed und keine Live-Berechnung. Quellenspezifische Zeitdefinition dokumentieren, keine nicht vorhandenen Felder behaupten.

**Preis-Failover:** CoinGecko und Kraken per Coin vergleichen: `abs(P1−P2)/P1` ≤5 %; >5 % = conflict, nicht mitteln, Coin-Netto/ROI aussetzen. Bei CoinGecko-Ausfall darf Kraken nur mit innerhalb 180 s gültigem letztem unabhängigen CG-Abgleich weiterlaufen; danach kein unbestätigter Dauer-Fallback. Coinbase ist zwar als Preisquelle belegt, aber kein automatisch neu hinzuerfundener dritter Pollpfad in diesem Build. Null/negative Preise oder falsches Coin-/USD-Paar → reject. Keine stille USDT-zu-USD-Konversion.

**BTC/LTC-Failover — getrennte numerische Kontextregeln (Soll-Adapterprüfung, nicht implementiert):** WTM `timestamp`, `last_block`, `difficulty` und Reward pro Coin zusammen aus derselben Antwort versionieren; `lagging=false` genügt nicht. Für BTC/LTC wird hier ausdrücklich **numerischer zeitnaher Cross-Check**, nicht Gleichhöhen-/Headerverifikation behauptet. Zeit-/TTL- und Gesamtsnapshot-Regeln aus §3/§4 gelten zusätzlich; Gleichheit zweier Werte allein beweist weder Chain-Tip noch aktuelle Reward-Gültigkeit.

- **BTC:** Nur belegte Wege: mempool.space `/api/v1/mining/hashrate/3d` Feld `currentDifficulty` gegen WTM `/coins/1.json` Feld `difficulty`. Beide positiven D-Werte müssen in derselben höchstens 20-s-Abfragerunde erfolgreich erfasst sein; normierte Differenz `100×abs(D_mempool−D_WTM)/D_mempool` **≤0.001 %**. >0.001 % = conflict → keine aktuelle BTC-Netto-/ROI-Zahl; kein Mittelwert, kein verzögerter Wechsel erst an Hard-TTL. WTM-Quellenzeit/-Höhe müssen vorhanden, plausibel und gegenüber dem letzten akzeptierten WTM-Snapshot nicht rückläufig sein; bei fehlendem Kontext unconfirmed/fail-closed. `currentDifficulty` ist belegt, aber der genannte mempool-Endpunkt liefert im Dossierbeleg keinen atomar gekoppelten Tip-Header; daher daraus weder Header-/Hashgleichheit noch einen exakt gemessenen BTC-Höhenrückstand ableiten. **BlockCypher BTC entfällt vollständig als Verifiziert-Claim und als Pflichtabhängigkeit.** Der [Dossier-BlockCypher-Detailblock](mining-math-and-apis.md#blockcypher-chain-endpoint) enthält eine konkrete LTC-Stichprobe; sein generisches URL-Muster ersetzt keinen BTC-Beleg.
- **LTC:** litecoinspace.org `/api/v1/mining/hashrate/3d` Feld `currentDifficulty` gegen WTM `/coins/4.json` Feld `difficulty`, ebenfalls dieselbe höchstens 20-s-Abfragerunde und `100×abs(D_litecoinspace−D_WTM)/D_litecoinspace` **≤0.001 %**; darüber conflict/fail-closed, nicht mitteln. Zusätzlich ausschließlich belegter BlockCypher-LTC-Weg `/v1/ltc/main` Feld `height` als Höhen-Plausibilitätscheck alle 180 s: **0 ≤ height_BlockCypher−last_block_WTM ≤2**. Negativer Abstand oder >2 = unconfirmed → keine aktuelle LTC-/Merged-Netto-/ROI-Zahl; erforderliche Höhe fehlt ebenfalls fail-closed. Das ist bewusst eine numerische Toleranz-/Konfliktregel plus Höhenfenster, **keine** Behauptung gleicher Blockheader. Keine LTC-Header-Endpunkte oder nBits-Unterstützung werden als verifiziert vorausgesetzt.
- **Kontextwechsel/Fallback beider Netze:** Sobald D oder WTM-Reward gegenüber dem zuletzt akzeptierten Snapshot wechselt, bisherigen Cross-Check invalidieren und Live-Zahl aussetzen; Freigabe erst nach **zwei aufeinanderfolgenden regulären 180-s-Runden**, die jeweils obige Coin-Regeln erfüllen und denselben neuen D-/Reward-Zustand innerhalb 0.001 % D-Toleranz bestätigen. WTM-Reward bleibt mit eigener Höhe/Quellenzeit gekoppelt; alte Rewards nicht in neue D-Snapshots kopieren. Beim Erststart ebenso zwei erfolgreiche Runden vor Live-Anzeige. Diese konservative Übergangsregel ist keine bewiesene Epoch-/Halving-Erkennung oder Header-Validierung; bei nicht eindeutig zugeordnetem Reward-/Quellenkontext weiter fail-closed. Nach Primärfeed-Ausfall darf WTM **nur unveränderte** D-/Reward-Werte des zuletzt bestätigten Zustands liefern und nur bis zum Ablauf des letzten unabhängigen Abgleichs nach 360 s; neuer Zustand ohne Primärbestätigung wird nicht veröffentlicht. Blockchair BTC/LTC bleibt kein regelmäßiger automatischer Fallback (DOGE-Testquota). DOGE-Header-/Konfliktregeln in §4 unverändert.

**Beleggrenze:** [Dossier APIs](mining-math-and-apis.md#apis) belegt mempool-/litecoinspace-D-Felder und WTM-Netzwerte; WTM-Höhen/-Zeitfelder liegen in den schon vorhandenen [BTC-Rohdaten](../scripts/mining-math/samples/whattomine_btc.bin) und [LTC-Rohdaten](../scripts/mining-math/samples/whattomine_ltc.bin). [BlockCypher-LTC-Rohdaten](../scripts/mining-math/samples/blockcypher_ltc.bin) belegen `height`. Alle Schwellen, Zustandswechselprüfungen und Pflichtabfragen oben sind **zu implementierende Produktanforderungen**, keine neu live verifizierten API-Zusagen oder laufende Überwachung.

**Timeout/Fehler/Budget:** Je Request connect timeout 3 s, gesamter Request maximal 8 s; pro Feed-Zyklus maximal 20 s einschließlich qualifiziertem Failover. HTTP-Fehler, Parse-/Typfehler und Timeout zählen nicht als Aktualisierung; letzter guter Snapshot bleibt unverändert. Keine synchronen Endlos-Retries: höchstens Primär + ein qualifizierter Fallback im Budget; 401/403 nicht umgehen. 429 nach Retry-After, sonst Backoff 60/120/240 s (Deckel 900 s), TTL läuft weiter. Gemeinsames Quota-Budget hat Vorrang; keine Pflichtpollen über Provider-Limit erzwingen. DOGE-BC 180-s-Testbudget ist reserviert, Zusatz-BC-Aufrufe nur aus freiem Restbudget; kommerzielles Budget/Lizenz und alle übrigen konkreten Quotas bleiben vor Livebetrieb zu klären. Unzureichendes Budget → degraded/fail-closed, kein fälschlicher Echtzeit-Claim.

**Anzeigepflicht:** Je Coin/Netzinput Quelle, Abrufzeit, Quellenzeit (oder „unbekannt“), Cache-Alter falls vorhanden, Blockhöhe/Hash soweit verfügbar, Snapshot-ID und fresh/fresh-observed/stale/unconfirmed/conflict/offline in Asia/Nicosia anzeigen. Auch im Cache mitlaufendes Alter anzeigen; Browseransicht spätestens alle 30 s lokal neu bewerten, ohne neue API-Abfragen pro Client. Bei erfolgreichem Input- oder Nutzer-Tarifwechsel innerhalb 1 s aus dem qualifizierten Snapshot neu rechnen (Soll, nicht gemessene Latenz). Siehe §4 für Unterdrückung aktueller Netto-/ROI-Zahlen.

**Quotas/Betrieb:** Blockchair-Free-Testbudget laut Dossier 1000 Calls/Tag und 30/min, geplantes 180-s-Polling (Stats + maximal eine Blockprüfung je Poll = 960/Tag) mit zentralem Cache/Budget/Backoff; kommerzielle Produktionslizenz offen. CoinGecko Keyless ~5/min dynamisch. Andere unbekannte Rate-Limits nicht erfinden.

**Lücken:** minerstat und CryptoCompare ohne Key HTTP 401; Binance Hauptdomain HTTP 451 (Vision-Marketdata-Stichprobe erfolgreich); hashrate.no erwartete JSON-Pfade HTTP 404; NiceHash paying-Speed-Einheit nicht final geklärt. Keine Accounts/Keys für diesen Brief angelegt. Vollständige Rohdaten im Dossier verlinkt.

### P1-MATH-02 ENG — Altcoin-Orakel & Cache-Budget (Delta)
_Owner-Hygiene: Side Desk · Fachwortlaut: [mining-math-and-apis.md#p1-math-02](mining-math-and-apis.md#p1-math-02) / [p1-math02-cache](mining-math-and-apis.md#p1-math02-cache) · Checker: [P1-MATH-02 PASS](checks/P1-MATH-02-check.md) · Stand: 2026-11-05 22:56 Asia/Nicosia · **kein Publish / production_release=false**_

ENG-DoD (3 Punkte) Checker-PASS; **keine** Produktions-/Commercial-Freigabe.  
`license_gate=FAIL_BLOCKED`, `wide_semantics_gate=FAIL_BLOCKED` (non-gating für ENG-Evidenz, **blockierend** für Altcoin-Profit/Publish). Altcoins sind **nicht** Teil des §0-Phase-1-MUSS.

**Altcoin-Profit-Lane-Regel (RF2):** Für jede Altcoin-Profit-Lane gilt `enabled = coin_semantics_PASS AND qualified_inputs_and_fallbacks_PASS AND freshness_PASS AND license_PASS`; ein ENG-Evidenz-PASS genügt nicht. Aktuell ALEO/ZEC/XMR/ALPH alle **deaktiviert**: ALEO Proof-/nethash-/Credits-Reward-Mapping ungeklärt; ZEC Equihash-Einheiten und höhenbezogene Subsidy/Funding/Fee-Zuordnung ungeklärt; ALPH native/WTM-Difficulty und Multi-Chain-Normierung ungeklärt; XMR native Difficulty/atomare Einheiten zwar belegt, aber Tip/Reward/Fee-Kontext und Produktions-Fallback noch nicht freigegeben. Zusätzlich ALT-Preisfallback nur same-provider und Lizenzgate offen; **keine** Altcoin-Netto-/ROI-Prognosen, Live-Samples nur Evidenz.

| Coin | Keyless-Endpunkt (WTM) | Sample-SHA256 (Checker) | Hinweis |
|---|---|---|---|
| ALEO | `whattomine.com/coins/432.json` | `2ad9130b9f3b8953…` | Live HTTP 200; Felder difficulty/nethash/reward/height |
| ZEC | `…/166.json` | `91f442becf971704…` | Equihash-Felder |
| XMR | `…/101.json` | `6a0824a3c375759c…` | RandomX-Felder |
| ALPH | `…/349.json` | `0fa0a7984037a9d5…` | Blake3-Felder |

**Modus / Vorrang (zwei Taktverträge — nicht vermischen; RF1):**

Kanonischer Standard bleibt der **F03-Modus** mit den bisherigen 60/120/180-s-Takten und DOGE fresh **≤240 s**; der MATH-02-Nachweis ersetzt diesen Vertrag **nicht** automatisch. Der **300-s-Modus** ist ausschließlich eine ausdrücklich zu aktivierende Budgetalternative: drei Blockchair-Requests je Slot ergeben 864/24h, mit 100 Retry- und 36 Bedarfsrequests maximal **1000**, niemals zusätzlich zum F03-Polling. Nur in diesem Modus gilt fresh **≤360 s** für Preise und Netzdaten einschließlich DOGE; Quellenalter, DOGE-Höhenregel ≤2 Blöcke, Konfliktprüfung und jeweils strengere Ausschlussregel bleiben verbindlich, zwei Bestätigungsrunden dauern dann je **300 s**. Stale Pflichtinputs erzeugen keine aktuelle Netto-/ROI-Zahl; ohne Aktivierungsentscheidung gilt F03, und beide Modi bleiben durch offene Produktions-/Lizenzgates gesperrt.

**Cache/Budget-Arithmetik (Sollspec, nicht deployed; nur Budgetmodus):** 288 Slots × 3 = 864 +100 Retry +36 Bedarf = **1000** (`status=normative_not_deployed`). Bis zur Aktivierung gilt F03; **kein** stiller Produktionswechsel und kein „Echtzeit“-Claim aus 300-s-Stichproben. Ohne TTL-Anhebung auf 360 s wäre DOGE bei 300-s-Takt und Fresh 240 s systematisch stale — deshalb nur gekoppelt im Budgetmodus.

## 4. Formeln
Quelle: [Dossier #formulas](mining-math-and-apis.md#formulas), P0-06/P0-09 PASS; [P1-PUB-01](mining-math-and-apis.md#doge-source-decision) · Owner: Mining Math

_Mining Math Pflicht-Fixes F03/F04 (eigene Sektionen): ready for check · 2026-11-05 21:47 Asia/Nicosia; nur Spec, kein Implementierungs-/Produktions-PASS._

**Verbindliche Mathematik:** H in H/s, W in Watt, D dimensionslos, R Coins/Block, P USD/Coin.

- `coins/day = H×86400×R/(D×2^32)`; alternativ `H/H_network × (86400/t_block) × R` nur bei konsistenten Network-Inputs.
- SHA-256: BTC; Scrypt-Merged: **volle** H jeweils für LTC und DOGE mit **eigener** D/R; Erlöse addieren, Strom nur einmal abziehen. Keine Hashrate-Halbierung.
- `gross = sum(coins×price)`; `revenue = gross×(1−pool_fee)`; `energy_cost = W×24/1000×USD_kWh`; `net = revenue−energy_cost`.
- Break-even Strompreis `revenue/(W×24/1000)`; ROI-Tage `capex/net` nur für net>0, sonst „nicht definiert“. Hydro-Overhead und optionalen Wärmeerlös separat aus §2 einbeziehen.
- Reward/Fees explizit trennen. Neu erfasst: DOGE 10000/Block, LTC 6.25/Block; bei DOGE bestätigt auch Blockchair-Generation. Keine zeitabhängige Subsidy-Änderung in den Stichproben; keine Garantie zukünftiger Protokoll-/Fee-Konstanz.

### F03 — Netto-/ROI-Anzeige und Phase-1-Scope

**Muss in Phase 1:** BTC- bzw. LTC+DOGE-Snapshotrechnung mit Nutzer-Stromtarif und Pool-Fee, Einheitenprüfung, Datenstand und den verbindlichen BTC/LTC/Preis-Gates aus §3 sowie DOGE-Gates aus §4. Pflichtinput eines Ergebnisses ist fresh oder qualifiziert fresh-observed; bei **stale, hard stale, unconfirmed, conflict, invalid oder fehlendem** erforderlichem Preis, D, Reward, H/W, Tarif oder Pool-Fee: **keine aktuelle Nettozahl, Break-even-Stromzahl oder ROI-Zahl** und keine ROI-Sortierung dieses Angebots. Bei fehlendem DOGE darf LTC-only separat beschriftet berechnet werden, aber nie als vollständiger Merged-Wert. BTC-Ausfall blockiert nicht unabhängige Scrypt-Werte, BTC-Preis ist bei direkten LTC-/DOGE-USD-Inputs keine künstliche Abhängigkeit. Recheninputs über 180 s auseinanderliegend nicht zu einem frischen Gesamtsnapshot kombinieren; dann Recheck/unconfirmed. Historischer letzter guter Wert nur in gesonderter Archiv-/Snapshot-Ansicht mit altem Datenstand, nicht im aktuellen Zahlenfeld.

Zusätzliche Produktvalidierung: H/W/D/Preis >0, Reward ≥0 (Null nur explizit belegt, nie Default), Strompreis ≥0, Pool-Fee im Bereich [0,1), alle numerischen Inputs endlich. Netto ≤0 bleibt bei ansonsten qualifizierten Daten als negatives/Null-Netto sichtbar, ROI jedoch „nicht definiert“. Unbekannte Anschaffungskosten → ROI nicht verfügbar, nicht 0 Tage. Ein unvollständiger Landed Cost darf höchstens einen explizit nur auf bekannten CapEx basierenden Rechenwert liefern, nie eine vollständige Gesamtamortisation behaupten. Für Hydro fehlen Overhead/Nebenverbrauch → siehe §2; keine versteckt mit 0 angenommenen Kühlkosten.

**Chief-Scope-Klarstellung dieses Fix-Auftrags:** Sensitivitätsinputs/-spannen (Preis, Difficulty, Strom, Verfügbarkeit) und Lieferzeit-/Lieferverzug-ROI sind **out of Phase-1 scope**, Roadmap/Phase 2. Dafür in Phase 1 **keine** zusätzliche Szenario-/Lieferzeit-Formel und keine Funktionszusage; übergeordnete Produktziele in §1 Z2/Z3 und Pro-Feature-Ideen in §6 sind insoweit Roadmap, kein Phase-1-Muss. [Market-Intel-Basis](market-research.md#monetization) und [Ziele/Pain Points](market-research.md#pain-points) belegen den Kontext, nicht eine bereits implementierte Funktion. Die bestehende einfache `capex/net`-Kennzahl ist nur stationäre **Betriebs-Amortisation ab Betriebsbeginn**, nicht ab Zahlungstag und nicht inkl. Release-/Lieferwartezeit. Keine Lieferzeit-bereinigte ROI-Zahl anzeigen oder garantierte Rückzahlung suggerieren. Historische P1-PUB-01-Difficulty-Sensitivität unten ist ausschließlich Evidenzvergleich, kein ausgeliefertes Szenario-Feature.

### P1-PUB-01 — verbindliche DOGE-Entscheidung (Checker-PASS nur Evidence/Policy)

[Aktueller Checker-PASS](checks/P1-PUB-01-check.md): Quellenentscheidung/Nachrechnung, **keine** Produktionsfreigabe; Produktionsadapter, automatisierte Freshness-/Fallback-/fail-closed-Tests, Monitoring sowie kommerzielle Lizenz/Quota bleiben offen.

**Kanonisch:** Blockchair `data.difficulty` plus `best_block_height`, `best_block_hash`, `best_block_time`; `blocks` ist Anzahl, nicht Tip-Höhe. In der aktuellen Stichprobe entspricht D dem Blockheader, nicht einem Tagesmittel. **Fallback:** BlockCypher `/v1/doge/main` → `/blocks/{hash}` → D selbst aus `bits` berechnen; sichtbar `source=blockcypher_bits`. WTM nur Referenz/Historien-Szenario; Notfallnutzung ausschließlich nach unabhängigem Gleichhöhen-/Header-Abgleich und Freshness-Gate. Kein blindes Fallback auf `lagging=false`. Keine qualifizierte Quelle → keine live DOGE-/Merged-Prognose.

**Begründung und Nachrechnung:** Runde 1 WTM Höhe 6445348, D=26465791.704217214; Blockchair Höhe 6445352, D=36181164.49456719: BC-D **+36.709171 %** vs WTM. Unabhängige BlockCypher-nBits ergeben genau beide Werte an diesen unterschiedlichen Höhen. Runde 2 WTM/BC gleiche Höhe 6445352 und D bis Float-Rauschen identisch. Für Runde 1 ist damit Update-/Snapshot-Versatz belegt; die Ursache des früheren ~17.9%-Gaps bleibt **nicht verifiziert**, nicht pauschal „Lag“ nennen. DOGE retargetet nach jedem Block; Tip-Konstantrechnung ist ein Szenario, keine 24h-Auszahlungszusage.

**Isolierter KPI-Effekt (Runde 1; gleiche Preise/Rewards/Restinputs, 2 % Pool, 0.10 USD/kWh):**

| Gerät | DOGE/Tag WTM → BC | DOGE-Brutto USD/Tag WTM → BC | Gesamt-Brutto USD/Tag WTM → BC | Netto USD/Tag WTM → BC | Δ Netto BC−WTM |
|---|---:|---:|---:|---:|---:|
| L9 16 GH/s, 3360 W | 121.615512 → 88.959293 | 8.754249 → 6.403557 | 9.826874 → 7.476181 | 1.566336 → −0.737342 | −2.303679 |
| L7 9.5 GH/s, 3425 W | 72.209210 → 52.819580 | 5.197836 → 3.802112 | 5.834706 → 4.438983 | −2.501988 → −3.869797 | −1.367809 |

DOGE-Coins und DOGE-Umsatz sinken im BC-Pfad um 26.852018 %, Gesamt-Brutto um 23.921062 %. Relative Netto-Differenz (Nenner abs(WTM)): L9 −147.074325 % mit Vorzeichenwechsel; L7 −54.668904 %. Absolute USD-Differenzen bevorzugen. Daten-/Hash-Ledger und 0.08-Tarif im Dossier; Reproduktion [p1_doge_comparison.py](../scripts/mining-math/p1_doge_comparison.py) → [p1_doge_results.json](../scripts/mining-math/p1_doge_results.json). Kein statischer Live-Preis im Frontend aus dieser Brief-Tabelle.

**Freshness-/Konfliktregeln (normative Produktgrenzen):**
1. Fresh nur Abruf- und vorhandenes Quellen-/Cache-Alter ≤240 s, höchstens 2 Blöcke hinter frischester unabhängiger Quelle. Fehlende unabhängige Bestätigung = unconfirmed. HTTP Date ersetzt keine Datenzeit.
2. Alter >240–600 s oder 3–5 Blöcke Rückstand = stale, nur letzter Snapshot mit Warnung; >600 s oder >5 Blöcke = nicht für neue Prognose. Strengeres Kriterium gewinnt. Fehlende Herkunft/ungültiges D ausschließen.
3. Blockalter >300 s löst Recheck aus, beweist keinen Provider-Lag; gleicher unbewegter Tip bei zwei Quellen = network_quiet. Ohne frische Quellenbestätigung >600 s keine live Prognose.
4. Unterschiedliche Höhen zuerst angleichen; bei gleichem Hash nBits-Abweichung höchstens 0.001 %. Bei >5 % D-Gap oder unterschiedlichem Hash an gleicher Höhe Pflicht-Fallback/Recheck, Konfliktbanner/Quarantäne bis aufgelöst. Nicht mitteln.

**Verifikation/Delivery-Gates:** P0-Geräte-KPIs bleiben historischer Snapshot, separat von P1-Sensitivität. [check_md_vs_json.py](../scripts/mining-math/check_md_vs_json.py): PASS, 44 Vergleiche, max abs. Δ 0.077481 %. [render_p1_doge.py](../scripts/mining-math/render_p1_doge.py) mit `--check` prüft den P1-Anhang exakt gegen JSON/Manifest/Gate-Report. Nach jedem neuen Profit-Lauf zuerst [render_formulas_kpis.py](../scripts/mining-math/render_formulas_kpis.py), dann Gate; FAIL verhindert ready/publish. Formelidentität (gleiche D/R/H/Preise) und Preisquelleneffekt in getrennten Tabellen halten. Ein Produktionsadapter/24h-Backtest/Provider-SLA ist nicht Teil dieser Evidenzfreigabe.

### P1-MATH-02 ENG — BTC Solo-Poisson (Delta)
_Owner-Hygiene: Side Desk · Quelle: [p1-math02-solo](mining-math-and-apis.md#p1-math02-solo) · Checker: [P1-MATH-02 PASS](checks/P1-MATH-02-check.md) · Stand: 2026-11-05 22:55 Asia/Nicosia · Research-Stichprobe, keine Auszahlungszusage; production_release=false_

Formel: \(\lambda_{\mathrm{Tag}}=H\cdot86400/(D\cdot 2^{32})\), \(P(N\ge1)=-\mathrm{expm1}(-\lambda t)\), \(E[T]_{\mathrm{Jahre}}=1/(\lambda\cdot365)\).  
D (Sample+Live mempool) = **148364561003867.4**. Geräte: Bitaxe Gamma 601 (1.2 TH/s), NerdQAxe++ BM1370 (4.8 TH/s). `test_solo.py` 16/16 PASS. **production_release=false**.

## 5. Vendor-Trust
Quelle: [Vendor-Matrix](vendor-matrix.md) (P0-03) · Owner: Market Intel · Evidence-Gate P1-PUB-02
<!-- MI:BEGIN §5 (Market Intel) -->
_Owner: Market Intel · Bearbeitung: Fix F01–F03 zur erneuten Prüfung; kein Abschnitts-PASS · Stand: 2026-11-05 21:46 Asia/Nicosia_
Basis: [Vendor-Matrix](vendor-matrix.md) (P0-03 PASS, [Check](checks/P0-03-check.md)) + P1-PUB-02 Live-Reverify 2026-11-05 21:16–21:22 Asia/Nicosia ([Index](_scratch/vendors/p1-pub-02/INDEX.md), [Kriterien](_scratch/vendors/p1-pub-02/KRITERIEN.md), [Änderungslog](_scratch/vendors/p1-pub-02/CHANGELOG.md)).

**Datenstand:** Matrix aktuell **32** Händler · legit **16** · suspect **15** · scam **1** ([vendor-matrix.md](vendor-matrix.md), [P1-VEND-03 PASS R2](checks/P1-VEND-03-check.md); Side-Desk-Hygiene 2026-11-05 22:50 Asia/Nicosia). Historischer P1-PUB-02-R2-Korrekturumfang war 25 (14/10/1). Übernahme nur aus dem JSON-Block der Matrix, nicht aus diesem Text.

**Datenmodell (Pflicht):** `vendor{name, url, status: legit|suspect|scam, evidence_urls[≥1], notes, verified_at (Asia/Nicosia), snapshot_ref, snapshot_sha256, criteria_version}`. Je Beleg: URL, Abrufzeit, Methode, HTTP, lesbar ja/nein, gestützter Claim. Status ohne lesbaren Beleg ist unzulässig.

**Statuskriterien (verbindlich, Warnstufen, kein Rechtsurteil):**
- **scam:** in R2 ausschließlich bitmain.us.com aufgrund direkt lesbarer originärer BITMAIN-Fake-Domain-Warnung zur exakten Domain. UI-Text höchstens „BITMAIN warnt vor dieser Domain als betrügerischer Markenimitation“; kein Nachweis von Nichtlieferung oder bestätigter Opferzahl. Nicht aus mehreren Fundstellen vermeintlich unabhängige Primärfälle konstruieren; keine allgemeine automatische scam-Regel aus Berichtsanzahl.
- **suspect:** konkreter, aber ungeklärter/einseitiger Vorwurf (einzelner Nichtlieferungsvorwurf, falscher „Official“-Claim, vom Hersteller bestrittener Distributor-Claim, Aggregator-Einzelquelle). Unterkategorie im UI anzeigen (z. B. „Marken-/Autorisierungsstreit“ vs. „Nichtlieferungsvorwurf“).
- **legit:** identifizierbarer Betreiber ohne offenen konkreten Vorwurf; Caveats sichtbar. UI-Pflichttext: „legit = keine Garantie für Lieferung, Garantie oder Refund.“
- **Kein Negativstatus allein aus:** „nicht autorisiert“, anderem Domainnamen, Offline-Shop, schwachen Reviews, dünner Beleglage.
- Quellengewichtung: Hersteller > Presse > Forum mit Belegen > Aggregator (asicprofit, CanYouMineIt: kommerzielle Interessen) > Reviews. Aggregator nie alleinige scam-Basis.

**Interne Statusbeispiele R2 (keine öffentlichen Badges/Publikationsfreigabe):**
- Antminer Distribution Europe BV → **suspect, Marken-/Autorisierungsstreit, kein belegter Betrug**: Bitmain listet die Domain als unautorisierte Namens-/Logo-Nutzung ([Statement](https://support.bitmain.com/hc/en-us/articles/10222932129561-Statement-Regarding-Fraudulent-Websites)); Site beansprucht „Official Bitmain Antminer distributor“, ihre llms-full.txt verneint das; registrierte B.V. (KvK 70307180, Eigenangabe); keine Opferberichte.
- OneMiners → **suspect — berichtete Nichtlieferungs-/Täuschungsvorwürfe**: ein Beschwerdeführer auf [Bitcointalk](https://bitcointalk.org/index.php?topic=5574129.0) und Substack (derselbe Fall); [ABCbits](https://bitcointalk.org/index.php?topic=5534176.0) sagt „probable“ und ausdrücklich nicht „definitely“. Hersteller-/Behördenaussagen nur über den Nutzer, nicht direkt authentifiziert. **Gegenposition:** [OneMiners auf X](https://x.com/oneminers/status/2108206285883597025) weist den Verdacht zurück und lädt zur Besichtigung; kein geprüfter Betriebsnachweis und keine Entkräftung des Einzelfalls.
- IceRiver.eu / IceRiver.company → **suspect** (Community-Fake-Liste bzw. Official-Claim, keine Schadensprimärbelege). icerivermining.com / microbt-whatsminer.com → **suspect — berichtete Fake-/Nichtlieferungsvorwürfe**; Aggregator-/Forums-/Review-Fundstellen nicht als unabhängig bestätigte Fälle zählen, direkt geprüfte Herstellerbelege fehlen. bitmain.us.com → **scam nur als herstellerbenannte Fake-Domain-Warnung** ([BITMAIN](https://support.bitmain.com/hc/en-us/articles/10222932129561-Statement-Regarding-Fraudulent-Websites)); zusätzliche fünf Käuferberichte ausschließlich laut Aggregator, nicht selbst verifiziert.
- Compass → **suspect — ungeklärter Hosting-Rechtsstreit**: Decrypt berichtet 2023 eine konkrete Kundenklage; „without prejudice“ entscheidet nicht materiell, Verfahrensausgang nicht geprüft. Bezug: Rückgabe gehosteter Geräte, nicht verifizierter Hardware-Kaufbetrug; gleicher Betreiber, daher keine pauschale Entwarnung. CryptoMinerBros, Cryptohall24 und MiningStore → **legit mit sichtbarem Caveat**, keine Kaufempfehlung. Cryptohall24: 3,9 bei 48 Reviews nur im gespeicherten Reader-Snapshot 2026-11-05 21:18:47 Asia/Nicosia, kein neuer Livewert.

**Produkt-Anforderungen (Pain-Point-Implikationen integriert):**
1. Jedes Händler-Badge verlinkt die Belege (Pain Points #1–3: „Trusted“-Label ohne öffentlich verlinkte Belege erzeugt falsche Sicherheit).
2. Outbound-Link-Guard: Domain gegen Herstellerliste/Matrix prüfen; bei Look-alike-Domains Warnung + Link zur offiziellen Hersteller-Domain (Pain Points #4, #9–10).
3. Zahlungsrisiko-Hinweis je Angebot: Zahlungsarten (Krypto/Vorkasse/Western Union = kein Käuferschutz) sichtbar (Pain Points #13–14, #17, #21–22, #29, #33).
4. Garantie-/RMA-Feld je Händler: wessen Garantie (Hersteller vs. Händler), Reparaturstandort (Pain Points #23–28, #34–35).
5. Re-Verify-Zyklus: negative Status vor Publikation und mindestens bei jeder Statusänderung live neu prüfen; Abrufzeit, Snapshot und Hash speichern; blockierte Quellen als `unverified` markieren statt umgehen.
6. Dispute-/Korrekturkanal für gelistete Händler (Gegenpositionen dokumentieren); Formulierungen als Vorwurf/Bericht, keine Tatsachenbehauptung (Pain-Point-Vorbehalt in P0-02).

**Offene Risiken (sichtbar halten):** Trustpilot live blockiert für Antminer Distribution, CryptoMinerBros, MillionMiner, OneMiners (keine aktuellen Scores); Reddit/web.archive.org nicht lesbar; MillionMiner nur Aggregator-Einzelquelle; OneMiners-/Block-Aussage nur über das Opfer belegt; Kaboomracks-Klagebehauptung ohne Gerichtsdokument. Browser-Zugriff könnte die blockierten Quellen schließen (nicht verfügbar gewesen).

**Aktueller autoritativer Gate-Stand:** [Checker PASS R2](checks/P1-PUB-02-check.md), geprüft 2026-11-05 21:40:10 Asia/Nicosia, ausschließlich F01–F06-Korrekturumfang und begrenzte Status-/Zählungskonsistenz. Kein Gesamtaudit aller Händler, kein eigener Abschnitts-PASS und **keine Publikations-/Produktionsfreigabe**. Bezüge zu §8 betreffen nur diesen Evidence-/Policy- bzw. R2-Korrekturumfang.

**HISTORISCH:** [archivierter R1-FAIL F01–F06](checks/_work/p1pub02/r2/history/P1-PUB-02-check.R1-fail.md) (2026-11-05 21:33:52 Asia/Nicosia), durch den begrenzten R2-Recheck abgelöst; nicht mit dem aktuellen PASS verwechseln. [R2-Fixlog](_scratch/vendors/p1-pub-02/revisions/r2-fix-20261105-2135/FIXLOG.md). Diese Briefrevision enthält keine neuen Quellenabrufe. Hash/Erfassungszeit belegen weder Wahrheit noch Cache-Alter/Unabhängigkeit. Alle Negativkennzeichnungen bleiben intern bis expliziter Freigabe.
<!-- MI:END §5 -->

## 5a. UI-Disclaimer-Matrix (Badges DE/EN)
_Owner: Side Desk · Ticket: P1-BRIEF-02 · Stand: 2026-11-05 22:55 Asia/Nicosia · Disclaimer PASS R3 · Final REWORK RF1–RF4 · **kein Publish**_

**UI-Copy ausschließlich aus** [`_scratch/ui-trust-badges-de-en.md`](_scratch/ui-trust-badges-de-en.md) **(kanonisch).** Diese §5a-Passage ist Spec/Pointer — **keine** zweite normative Copy; keine Market-Intel-/Mining-Math-Dossier-Änderung; keine Matrix-Statusänderung.

### `badge_key` (Schema-Erweiterung, F5)

Zusätzlich zu §5 `status: legit|suspect|scam`: Feld `badge_key` (enum der Keys in der Scratch-Datei). **Präfix-Regel:** `legit` nur bei `status=legit`; Keys mit Präfix `suspect:` nur bei `status=suspect`; Keys mit Präfix `scam:` nur bei `status=scam`. Abweichung → Badge nicht rendern, „unverifiziert“. **legit-Badge nur mit sichtbarem Kurztext-Caveat.**

### Zuordnung (F4, Kurz)

- `suspect:brand_auth_dispute` **nur** bei direkt lesbarem Hersteller-/Rechteinhaber-Beleg zur exakten Domain.
- `suspect:unverified_official_claim` für ungeklärten Official-/Autorisierungsanspruch **oder** Community-Fake-Listung **ohne** Herstellerbeleg (Fixtures: goldshell.company, IceRiver.company = Official-Claim; IceRiver.eu = nur Community-Fake-Listung, **kein** Official-Claim) — Label/Copy decken beide Fälle („oder“); UI behauptet keinen Herstellerwiderspruch und schreibt IceRiver.eu keinen Official-Anspruch zu.
- Übrige Keys und Pflichtverhalten (inkl. Verbotsliste „trusted/verified purchase“, Unterkategorie sichtbar, Garantie/Gewährleistung/warranty im legit-Caveat): **nur Scratch**.

### Open notes (Checker R3, nicht blockierend)
- UI zeigt das **DE/EN-Badge-Label**, nicht den Roh-`badge_key` (sonst würde z. B. IceRiver.eu sichtbar „official_claim“ zugeschrieben).
- Matrix-JSON: Felder `verified_at` und `badge_key` **fehlen im Schema** (0/32 vorhanden) — Implementierungs-Datenlücke; Spec hier (§5a), Datenpflege separat.
- Bei „oder“-Copy (`unverified_official_claim`) sollen verlinkte Belege/notes zeigen, welche Alternative gilt.


## 6. Monetization
Quelle: [Monetization-Dossier](market-research.md#monetization) (P0-04) · Owner: Market Intel
<!-- MI:BEGIN §6 (Market Intel) -->
_Owner: Market Intel · Bearbeitung: Fix F01–F03 zur erneuten Prüfung; kein Abschnitts-PASS · Stand: 2026-11-05 21:46 Asia/Nicosia_
Basis: [Monetization](market-research.md#monetization) (P0-04 PASS, [Check](checks/P0-04-check.md)), Pain Points (P0-02). Keine neue Recherche.

**Beobachtet bei AMV (Fakten mit Beleg):**
- Vendor-Abo Bronze/Silver/Gold + Commission 3 %/2 %/1 % auf Produkt-Subtotal (ohne Versand); Hersteller ohne Abo 3 %; Käufer zahlen nichts. https://www.asicminervalue.com/how-ordering-works — absolute Abo-Preise nur hinter Login (**Lücke**).
- Paid Visibility „Recommended“ (offengelegt, ändert laut AMV nur Position). Gleiche Quelle.
- Banner Self-Serve (BuySellAds) https://www.asicminervalue.com/faq · https://orders.asicminervalue.com/ ; Affiliate-Links auf Wallets/Exchanges/Pools (Trezor, Ledger, Binance, CEX.io, EMCD u. a.). Store-Approval bevorzugt Shops mit Affiliate-Programm (FAQ).
- AMV hält kein Geld, kein Escrow, keine Refunds (how-ordering-works).
- **Nicht belegt:** Werbe-RPM, Umsatz, Off-Platform-Commission-Sätze.

**Verbindliches Phase-1-MUSS (enge Build-Auswahl, normative Ableitung aus bisherigen Empfehlungen):** Kein Vertrag, kein Bezahlmodell und keine externe Aktion wird hiermit gestartet. Das Frontend muss die folgenden Regeln anhand interner Testdaten nachweisbar darstellen:

| ID | MUSS / implementierbare Regel | Abnahmefall |
|---|---|---|
| M1 | Affiliate-Outlink am Link selbst mit „Affiliate-Link“ kennzeichnen (nicht nur im Footer). Ziel-Domain sichtbar; keine erfundene Vergütungshöhe. | Angebot mit Affiliate-Kennzeichen zeigt die Disclosure direkt am Outlink; normales Angebot bekommt kein falsches Affiliate-Label. |
| M2 | Bezahlte Platzierung getrennt vom organischen Listing in einer eindeutig als „Anzeige / bezahlte Platzierung“ bezeichneten Fläche darstellen; Zahlung beeinflusst nicht organisches Ranking. Kein Ranking-Uplift durch Sponsoring. | Sponsored-Testangebot ist als bezahlt erkennbar und verändert die Reihenfolge der organischen Angebote nicht. |
| M3 | Trust-Badges sind **nicht kaufbar**: Bezahl-/Affiliate-Felder dürfen weder Trust-Status noch Warnung/Quellen verändern. | Wechsel des Sponsoring-Flags lässt Status, Caveat und Belege unverändert. |
| M4 | Trust-/Warnhinweise nur evidenzgebunden nach §5: Quellenlink, zugeordneter Claim, Prüfdatum und Caveat/Gegenposition sichtbar; fehlende Evidenz = „unverifiziert“, kein automatisch positives Badge. Für `scam` keine Affiliate-Weiterleitung; `suspect` in Phase 1 ohne Monetarisierung und mit quellengestütztem Warnhinweis. | Derselbe Händler hat mit/ohne Bezahlung identische Hinweise; kein unbelegtes „Trusted“-Versprechen. Die R2-Händlerlabels bleiben interne Fixtures, nicht zur Veröffentlichung freigegeben. |

**Phase-1-Grenze:** Diese Regeln spezifizieren Offenlegung, Trennung und evidenzgebundene Darstellung. Sie aktivieren weder Partnerverträge/Tracking-Verträge noch Kampagnen oder Zahlungen. Ein Bezug zu §8 bedeutet ausschließlich Evidence/Policy bzw. R2-Korrekturumfang, niemals Produktions-/Live-Publish-Freigabe.

**Optional / Roadmap Phase 2 — KEINE Phase-1-Anforderung:** Vendor-Abos, Transaktionsgebühren/Take-rate/Commission-Abrechnung, Checkout/Order-/Escrow-/Zahlungsfluss, Deal-Alerts, Self-Serve-Bannerverkauf und Media-Co-Marketing. Preise, Partnerverträge und Zahlungsbereitschaft sind nicht validiert; keine Implementierung/externen Aktionen in diesem Fix.

**Aus Phase 1 ausdrücklich ausgeschlossen:** Sensitivitätsinputs/-UI/-berechnung (Difficulty-, Preis-, Stromtarif-Szenarien), Lieferzeit-ROI einschließlich Eingabefeldern/UI/Berechnung sowie Downtime-/RMA-/Wiederverkaufswert- und automatische Landed-Cost-Rechner. Nur Roadmap Phase 2 nach koordinierter Spezifikation/Validierung; kein verstecktes Pro-Feature-MUSS und keine Ergänzung oder neue Formel in §4. Der bestehende Rechner-/API-Vertrag verbleibt bei Mining Math.

**Weitere UX-/Messideen (Phase 2, Ableitung):** Outbound-CTR je Trust-Status, Dispute-Quote, Vollständigkeitsquote von Angebotsfeldern. Zahlungs-/Garantie-/VAT-Metadaten und evidenzgebundene Risikohinweise aus §1/§5 bleiben von optionalen Zusatzrechnern getrennt.
<!-- MI:END §6 -->

## 7. Scraper / Flow
Quelle: [Dossier #scrapers](mining-math-and-apis.md#scrapers), P0-08 PASS · Owner: Mining Math

_Mining Math Pflicht-Fixes F03/F04 (eigene Sektionen): ready for check · 2026-11-05 21:47 Asia/Nicosia; nur Spec, kein Implementierungs-/Produktions-PASS._

**Umsetzung nur Architektur/Read-only ETL, keine Vendor-Trust-Urteile:**

| Shop | Plattform / belegter Zugang | Extraktion / Grenze |
|---|---|---|
| BT-Miners | WooCommerce Store-API; P1-VEND-03: **nur parameterfrei** robots-konform | Parameterfrei `GET /wp-json/wc/store/products` → Teilmenge (10 von 383); Query-Paging (`?page=`) durch `Disallow: /*?*` **verboten**; Deckung via Sitemap (372 PDPs; Gap 11 non-blocking). Cloudflare |
| CryptoMinerBros | WooCommerce Store-API | gleiche JSON-Pfade; Paginierung standardisiert |
| Coin Mining Central | Shopify | `products[].variants[].price/available` nur erwartete Standardpfade; API-Stichprobe 401/Storefront-Lock, daher **nicht als verifiziertes Live-Inventory darstellen** |
| MillionMiner | Custom/Livewire-Indizien | HTML `.mmc-bdg` Lagertexte; `?page=`/`?search=` laut robots gesperrt; Sitemap bevorzugen; Produkt-Detailpfade nur teilweise belegt |
| Antminer Distribution | WordPress Custom Theme | SSR/PDP-Spec-Tabellen, `.woocommerce-Price-amount`, EUR excl. VAT oder „Price on request“ |
| Minerset | WordPress, HTML-only | `/wp-json/` erreichbar, WC Products 404; keine belastbare JSON-Lagerquelle |

**Google-Flow-Schritte pro Shop:**
1. robots.txt, relevante Nutzungsregeln und öffentlich erlaubte Katalogzugänge prüfen; Regeln pro Bot/URL beachten. P0-HTTP-Erfolg ist keine Crawl-Erlaubnis (BT-Miners robots enthält auch generisches Query-Disallow). Bei unklarer API-Crawl-Freigabe keine Query-Paginierung automatisieren, bis Freigabe/Regelklärung vorliegt.
2. Erlaubte Sitemap/SSR oder öffentliche freigegebene API lesen; API vor JS-Rendering. Session/Login/CF-/401-Sperren nicht umgehen; dann `locked|blocked|unverified` statt erfundener Werte.
3. Pro Variante Preis/Minor-Units/Währung/VAT/Stock/Batch/Condition/Hashrate/Wall-Power zuordnen; Angebot von Gerätespec trennen. „Price on request“ ist unbekannter Angebotspreis (nur im separaten nullable Angebotsfeld null, sonst omit), nicht 0 Euro; Lager-/Vorbestellung nicht gleichsetzen.
4. Nur erlaubte Paginierung, dedupliziert und budgetiert, mit Cache/Retry-Backoff. Keine Cart-/Checkout-/add-to-cart-Aktionen.
5. Rohantwort + URL + Abrufzeit + SHA-256 behalten; Selektoren mit gespeicherten Stichproben testen; Änderungen/Konflikte als Qualitätsfehler melden statt still korrigieren.

**Lücken:** Kaboomracks, Compass Marketplace, Bitmars, Apexto von der Box TLS-EOF/Zertifikatsfehler; keine Plattformbehauptung daraus. MillionMiner robots zwischen Team/Checker TLS-flaky (P0-10-Notiz). Bitmain Shop nur HTML-Shell/Cloudflare; frühe Magento-Signale sind kein validierter strukturierter Produktfeed. Kein CF-Bypass, keine neue Shop-Recherche für diesen Brief.

### P1-VEND-03 — Matrix 32 & BT-Workaround (Delta)
_Owner-Hygiene: Side Desk · Quellen: [vendor-matrix.md](vendor-matrix.md), [p1-vend-03-crawl-compliance](mining-math-and-apis.md#p1-vend-03-crawl-compliance) · Checker: [P1-VEND-03 PASS R2 (narrowed)](checks/P1-VEND-03-check.md) · Stand: 2026-11-05 22:56 Asia/Nicosia · **kein Publish**_

**Scope:** PASS R2 **narrowed** — Blocking nur Matrix 32 + BT-Workaround. **Non-blocking** (kein PASS-Anspruch): All-products-Vollabdeckung 383, Pilot5 Preis+Stock, **Flow-Adapter-Vollständigkeit**.

- **Matrix:** 32 Händler = 16 legit / 15 suspect / 1 scam; sieben Neuzeilen (CoolDragon, Minerset, ASLMiner, Bitark, BT-Miners, Woyou Miner, X-ON Mining). Alt-25 Baseline unverändert (seit F04 nur X-ON notes).
- **BT parameterfreie Store-API:** robots+API live HTTP 200; 10 Objekte / Total 383 / 39 Seiten; `Link rel=next` mit Query **nicht** genutzt.
- Keine Vendor-Trust-Urteile in diesem Delta; Trust weiter §5 / Matrix.

## 8. Publish-Gates
Quelle: checks/P1-PUB-01-check.md, P1-PUB-02-check.md, P1-MATH-02-check.md, P1-VEND-03-check.md, P1-BRIEF-02-check.md · Stand: 2026-11-05 22:55 Asia/Nicosia · Hygiene: Side Desk (Status aus Checks, keine Recherche)

| Gate | Ticket | Checker | Umfang | Live-Publish? | Beleg |
|---|---|---|---|---|---|
| DOGE-Difficulty-Quelle | P1-PUB-01 | **PASS** | Evidence/Policy; kanonische Quelle: Blockchair | **Nein** — Produktionsadapter/Monitoring/Lizenz-Quota offen | checks/P1-PUB-01-check.md |
| scam/suspect Live-Reverify | P1-PUB-02 | **PASS (R2)** | Korrekturumfang F01–F06; historisch 25 (14/10/1); Matrix danach **32** (16/15/1) via P1-VEND-03 | **Nein** | checks/P1-PUB-02-check.md |
| Altcoin-Orakel / Solo / Cache ENG | P1-MATH-02 | **PASS** | ENG 3 Punkte; `production_release=false`; `license_gate=FAIL_BLOCKED`, `wide_semantics_gate=FAIL_BLOCKED`; 4 Altcoin-Profit-Lanes disabled (enabled=semantics∧inputs∧freshness∧license); F03 Standard, 300s nur aktivierter Budgetmodus (Fresh≤360s inkl. DOGE) | **Nein** | checks/P1-MATH-02-check.md |
| Matrix 32 + BT Workaround | P1-VEND-03 | **PASS R2 (narrowed)** | Blocking: Matrix 32 + BT-Workaround; non-blocking: All-products 383, Pilot5, Flow-Adapter-Vollständigkeit | **Nein** | checks/P1-VEND-03-check.md |
| UI-Disclaimer Badges DE/EN | P1-BRIEF-02 | **PASS (R3)** Disclaimer-Teil | Scratch kanonisch; §5a Pointer; Badge-Label ≠ Roh-Key | **Nein** | checks/P1-BRIEF-02-check.md |

**Explizit:** Checker-PASS der oben genannten Gates ist **keine** Live-Publish-/Produktionsfreigabe. Voll-Brief-Gate dieses Tickets: ready for check → CMD Checker Final.

## 9. Definition of Done
_Owner: CMD Chief · Prüfung: CMD Checker — draft · OPS-Hygiene 2026-11-05 21:45_

Brief = DONE WHEN:
1. §0–§7 befüllt und auf PASS-Dossiers verwiesen (keine Chat-only Claims); Phase-1.5-Deltas P1-MATH-02 / P1-VEND-03 / Disclaimer eingebunden.
2. P1-PUB-01, P1-PUB-02, P1-MATH-02, P1-VEND-03 und P1-BRIEF-02 (Disclaimer) Checker-PASS.
3. CMD Checker **Vollprüfung**: jede Build-Anforderung in §0 hat einen Spez-Absatz in §1–§7 (keine Stichprobe); Delta-Abschnitte konsistent.
4. Datei unter `phase1-antigravity-brief.md` (dokumentrelativ); Status ready for check → pass.
5. DONE nur bei **konsistenter Spec** und **gültigen Belegen**.
6. **Brief-PASS ≠ Produktions-/Live-Publish-Freigabe.**
