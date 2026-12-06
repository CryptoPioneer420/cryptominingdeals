export type Algorithm =
  | 'SHA-256'
  | 'Scrypt'
  | 'Etchash'
  | 'KHeavyHash'
  | 'Blake256'
  | 'zkSNARK'
  | 'Blake3'
  | 'RandomX'
  | 'Handshake';

export type Language = 'en' | 'de' | 'ru' | 'es' | 'zh';
export type Currency = 'USD' | 'EUR' | 'GBP' | 'CNY';
export type CoolingType = 'Air' | 'Hydro' | 'Immersion';

// ============================================================================
// V2 Audit Extensions (JSONB & Oracle Schemas)
// ============================================================================

export interface CoolingInfraSpec {
  cooling_type: 'air' | 'hydro' | 'immersion';
  pue_overhead_factor: number; // default 0.05 for hydro
  dry_cooler_or_cdu_required: boolean;
  periphery_capex_usd?: number;
  voltage?: string;
  phase?: number;
  flow_rate_l_min?: number | [number, number];
  inlet_temp_range_c?: [number, number];
  pipe_connector_spec?: string;
  heat_reuse_potential_kw?: number;
}

export interface SoloLotteryMetrics {
  is_solo_capable: boolean;
  daily_block_odds_pct?: number;
  yearly_block_odds_pct?: number;
  expected_years_to_block?: number;
}

export type VendorTrustStatus = 'legit' | 'suspect' | 'scam';
export type VendorTrustSubCategory =
  | 'brand_auth_dispute'
  | 'unresolved_delivery_claim'
  | 'manufacturer_impersonation_warning'
  | (string & {});

export interface VendorTrustMeta {
  status: VendorTrustStatus;
  sub_category?: VendorTrustSubCategory;
  evidence_urls?: string[];
  verified_at?: string;
  snapshot_sha256?: string;
  buyer_protection_payments?: boolean;
}

export interface LandedCostProfile {
  shipping_from_country?: string;
  incoterm?: 'DDP' | 'DAP' | 'EXW' | 'unknown';
  vat_included?: boolean;
  us_tariff_rate_pct?: number;
  eu_duty_rate_pct?: number;
  estimated_shipping_usd?: number;
  delivery_days?: number;
}

export interface ConditionWarrantySpec {
  condition?: 'new' | 'used' | 'refurbished';
  warranty_provider?: 'manufacturer' | 'vendor' | 'none';
  warranty_days?: number;
  rma_repair_region?: string;
  assumed_downtime_pct?: number;
}

export type FreshnessStatus =
  | 'fresh'
  | 'stale'
  | 'network_quiet'
  | 'unconfirmed'
  | 'failed';

export interface OracleSnapshot {
  id: string;
  coin_ticker: string;
  algorithm: string;
  source: string;
  fetched_at: string;
  source_updated_at?: string | null;
  block_height?: number | null;
  block_hash?: string | null;
  difficulty: number;
  block_reward: number;
  nethash?: number | null;
  price_usd: number;
  freshness_status: FreshnessStatus;
  response_sha256: string;
}

// ============================================================================
// Core Domain Interfaces
// ============================================================================

export interface Coin {
  id: string;
  symbol: string;
  name: string;
  algorithm: Algorithm;
  price: number;
  revenuePerUnit: number; // Daily revenue per 1 unit of hashrate
  unit: string; // TH/s, GH/s, etc.
  difficultyTrend: 'up' | 'down' | 'stable';
}

export interface VendorLink {
  vendor: string;
  url: string;
  landed_cost_profile?: LandedCostProfile;
  condition_warranty_spec?: ConditionWarrantySpec;
}

export interface Miner {
  id: string;
  name: string;
  manufacturer: string;
  brand_slug?: string;
  model_slug?: string;
  releaseDate: string;
  hashrate: number;
  hashrateUnit: string;
  hashrateBase?: number;
  algorithm: string; // Flexible string from CSV
  power: number; // Watts
  noise: number; // dB
  cooling: CoolingType;
  price: number; // USD
  imageUrl?: string;
  efficiencyLabel?: string;
  minableCoins: string[]; // List of coin tickers
  vendorLinks: VendorLink[];
  dimensions?: string;
  weight?: string;
  description?: string;
  voltage?: string;
  interface?: string;
  temperature?: string;
  cooling_infra_spec?: CoolingInfraSpec;
  solo_lottery_metrics?: SoloLotteryMetrics | null;
}

export interface Vendor {
  id: string;
  name: string;
  country: string;
  rating: number;
  website: string;
  trusted: boolean;
  vendor_trust_meta?: VendorTrustMeta;
}

export interface MerchantOffer {
  id: string;
  merchant_id: string;
  miner_id: string;
  price: number;
  currency: Currency;
  in_stock: boolean;
  stock_quantity?: number;
  delivery_days?: number;
  warranty_months?: number;
  offer_url: string;
  condition: 'new' | 'refurbished' | 'used';
  is_featured: boolean;
  is_active: boolean;
  landed_cost_profile?: LandedCostProfile;
  condition_warranty_spec?: ConditionWarrantySpec;
}

export interface MiningEvent {
  id: string;
  name: string;
  date: string;
  location: string;
  discount?: string;
}

export interface ResourceItem {
  id: string;
  name: string;
  description: string;
  url: string;
  category: 'Pool' | 'Wallet' | 'TaxSoftware';
  icon?: string;
  featured?: boolean;
}

export interface RepairCenter {
  id: string;
  region: string;
  name: string;
  location: string;
  status: 'Active' | 'Inactive';
  specialization?: string;
  description: string;
}

export interface Equipment {
  id: string;
  name: string;
  type: 'Rack' | 'Tank' | 'Cooling' | 'Accessory';
  description: string;
  capacity?: string; // e.g. "4 Units" or "200kW"
  price: number;
  imageUrl?: string;
  compatibleCooling?: CoolingType[];
}

export interface HostingProvider {
  id: string;
  name: string;
  location: string; // Country/City
  pricePerKwh: number; // USD
  minUnits: number;
  security: string; // e.g. "24/7 Guards"
  greenEnergy: boolean;
  website: string;
  rating: number;
  features: string[];
  acceptedCooling?: CoolingType[];
  acceptedModels?: string[];
  uptimeSlaPct?: number;
  setupFeeUsd?: number;
  contractTermMonths?: number;
}

export interface PortfolioItem {
  minerId: string;
  count: number;
}

export interface AppSettings {
  electricityCost: number; // USD per kWh
  currency: Currency;
  language: Language;
  theme: 'light' | 'dark';
  poolFee: number; // %
}

export type SortField = 'profit' | 'hashrate' | 'power' | 'efficiency' | 'name' | 'roi';
export type SortDirection = 'asc' | 'desc';
