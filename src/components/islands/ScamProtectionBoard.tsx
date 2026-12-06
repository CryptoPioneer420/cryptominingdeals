import React, { useState, useEffect, useMemo } from 'react';
import {
  AlertTriangle,
  ShieldAlert,
  FileWarning,
  PlusCircle,
  CheckCircle2,
  ExternalLink,
  Search,
  Lock,
} from 'lucide-react';
import {
  VENDOR_MATRIX_SEED,
  resolveVendorTrustBadge,
  findVendorByDomainOrName,
  type VendorTrustRecord,
} from '@/data/uiTrustBadges';
import { PUBLIC_RENDER_VENDOR_LABELS } from '@/config/gates';

export type ScamSchemeCategory =
  | 'clone_domain'
  | 'crypto_prepayment'
  | 'customs_extortion'
  | 'refurbished_as_new'
  | 'fake_hosting';

export interface CommunityScamReport {
  id: string;
  reportedTarget: string;
  category: ScamSchemeCategory;
  minerModel: string;
  paymentMethod: string;
  lossAmountUsd?: number;
  dateIso: string;
  titleDe: string;
  titleEn: string;
  schemeNarrativeDe: string;
  schemeNarrativeEn: string;
  redFlagsDe: string[];
  redFlagsEn: string[];
  evidenceSummary: string;
  moderationStatus: 'documented_case' | 'pending_evidence_review';
}

