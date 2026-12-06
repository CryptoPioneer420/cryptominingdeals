# Vendor Matrix — cryptominingdeals.com

Status: ready for check (P1-VEND-03 Rework F04); keine Publikationsfreigabe  
Owner: Market Intel  
Ticket: P0-03 · P1-PUB-02 · P1-VEND-03
Updated: 2026-11-05 22:39 Asia/Nicosia

Done-Kriterium: ≥20 Händler mit Status `legit|suspect|scam` und je ≥1 Beleg-URL; Delivery endet bei `ready for check`.

## Kurzfassung

Interne Arbeitsmatrix, **nicht veröffentlicht und nicht publikationsfreigegeben**. Delta P1-VEND-03: genau 7 neue Händler ergänzt (25→32); die bisherigen 25 Vendor-Objekte (inkl. R2-Notes/Status) bleiben unverändert. Ticketstatus ready for check (P1-VEND-03 Rework F04) bedeutet ausschließlich Prüferübergabe, **kein PASS / keine Publikations- oder Produktionsfreigabe**.

Verteilung bei `count=32`: **legit 16** · **suspect 15** · **scam 1** (Stand 2026-11-05 22:31 Asia/Nicosia).

Live-Stichproben der 7 Neu-Händler: 2026-11-05 22:27 Asia/Nicosia; Trustpilot-Reader-Stichproben: 2026-11-05 22:29 Asia/Nicosia. Scratch: `docs/_scratch/vendors/p1-vend-03/` (Arbeitsnotiz, source_index, Snapshots, 7-Fälle-Kurzlog, Hash-Nachweis Original-25).

R2-Maßstab unverändert: **scam** nur bei starkem Primärbeleg (hier weiter nur bitmain.us.com Hersteller-Fake-Domain-Warnung); **suspect** = berichteter ungeklärter Vorwurf gegen exakte Domain; **legit** = identifizierbarer operierender Shop ohne konkreten offenen Primärvorwurf — **begrenzt, keine Garantie**. AMV-Listing und technische Scraper-Zugänglichkeit sind kein Trust-Beweis. Fehlende Reviews allein begründen kein suspect.

