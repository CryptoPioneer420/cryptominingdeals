import { Coin } from '@/types';

export const COINS: Coin[] = [
  { id: 'btc', symbol: 'BTC', name: 'Bitcoin', algorithm: 'SHA-256', price: 65000, revenuePerUnit: 0.085, unit: 'TH/s', difficultyTrend: 'up' },
  { id: 'ltc', symbol: 'LTC', name: 'Litecoin', algorithm: 'Scrypt', price: 85, revenuePerUnit: 0.012, unit: 'MH/s', difficultyTrend: 'stable' },
  { id: 'doge', symbol: 'DOGE', name: 'Dogecoin', algorithm: 'Scrypt', price: 0.12, revenuePerUnit: 0.005, unit: 'MH/s', difficultyTrend: 'stable' },
  { id: 'kas', symbol: 'KAS', name: 'Kaspa', algorithm: 'KHeavyHash', price: 0.15, revenuePerUnit: 0.45, unit: 'TH/s', difficultyTrend: 'up' },
  { id: 'etc', symbol: 'ETC', name: 'Ethereum Classic', algorithm: 'Etchash', price: 25, revenuePerUnit: 0.025, unit: 'MH/s', difficultyTrend: 'down' },
  { id: 'alph', symbol: 'ALPH', name: 'Alephium', algorithm: 'Blake3', price: 1.8, revenuePerUnit: 0.15, unit: 'TH/s', difficultyTrend: 'up' },
  { id: 'hns', symbol: 'HNS', name: 'Handshake', algorithm: 'Handshake', price: 0.015, revenuePerUnit: 0.08, unit: 'GH/s', difficultyTrend: 'stable' },
];