const INITIAL_COMMUNITY_REPORTS: CommunityScamReport[] = [
  {
    id: 'scam-rep-01',
    reportedTarget: 'bitmain-vip-sales[.]com (Klon-Domain / Impersonation)',
    category: 'clone_domain',
    minerModel: 'Bitmain Antminer S21 XP (270 TH/s)',
    paymentMethod: 'USDT (TRC-20 Vorkasse)',
    lossAmountUsd: 5400,
    dateIso: '2026-10-18',
    titleDe: 'Gefälschte Hersteller-Domain mit 35 % Lockrabatt & Telegram-Abwicklung',
    titleEn: 'Cloned Manufacturer Domain with 35% Bait Discount & Telegram Checkout',
    schemeNarrativeDe:
      'Der Shop kopierte das komplette Layout von shop.bitmain.com inklusive gefälschtem SSL-Siegel. Nach Registrierung meldete sich ein angeblicher „Account Manager“ per WhatsApp/Telegram und bot 2× Antminer S21 XP als „Restposten ab Lager Hongkong“ weit unter Marktpreis an. Nach Überweisung der USDT-Vorkasse wurde eine gefälschte DHL-Waybill-Nummer gesendet. Drei Tage später verlangte der Täter weitere 1.800 USDT als angebliche „Zoll-Kaution“, bevor der Kontakt komplett abgebrochen wurde.',
    schemeNarrativeEn:
      'The website cloned the entire layout of shop.bitmain.com. After signup, a self-proclaimed account manager reached out via Telegram offering 2x Antminer S21 XP well below market price from HK stock. After sending USDT via TRC-20, a forged DHL waybill was sent, followed 3 days later by a demand for an additional 1,800 USDT "customs release deposit" before blocking all communication.',
    redFlagsDe: [
      'Abweichende Domain statt der einzigen offiziellen Hersteller-Domain shop.bitmain.com',
      'Preis lag über 30 % unter dem regulären Spot-Marktpreis pro TH/s',
      'Zahlung ausschließlich per unumkehrbarem Krypto-Transfer (USDT TRC-20) auf private Wallet',
      'Nachträgliche Geldforderung für angebliche Zoll-/Versicherungsfreigabe',
    ],
    redFlagsEn: [
      'Lookalike domain instead of the sole official manufacturer domain shop.bitmain.com',
      'Price was more than 30% below prevailing spot market $/TH',
      'Payment restricted to irreversible USDT TRC-20 transfer to a non-custodial wallet',
      'Secondary extortion demand for fabricated customs/insurance clearance fees',
    ],
    evidenceSummary: 'TRON TXID + Proforma-Rechnung + Domain-Whois dokumentiert',
    moderationStatus: 'documented_case',
  },
  {
    id: 'scam-rep-02',
    reportedTarget: 'Alibaba / WhatsApp „Shenzhen Fast-Hash Trading“',
    category: 'refurbished_as_new',
    minerModel: 'Bitmain Antminer L9 (17 GH/s)',
    paymentMethod: 'Banküberweisung (SWIFT nach Hongkong)',
    lossAmountUsd: 6800,
    dateIso: '2026-09-29',
    titleDe: 'Ausgemusterte und übermalte Altgeräte mit defekten Hashboards als „Brand New“ geliefert',
    titleEn: 'Heavily Used & Repainted Units with Dead Hashboards Shipped as "Brand New"',
    schemeNarrativeDe:
      'Verkäufer warb in einschlägigen Facebook- und Telegram-Gruppen mit Videos einer großen Lagerhalle in Shenzhen. Im Kaufvertrag wurde ausdrücklich „100% Brand New Sealed with Bitmain Warranty“ vereinbart. Geliefert wurden jedoch Geräte mit gefälschten Seriennummern-Aufklebern: Die Seriennummern-Abfrage bei Bitmain ergab ein abgelaufenes Garantiedatum von 2024, und eines der drei Hashboards fiel bereits nach 4 Stunden Betrieb wegen korrodierter Chips komplett aus.',
    schemeNarrativeEn:
      'Seller advertised warehouse videos in Telegram groups and issued an invoice stating "100% Brand New Sealed". Upon arrival, the serial number stickers turned out to be counterfeits; Bitmain serial lookup showed expired warranty from 2024, and one hashboard failed within 4 hours due to corroded ASIC chips.',
    redFlagsDe: [
      'Seriennummern wurden vor Versand nicht per Live-Video mit aktuellem Tagesdatum gezeigt',
      'Keine Zahlung per Kreditkarte oder dokumentiertem Treuhandkonto möglich',
      'Aufkleber am Gehäuse wiesen abweichende Schriftart und fehlenden QR-Prüfcode auf',
    ],
    redFlagsEn: [
      'Refused to provide live video verification of serial numbers with current date prior to shipment',
      'No buyer-protection payment method offered',
      'Counterfeit serial stickers with wrong font and invalid manufacturer QR code',
    ],
    evidenceSummary: 'Bitmain SN-Check-Screenshot + Hashboard-Diagnoselog dokumentiert',
    moderationStatus: 'documented_case',
  },
  {
    id: 'scam-rep-03',
    reportedTarget: 'Unregistrierter EU-Reseller (EXW-Falle statt DDP)',
    category: 'customs_extortion',
    minerModel: 'Bitmain Antminer S21e XP Hyd 3U',
    paymentMethod: 'SEPA-Vorkasse',
    lossAmountUsd: 2150,
    dateIso: '2026-10-05',
    titleDe: 'Versprochener „Inklusive Zoll & MwSt. (DDP)“-Versand entpuppte sich als EXW-Sendung aus China',
    titleEn: 'Promised "All-Inclusive DDP" Shipment Turned Out to Be Uncleared EXW Dispatch from China',
    schemeNarrativeDe:
      'Auf der Produktseite stand im Banner „Kostenloser EU-Versand ohne Zollkosten“. Im Kleingedruckten der Auftragsbestätigung stand jedoch Incoterm EXW Shenzhen. Als das Gerät am Flughafen Frankfurt ankam, verlangte der Express-Frachtführer 19 % Einfuhrumsatzsteuer plus Zollabfertigungsgebühren. Der Händler verweigerte jede Erstattung und verwies auf seine AGB.',
    schemeNarrativeEn:
      'The shop banner advertised "Free EU Delivery with Customs Included", but the invoice quietly listed Incoterm EXW Shenzhen. Upon arrival at Frankfurt Airport, customs demanded 19% import VAT plus brokerage fees, which the seller refused to cover.',
    redFlagsDe: [
      'Widerspruch zwischen Werbebanner („Zollfrei“) und ausgewiesenem Incoterm (EXW/DAP statt DDP) auf der Rechnung',
      'Fehlende Umsatzsteuer-Identifikationsnummer (USt-IdNr.) im Impressum des Shops',
    ],
    redFlagsEn: [
      'Contradiction between marketing banner ("Customs included") and invoice Incoterm (EXW/DAP instead of DDP)',
      'Missing EU VAT registration number in company imprint',
    ],
    evidenceSummary: 'DHL Express Zollbescheid + Rechnungsbeleg dokumentiert',
    moderationStatus: 'documented_case',
  },
  {
    id: 'scam-rep-04',
    reportedTarget: 'Cloud-/Phantom-Hosting „0.029 $/kWh All-In“',
    category: 'fake_hosting',
    minerModel: '5× Antminer S21 Pro (Buy & Host Paket)',
    paymentMethod: 'USDT (ERC-20)',
    lossAmountUsd: 14500,
    dateIso: '2026-10-24',
    titleDe: 'Phantom-Hosting mit unrealistischem 0,029 $/kWh Strompreis und simuliertem Dashboard',
    titleEn: 'Phantom Hosting Facility with Unrealistic $0.029/kWh Rate & Simulated Hashrate Dashboard',
    schemeNarrativeDe:
      'Der Anbieter verkaufte „Buy & Host“-Pakete mit angeblichem Standort in Südamerika zu 0,029 $/kWh ohne Mindestabnahme. Statt einer echten Pool-Verbindung (eigenes Sub-Account bei Foundry/ViaBTC/Antpool) sah der Käufer nur ein internes Web-Dashboard mit erfundenen Erträgen. Als der Käufer die Auszahlung oder den Versand der Hardware anforderte, wurde das Nutzerkonto gesperrt.',
    schemeNarrativeEn:
      'Provider sold "Buy & Host" packages claiming a $0.029/kWh rate with 1-unit MOQ. Instead of pointing miners to the buyer’s own mining pool sub-account (Foundry/Antpool/ViaBTC), the platform only showed a fake internal dashboard and froze the account upon withdrawal request.',
    redFlagsDe: [
      'Strompreis unter 0,04 $/kWh für Einzelgeräte ist wirtschaftlich fast immer ein Lockvogel-Indikator',
      'Keine direkte Stratum-Verbindung zum eigenen Mining-Pool-Account des Kunden erlaubt',
      'Kein physischer Standortnachweis und keine Seriennummern-Zuweisung der Miner',
    ],
    redFlagsEn: [
      'Retail 1-unit hosting rate below $0.04/kWh is almost always an economic red flag',
      'Refusal to let the customer configure their own external Stratum mining pool URL',
      'No verifiable physical facility address or unit serial number assignment',
    ],
    evidenceSummary: 'Dashboard-Screenshots + ERC-20 Transaktionshistorie dokumentiert',
    moderationStatus: 'documented_case',
  },
];

const STORAGE_KEY = 'cmd_community_scam_reports_v2';

export interface ScamProtectionBoardProps {
  lang?: 'de' | 'en';
  isAdminPreview?: boolean;
}

