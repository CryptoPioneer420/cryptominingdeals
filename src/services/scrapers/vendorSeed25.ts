export type VendorStatus =
  | 'listed'
  | 'verified'
  | 'paused'
  | 'blocked'
  | 'manual_or_feed';

export type VendorPlatform = 'shopify' | 'woocommerce' | 'html' | 'unknown';

export interface SeedVendorSpec {
  id: string;
  name: string;
  domain: string | null;
  country: string;
  shipsTo: string[];
  defaultCurrency: 'USD' | 'EUR' | 'ZAR';
  initialStatus: VendorStatus;
  notes?: string;
}

/**
 * Exact 25-vendor starting list from Phase 3 specification.
 * Note: Third-party trust labels are NEVER imported or shown.
 * Default status is `listed` (except Stellapex without known domain -> `manual_or_feed`).
 */
export const PHASE3_VENDOR_SEED_25: readonly SeedVendorSpec[] = [
  {
    id: 'aceminers-io',
    name: 'AceMiners',
    domain: 'aceminers.io',
    country: 'US',
    shipsTo: ['US', 'CA', 'EU'],
    defaultCurrency: 'USD',
    initialStatus: 'listed',
  },
  {
    id: 'antminerdistribution-com',
    name: 'Antminer Distribution Europe BV',
    domain: 'antminerdistribution.com',
    country: 'NL',
    shipsTo: ['NL', 'DE', 'AT', 'CH', 'EU'],
    defaultCurrency: 'EUR',
    initialStatus: 'listed',
  },
  {
    id: 'asicmarketplace-com',
    name: 'ASIC Marketplace',
    domain: 'asicmarketplace.com',
    country: 'HK',
    shipsTo: ['US', 'DE', 'EU', 'GLOBAL'],
    defaultCurrency: 'USD',
    initialStatus: 'listed',
  },
  {
    id: 'aslminer-com',
    name: 'ASLMiner',
    domain: 'aslminer.com',
    country: 'HK',
    shipsTo: ['US', 'EU', 'GLOBAL'],
    defaultCurrency: 'USD',
    initialStatus: 'listed',
  },
  {
    id: 'bitarkminer-com',
    name: 'BitarkMiner',
    domain: 'bitarkminer.com',
    country: 'HK',
    shipsTo: ['US', 'EU', 'GLOBAL'],
    defaultCurrency: 'USD',
    initialStatus: 'listed',
  },
  {
    id: 'bt-miners-com',
    name: 'BT-Miners',
    domain: 'bt-miners.com',
    country: 'US',
    shipsTo: ['US', 'CA', 'EU', 'DE'],
    defaultCurrency: 'USD',
    initialStatus: 'listed',
  },
  {
    id: 'cooldragon-io',
    name: 'CoolDragon',
    domain: 'cooldragon.io',
    country: 'HK',
    shipsTo: ['US', 'EU', 'GLOBAL'],
    defaultCurrency: 'USD',
    initialStatus: 'listed',
  },
  {
    id: 'endlessmining-com',
    name: 'Endless Mining',
    domain: 'endlessmining.com',
    country: 'US',
    shipsTo: ['US', 'CA'],
    defaultCurrency: 'USD',
    initialStatus: 'listed',
  },
  {
    id: 'hashbranch-com',
    name: 'Hashbranch',
    domain: 'hashbranch.com',
    country: 'US',
    shipsTo: ['US', 'CA', 'EU'],
    defaultCurrency: 'USD',
    initialStatus: 'listed',
  },
  {
    id: 'hashrate-co-za',
    name: 'Hashrate.co.za',
    domain: 'hashrate.co.za',
    country: 'ZA',
    shipsTo: ['ZA'],
    defaultCurrency: 'ZAR',
    initialStatus: 'listed',
  },
  {
    id: 'heatbit-com',
    name: 'Heatbit',
    domain: 'heatbit.com',
    country: 'US',
    shipsTo: ['US', 'EU', 'DE'],
    defaultCurrency: 'USD',
    initialStatus: 'listed',
  },
  {
    id: 'jinglemining-com',
    name: 'JingleMining',
    domain: 'jinglemining.com',
    country: 'HK',
    shipsTo: ['US', 'EU', 'GLOBAL'],
    defaultCurrency: 'USD',
    initialStatus: 'listed',
  },
  {
    id: 'millionminer-com',
    name: 'MillionMiner',
    domain: 'millionminer.com',
    country: 'DE',
    shipsTo: ['DE', 'AT', 'CH', 'EU'],
    defaultCurrency: 'EUR',
    initialStatus: 'listed',
  },
  {
    id: 'mim-farm',
    name: 'MIM Farm',
    domain: 'mim.farm',
    country: 'US',
    shipsTo: ['US', 'GLOBAL'],
    defaultCurrency: 'USD',
    initialStatus: 'listed',
  },
  {
    id: 'minent-eu',
    name: 'Minent',
    domain: 'minent.eu',
    country: 'EU',
    shipsTo: ['DE', 'AT', 'CH', 'EU'],
    defaultCurrency: 'EUR',
    initialStatus: 'listed',
  },
  {
    id: 'cryptominerbros-com',
    name: 'CryptoMinerBros',
    domain: 'cryptominerbros.com',
    country: 'HK',
    shipsTo: ['US', 'DE', 'EU', 'GLOBAL'],
    defaultCurrency: 'USD',
    initialStatus: 'listed',
  },
  {
    id: 'miners1688-com',
    name: 'Miners1688',
    domain: 'miners1688.com',
    country: 'CN',
    shipsTo: ['US', 'EU', 'GLOBAL'],
    defaultCurrency: 'USD',
    initialStatus: 'listed',
  },
  {
    id: 'mining-technologies-de',
    name: 'Mining Technologies',
    domain: 'mining-technologies.de',
    country: 'DE',
    shipsTo: ['DE', 'AT', 'CH', 'EU'],
    defaultCurrency: 'EUR',
    initialStatus: 'listed',
  },
  {
    id: 'rigsmineria-com',
    name: 'RigsMineria',
    domain: 'rigsmineria.com',
    country: 'ES',
    shipsTo: ['ES', 'DE', 'EU'],
    defaultCurrency: 'EUR',
    initialStatus: 'listed',
  },
  {
    id: 'stellapex',
    name: 'Stellapex',
    domain: null,
    country: 'unknown',
    shipsTo: [],
    defaultCurrency: 'USD',
    initialStatus: 'manual_or_feed',
    notes: 'Domain unknown — scheduled for manual/feed onboarding.',
  },
  {
    id: 'whatsminer-com',
    name: 'WhatsMiner Official',
    domain: 'whatsminer.com',
    country: 'CN',
    shipsTo: ['US', 'EU', 'GLOBAL'],
    defaultCurrency: 'USD',
    initialStatus: 'listed',
  },
  {
    id: 'woyouminer-com',
    name: 'WoyouMiner',
    domain: 'woyouminer.com',
    country: 'CN',
    shipsTo: ['US', 'EU', 'GLOBAL'],
    defaultCurrency: 'USD',
    initialStatus: 'listed',
  },
  {
    id: 'xonmining-com',
    name: 'X-ON Mining',
    domain: 'xonmining.com',
    country: 'US',
    shipsTo: ['US', 'CA', 'EU'],
    defaultCurrency: 'USD',
    initialStatus: 'listed',
  },
  {
    id: 'zhenchainmicro-com',
    name: 'ZhenChain Micro',
    domain: 'zhenchainmicro.com',
    country: 'CN',
    shipsTo: ['US', 'EU', 'GLOBAL'],
    defaultCurrency: 'USD',
    initialStatus: 'listed',
  },
  {
    id: '21energy-com',
    name: '21energy',
    domain: '21energy.com',
    country: 'AT',
    shipsTo: ['AT', 'DE', 'CH', 'EU'],
    defaultCurrency: 'EUR',
    initialStatus: 'listed',
  },
] as const;
