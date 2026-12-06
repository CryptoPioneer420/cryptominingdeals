import React, { createContext, useContext, useState, useEffect, useCallback, ReactNode } from 'react';
import { Miner, Coin, CoolingType, PortfolioItem } from '@/types';
import { COINS } from '@/data';
import { supabase } from '@/lib/supabase';
import { minerImageUrl } from '@/lib/cloudinary';

interface MinerContextType {
  miners: Miner[];
  coins: Coin[];
  compareList: string[];
  portfolio: PortfolioItem[];
  isLoading: boolean;
  lastUpdated: Date | null;
  refreshPrices: () => Promise<void>;
  addMiner: (miner: Miner) => void;
  updateMiner: (miner: Miner) => void;
  deleteMiner: (id: string) => void;
  resetToDefaults: () => void;
  toggleCompare: (id: string) => void;
  clearCompare: () => void;
  addToPortfolio: (minerId: string, count: number) => void;
  removeFromPortfolio: (minerId: string) => void;
  updatePortfolioCount: (minerId: string, count: number) => void;
}

const defaultMinerContext: MinerContextType = {
  miners: [],
  coins: COINS,
  compareList: [],
  portfolio: [],
  isLoading: false,
  lastUpdated: null,
  refreshPrices: async () => {},
  addMiner: () => {},
  updateMiner: () => {},
  deleteMiner: () => {},
  resetToDefaults: () => {},
  toggleCompare: () => {},
  clearCompare: () => {},
  addToPortfolio: () => {},
  removeFromPortfolio: () => {},
  updatePortfolioCount: () => {},
};

const MinerContext = createContext<MinerContextType>(defaultMinerContext);

function mapCooling(dbCooling: string): CoolingType {
  const map: Record<string, CoolingType> = {
    air: 'Air',
    hydro: 'Hydro',
    immersion: 'Immersion',
    passive: 'Air',
  };
  return map[dbCooling] || 'Air';
}

interface DbMinerRow {
  id: string;
  full_name: string;
  manufacturer: string;
  brand_slug?: string | null;
  model_slug?: string | null;
  algorithm: string;
  hashrate: number;
  hashrate_unit: string;
  power_watts: number;
  noise_db: number | null;
  cooling: string;
  price_usd: number | null;
  image_slug: string | null;
  release_date: string | null;
  dimensions: string | null;
  weight_grams: number | null;
  description: string | null;
  voltage: string | null;
  interface: string | null;
  temp_range: string | null;
  miner_coins?: { coin_symbol: string }[];
  miner_vendor_links?: { vendor_name: string | null; vendor_domain: string; url: string }[];
}

function mapDbMinerToMiner(row: DbMinerRow): Miner {
  return {
    id: row.id,
    name: row.full_name,
    manufacturer: row.manufacturer,
    brand_slug: row.brand_slug ?? undefined,
    model_slug: row.model_slug ?? undefined,
    releaseDate: row.release_date ?? '',
    hashrate: row.hashrate,
    hashrateUnit: row.hashrate_unit,
    algorithm: row.algorithm,
    power: row.power_watts,
    noise: row.noise_db ?? 0,
    cooling: mapCooling(row.cooling),
    price: row.price_usd ?? 0,
    imageUrl: row.image_slug ? minerImageUrl(row.image_slug, 'detail') : undefined,
    minableCoins: row.miner_coins?.map((mc) => mc.coin_symbol) ?? [],
    vendorLinks:
      row.miner_vendor_links?.map((vl) => ({
        vendor: vl.vendor_name ?? vl.vendor_domain,
        url: vl.url,
      })) ?? [],
    dimensions: row.dimensions ?? undefined,
    weight: row.weight_grams ? `${(row.weight_grams / 1000).toFixed(1)}kg` : undefined,
    description: row.description ?? undefined,
    voltage: row.voltage ?? undefined,
    interface: row.interface ?? undefined,
    temperature: row.temp_range ?? undefined,
  };
}

