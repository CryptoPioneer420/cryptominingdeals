import React, { useState } from 'react';
import { X, Send, CheckCircle } from 'lucide-react';

interface RequestQuoteModalProps {
  isOpen: boolean;
  onClose: () => void;
  minerId: string;
  minerName: string;
}

const COUNTRIES = [
  'United States', 'Canada', 'China', 'Germany', 'United Kingdom',
  'Netherlands', 'Singapore', 'Hong Kong', 'Japan', 'South Korea',
  'Kazakhstan', 'Russia', 'United Arab Emirates', 'Brazil', 'Other',
];

const BUDGETS = ['< $5,000', '$5,000 - $15,000', '$15,000 - $50,000', '> $50,000'];
const DELIVERY = ['ASAP', '1-2 weeks', 'Flexible'];

type ModalState = 'form' | 'submitting' | 'success' | 'error';

const RequestQuoteModal: React.FC<RequestQuoteModalProps> = ({ isOpen, onClose, minerId, minerName }) => {
  const [state, setState] = useState<ModalState>('form');
  const [error, setError] = useState('');

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [country, setCountry] = useState('');
  const [budget, setBudget] = useState('');
  const [quantity, setQuantity] = useState('1');
  const [delivery, setDelivery] = useState('');
  const [message, setMessage] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setState('submitting');

    // Parse budget range
    let budgetMin: number | null = null;
    let budgetMax: number | null = null;
    if (budget === '< $5,000') { budgetMin = 0; budgetMax = 5000; }
    else if (budget === '$5,000 - $15,000') { budgetMin = 5000; budgetMax = 15000; }
    else if (budget === '$15,000 - $50,000') { budgetMin = 15000; budgetMax = 50000; }
    else if (budget === '> $50,000') { budgetMin = 50000; budgetMax = null; }

    try {
      const res = await fetch('/api/leads/request', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          user_email: email,
          user_name: name || null,
          miner_id: minerId,
          country: country || null,
          budget_min: budgetMin,
          budget_max: budgetMax,
          quantity: parseInt(quantity) || 1,
          delivery_preference: delivery || null,
          message: message || null,
        }),
      });

      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error ?? 'Failed to submit request');
      }

      setState('success');
    } catch (err) {
      setState('error');
      setError(err instanceof Error ? err.message : 'Something went wrong');
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div className="bg-white dark:bg-gray-800 rounded-xl shadow-2xl max-w-md w-full p-6 max-h-[90vh] overflow-y-auto relative">
        <button onClick={onClose} className="absolute top-4 right-4 text-gray-400 hover:text-gray-600" aria-label="Close">
          <X size={20} />
        </button>

        {state === 'success' ? (
          <div className="text-center py-4">
            <CheckCircle size={48} className="mx-auto text-green-500 mb-4" />
            <h3 className="text-xl font-bold text-gray-900 dark:text-white mb-2">Quote Request Sent!</h3>
            <p className="text-gray-500 dark:text-gray-400 mb-4">
              Vendors with {minerName} in stock will reach out to you at {email}.
            </p>
            <button onClick={onClose} className="text-brand-600 hover:underline text-sm">
              Close
            </button>
          </div>
        ) : (
          <>
            <h3 className="text-lg font-bold text-gray-900 dark:text-white mb-1">Request a Quote</h3>
            <p className="text-sm text-gray-500 dark:text-gray-400 mb-4">{minerName}</p>

            {error && (
              <div className="mb-4 p-3 bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-lg text-red-700 dark:text-red-300 text-sm">
                {error}
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-gray-500 dark:text-gray-400 mb-1">Name</label>
                <input
                  type="text"
                  placeholder="Your name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full px-3 py-2 border rounded-lg text-sm focus:ring-2 focus:ring-brand-500 dark:bg-gray-700 dark:border-gray-600 dark:text-white"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-500 dark:text-gray-400 mb-1">Email *</label>
                <input
                  type="email"
                  required
                  placeholder="your@email.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full px-3 py-2 border rounded-lg text-sm focus:ring-2 focus:ring-brand-500 dark:bg-gray-700 dark:border-gray-600 dark:text-white"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-gray-500 dark:text-gray-400 mb-1">Country</label>
                  <select
                    value={country}
                    onChange={(e) => setCountry(e.target.value)}
                    className="w-full px-3 py-2 border rounded-lg text-sm dark:bg-gray-700 dark:border-gray-600 dark:text-white"
                  >
                    <option value="">Select</option>
                    {COUNTRIES.map((c) => <option key={c} value={c}>{c}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-500 dark:text-gray-400 mb-1">Quantity</label>
                  <input
                    type="number"
                    min="1"
                    value={quantity}
                    onChange={(e) => setQuantity(e.target.value)}
                    className="w-full px-3 py-2 border rounded-lg text-sm dark:bg-gray-700 dark:border-gray-600 dark:text-white"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-gray-500 dark:text-gray-400 mb-1">Budget</label>
                  <select
                    value={budget}
                    onChange={(e) => setBudget(e.target.value)}
                    className="w-full px-3 py-2 border rounded-lg text-sm dark:bg-gray-700 dark:border-gray-600 dark:text-white"
                  >
                    <option value="">Select</option>
                    {BUDGETS.map((b) => <option key={b} value={b}>{b}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-500 dark:text-gray-400 mb-1">Delivery</label>
                  <select
                    value={delivery}
                    onChange={(e) => setDelivery(e.target.value)}
                    className="w-full px-3 py-2 border rounded-lg text-sm dark:bg-gray-700 dark:border-gray-600 dark:text-white"
                  >
                    <option value="">Select</option>
                    {DELIVERY.map((d) => <option key={d} value={d}>{d}</option>)}
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-500 dark:text-gray-400 mb-1">Message (optional)</label>
                <textarea
                  rows={2}
                  placeholder="Any specific requirements..."
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  className="w-full px-3 py-2 border rounded-lg text-sm dark:bg-gray-700 dark:border-gray-600 dark:text-white"
                />
              </div>
              <button
                type="submit"
                disabled={state === 'submitting'}
                className="w-full bg-brand-600 text-white py-2.5 rounded-lg font-bold hover:bg-brand-700 transition disabled:opacity-50 flex items-center justify-center gap-2"
              >
                <Send size={16} /> {state === 'submitting' ? 'Sending...' : 'Send Quote Request'}
              </button>
            </form>
          </>
        )}
      </div>
    </div>
  );
};

export default RequestQuoteModal;