```json
{
  "vendors": [
    {
      "name": "ASIC Marketplace",
      "url": "https://asicmarketplace.com/",
      "status": "legit",
      "evidence_urls": [
        "https://www.trustpilot.com/review/asicmarketplace.com",
        "https://pool-btc.com/blog/en/where-buy-asic-miner-2026-manufacturers/"
      ],
      "notes": "HK-Reseller, Trustpilot ~4.7–4.8 (~450 Reviews). Caveat: „all sales final“ wird durchgesetzt (POOL BTC dokumentiert Refund-Verweigerung trotz fehlerhafter Units). Fake-Clones existieren (Reddit)."
    },
    {
      "name": "Bitdeer (SEALMINER)",
      "url": "https://www.bitdeer.com/shop",
      "status": "legit",
      "evidence_urls": [
        "https://www.bitdeer.com/shop",
        "https://www.nasdaq.com/market-activity/stocks/btdr",
        "https://www.sec.gov/cgi-bin/browse-edgar?action=getcompany&CIK=0001899123"
      ],
      "notes": "Bitdeer Technologies Group, an der Nasdaq gelistet (Ticker BTDR, Nasdaq-Kursseite abgerufen 2026-11-05), SEC-Filer CIK 0001899123. Eigener SEALMINER-Hardware-Shop; Katalog A2/A3-Serie live (HTTP 200)."
    },
    {
      "name": "Bitmain (Antminer)",
      "url": "https://shop.bitmain.com/",
      "status": "legit",
      "evidence_urls": [
        "https://support.bitmain.com/hc/en-us/articles/221001627-How-to-order-and-pay",
        "https://www.spark.money/tools/bitcoin-asic-marketplace-comparison"
      ],
      "notes": "Hersteller-Direktshop. BITMAIN Support bestätigt Bestellweg über shop.bitmain.com; Spark listet Bitmain Direct als Herstellerkanal mit Factory-Warranty."
    },
    {
      "name": "Blockware Solutions",
      "url": "https://marketplace.blockwaresolutions.com/buy",
      "status": "legit",
      "evidence_urls": [
        "https://www.spark.money/tools/bitcoin-asic-marketplace-comparison",
        "https://blockwaresolutions.com/products/hashrate-marketplace/"
      ],
      "notes": "US-Reseller/Marketplace seit 2017; Spark: 365-Tage-Warranty Bitmain/MicroBT, OEM-zertifizierte RMA, Live-Hashrate-Listings. Shop-URL Marketplace Buy."
    },
    {
      "name": "Canaan (Avalon Miner)",
      "url": "https://shop.canaan.io/",
      "status": "legit",
      "evidence_urls": [
        "https://shop.canaan.io/",
        "https://pool-btc.com/blog/en/where-buy-asic-miner-2026-manufacturers/"
      ],
      "notes": "Offizielle Avalon-Shop-Domain; Nasdaq-gelisteter Hersteller (CAN). Katalog live (HTTP 403 von manchen Fetchern, Domain bestätigt)."
    },
    {
      "name": "CoolDragon",
      "url": "https://cooldragon.io/",
      "status": "legit",
      "evidence_urls": [
        "https://cooldragon.io/",
        "https://cooldragon.io/pages/about-us",
        "https://www.trustpilot.com/review/cooldragon.io"
      ],
      "notes": "P1-VEND-03 Live-Stichprobe 2026-11-05 22:27 Asia/Nicosia: Shop HTTP 200, Katalog (Snapshot snap/cooldragon_io_.html). About/Footer: CoolDragon Technology / Cooldragon Technologies Co., Ltd., seit 2017, Shenzhen-Bezug, WhatsApp +86 15889605448 — Selbstangaben, kein Handelsregister-Primärbeleg. Trustpilot 2026-11-05 22:29 Asia/Nicosia: Darstellung „Excellent“ ~4.7/5; in der gelesenen Stichprobe keine konkreten offenen Betrugs-Primärfälle gegen die exakte Domain. R2-legit begrenzt: identifizierbarer operierender Shop ohne konkreten offenen Primärvorwurf; keine Garantie/Empfehlung. AMV-Listing kein Trust-Beweis."
    },
    {
      "name": "Cryptohall24",
      "url": "https://cryptohall24.com/",
      "status": "legit",
      "evidence_urls": [
        "https://www.trustpilot.com/review/cryptohall24.com",
        "https://cryptohall24.com/"
      ],
      "notes": "Revision R2 2026-11-05 21:37 Asia/Nicosia; Quellenabrufe unverändert 2026-11-05 21:16–21:22 Asia/Nicosia (kein neuer Live-Abruf). Identifizierbarer Anbieter mit sichtbarem Service-Caveat, keine Kauf-/Liefergarantie. Laut bereits vorhandenem Checker-Impressumsbeleg: Hardware-Verkauf Dürr Distribution GmbH, HRB 11809; Hosting Dürr Solutions GmbH, HRB 11144, Hamm (Eigenangaben im Impressum, kein Registerauszug). Trustpilot „Great“ 3,9/5 bei 48 Reviews im gespeicherten Reader-Snapshot vom 2026-11-05 21:18:47 Asia/Nicosia: Zeile 90 „48 reviews“, Zeilen 116–118 „All reviews (48)“. Kein neuer Live-Abruf; direkt 403, aktueller Livewert und Cache-/Datenalter unverifiziert. Einzelne Reviews berichten Hosting-Ausfälle („constantly offline“) und Kommunikationsprobleme; das sind Nutzerberichte, keine festgestellten Betrugsfälle. legit nur mit diesem Caveat."
    },
    {
      "name": "CryptoMinerBros",
      "url": "https://cryptominerbros.com/",
      "status": "legit",
      "evidence_urls": [
        "https://pool-btc.com/blog/en/where-buy-asic-miner-2026-manufacturers/",
        "https://cryptominerbros.com/",
        "https://www.trustpilot.com/review/cryptominerbros.com"
      ],
      "notes": "Reverify P1-PUB-02 2026-11-05 21:16–21:22 Asia/Nicosia. Identifizierbare Firma: Miner Bros Limited, Company Number 2654208, Hung Hom, Kowloon, Hongkong (Shop-Footer live 21:17). Caveat: POOL BTC (live 21:16) – „glowing reviews sitting next to documented complaints“, u. a. eine 1★-Review zu langer Lieferverzögerung und doppelt berechneter Fracht (mit Händlerantwort); laut POOL BTC keine direkten Refunds „unless explicitly agreed“, Krypto-Zahlungen nicht erstattbar; POOL BTC: „not a scam label, but not a clean pass“. VoskCoin-Beleg entfernt (voskcoin.net von Box/Reader nicht auflösbar). Trustpilot live blockiert (403/401) → Score unverifiziert. Service-/Policy-Beschwerden ≠ Betrug → legit mit Caveat."
    },
    {
      "name": "D-Central Technologies",
      "url": "https://d-central.tech/",
      "status": "legit",
      "evidence_urls": [
        "https://www.spark.money/tools/bitcoin-asic-marketplace-comparison",
        "https://pool-btc.com/blog/en/where-buy-asic-miner-2026-manufacturers/",
        "https://d-central.tech/"
      ],
      "notes": "Kanadischer Reseller/Repair-Center (Laval, Quebec), seit 2016 (POOL BTC). Spark: größtes ASIC-Repair-Center Kanadas, 30-Tage-DOA, Testcheckliste. Caveat: ein früher zitierter Reddit-Thread mit Erfüllungs-/Support-Beschwerden war nicht lesbar (403) und Archiv nicht abrufbar (2026-11-05: web.archive.org 429/offline) – daher nicht als Beleg geführt; Status auf legit mit Caveat neu begründet."
    },
    {
      "name": "Goldshell",
      "url": "https://www.goldshell.com/shop/",
      "status": "legit",
      "evidence_urls": [
        "https://www.goldshell.com/brand-notification/",
        "https://www.goldshell.com/shop/"
      ],
      "notes": "Brand Notification bestätigt offizielle Website/Store ausschließlich unter goldshell.com (Betrieb durch Intchains ab 2024)."
    },
    {
      "name": "IceRiver",
      "url": "https://www.iceriver.io/shop/",
      "status": "legit",
      "evidence_urls": [
        "https://bitcointalk.org/index.php?topic=5471196.0",
        "https://www.iceriver.io/shop/"
      ],
      "notes": "Bitcointalk-Scam-Liste nennt ausdrücklich https://www.iceriver.io/ als Original; Shop mit KS-Serie live."
    },
    {
      "name": "MicroBT (Whatsminer)",
      "url": "https://shop.whatsminer.com/products",
      "status": "legit",
      "evidence_urls": [
        "https://www.whatsminer.com/",
        "https://shop.whatsminer.com/products",
        "https://bitcointalk.org/index.php?topic=5437944.20"
      ],
      "notes": "Offizielle Website whatsminer.com („WhatsMiner Official Website“, MicroBT-News/After-Sales) verlinkt in der Hauptnavigation „Shop“ → https://shop.whatsminer.com/products (gerenderter Snapshot 2026-11-05 in _scratch/vendors/fixes/whatsminer_home.md). microbt.com nutzt whatsminer.com-Assets. Bitcointalk-Antwort nennt whatsminer.com als echte Seite. Hinweis: POOL BTC (Aug 2026) konnte den kanonischen Store zwischen shop.whatsminer.com und microbtwhatsminer.com NICHT klären – daher nicht als Beleg verwendet."
    },
    {
      "name": "Minerset",
      "url": "https://minerset.com/",
      "status": "legit",
      "evidence_urls": [
        "https://minerset.com/",
        "https://minerset.com/about/",
        "https://minerset.com/contact/"
      ],
      "notes": "P1-VEND-03 Live-Stichprobe 2026-11-05 22:27 Asia/Nicosia: Shop HTTP 200 (WordPress; Snapshot snap/minerset_com_.html). Contact nennt Standorte Hong Kong/Shenzhen/UK/EU Spain/Russia/Mexico und info@minerset.com — Selbstangaben. Trustpilot review/minerset.com 2026-11-05 22:29 Asia/Nicosia: 0 Reviews (kein Negativlabel daraus). R2-legit hier begrenzt: identifizierbarer operierender Shop ohne konkreten offenen Primärvorwurf gegen die exakte Domain; keine verifizierte Vertrauenswürdigkeit, keine Garantie. LinkedIn/Betreiber-Warnung betrifft Impersonatoren, nicht minerset.com selbst. Technische Scraper-Zugänglichkeit (mining-math) kein Trust-Beweis."
    },
    {
      "name": "Mining Technologies (DE)",
      "url": "https://www.mining-technologies.de/en",
      "status": "legit",
      "evidence_urls": [
        "https://www.mining-technologies.de/de/impressum",
        "https://www.canyoumineit.com/vendors/mining-technologies/",
        "https://www.trustpilot.com/review/mining-technologies.de"
      ],
      "notes": "Einzelunternehmen (Impressum: Inhaber Arthur Reiz, Am Brauhaus 4, 91413 Neustadt an der Aisch) – daher kein Handelsregistereintrag zu erwarten. Unabhängiger Beleg dünn: Trustpilot 4,1/5 bei nur 5 Reviews (CanYouMineIt-Sampling 2026-11-05); eBay-/Google-Werte (100 % / 5,0★) sind nur Eigenangaben auf der Shopseite. Zahlungswege mit Käuferschutz (PayPal, Kreditkarte), MwSt-Rechnung, gesetzliche Gewährleistung. legit mit Caveat „kleine Stichprobe“."
    },
    {
      "name": "Mining Wholesale (BE Shops B.V.)",
      "url": "https://miningwholesale.eu/",
      "status": "legit",
      "evidence_urls": [
        "https://www.trustpilot.com/review/miningwholesale.eu",
        "https://www.canyoumineit.com/vendors/mining-wholesale/",
        "https://miningwholesale.eu/terms-conditions/"
      ],
      "notes": "NL-Reseller Doetinchem (BE Shops B.V.); Trustpilot „Excellent“ 4,7/5 bei 401 Reviews (Abruf 2026-11-05: Score via r.jina.ai-Snapshot, Reviewanzahl via CanYouMineIt-Sampling vom 2026-11-05). AGB/Firmenangaben auf miningwholesale.eu; EU-Versand relevant für Zypern."
    },
    {
      "name": "MiningStore",
      "url": "https://miningstore.com/",
      "status": "legit",
      "evidence_urls": [
        "https://miningstore.com/mining-services/asic-bitcoin-miner-procurement/",
        "https://pool-btc.com/blog/en/where-buy-asic-miner-2026-manufacturers/"
      ],
      "notes": "Reverify P1-PUB-02 2026-11-05 21:16–21:22 Asia/Nicosia. US-Betreiber (Seite live 21:17: „operated by Board Basics LLC“, Iowa Mining Sites 62,5 MW, Procurement „since 2016“). POOL BTC (live 21:16): realer Betrieb, aber „self-reported with no independent check“; MiningStore-Vergleichsseite ist Eigenmarketing. Dünne unabhängige Belege sind kein Negativbeleg; kein konkreter Vorwurf gefunden → legit mit Caveat „Eigenangaben überwiegen“."
    },
    {
      "name": "Antminer Distribution Europe BV",
      "url": "https://www.antminerdistribution.com/",
      "status": "suspect",
      "evidence_urls": [
        "https://support.bitmain.com/hc/en-us/articles/10222932129561-Statement-Regarding-Fraudulent-Websites",
        "https://www.antminerdistribution.com/",
        "https://www.antminerdistribution.com/llms-full.txt",
        "https://www.trustpilot.com/review/www.antminerdistribution.com"
      ],
      "notes": "Reverify P1-PUB-02 2026-11-05 21:16–21:22 Asia/Nicosia. Kategorie: Marken-/Autorisierungsstreit – KEIN belegter Betrug. BITMAIN „Statement Regarding Fraudulent Websites“ (aktualisiert 24.06.2026, Reader-Snapshot 21:19) listet https://www.antminerdistribution.com/ unter Websites, die BITMAIN-Name/-Logo ohne Autorisierung nutzen. Die Seite selbst beansprucht im Schema-Markup „Official Bitmain Antminer distributor for Europe“ (Live 21:16), schreibt aber in ihrer llms-full.txt (Live 21:22), sie sei „not an official EU distributor“ und verkaufe „with Bitmain's permission“ (Eigenangabe, unbelegt). Firma real: Antminer Distribution Europe B.V., Breda, KvK 70307180 (Eigenangabe live; Checker: northdata-Index). Keine Geschädigtenberichte (Nichtlieferung o. Ä.) in den geprüften Quellen. Trustpilot 4,9 nur aus Reader-Snapshot 20:57 (docs/_scratch/vendors/fixes/tp_www.antminerdistribution.com.md); Live-Abruf 21:16/21:19 blockiert (403/401) → aktueller Wert unverifiziert, Reviewzahl unverifiziert. suspect wegen widersprüchlichem, vom Hersteller bestrittenem Distributor-Claim."
    },
    {
      "name": "ASLMiner",
      "url": "https://aslminer.com/",
      "status": "suspect",
      "evidence_urls": [
        "https://aslminer.com/",
        "https://aslminer.com/pages/about-us",
        "https://www.trustpilot.com/review/aslminer.com"
      ],
      "notes": "P1-VEND-03 Live-Stichprobe 2026-11-05 22:27 Asia/Nicosia: Shop HTTP 200, Katalog (Snapshot snap/aslminer_com_.html). About: Selbstangabe Offices Shenzhen/Zhongshan, seit 2015; Contact-Mails u.a. @aslminers.com/@aslmining.com. Trustpilot 2026-11-05 22:29 Asia/Nicosia: Gesamt-Darstellung hoch (~4.6), aber lesbarer ungeklärter Vorwurf Fake-Tracking/Nichtlieferung (~40k CAD) mit Shop-Bestätigung „nie bestellt“ — Konflikt offen. Reddit-Frage zu ASL (WebSearch) Direktabruf 403 → unverifiziert. suspect = berichteter, ungeklärter Liefer-/Tracking-Vorwurf gegen exakte Domain; kein scam. AMV-Listing kein Trust-Beweis. Status kein Rechtsurteil."
    },
    {
      "name": "Bitark",
      "url": "https://bitarkminer.com/",
      "status": "suspect",
      "evidence_urls": [
        "https://bitarkminer.com/",
        "https://bitarkminer.com/about-us/",
        "https://www.trustpilot.com/review/bitarkminer.com"
      ],
      "notes": "P1-VEND-03 Live-Stichprobe 2026-11-05 22:27 Asia/Nicosia: Shop HTTP 200 (Snapshot snap/bitarkminer_com_.html). About/Contact: Bitark Limited, FLAT 2304 HO KING COMMCENTRE Mong Kok HK, info@bitarkminer.com — Selbstangaben. Trustpilot 2026-11-05 22:29 Asia/Nicosia: lesbarer „FRAUD ALERT“-Nutzerbericht Used-Farm-Geräte als „Brand New“ inkl. Firmware-Logs; Shop verlangt vollständige Logs / Gegenposition. Parallel: bitark.io Fraud-Prevention beansprucht „only official website“ = bitark.io und warnt vor Lookalikes (bitarkminer.com dort nicht genannt) — ungeklärter Domain-/Official-Bezug, kein automatischer scam. suspect = berichteter Zustand-/Neuware-Vorwurf + Domain-Unsicherheit. AMV-Listing kein Trust-Beweis."
    },
    {
      "name": "BT-Miners",
      "url": "https://bt-miners.com/",
      "status": "suspect",
      "evidence_urls": [
        "https://bt-miners.com/",
        "https://www.trustpilot.com/review/bt-miners.com",
        "https://bt-miners.com/about-us/"
      ],
      "notes": "P1-VEND-03 Live-Stichprobe 2026-11-05 22:27 Asia/Nicosia: Shop HTTP 200, Produktkatalog/Cart (Snapshot snap/bt_miners_com_.html). About beansprucht US-Büro New York + Distributor-Rolle (kein Handelsregister-Primärbeleg). Trustpilot-Lesung via r.jina.ai 2026-11-05 22:29 Asia/Nicosia: Score-Darstellung „4/5“; lesbare Nutzerberichte zu Lieferverzögerung, Zustand „neu“ vs. Mining-Historie, Refund-Verzögerung — Nutzerberichte, keine Gerichts-/Behördenentscheidung; Shop antwortet. Reddit-Threads zu Liefer-/Refund-Streit in WebSearch sichtbar, Direktabruf 403 → unverifiziert. suspect = berichtete, ungeklärte Vorwürfe gegen exakte Domain; kein scam (keine Hersteller-Fake-Warnung). Status kein Rechtsurteil/keine Kaufgarantie. AMV/technische Zugänglichkeit kein Trust-Beweis."
    },
    {
      "name": "Compass Mining",
      "url": "https://compassmining.io/",
      "status": "suspect",
      "evidence_urls": [
        "https://decrypt.co/119579/compass-sued-over-allegedly-failing-return-customer-bitcoin-miners",
        "https://www.spark.money/tools/bitcoin-asic-marketplace-comparison",
        "https://www.trustpilot.com/review/compassmining.io"
      ],
      "notes": "Revision R2 2026-11-05 21:37 Asia/Nicosia; Quellenabrufe unverändert 2026-11-05 21:16–21:22 Asia/Nicosia (kein neuer Live-Abruf). Ungeklärter Hosting-Rechtsstreit. Decrypt (19.01.2023) berichtet über Kundenklage wegen behaupteten Betrugs, Vertragsbruchs und Fahrlässigkeit (>1,75 Mio. $) nach Ende der BitRiver-Partnerschaft infolge OFAC-Sanktionen. Die Abweisung „without prejudice“ wegen prozeduraler Mängel ist keine Sachentscheidung/Entwarnung; weiterer Verfahrensausgang nicht geprüft. Compass nannte die Eingabe laut Artikel „spurious“. Abgrenzung: Vorwürfe betreffen Rückgabe gehosteter Geräte, nicht einen separat verifizierten Hardware-Kaufbetrug; der gemeinsame Betreiber bleibt vorläufig suspect. Spark beschreibt Hardware-/Marketplace-Betrieb, ist aber kein Audit. Trustpilot 3,4/5 nur im gespeicherten Reader-Snapshot 2026-11-05 21:18:38 Asia/Nicosia (kein Gesamtzähler), direkt 403, aktueller Livewert unverifiziert."
    },
    {
      "name": "goldshell.company (Clone-Verdacht)",
      "url": "https://goldshell.company/",
      "status": "suspect",
      "evidence_urls": [
        "https://goldshell.company/",
        "https://www.goldshell.com/brand-notification/"
      ],
      "notes": "Reverify P1-PUB-02 2026-11-05 21:16–21:22 Asia/Nicosia. Impersonation-Verdacht: goldshell.company bezeichnet sich als „Goldshell - Official website“ / „Welcome to the Goldshell Official Website“ (live 21:17). Goldshell selbst nennt als offizielle Website inkl. Online-Store https://www.goldshell.com/ (Brand Notification live 21:17). Keine Quelle nennt genau goldshell.company als Betrug; keine Geschädigtenberichte. Bitcointalk 5386169 betrifft goldshell.org (nicht diese Domain) → als Beleg entfernt. suspect wegen falschem Official-Claim, nicht wegen Domainname allein."
    },
    {
      "name": "IceRiver.company (Clone-Verdacht)",
      "url": "https://www.iceriver.company/",
      "status": "suspect",
      "evidence_urls": [
        "https://www.iceriver.company/",
        "https://bitcointalk.org/index.php?topic=5471196.0"
      ],
      "notes": "Reverify P1-PUB-02 2026-11-05 21:16–21:22 Asia/Nicosia. Impersonation-Verdacht: Seite nennt sich „ICERIVER - Official Website“ / „Welcome to ICERIVER Official Website“ (live 21:17, sales@iceriver.company), während die Bitcointalk-Community-Liste 5471196 (live 21:17) iceriver.io als Original und iceriver.company als Fake nennt. Keine Geschädigtenberichte, keine Herstellerwarnung in den geprüften Quellen → suspect (falscher Official-Claim), nicht scam."
    },
    {
      "name": "IceRiver.eu (Clone-Verdacht)",
      "url": "https://iceriver.eu/",
      "status": "suspect",
      "evidence_urls": [
        "https://bitcointalk.org/index.php?topic=5471196.0",
        "https://iceriver.eu/"
      ],
      "notes": "Reverify P1-PUB-02 2026-11-05 21:16–21:22 Asia/Nicosia. Bitcointalk 5471196 (Community-Liste, live 21:17) führt iceriver.eu als Fake-Website neben dem Original iceriver.io. Live (21:17): iceriver.eu leitet auf iceriver.app („ICERIVER EU“) und bezeichnet sich als „independent European and World distributor of the brand ICERIVER“ – kein Official-Claim gefunden. Keine Geschädigtenberichte und keine Herstellerwarnung in den geprüften Quellen. Markennutzung im Domainnamen allein reicht nicht für scam → suspect (Community-Fake-Listung, ungeklärt)."
    },
    {
      "name": "icerivermining.com (berichtete Fake-Warnung)",
      "url": "https://icerivermining.com/",
      "status": "suspect",
      "evidence_urls": [
        "https://www.asicprofit.com/tools/confirmed-scammers",
        "https://bitcointalk.org/index.php?topic=5471196.0"
      ],
      "notes": "Revision R2 2026-11-05 21:37 Asia/Nicosia; Quellenabrufe unverändert 2026-11-05 21:16–21:22 Asia/Nicosia (kein neuer Live-Abruf). Berichtete Fake-/Nichtlieferungsvorwürfe. asicprofit meldet „Seven buyers report paying and receiving nothing“; die sieben Originalfälle sind nicht öffentlich einsehbar oder selbst geprüft. Bitcointalk 5471196 listet die exakte Domain als Fake. Unabhängigkeit dieser Angaben nicht nachgewiesen; keine direkte Herstellerwarnung oder authentifizierten Geschädigten-Primärbelege vorhanden. Daher suspect, kein bestätigtes Betrugslabel. Zertifikatsfehler beim Abruf 21:17 ist ausschließlich eine Erreichbarkeitslücke, kein Betrugsbeleg."
    },
    {
      "name": "Kaboomracks",
      "url": "https://kaboomracks.com/",
      "status": "suspect",
      "evidence_urls": [
        "https://bitcointalk.org/index.php?topic=5117867.0",
        "https://pool-btc.com/blog/en/where-buy-asic-miner-2026-manufacturers/"
      ],
      "notes": "Reverify P1-PUB-02 2026-11-05 21:16–21:22 Asia/Nicosia. Ungeklärter, konkreter Vorwurf: Bitcointalk 5117867 (live 21:16) – ein Poster schreibt, er verklage den Betreiber in Texas wegen Betrugs („paid for 300 S9 … never received“); im selben Thread starke Vouches und Escrow-Empfehlung. POOL BTC (Stand 27.08.2026, live 21:16): „neither a verified vendor nor a proven scam“. Kein Gerichtsdokument geprüft – Vorwurf einseitig. Reddit-Thread entfernt (Block-Seite/403, unverifiziert). kaboomracks.com von Prüf-Box per TLS nicht erreichbar (kein Statusfaktor)."
    },
    {
      "name": "microbt-whatsminer.com (berichtete Fake-Warnung)",
      "url": "https://microbt-whatsminer.com/",
      "status": "suspect",
      "evidence_urls": [
        "https://www.asicprofit.com/tools/confirmed-scammers",
        "https://bitcointalk.org/index.php?topic=5437944.20",
        "https://uk.trustpilot.com/review/microbt-whatsminer.com"
      ],
      "notes": "Revision R2 2026-11-05 21:37 Asia/Nicosia; Quellenabrufe unverändert 2026-11-05 21:16–21:22 Asia/Nicosia (kein neuer Live-Abruf). Mehrere berichtete Fake-Shop-/Nichtlieferungsvorwürfe: asicprofit nennt zwei Käuferberichte (2023–2024), Bitcointalk 5437944 bezeichnet die Domain als Fake, eine Trustpilot-Review berichtet „processing forever“. Drei Fundstellen sind keine drei unabhängig bestätigten Vorgänge; asicprofit könnte dieselben Reviews verwenden. Der angebliche Herstellerhinweis wird nur vom Aggregator/Reviewer berichtet; direktes MicroBT-Statement fehlt. Trustpilot 2,6/5 bei 4 Reviews ausschließlich im gespeicherten Reader-Snapshot 2026-11-05 21:18:51 Asia/Nicosia (0 Reviews in den letzten zwölf Monaten; Review 15.03.2024, Erfahrung 07.03.2024); Livewert unverifiziert (direkt 403). suspect statt scam. TLS-Ausfall 21:17 kein Statusfaktor."
    },
    {
      "name": "MillionMiner",
      "url": "https://millionminer.com/",
      "status": "suspect",
      "evidence_urls": [
        "https://www.asicprofit.com/tools/confirmed-scammers",
        "https://millionminer.com/"
      ],
      "notes": "Reverify P1-PUB-02 2026-11-05 21:16–21:22 Asia/Nicosia. asicprofit (live 21:16) führt millionminer.com als „Suspicious“: „Several buyers: nothing delivered, or an old used machine, twice not working at all“; Evidenz-Angabe nur „Reported to our partner network“ (keine Zahl, keine öffentlichen Einzelberichte). Einzelquelle eines Aggregators mit kommerziellem Interesse → Re-Check-Risiko hoch. Shop live (21:16); Startseite nennt Telefonnummern USA/DE/VAE, aber keine Firmenangabe im gelesenen Text. suspect nur wegen konkret benanntem Nichtlieferungs-/Defektvorwurf, nicht als bewiesen."
    },
    {
      "name": "OneMiners (Circlehash LLC)",
      "url": "https://oneminers.com/",
      "status": "suspect",
      "evidence_urls": [
        "https://bitcointalk.org/index.php?topic=5574129.0",
        "https://am88dss.substack.com/p/is-oneminers-a-scam-or-legit-jack",
        "https://bitcointalk.org/index.php?topic=5534176.0",
        "https://x.com/oneminers/status/2108206285883597025"
      ],
      "notes": "Revision R2 2026-11-05 21:37 Asia/Nicosia; Quellenabrufe unverändert 2026-11-05 21:16–21:22 Asia/Nicosia (kein neuer Live-Abruf). Berichtete Nichtlieferungs-/Täuschungsvorwürfe, kein bestätigter Betrug. Ein Beschwerdeführer berichtet in Bitcointalk 5574129 und Substack von zwei bezahlten Proto-Rigs (21.846,20 $ BTC) ohne Lieferung. Beide Texte stammen vom selben Nutzer und sind keine unabhängigen Fälle. Die angebliche schriftliche Bestätigung von Proto/Block Inc. sowie Behördenanzeigen sind nur Aussagen dieses Nutzers, nicht direkt verifizierte Hersteller-/Behördenbelege. ABCbits (Bitcointalk 5534176) analysiert Red Flags, sagt ausdrücklich „probable“ und „I never claim it's 100% or definitely a scam“; der weitere 27K-Fall ist nicht selbst lesbar. Gegenposition sichtbar: OneMiners stellt auf X (08.10.2026, https://x.com/oneminers/status/2108206285883597025) Maschinen/Besichtigungen in Aussicht und weist den Scam-Verdacht zurück; das entkräftet den Einzelfall nicht und wurde nicht als Betriebsnachweis geprüft. Circlehash LLC, Austin laut Shop-Footer (Eigenangabe). suspect, keine Tatsachenfeststellung aus Analyse-/Aggregator-Berichten."
    },
    {
      "name": "Woyou Miner",
      "url": "https://www.woyouminer.com/",
      "status": "suspect",
      "evidence_urls": [
        "https://www.woyouminer.com/",
        "https://www.woyouminer.com/about-us/",
        "https://www.trustpilot.com/review/woyouminer.com"
      ],
      "notes": "P1-VEND-03 Live-Stichprobe 2026-11-05 22:27 Asia/Nicosia: Apex-Domain woyouminer.com → HTTP 202/knapp; www-Shop HTTP 200 mit Katalog (Snapshot snap/www_woyouminer_com_.html). About: Selbstangabe Offices Shenzhen/Hong Kong/Dubai, +86 19919912345, woyou13@woyouminer.com — nicht unabhängig verifiziert. Trustpilot via r.jina.ai 2026-11-05 22:29 Asia/Nicosia: Darstellung „Poor“ ~2.6/5; lesbare Vorwürfe u.a. abweichende Zahlungs-Wallet / Betrugsvorwurf sowie Lieferstreit; Shop-Gegenposition sichtbar. suspect = berichtete, ungeklärte Vorwürfe; kein scam. AMV-Listing (Z15-Snapshot) kein Trust-Beweis. Status kein Rechtsurteil."
    },
    {
      "name": "X-ON Mining",
      "url": "https://xonmining.com/",
      "status": "suspect",
      "evidence_urls": [
        "https://xonmining.com/",
        "https://xonmining.com/pages/about-us",
        "https://www.trustpilot.com/review/xonmining.com"
      ],
      "notes": "P1-VEND-03 Live-Stichprobe 2026-11-05 22:27 Asia/Nicosia: Shop HTTP 200 (Snapshot snap/xonmining_com_.html). About: Registered in Hong Kong, Operate HK/Shenzhen/Dongguan/Chengdu — Selbstangaben. Eigenwarnung vor Fake-Domains (xonmining.online/.store). Trustpilot 2026-11-05 22:29 Asia/Nicosia: Darstellung ~3/5; lesbare Vorwürfe Used/beschädigt als neu; SCAM-BEWARE-Review 6ae9b955881921f9729cdd8d berichtet ausdrücklich zugesandte gebrauchte S21 Pro (2200 USDT) und anschließendes Blockieren — nicht Nichtlieferung; Shop-Gegenposition: Auftrag nicht gefunden / Klärung angeboten. Weitere Zustandvorwürfe (z. B. 68402f66519bb9a72026c2c4) mit Shop-Antworten sichtbar, ungeklärt. suspect = berichtete Vorwürfe; kein scam. AMV-Listing kein Trust-Beweis."
    },
    {
      "name": "bitmain.us.com (Hersteller-Fake-Domain-Warnung)",
      "url": "https://bitmain.us.com/",
      "status": "scam",
      "evidence_urls": [
        "https://support.bitmain.com/hc/en-us/articles/10222932129561-Statement-Regarding-Fraudulent-Websites",
        "https://www.asicprofit.com/tools/confirmed-scammers",
        "https://bitcointalk.org/index.php?topic=5483199.0"
      ],
      "notes": "Revision R2 2026-11-05 21:37 Asia/Nicosia; Quellenabrufe unverändert 2026-11-05 21:16–21:22 Asia/Nicosia (kein neuer Live-Abruf). Begrenztes Label: herstellerbenannte Fake-Domain-Warnung, kein festgestellter Nichtlieferungsbetrug. BITMAIN „Statement Regarding Fraudulent Websites“ nennt genau https://bitmain.us.com/ als „fraudulent websites“ mit unautorisierter Namens-/Logo-Nutzung (gespeicherter Reader-Snapshot 21:19; Checker V14 bestätigt lesbaren Herstellertext). Bitcointalk 5483199 verweist auf dieselbe Herstellerwarnung, kein unabhängiger Primärfall. asicprofit nennt fünf Käuferberichte zu Lieferverzug/Refund-Nachforderung; Originalfälle und Zahl nicht selbst verifiziert. scam wird hier ausschließlich mit der originären Hersteller-Fake-Domain-Warnung begründet; keine Gerichts-/Behördenentscheidung und keine selbst verifizierte Opferzahl. TLS-Ausfall 21:17 kein Statusfaktor."
    }
  ],
  "schema": {
    "name": "string",
    "url": "string",
    "status": "legit|suspect|scam",
    "evidence_urls": [
      "string"
    ],
    "notes": "string"
  },
  "updated": "2026-11-05 22:39 Asia/Nicosia",
  "count": 32
}
```

