import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { apiRequest } from '../lib/api';

const StoreContext = createContext({
  store: {
    store_name: 'ChatStore',
    tagline: 'Tell us what you want. We bring it.',
    delivery_message: 'within a minute',
    currency_symbol: 'INR',
    cod_enabled: true,
    digital_payment_enabled: true,
    auto_save_voice: true,
    welcome_message: "Hi! Tell me what you'd like to buy today, or ask what's available.",
  },
  refreshStore: async () => {},
});

export function StoreProvider({ children }) {
  const [store, setStore] = useState({
    store_name: 'ChatStore',
    tagline: 'Tell us what you want. We bring it.',
    delivery_message: 'within a minute',
    currency_symbol: 'INR',
    cod_enabled: true,
    digital_payment_enabled: true,
    auto_save_voice: true,
    welcome_message: "Hi! Tell me what you'd like to buy today, or ask what's available.",
  });

  const refreshStore = useCallback(async () => {
    try {
      const data = await apiRequest('/store/');
      if (data) {
        setStore(data);
        document.title = `${data.store_name || 'ChatStore'} — Order by Chat`;
      }
    } catch {
      // Keep defaults if backend is offline
    }
  }, []);

  useEffect(() => {
    refreshStore();
  }, [refreshStore]);

  return (
    <StoreContext.Provider value={{ store, refreshStore }}>
      {children}
    </StoreContext.Provider>
  );
}

export function useStore() {
  return useContext(StoreContext);
}

