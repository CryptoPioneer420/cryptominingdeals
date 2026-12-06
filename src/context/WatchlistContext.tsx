import React, { createContext, useContext, useState, useEffect, useCallback, ReactNode } from 'react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/context/AuthContext';

export interface WatchlistItem {
  id: string;
  minerId: string;
  priceAlertBelow: number | null;
  alertCurrency: string;
  notifyNewVendor: boolean;
  notifyPriceDrop: boolean;
}

interface WatchlistContextType {
  items: WatchlistItem[];
  isLoading: boolean;
  isInWatchlist: (minerId: string) => boolean;
  toggleWatchlist: (minerId: string) => Promise<void>;
  setPriceAlert: (minerId: string, price: number | null, currency?: string) => Promise<void>;
  removeFromWatchlist: (minerId: string) => Promise<void>;
}

const defaultWatchlistContext: WatchlistContextType = {
  items: [],
  isLoading: false,
  isInWatchlist: () => false,
  toggleWatchlist: async () => {},
  setPriceAlert: async () => {},
  removeFromWatchlist: async () => {},
};

const WatchlistContext = createContext<WatchlistContextType>(defaultWatchlistContext);

export const WatchlistProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const { user } = useAuth();
  const [items, setItems] = useState<WatchlistItem[]>([]);
  const [isLoading, setIsLoading] = useState(false);

  const loadWatchlist = useCallback(async () => {
    if (!user) {
      setItems([]);
      return;
    }

    setIsLoading(true);
    const { data, error } = await supabase
      .from('user_watchlists')
      .select('id, miner_id, price_alert_below, alert_currency, notify_new_vendor, notify_price_drop')
      .eq('user_id', user.id)
      .order('created_at', { ascending: false });

    if (!error && data) {
      setItems(
        data.map((row) => ({
          id: row.id,
          minerId: row.miner_id,
          priceAlertBelow: row.price_alert_below,
          alertCurrency: row.alert_currency ?? 'USD',
          notifyNewVendor: row.notify_new_vendor ?? true,
          notifyPriceDrop: row.notify_price_drop ?? true,
        }))
      );
    }
    setIsLoading(false);
  }, [user]);

  useEffect(() => {
    loadWatchlist();
  }, [loadWatchlist]);

  const isInWatchlist = useCallback(
    (minerId: string) => items.some((item) => item.minerId === minerId),
    [items]
  );

  const toggleWatchlist = useCallback(
    async (minerId: string) => {
      if (!user) return;

      const existing = items.find((item) => item.minerId === minerId);
      if (existing) {
        await supabase.from('user_watchlists').delete().eq('id', existing.id);
        setItems((prev) => prev.filter((item) => item.id !== existing.id));
      } else {
        const { data, error } = await supabase
          .from('user_watchlists')
          .insert({ user_id: user.id, miner_id: minerId })
          .select('id, miner_id, price_alert_below, alert_currency, notify_new_vendor, notify_price_drop')
          .single();

        if (!error && data) {
          setItems((prev) => [
            {
              id: data.id,
              minerId: data.miner_id,
              priceAlertBelow: data.price_alert_below,
              alertCurrency: data.alert_currency ?? 'USD',
              notifyNewVendor: data.notify_new_vendor ?? true,
              notifyPriceDrop: data.notify_price_drop ?? true,
            },
            ...prev,
          ]);
        }
      }
    },
    [user, items]
  );

  const setPriceAlert = useCallback(
    async (minerId: string, price: number | null, currency = 'USD') => {
      if (!user) return;
      const existing = items.find((item) => item.minerId === minerId);
      if (!existing) return;

      const { error } = await supabase
        .from('user_watchlists')
        .update({ price_alert_below: price, alert_currency: currency })
        .eq('id', existing.id);

      if (!error) {
        setItems((prev) =>
          prev.map((item) =>
            item.id === existing.id
              ? { ...item, priceAlertBelow: price, alertCurrency: currency }
              : item
          )
        );
      }
    },
    [user, items]
  );

  const removeFromWatchlist = useCallback(
    async (minerId: string) => {
      if (!user) return;
      const existing = items.find((item) => item.minerId === minerId);
      if (!existing) return;

      await supabase.from('user_watchlists').delete().eq('id', existing.id);
      setItems((prev) => prev.filter((item) => item.id !== existing.id));
    },
    [user, items]
  );

  return (
    <WatchlistContext.Provider
      value={{ items, isLoading, isInWatchlist, toggleWatchlist, setPriceAlert, removeFromWatchlist }}
    >
      {children}
    </WatchlistContext.Provider>
  );
};

export const useWatchlist = () => useContext(WatchlistContext);