## Lesetabelle

| Name | Status | 1 Beleg |
|------|--------|---------|
| ASIC Marketplace | legit | [www.trustpilot.com](https://www.trustpilot.com/review/asicmarketplace.com) |
| Bitdeer (SEALMINER) | legit | [www.bitdeer.com](https://www.bitdeer.com/shop) |
| Bitmain (Antminer) | legit | [support.bitmain.com](https://support.bitmain.com/hc/en-us/articles/221001627-How-to-order-and-pay) |
| Blockware Solutions | legit | [www.spark.money](https://www.spark.money/tools/bitcoin-asic-marketplace-comparison) |
| Canaan (Avalon Miner) | legit | [shop.canaan.io](https://shop.canaan.io/) |
| CoolDragon | legit | [cooldragon.io](https://cooldragon.io/) |
| Cryptohall24 | legit | [www.trustpilot.com](https://www.trustpilot.com/review/cryptohall24.com) |
| CryptoMinerBros | legit | [pool-btc.com](https://pool-btc.com/blog/en/where-buy-asic-miner-2026-manufacturers/) |
| D-Central Technologies | legit | [www.spark.money](https://www.spark.money/tools/bitcoin-asic-marketplace-comparison) |
| Goldshell | legit | [www.goldshell.com](https://www.goldshell.com/brand-notification/) |
| IceRiver | legit | [bitcointalk.org](https://bitcointalk.org/index.php?topic=5471196.0) |
| MicroBT (Whatsminer) | legit | [www.whatsminer.com](https://www.whatsminer.com/) |
| Minerset | legit | [minerset.com](https://minerset.com/) |
| Mining Technologies (DE) | legit | [www.mining-technologies.de](https://www.mining-technologies.de/de/impressum) |
| Mining Wholesale (BE Shops B.V.) | legit | [www.trustpilot.com](https://www.trustpilot.com/review/miningwholesale.eu) |
| MiningStore | legit | [miningstore.com](https://miningstore.com/mining-services/asic-bitcoin-miner-procurement/) |
| Antminer Distribution Europe BV | suspect | [support.bitmain.com](https://support.bitmain.com/hc/en-us/articles/10222932129561-Statement-Regarding-Fraudulent-Websites) |
| ASLMiner | suspect | [aslminer.com](https://aslminer.com/) |
| Bitark | suspect | [bitarkminer.com](https://bitarkminer.com/) |
| BT-Miners | suspect | [bt-miners.com](https://bt-miners.com/) |
| Compass Mining | suspect | [decrypt.co](https://decrypt.co/119579/compass-sued-over-allegedly-failing-return-customer-bitcoin-miners) |
| goldshell.company (Clone-Verdacht) | suspect | [goldshell.company](https://goldshell.company/) |
| IceRiver.company (Clone-Verdacht) | suspect | [www.iceriver.company](https://www.iceriver.company/) |
| IceRiver.eu (Clone-Verdacht) | suspect | [bitcointalk.org](https://bitcointalk.org/index.php?topic=5471196.0) |
| icerivermining.com (berichtete Fake-Warnung) | suspect | [www.asicprofit.com](https://www.asicprofit.com/tools/confirmed-scammers) |
| Kaboomracks | suspect | [bitcointalk.org](https://bitcointalk.org/index.php?topic=5117867.0) |
| microbt-whatsminer.com (berichtete Fake-Warnung) | suspect | [www.asicprofit.com](https://www.asicprofit.com/tools/confirmed-scammers) |
| MillionMiner | suspect | [www.asicprofit.com](https://www.asicprofit.com/tools/confirmed-scammers) |
| OneMiners (Circlehash LLC) | suspect | [bitcointalk.org](https://bitcointalk.org/index.php?topic=5574129.0) |
| Woyou Miner | suspect | [www.woyouminer.com](https://www.woyouminer.com/) |
| X-ON Mining | suspect | [xonmining.com](https://xonmining.com/) |
| bitmain.us.com (Hersteller-Fake-Domain-Warnung) | scam | [support.bitmain.com](https://support.bitmain.com/hc/en-us/articles/10222932129561-Statement-Regarding-Fraudulent-Websites) |

## Methodik-Notizen

- Probes: curl 2026-11-05 ~21:00 Asia/Nicosia; Ergebnisse in `docs/_scratch/vendors/fixes/domain_probes_2026-11-05.txt`. Hinweis: Prüf-Box löst über einen Proxy auf; „nicht erreichbar“ heißt nur: zum Prüfzeitpunkt von dieser Box nicht erreichbar.
- Trustpilot: direkter Fetch wird blockiert (403/Bot-Block). Scores via r.jina.ai-Snapshots (2026-11-05, gespeichert) bzw. CanYouMineIt-Sampling vom 2026-11-05 (gespeichert als `cymi_*.html`).
- web.archive.org war beim Re-Check nicht nutzbar (429 / „Temporarily Offline“), daher keine Archiv-Snapshots.
- Schwächste Belege: Mining Technologies (Trustpilot nur 5 Reviews), MiningStore (dünne unabhängige Reviews), Cryptohall24 (kleine Stichprobe), goldshell.company (Official-Claim vs. Herstellerdomain, keine direkte Betrugswarnung).
- P1-PUB-02 (2026-11-05 21:24 Asia/Nicosia): Rest-Risiken — Trustpilot live für Antminer Distribution, CryptoMinerBros, MillionMiner, OneMiners blockiert (401/403) → Scores dort unverifiziert; Reddit und web.archive.org nicht lesbar; MillionMiner beruht auf einer Aggregator-Einzelquelle; OneMiners-Opfer-/Block-Aussagen nur über das Opfer belegt; Kaboomracks-Klagebehauptung ohne Gerichtsdokument; Compass-Verfahrensausgang nicht geprüft. Siehe `docs/_scratch/vendors/p1-pub-02/INDEX.md`.
