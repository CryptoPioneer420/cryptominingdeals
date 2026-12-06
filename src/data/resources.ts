import { ResourceItem } from '@/types';

export const MINING_POOLS: ResourceItem[] = [
  { id: 'p1', name: 'Foundry USA', description: 'Largest Bitcoin mining pool in North America.', url: '#', category: 'Pool', featured: true },
  { id: 'p2', name: 'AntPool', description: 'Leading mining pool managed by Bitmain.', url: '#', category: 'Pool' },
  { id: 'p3', name: 'F2Pool', description: 'Oldest Bitcoin mining pool, supports many alts.', url: '#', category: 'Pool' },
  { id: 'p4', name: 'ViaBTC', description: 'Global pool supporting BTC, LTC, and more.', url: '#', category: 'Pool' },
  { id: 'p5', name: 'Binance Pool', description: 'Integrated with Binance exchange ecosystem.', url: '#', category: 'Pool' },
];

export const WALLETS: ResourceItem[] = [
  { id: 'w1', name: 'Ledger Nano X', description: 'Bluetooth enabled secure hardware wallet.', url: '#', category: 'Wallet', featured: true },
  { id: 'w2', name: 'Trezor Safe 3', description: 'Next-gen hardware wallet with secure element.', url: '#', category: 'Wallet' },
  { id: 'w3', name: 'BitBox02', description: 'Swiss made, open source, focus on security.', url: '#', category: 'Wallet' },
  { id: 'w4', name: 'Tangem', description: 'Card-shaped cold wallet, very easy to use.', url: '#', category: 'Wallet' },
];

export const TAX_SOFTWARE: ResourceItem[] = [
  { id: 't1', name: 'Koinly', description: 'Calculates crypto taxes & generates reports.', url: '#', category: 'TaxSoftware', featured: true },
  { id: 't2', name: 'CoinLedger', description: 'Crypto tax software for DeFi and NFTs.', url: '#', category: 'TaxSoftware' },
  { id: 't3', name: 'Blockpit', description: 'European compliance focused tax tracking.', url: '#', category: 'TaxSoftware' },
  { id: 't4', name: 'Cointracking.info', description: 'Detailed portfolio tracking and tax reporting.', url: '#', category: 'TaxSoftware' },
];
