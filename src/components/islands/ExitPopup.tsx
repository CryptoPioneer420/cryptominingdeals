import React, { useState, useEffect, useRef } from 'react';
import { X, Gift, ExternalLink } from 'lucide-react';
import { useCashback } from '@/context/CashbackContext';

type PopupState = 'idle' | 'loading' | 'success' | 'error';

const ExitPopup: React.FC = () => {
  const { isPopupOpen, popupParams, closePopup, skipToMerchant } = useCashback();
  const [state, setState] = useState<PopupState>('idle');
  const [email, setEmail] = useState('');
  const [agreed, setAgreed] = useState(false);
  const [error, setError] = useState('');
  const [referenceId, setReferenceId] = useState('');
  const [countdown, setCountdown] = useState(3);
  const dialogRef = useRef<HTMLDivElement>(null);

  // Reset state when popup opens
  useEffect(() => {
    if (isPopupOpen) {
      setState('idle');
      setEmail('');
      setAgreed(false);
      setError('');
      setReferenceId('');
      setCountdown(3);
    }
  }, [isPopupOpen]);

  // Focus trap
  useEffect(() => {
    if (isPopupOpen) {
      dialogRef.current?.focus();
    }
  }, [isPopupOpen]);

  // ESC key handler
  useEffect(() => {
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isPopupOpen) {
        closePopup();
      }
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [isPopupOpen, closePopup]);

  // Countdown + redirect on success
  useEffect(() => {
    if (state !== 'success') return;
    if (countdown <= 0) {
      if (popupParams?.targetUrl) {
        window.open(popupParams.targetUrl, '_blank', 'noopener,noreferrer');
      }
      closePopup();
      return;
    }
    const timer = setTimeout(() => setCountdown((c) => c - 1), 1000);
    return () => clearTimeout(timer);
  }, [state, countdown, popupParams, closePopup]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!agreed) {
      setError('Please agree to the terms');
      return;
    }

    setState('loading');
    setError('');

    try {
      const sessionId = localStorage.getItem('cashback_session_id') ?? '';
      const res = await fetch('/api/cashback/lead', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email,
          session_id: sessionId,
          merchant_id: popupParams?.merchantId,
          merchant_name: popupParams?.merchantName,
          offer_id: popupParams?.offerId,
        }),
      });

      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error ?? 'Failed to create lead');
      }

      const data = await res.json();
      setReferenceId(data.reference_id);
      setState('success');
    } catch (err) {
      setState('error');
      setError(err instanceof Error ? err.message : 'Something went wrong');
    }
  };

  if (!isPopupOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-label="Cashback offer"
        tabIndex={-1}
        className="bg-white dark:bg-gray-800 rounded-2xl shadow-2xl max-w-md w-full p-6 relative animate-fade-in outline-none"
      >
        {/* Close button */}
        <button
          onClick={closePopup}
          className="absolute top-4 right-4 text-gray-400 hover:text-gray-600 dark:hover:text-gray-200"
          aria-label="Close"
        >
          <X size={20} />
        </button>

        {state === 'success' ? (
          /* Success State */
          <div className="text-center py-4">
            <div className="text-green-500 text-5xl mb-4">&#10003;</div>
            <h3 className="text-xl font-bold text-gray-900 dark:text-white mb-2">Check your inbox!</h3>
            <p className="text-gray-500 dark:text-gray-400 mb-4">
              Ref: <span className="font-mono font-bold text-brand-600">{referenceId}</span>
            </p>
            <p className="text-sm text-gray-400 dark:text-gray-500 mb-4">
              Redirecting in {countdown}s...
            </p>
            <button
              onClick={() => {
                if (popupParams?.targetUrl) {
                  window.open(popupParams.targetUrl, '_blank', 'noopener,noreferrer');
                }
                closePopup();
              }}
              className="inline-flex items-center gap-2 bg-brand-600 text-white px-6 py-2 rounded-lg hover:bg-brand-700 transition font-medium"
            >
              <ExternalLink size={16} />
              Go to {popupParams?.merchantName}
            </button>
          </div>
        ) : (
          /* Form State */
          <>
            <div className="flex items-center gap-3 mb-4">
              <div className="w-10 h-10 bg-brand-100 dark:bg-brand-900/30 rounded-full flex items-center justify-center text-brand-600">
                <Gift size={20} />
              </div>
              <div>
                <h3 className="text-lg font-bold text-gray-900 dark:text-white">Get Cashback!</h3>
                <p className="text-sm text-gray-500 dark:text-gray-400">
                  Buy from {popupParams?.merchantName} and upload your invoice later.
                </p>
              </div>
            </div>

            {error && (
              <div className="mb-4 p-3 bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-lg text-red-700 dark:text-red-300 text-sm">
                {error}
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              <input
                type="email"
                placeholder="your@email.com"
                required
                className="w-full px-4 py-2 border rounded-lg focus:ring-2 focus:ring-brand-500 dark:bg-gray-700 dark:border-gray-600 dark:text-white"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />

              <label className="flex items-start gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={agreed}
                  onChange={(e) => setAgreed(e.target.checked)}
                  className="mt-1 rounded border-gray-300 text-brand-600 focus:ring-brand-500"
                />
                <span className="text-sm text-gray-600 dark:text-gray-400">
                  I agree to the cashback terms and conditions
                </span>
              </label>

              <button
                type="submit"
                disabled={state === 'loading'}
                className="w-full bg-brand-600 text-white py-2.5 rounded-lg font-bold hover:bg-brand-700 transition disabled:opacity-50"
              >
                {state === 'loading' ? 'Processing...' : 'Get Reference Number'}
              </button>
            </form>

            <div className="mt-4 pt-4 border-t border-gray-100 dark:border-gray-700">
              <button
                onClick={skipToMerchant}
                className="w-full text-center text-sm text-gray-400 hover:text-gray-600 dark:hover:text-gray-300 transition flex items-center justify-center gap-1"
              >
                No thanks, go directly to {popupParams?.merchantName}
                <ExternalLink size={12} />
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
};

export default ExitPopup;