async function loadMinersFromSupabase(): Promise<Miner[]> {
  const { data, error } = await supabase
    .from('miners')
    .select(
      `
      *,
      miner_coins(coin_symbol),
      miner_vendor_links(vendor_domain, vendor_name, url)
    `
    )
    .eq('is_active', true)
    .order('full_name');

  if (error) throw error;
  return (data as DbMinerRow[]).map(mapDbMinerToMiner);
}

export const MinerProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const [miners, setMiners] = useState<Miner[]>([]);
  const [coins] = useState<Coin[]>(COINS);
  const [isLoading] = useState(false);
  const [lastUpdated] = useState<Date | null>(null);
  const [compareList, setCompareList] = useState<string[]>([]);

  const [portfolio, setPortfolio] = useState<PortfolioItem[]>(() => {
    if (typeof window === 'undefined') return [];
    try {
      const saved = localStorage.getItem('mining-hub-portfolio');
      return saved ? JSON.parse(saved) : [];
    } catch (err) {
      console.error('[MinerContext] Failed reading portfolio from localStorage:', err);
      return [];
    }
  });

  useEffect(() => {
    if (typeof window !== 'undefined') {
      localStorage.setItem('mining-hub-portfolio', JSON.stringify(portfolio));
    }
  }, [portfolio]);

  useEffect(() => {
    let cancelled = false;

    const loadFromSupabase = async () => {
      try {
        const supabaseMiners = await loadMinersFromSupabase();
        if (!cancelled && supabaseMiners.length > 0) {
          setMiners(supabaseMiners);
        }
      } catch (err) {
        console.error('[MinerContext] Failed loading miners from Supabase:', err);
      }
    };

    loadFromSupabase();
    return () => {
      cancelled = true;
    };
  }, []);

  // Stop-Gate: No live external API calls to CoinGecko/WhatToMine/Blockchair yet
  const refreshPrices = useCallback(async () => {}, []);

  const addMiner = (miner: Miner) => {
    setMiners((prev) => [miner, ...prev]);
  };

  const updateMiner = (updatedMiner: Miner) => {
    setMiners((prev) => prev.map((m) => (m.id === updatedMiner.id ? updatedMiner : m)));
  };

  const deleteMiner = (id: string) => {
    setMiners((prev) => prev.filter((m) => m.id !== id));
    setCompareList((prev) => prev.filter((mid) => mid !== id));
    removeFromPortfolio(id);
  };

  const resetToDefaults = () => {
    if (typeof window !== 'undefined' && confirm('Reset miners to default list?')) {
      setMiners([]);
    }
  };

  const toggleCompare = (id: string) => {
    setCompareList((prev) => {
      if (prev.includes(id)) {
        return prev.filter((itemId) => itemId !== id);
      } else {
        if (prev.length >= 3) {
          if (typeof window !== 'undefined') {
            alert('You can compare up to 3 miners at a time.');
          }
          return prev;
        }
        return [...prev, id];
      }
    });
  };

  const clearCompare = () => {
    setCompareList([]);
  };

  const addToPortfolio = (minerId: string, count: number) => {
    setPortfolio((prev) => {
      const existing = prev.find((p) => p.minerId === minerId);
      if (existing) {
        return prev.map((p) => (p.minerId === minerId ? { ...p, count: p.count + count } : p));
      }
      return [...prev, { minerId, count }];
    });
  };

  const removeFromPortfolio = (minerId: string) => {
    setPortfolio((prev) => prev.filter((p) => p.minerId !== minerId));
  };

  const updatePortfolioCount = (minerId: string, count: number) => {
    if (count <= 0) {
      removeFromPortfolio(minerId);
    } else {
      setPortfolio((prev) => prev.map((p) => (p.minerId === minerId ? { ...p, count } : p)));
    }
  };

  return (
    <MinerContext.Provider
      value={{
        miners,
        coins,
        compareList,
        portfolio,
        isLoading,
        lastUpdated,
        refreshPrices,
        addMiner,
        updateMiner,
        deleteMiner,
        resetToDefaults,
        toggleCompare,
        clearCompare,
        addToPortfolio,
        removeFromPortfolio,
        updatePortfolioCount,
      }}
    >
      {children}
    </MinerContext.Provider>
  );
};

export const useMiners = () => useContext(MinerContext);
