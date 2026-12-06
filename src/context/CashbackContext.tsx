import React, { createContext, useContext, useState, useCallback, ReactNode } from 'react';

interface OutboundParams {
  merchantId: string;
  merchantName: string;
  targetUrl: string;
  offerId?: string;
}

interface CashbackContextType {
  isPopupOpen: boolean;
  popupParams: OutboundParams | null;
  handleOutboundClick: (e: React.MouseEvent, params: OutboundParams) => void;
  closePopup: () => void;
  skipToMerchant: () => void;
}

const defaultCashbackContext: CashbackContextType = {
  isPopupOpen: false,
  popupParams: null,
  handleOutboundClick: (_e, params) => {
    if (typeof window !== 'undefined' && params?.targetUrl) {
      window.open(params.targetUrl, '_blank', 'noopener,noreferrer');
    }
  },
  closePopup: () => {},
  skipToMerchant: () => {},
};

const CashbackContext = createContext<CashbackContextType>(defaultCashbackContext);

function getSessionId(): string {
  if (typeof window === 'undefined') return '';
  let sid = localStorage.getItem('cashback_session_id');
  if (!sid) {
    sid = crypto.randomUUID();
    localStorage.setItem('cashback_session_id', sid);
  }
  return sid;
}

export const CashbackProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const [isPopupOpen, setIsPopupOpen] = useState(false);
  const [popupParams, setPopupParams] = useState<OutboundParams | null>(null);

  const handleOutboundClick = useCallback((e: React.MouseEvent, params: OutboundParams) => {
    e.preventDefault();
    setPopupParams(params);
    setIsPopupOpen(true);

    const sessionId = getSessionId();
    fetch('/api/cashback/outbound', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        session_id: sessionId,
        merchant_id: params.merchantId,
        merchant_name: params.merchantName,
        target_url: params.targetUrl,
        offer_id: params.offerId,
      }),
    }).catch(() => {});
  }, []);

  const closePopup = useCallback(() => {
    setIsPopupOpen(false);
    setPopupParams(null);
  }, []);

  const skipToMerchant = useCallback(() => {
    if (popupParams?.targetUrl) {
      window.open(popupParams.targetUrl, '_blank', 'noopener,noreferrer');
    }
    closePopup();
  }, [popupParams, closePopup]);

  return (
    <CashbackContext.Provider value={{ isPopupOpen, popupParams, handleOutboundClick, closePopup, skipToMerchant }}>
      {children}
    </CashbackContext.Provider>
  );
};

export const useCashback = () => useContext(CashbackContext);