const ScamProtectionBoard: React.FC<ScamProtectionBoardProps> = ({
  lang = 'de',
  isAdminPreview = false,
}) => {
  const isDe = lang === 'de';
  const showVendorAuditNames = PUBLIC_RENDER_VENDOR_LABELS || isAdminPreview;

  const [reports, setReports] = useState<CommunityScamReport[]>(INITIAL_COMMUNITY_REPORTS);
  const [selectedCategory, setSelectedCategory] = useState<'all' | ScamSchemeCategory>('all');
  const [searchTerm, setSearchTerm] = useState('');
  const [scannerInput, setScannerInput] = useState('');
  const [showSubmitForm, setShowSubmitForm] = useState(false);
  const [submitSuccess, setSubmitSuccess] = useState(false);

  const scannerAnalysis = useMemo(() => {
    const raw = scannerInput.trim().toLowerCase();
    if (!raw) return null;
    const cleanedDomain = raw
      .replace(/^https?:\/\//, '')
      .replace(/^www\./, '')
      .split('/')[0]
      .replace(/\[\.\]/g, '.');

    const officialManufacturers: Record<string, string> = {
      'shop.bitmain.com': 'Bitmain Official Shop',
      'bitmain.com': 'Bitmain Official Corporate Domain',
      'iceriver.io': 'IceRiver Official Manufacturer Domain',
      'canaan.io': 'Canaan (Avalon) Official Domain',
      'whatsminer.com': 'MicroBT WhatsMiner Official Domain',
      'goldshell.com': 'Goldshell Official Domain',
    };

    if (officialManufacturers[cleanedDomain]) {
      return {
        level: 'official' as const,
        domain: cleanedDomain,
        headlineDe: `Offizielle Hersteller-Domain erkannt (${officialManufacturers[cleanedDomain]})`,
        headlineEn: `Official Manufacturer Domain Recognized (${officialManufacturers[cleanedDomain]})`,
        detailDe:
          'Diese Domain gehört zum offiziellen Original-Hersteller. Achte dennoch darauf, dass du dich wirklich per HTTPS auf exakt dieser Domain befindest.',
        detailEn:
          'This domain belongs to the official hardware manufacturer. Always verify the exact HTTPS certificate in your browser address bar.',
      };
    }

    // Check for brand-impersonation / lookalike domains
    const impersonatedBrand = ['bitmain', 'antminer', 'iceriver', 'whatsminer', 'canaan', 'goldshell'].find(
      (b) => cleanedDomain.includes(b)
    );
    if (impersonatedBrand) {
      return {
        level: 'impersonation' as const,
        domain: cleanedDomain,
        headlineDe: `AKUTE WARNUNG: Verdacht auf Hersteller-Klon-Domain („${impersonatedBrand}“ im Domainnamen)`,
        headlineEn: `HIGH ALERT: Suspected Manufacturer Clone Domain ("${impersonatedBrand}" in domain)`,
        detailDe: `Die Domain „${cleanedDomain}“ enthält den Markennamen „${impersonatedBrand}“, ist aber NICHT die offizielle Hersteller-Domain (z. B. shop.bitmain.com oder iceriver.io). Hohes Risiko einer Klon-/Vorkasse-Falle!`,
        detailEn: `The domain "${cleanedDomain}" contains the brand name "${impersonatedBrand}" but is NOT the official manufacturer domain. Extreme risk of a clone-shop prepayment trap!`,
      };
    }

    const matchedVendor = findVendorByDomainOrName(cleanedDomain);
    if (matchedVendor) {
      const badge = resolveVendorTrustBadge(matchedVendor, lang);
      return {
        level: matchedVendor.status,
        domain: matchedVendor.domain,
        vendorName: matchedVendor.name,
        headlineDe: `${matchedVendor.name} (${matchedVendor.domain}) — ${badge.badgeLabel}`,
        headlineEn: `${matchedVendor.name} (${matchedVendor.domain}) — ${badge.badgeLabel}`,
        detailDe: badge.shortText,
        detailEn: badge.shortText,
      };
    }

    return {
      level: 'unknown' as const,
      domain: cleanedDomain,
      headlineDe: `Domain „${cleanedDomain}“ ist noch nicht in unserer 32-Händler-Prüfmatrix erfasst`,
      headlineEn: `Domain "${cleanedDomain}" is not yet listed in our 32-vendor audit matrix`,
      detailDe:
        'Unbekannte Shops erfordern höchste Vorsicht: Niemals ungesicherte USDT-/Krypto-Vorkasse ohne überprüfbare Handelsregister-Historie, Incoterm-Klarheit (DDP vs. EXW) und Seriennummern-Videonachweis senden.',
      detailEn:
        'Unlisted shops require strict caution: Never send irreversible USDT/crypto prepayments without corporate registry verification, clear Incoterms (DDP vs. EXW), and live serial-number video proof.',
    };
  }, [scannerInput, lang]);

  // Form states
  const [formTarget, setFormTarget] = useState('');
  const [formCategory, setFormCategory] = useState<ScamSchemeCategory>('clone_domain');
  const [formMiner, setFormMiner] = useState('');
  const [formPayment, setFormPayment] = useState('USDT / Crypto');
  const [formLoss, setFormLoss] = useState('');
  const [formTitle, setFormTitle] = useState('');
  const [formNarrative, setFormNarrative] = useState('');
  const [formRedFlags, setFormRedFlags] = useState('');
  const [formEvidence, setFormEvidence] = useState('');

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved) as CommunityScamReport[];
        if (Array.isArray(parsed) && parsed.length > 0) {
          setReports([...parsed, ...INITIAL_COMMUNITY_REPORTS]);
        }
      }
    } catch (err) {
      console.error('[ScamProtectionBoard] Failed reading reports from localStorage:', err);
    }
  }, []);

  const categoryLabels: Record<ScamSchemeCategory, { de: string; en: string }> = {
    clone_domain: {
      de: 'Klon-Domain / Fake-Hersteller',
      en: 'Clone Domain / Brand Impersonation',
    },
    crypto_prepayment: {
      de: 'USDT-/Vorkasse-Nichtlieferung',
      en: 'Crypto Prepayment Non-Delivery',
    },
    customs_extortion: {
      de: 'Zoll-/DDP-Kostenfalle',
      en: 'Customs / Fake-DDP Trap',
    },
    refurbished_as_new: {
      de: 'Gebraucht-/Defektware als Neuware',
      en: 'Used/Defective Sold as New',
    },
    fake_hosting: {
      de: 'Phantom-/Fake-Hosting',
      en: 'Phantom / Fake Hosting',
    },
  };

  const flaggedVendors = useMemo(() => {
    return VENDOR_MATRIX_SEED.filter(
      (v: VendorTrustRecord) => v.status === 'scam' || v.status === 'suspect'
    );
  }, []);

  const filteredReports = useMemo(() => {
    return reports.filter((r) => {
      const matchesCat = selectedCategory === 'all' || r.category === selectedCategory;
      const text = `${r.reportedTarget} ${r.minerModel} ${r.titleDe} ${r.titleEn} ${r.schemeNarrativeDe} ${r.schemeNarrativeEn}`.toLowerCase();
      const matchesSearch = !searchTerm || text.includes(searchTerm.toLowerCase());
      return matchesCat && matchesSearch;
    });
  }, [reports, selectedCategory, searchTerm]);

  const handleReportSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formTarget.trim() || !formTitle.trim() || !formNarrative.trim()) return;

    const flagsList = formRedFlags
      .split('\n')
      .map((s) => s.trim())
      .filter(Boolean);

    const newReport: CommunityScamReport = {
      id: `user-rep-${Date.now()}`,
      reportedTarget: formTarget.trim(),
      category: formCategory,
      minerModel: formMiner.trim() || 'ASIC Miner',
      paymentMethod: formPayment.trim() || 'Crypto / Wire',
      lossAmountUsd: formLoss ? Number.parseFloat(formLoss) : undefined,
      dateIso: new Date().toISOString().slice(0, 10),
      titleDe: formTitle.trim(),
      titleEn: formTitle.trim(),
      schemeNarrativeDe: formNarrative.trim(),
      schemeNarrativeEn: formNarrative.trim(),
      redFlagsDe:
        flagsList.length > 0
          ? flagsList
          : ['Vom meldenden Nutzer eingereichter Risikohinweis'],
      redFlagsEn:
        flagsList.length > 0 ? flagsList : ['Risk indicator submitted by reporting user'],
      evidenceSummary:
        formEvidence.trim() ||
        (isDe ? 'Nutzerbericht (Belegprüfung ausstehend)' : 'User report (evidence review pending)'),
      moderationStatus: 'pending_evidence_review',
    };

    const nextReports = [newReport, ...reports];
    setReports(nextReports);
    try {
      const userOnly = nextReports.filter((r) => r.id.startsWith('user-rep-'));
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(userOnly));
    } catch (err) {
      console.error('[ScamProtectionBoard] Failed saving report to localStorage:', err);
    }

    setFormTarget('');
    setFormMiner('');
    setFormLoss('');
    setFormTitle('');
    setFormNarrative('');
    setFormRedFlags('');
    setFormEvidence('');
    setSubmitSuccess(true);
    setShowSubmitForm(false);
  };

  return (
    <div className="space-y-10 animate-fade-in">
      {/* 1. Hero & Mission Header */}
      <section className="bg-[#111827] border border-rose-500/30 rounded-2xl p-6 lg:p-8 relative overflow-hidden">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="max-w-3xl space-y-2.5">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-rose-500/15 border border-rose-500/40 text-rose-300 text-xs font-mono font-semibold">
              <ShieldAlert size={14} />
              <span>
                {isDe
                  ? 'ASIC Scam-Protection · Blacklist & Community-Aufklärung'
                  : 'ASIC Scam-Protection · Blacklist & Community Intelligence'}
              </span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold text-slate-100">
              {isDe
                ? 'Schutz vor Fake-Shops, Klon-Domains & Vorkasse-Betrugsmaschen'
                : 'Protection Against Fake Shops, Cloned Domains & Prepayment Fraud'}
            </h1>
            <p className="text-sm text-slate-300 leading-relaxed">
              {isDe
                ? 'Im ASIC-Hardware-Markt entstehen jährlich Millionenverluste durch täuschend echte Hersteller-Klone, unumkehrbare USDT-Vorkasse-Fallen und gefälschte Hosting-Verträge. Hier dokumentieren wir bekannte Betrugsmaschen, behördliche/herstellerseitige Warnlisten und echte Erfahrungsberichte aus der Community.'
                : 'Millions are lost annually in the ASIC hardware market to cloned manufacturer domains, irreversible USDT prepayment traps, and phantom hosting contracts. Here we document known fraud schemes, manufacturer impersonation warnings, and community incident reports.'}
            </p>
          </div>

          <div className="flex flex-col sm:flex-row lg:flex-col gap-3 flex-shrink-0">
            <button
              type="button"
              onClick={() => {
                setShowSubmitForm((prev) => !prev);
                setSubmitSuccess(false);
              }}
              className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-mono text-xs font-bold transition-colors shadow-sm cursor-pointer"
            >
              <PlusCircle size={16} />
              <span>
                {isDe ? 'Betrugsfall / Masche melden' : 'Report Scam / Incident'}
              </span>
            </button>
          </div>
        </div>

        {/* 4 Core Fraud Archetypes */}
        <div className="mt-8 pt-6 border-t border-slate-800/80 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-[#0B0F17] border border-slate-800 rounded-xl p-4 space-y-1.5">
            <span className="text-xs font-mono font-bold text-rose-400 block">
              01 · {isDe ? 'Hersteller-Klon-Domains' : 'Manufacturer Clone Domains'}
            </span>
            <p className="text-xs text-slate-400 leading-relaxed">
              {isDe
                ? 'Täuschend echte Kopien von Bitmain oder IceRiver unter leicht abgewandelten Domains (z. B. .vip, .store, Bindestrich-Zusätze).'
                : 'Pixel-perfect copies of Bitmain or IceRiver under lookalike domains (.vip, .store, or hyphenated suffixes).'}
            </p>
          </div>
          <div className="bg-[#0B0F17] border border-slate-800 rounded-xl p-4 space-y-1.5">
            <span className="text-xs font-mono font-bold text-amber-400 block">
              02 · {isDe ? 'USDT-Vorkasse & Nachforderung' : 'USDT Prepayment & Extortion'}
            </span>
            <p className="text-xs text-slate-400 leading-relaxed">
              {isDe
                ? 'Lockpreise 30 % unter Marktpreis bei Zahlung per USDT. Nach Zahlung werden gefälschte Frachtbriefe geschickt und „Zoll-Kautionen“ erpresst.'
                : 'Bait prices 30% below market for USDT transfers, followed by fake tracking numbers and demands for "customs release deposits".'}
            </p>
          </div>
          <div className="bg-[#0B0F17] border border-slate-800 rounded-xl p-4 space-y-1.5">
            <span className="text-xs font-mono font-bold text-amber-400 block">
              03 · {isDe ? 'Refurbished als Neuware' : 'Refurbished Sold as New'}
            </span>
            <p className="text-xs text-slate-400 leading-relaxed">
              {isDe
                ? 'Gereinigte Altgeräte mit überklebten Seriennummern und abgelaufener Herstellergarantie werden als „Brand New Sealed“ verkauft.'
                : 'Cleaned farm units with counterfeit serial stickers and expired manufacturer warranty sold as "Brand New Sealed".'}
            </p>
          </div>
          <div className="bg-[#0B0F17] border border-slate-800 rounded-xl p-4 space-y-1.5">
            <span className="text-xs font-mono font-bold text-sky-400 block">
              04 · {isDe ? 'Phantom-Hosting (< 0,04 $/kWh)' : 'Phantom Hosting (< $0.04/kWh)'}
            </span>
            <p className="text-xs text-slate-400 leading-relaxed">
              {isDe
                ? 'Unrealistische Strompreise ohne echten Stratum-Pool-Zugang: Kunden sehen nur ein gefälschtes Web-Dashboard statt echter Hashrate.'
                : 'Unrealistic power rates without external Stratum pool connection: buyers only see a simulated dashboard instead of real hashes.'}
            </p>
          </div>
        </div>

        {/* Interactive Domain & Shop Instant Risk Scanner */}
        <div
          data-testid="domain-instant-scanner"
          className="mt-6 pt-6 border-t border-slate-800/80 space-y-3"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <label
              htmlFor="scam-domain-scanner-input"
              className="text-xs font-mono uppercase tracking-wider text-slate-200 font-bold flex items-center gap-2"
            >
              <Search size={14} className="text-rose-400" />
              <span>
                {isDe
                  ? 'Domain- & Shop-Schnellcheck (Hersteller-Klon & R2-Matrix-Prüfung)'
                  : 'Instant Domain & Shop Scanner (Clone Detection & R2 Matrix Lookup)'}
              </span>
            </label>
            <div className="flex flex-wrap gap-1.5 text-[11px] font-mono">
              <span className="text-slate-400">
                {isDe ? 'Beispiel testen:' : 'Test example:'}
              </span>
              {['shop.bitmain.com', 'bitmain-vip-sales.com', 'asicmarketplace.com'].map(
                (sample) => (
                  <button
                    key={sample}
                    type="button"
                    onClick={() => setScannerInput(sample)}
                    className="px-2 py-0.5 rounded bg-[#0B0F17] border border-slate-800 text-slate-300 hover:border-rose-500/40 hover:text-white cursor-pointer"
                  >
                    {sample}
                  </button>
                )
              )}
            </div>
          </div>

          <div className="flex flex-col sm:flex-row gap-2">
            <input
              id="scam-domain-scanner-input"
              type="text"
              value={scannerInput}
              onChange={(e) => setScannerInput(e.target.value)}
              placeholder={
                isDe
                  ? 'Shop-URL oder Domain eingeben (z. B. https://bitmain-vip-sales.com oder shop.bitmain.com)...'
                  : 'Paste shop URL or domain (e.g. https://bitmain-vip-sales.com or shop.bitmain.com)...'
              }
              className="flex-1 px-4 py-2.5 rounded-xl border border-slate-700 bg-[#0B0F17] text-slate-100 text-sm font-mono placeholder-slate-500 focus:border-rose-500"
            />
            {scannerInput && (
              <button
                type="button"
                onClick={() => setScannerInput('')}
                className="px-4 py-2 rounded-xl border border-slate-800 bg-[#0B0F17] text-xs font-mono text-slate-400 hover:text-white cursor-pointer"
              >
                {isDe ? 'Zurücksetzen' : 'Clear'}
              </button>
            )}
          </div>

          {scannerAnalysis && (
            <div
              className={`rounded-xl border p-4 text-xs font-mono space-y-1.5 ${
                scannerAnalysis.level === 'official' || scannerAnalysis.level === 'legit'
                  ? 'bg-emerald-950/25 border-emerald-500/40 text-emerald-200'
                  : scannerAnalysis.level === 'impersonation' || scannerAnalysis.level === 'scam'
                  ? 'bg-rose-950/30 border-rose-500/50 text-rose-200'
                  : 'bg-amber-950/25 border-amber-500/40 text-amber-200'
              }`}
            >
              <div className="font-bold text-sm">
                {isDe ? scannerAnalysis.headlineDe : scannerAnalysis.headlineEn}
              </div>
              <p className="text-slate-300 font-sans leading-relaxed">
                {isDe ? scannerAnalysis.detailDe : scannerAnalysis.detailEn}
              </p>
            </div>
          )}
        </div>
      </section>

      {/* Optional Submission Confirmation */}
      {submitSuccess && (
        <div
          role="status"
          className="rounded-xl border border-emerald-500/40 bg-emerald-950/30 p-4 text-sm text-emerald-200 flex items-center gap-3"
        >
          <CheckCircle2 size={18} className="text-emerald-400 flex-shrink-0" />
          <span>
            {isDe
              ? 'Vielen Dank! Dein Erfahrungsbericht wurde dem Community-Board hinzugefügt und zur redaktionellen Belegprüfung vorgemerkt.'
              : 'Thank you! Your incident report has been added to the community board and queued for editorial evidence review.'}
          </span>
        </div>
      )}

      {/* 2. Interactive Incident Submission Form */}
      {showSubmitForm && (
        <section className="bg-[#111827] border border-rose-500/40 rounded-2xl p-6 lg:p-8 space-y-6">
          <div className="flex items-center justify-between border-b border-slate-800 pb-4">
            <div>
              <h2 className="text-lg font-bold text-slate-100">
                {isDe
                  ? 'Neuen Betrugsfall / Erfahrungsbericht einreichen'
                  : 'Submit New Scam Incident / Experience Report'}
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                {isDe
                  ? 'Beschreibe sachlich den Ablauf der Masche und nenne vorhandene Belege (z. B. TXID, Domain, Rechnungsnummer), um andere Käufer zu warnen.'
                  : 'Provide a factual description of the scheme and reference verifiable evidence (e.g. TXID, domain, invoice) to protect other buyers.'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowSubmitForm(false)}
              className="text-xs font-mono text-slate-400 hover:text-slate-200"
            >
              {isDe ? 'Schließen ✕' : 'Close ✕'}
            </button>
          </div>

          <form onSubmit={handleReportSubmit} className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-mono uppercase text-slate-400 mb-1">
                  {isDe ? 'Betroffene Domain / Shop / Kontakt *' : 'Reported Domain / Shop / Handle *'}
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. example-miner-shop.com"
                  value={formTarget}
                  onChange={(e) => setFormTarget(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-700 bg-[#0B0F17] text-slate-100 text-sm font-mono"
                />
              </div>

              <div>
                <label className="block text-xs font-mono uppercase text-slate-400 mb-1">
                  {isDe ? 'Art der Betrugsmasche *' : 'Fraud Scheme Category *'}
                </label>
                <select
                  value={formCategory}
                  onChange={(e) => setFormCategory(e.target.value as ScamSchemeCategory)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-700 bg-[#0B0F17] text-slate-100 text-sm font-mono"
                >
                  {(Object.keys(categoryLabels) as ScamSchemeCategory[]).map((cat) => (
                    <option key={cat} value={cat}>
                      {isDe ? categoryLabels[cat].de : categoryLabels[cat].en}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-mono uppercase text-slate-400 mb-1">
                  {isDe ? 'Betroffenes Gerät (optional)' : 'Affected Miner Model (optional)'}
                </label>
                <input
                  type="text"
                  placeholder="e.g. Antminer S21 Pro / L9"
                  value={formMiner}
                  onChange={(e) => setFormMiner(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-700 bg-[#0B0F17] text-slate-100 text-sm font-mono"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-mono uppercase text-slate-400 mb-1">
                  {isDe ? 'Zahlungsmethode' : 'Payment Method'}
                </label>
                <input
                  type="text"
                  placeholder="USDT TRC-20 / Wire / SEPA"
                  value={formPayment}
                  onChange={(e) => setFormPayment(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-700 bg-[#0B0F17] text-slate-100 text-sm font-mono"
                />
              </div>

              <div>
                <label className="block text-xs font-mono uppercase text-slate-400 mb-1">
                  {isDe ? 'Schadenshöhe in USD (optional)' : 'Loss Amount in USD (optional)'}
                </label>
                <input
                  type="number"
                  min="0"
                  placeholder="e.g. 4200"
                  value={formLoss}
                  onChange={(e) => setFormLoss(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-700 bg-[#0B0F17] text-slate-100 text-sm font-mono tabular-nums"
                />
              </div>

              <div>
                <label className="block text-xs font-mono uppercase text-slate-400 mb-1">
                  {isDe ? 'Vorhandene Nachweise (TXID / Rechnung)' : 'Available Evidence (TXID / Invoice)'}
                </label>
                <input
                  type="text"
                  placeholder="TXID / Invoice # / Screenshot ref"
                  value={formEvidence}
                  onChange={(e) => setFormEvidence(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-700 bg-[#0B0F17] text-slate-100 text-sm font-mono"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-mono uppercase text-slate-400 mb-1">
                {isDe ? 'Kurztitel des Vorfalls *' : 'Incident Summary Title *'}
              </label>
              <input
                type="text"
                required
                placeholder={
                  isDe
                    ? 'z. B. Nichtlieferung nach USDT-Anzahlung & nachträgliche Zoll-Forderung'
                    : 'e.g. Non-delivery after USDT deposit & secondary customs fee demand'
                }
                value={formTitle}
                onChange={(e) => setFormTitle(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-700 bg-[#0B0F17] text-slate-100 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-mono uppercase text-slate-400 mb-1">
                {isDe
                  ? 'Wie ist die Masche genau abgelaufen? (Schritt für Schritt) *'
                  : 'How did the scheme unfold? (Step-by-step description) *'}
              </label>
              <textarea
                rows={4}
                required
                placeholder={
                  isDe
                    ? 'Schildere sachlich: Wie kam der Kontakt zustande? Was wurde versprochen? Wann trat das Problem auf?'
                    : 'Describe factually: How was contact established? What was promised? What happened after payment?'
                }
                value={formNarrative}
                onChange={(e) => setFormNarrative(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-700 bg-[#0B0F17] text-slate-100 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-mono uppercase text-slate-400 mb-1">
                {isDe
                  ? 'Warnsignale (Red Flags) für andere Käufer (1 pro Zeile, optional)'
                  : 'Red Flags for other buyers (1 per line, optional)'}
              </label>
              <textarea
                rows={2}
                placeholder={
                  isDe
                    ? 'z. B. Nur Krypto-Zahlung akzeptiert\nGefälschte DHL-Trackingnummer'
                    : 'e.g. Only accepted crypto payment\nForged DHL tracking number'
                }
                value={formRedFlags}
                onChange={(e) => setFormRedFlags(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-700 bg-[#0B0F17] text-slate-100 text-sm"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-4 pt-2">
              <p className="text-[11px] font-mono text-slate-400 max-w-xl">
                {isDe
                  ? 'Hinweis: Bitte ausschließlich wahrheitsgemäße, belegbare Tatsachen schildern. Öffentliche Händler-Warnlabels unterliegen der redaktionellen Belegprüfung.'
                  : 'Note: Please submit only truthful, verifiable facts. Public vendor warning labels require editorial evidence verification.'}
              </p>
              <button
                type="submit"
                className="px-6 py-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-mono text-xs font-bold transition-colors cursor-pointer"
              >
                {isDe ? 'Bericht veröffentlichen' : 'Publish Incident Report'}
              </button>
            </div>
          </form>
        </section>
      )}

      {/* 3. Community Incident Forum & Erfahrungsberichte */}
      <section className="space-y-6">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <h2 className="text-xl font-bold text-slate-100 flex items-center gap-2">
              <FileWarning size={20} className="text-amber-400" />
              <span>
                {isDe
                  ? 'Community Scam-Protection: Dokumentierte Fälle & Erfahrungsberichte'
                  : 'Community Scam-Protection: Documented Cases & Incident Reports'}
              </span>
            </h2>
            <p className="text-xs font-mono text-slate-400 mt-1">
              {isDe
                ? `${filteredReports.length} Berichte über konkrete Betrugsmaschen & Warnsignale`
                : `${filteredReports.length} reports detailing concrete fraud schemes & red flags`}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search
                size={15}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
              />
              <input
                type="text"
                placeholder={isDe ? 'Berichte durchsuchen...' : 'Search reports...'}
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="pl-8 pr-3 py-1.5 rounded-lg border border-slate-800 bg-[#111827] text-xs text-slate-100 font-mono"
              />
            </div>

            {(['all', ...Object.keys(categoryLabels)] as const).map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setSelectedCategory(cat as 'all' | ScamSchemeCategory)}
                className={`px-2.5 py-1.5 rounded-lg text-xs font-mono border transition-colors ${
                  selectedCategory === cat
                    ? 'bg-rose-500/20 text-rose-300 border-rose-500/40 font-semibold'
                    : 'bg-[#111827] text-slate-400 border-slate-800 hover:text-slate-200'
                }`}
              >
                {cat === 'all'
                  ? isDe
                    ? 'Alle Maschen'
                    : 'All Schemes'
                  : isDe
                  ? categoryLabels[cat as ScamSchemeCategory].de
                  : categoryLabels[cat as ScamSchemeCategory].en}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-4">
          {filteredReports.map((rep) => (
            <article
              key={rep.id}
              className="bg-[#111827] border border-slate-800/90 rounded-2xl p-6 space-y-4 hover:border-slate-700 transition-colors"
            >
              <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-800/80 pb-4">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="px-2.5 py-0.5 rounded-full text-xs font-mono font-semibold bg-rose-500/15 text-rose-300 border border-rose-500/30">
                      {isDe
                        ? categoryLabels[rep.category].de
                        : categoryLabels[rep.category].en}
                    </span>
                    <span className="text-xs font-mono text-slate-400">
                      {rep.dateIso}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded text-[11px] font-mono ${
                        rep.moderationStatus === 'documented_case'
                          ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                          : 'bg-amber-500/15 text-amber-300 border border-amber-500/30'
                      }`}
                    >
                      {rep.moderationStatus === 'documented_case'
                        ? isDe
                          ? 'Belege dokumentiert'
                          : 'Evidence Documented'
                        : isDe
                        ? 'In Belegprüfung'
                        : 'Pending Evidence Review'}
                    </span>
                  </div>
                  <h3 className="text-lg font-bold text-slate-100 pt-1">
                    {isDe ? rep.titleDe : rep.titleEn}
                  </h3>
                  <div className="text-xs font-mono text-slate-400">
                    {isDe ? 'Gemeldetes Ziel / Muster:' : 'Reported Target / Pattern:'}{' '}
                    <strong className="text-rose-300">{rep.reportedTarget}</strong>
                  </div>
                </div>

                <div className="flex flex-wrap sm:flex-col items-end gap-1.5 text-xs font-mono tabular-nums">
                  <span className="px-2.5 py-1 rounded bg-[#0B0F17] border border-slate-800 text-slate-200">
                    {rep.minerModel}
                  </span>
                  <span className="text-slate-400">
                    {isDe ? 'Zahlung:' : 'Payment:'} {rep.paymentMethod}
                    {rep.lossAmountUsd
                      ? ` · ~$${rep.lossAmountUsd.toLocaleString('en-US')}`
                      : ''}
                  </span>
                </div>
              </div>

              {/* Narrative of how the scam worked */}
              <div className="space-y-2">
                <h4 className="text-xs font-mono uppercase tracking-wider text-slate-400 font-semibold">
                  {isDe ? 'Ablauf der Masche:' : 'How the Scheme Operated:'}
                </h4>
                <p className="text-sm text-slate-300 leading-relaxed">
                  {isDe ? rep.schemeNarrativeDe : rep.schemeNarrativeEn}
                </p>
              </div>

              {/* Red Flags Box */}
              <div className="bg-[#0B0F17] border border-amber-500/30 rounded-xl p-4 space-y-2">
                <div className="text-xs font-mono uppercase tracking-wider text-amber-300 font-semibold flex items-center gap-1.5">
                  <AlertTriangle size={14} />
                  <span>
                    {isDe
                      ? 'Typische Warnsignale (Red Flags) in diesem Fall:'
                      : 'Key Red Flags Identified in This Case:'}
                  </span>
                </div>
                <ul className="grid grid-cols-1 md:grid-cols-2 gap-1.5 text-xs text-slate-300 font-mono">
                  {(isDe ? rep.redFlagsDe : rep.redFlagsEn).map((flag, i) => (
                    <li key={i} className="flex items-start gap-2">
                      <span className="text-rose-400 font-bold">•</span>
                      <span>{flag}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[11px] font-mono text-slate-400">
                <span>
                  {isDe ? 'Beleg-Referenz:' : 'Evidence Ref:'} {rep.evidenceSummary}
                </span>
              </div>
            </article>
          ))}
        </div>
      </section>

      {/* 4. Internal R2 Vendor Watchlist & Impersonation Audit Section */}
      <section className="bg-[#111827] border border-slate-800/90 rounded-2xl p-6 lg:p-8 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 pb-4">
          <div>
            <h2 className="text-lg font-bold text-slate-100">
              {isDe
                ? 'Händler-Prüfmatrix & Hersteller-Imitationswarnungen (R2 Audit)'
                : 'Vendor Audit Matrix & Manufacturer Impersonation Warnings (R2 Audit)'}
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              {isDe
                ? 'Ergebnisse unserer Evidenz-Prüfung (16 dokumentierte Reseller, 15 Prüffälle mit offenen Rückfragen, 1 Hersteller-Imitationswarnung mit gesperrtem Outbound-Link).'
                : 'Results of our evidence audit (16 documented resellers, 15 cases with open verification caveats, 1 manufacturer impersonation warning with blocked outbound link).'}
            </p>
          </div>
          {!showVendorAuditNames && (
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-slate-900 border border-slate-700 text-xs font-mono text-amber-300">
              <Lock size={13} />
              <span>
                {isDe
                  ? 'Namentliche Einzel-Labels im Staging geschützt (PUBLIC_RENDER_VENDOR_LABELS=false)'
                  : 'Named labels protected in staging (PUBLIC_RENDER_VENDOR_LABELS=false)'}
              </span>
            </span>
          )}
        </div>

        {showVendorAuditNames ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {flaggedVendors.map((vendor) => {
              const badge = resolveVendorTrustBadge(vendor, lang);
              const isScam = vendor.status === 'scam';
              return (
                <div
                  key={vendor.id ?? vendor.name}
                  className={`rounded-xl border p-4 space-y-2.5 ${
                    isScam
                      ? 'bg-rose-950/20 border-rose-500/40'
                      : 'bg-[#0B0F17] border-amber-500/30'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-slate-100">
                      {vendor.name}{' '}
                      <span className="text-xs font-mono text-slate-400">({vendor.domain})</span>
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[11px] font-mono ${
                        isScam
                          ? 'bg-rose-500/20 text-rose-300 border border-rose-500/40'
                          : 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                      }`}
                    >
                      {badge.badgeLabel}
                    </span>
                  </div>
                  <p className="text-xs text-slate-300">{badge.shortText}</p>
                  {vendor.notes && (
                    <p className="text-[11px] text-slate-400 italic">{vendor.notes}</p>
                  )}
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[11px] font-mono text-slate-400">
                    <span>
                      {isDe ? 'Prüfstand:' : 'Verified:'} {badge.verifiedAt}
                    </span>
                    {badge.evidenceUrls.length > 0 && (
                      <div className="flex items-center gap-1.5">
                        <span>{isDe ? 'Belege:' : 'Evidence:'}</span>
                        {badge.evidenceUrls.map((u, idx) => (
                          <a
                            key={u}
                            href={u}
                            target="_blank"
                            rel="noopener noreferrer nofollow"
                            className="text-emerald-400 hover:underline inline-flex items-center gap-0.5"
                          >
                            [{idx + 1}] <ExternalLink size={10} />
                          </a>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="bg-[#0B0F17] border border-slate-800 rounded-xl p-5 text-xs font-mono text-slate-300 space-y-2">
            <p>
              {isDe
                ? 'Solange das Sicherheits-Gate PUBLIC_RENDER_VENDOR_LABELS = false steht, werden namentliche Händler-Warnlabels nur im autorisierten Admin-Audit-Modus (?admin_preview=<SECRET>) ausgespielt. Bei als scam:* eingestuften Domains ist der Outbound-Link jedoch auch öffentlich zu 100 % technisch gesperrt (Regel M4).'
                : 'While the safety gate PUBLIC_RENDER_VENDOR_LABELS = false is active, named vendor warning labels are only rendered in authorized Admin-Audit mode (?admin_preview=<SECRET>). Outbound links to scam:* domains remain 100% technically blocked at all times (Rule M4).'}
            </p>
          </div>
        )}
      </section>
    </div>
  );
};

export default ScamProtectionBoard;
