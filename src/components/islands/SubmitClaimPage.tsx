import React, { useState, useRef, useEffect } from 'react';
import { Upload, CheckCircle } from 'lucide-react';
import { usePageTitle } from '@/hooks/usePageTitle';

type ClaimState = 'form' | 'submitting' | 'success' | 'error';

const CURRENCIES = ['USD', 'EUR', 'GBP', 'CNY'] as const;

const SubmitClaimPage: React.FC = () => {
  usePageTitle('Submit Cashback Claim');
  const [refFromUrl, setRefFromUrl] = useState('');
  const [tokenFromUrl, setTokenFromUrl] = useState('');

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    setRefFromUrl(params.get('ref') ?? '');
    setTokenFromUrl(params.get('token') ?? '');
  }, []);

  const [state, setState] = useState<ClaimState>('form');
  const [error, setError] = useState('');

  const [email, setEmail] = useState('');
  const [merchant, setMerchant] = useState('');
  const [orderDate, setOrderDate] = useState('');
  const [amount, setAmount] = useState('');
  const [currency, setCurrency] = useState<string>('USD');
  const [orderNumber, setOrderNumber] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const selected = e.target.files?.[0];
    if (!selected) return;

    const allowed = ['application/pdf', 'image/jpeg', 'image/png'];
    if (!allowed.includes(selected.type)) {
      setError('Only PDF, JPG, and PNG files are allowed');
      return;
    }
    if (selected.size > 10 * 1024 * 1024) {
      setError('File must be under 10 MB');
      return;
    }
    setError('');
    setFile(selected);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (!file) {
      setError('Please upload your invoice');
      return;
    }

    setState('submitting');

    try {
      const fileBase64 = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => {
          const result = reader.result as string;
          resolve(result.split(',')[1]);
        };
        reader.onerror = reject;
        reader.readAsDataURL(file);
      });

      const res = await fetch('/api/cashback/claim', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          reference_id: refFromUrl,
          token: tokenFromUrl,
          email,
          merchant,
          order_date: orderDate,
          amount,
          currency,
          order_number: orderNumber,
          invoice_base64: fileBase64,
          invoice_name: file.name,
          invoice_type: file.type,
        }),
      });

      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error ?? 'Failed to submit claim');
      }

      setState('success');
    } catch (err) {
      setState('error');
      setError(err instanceof Error ? err.message : 'Something went wrong');
    }
  };

  if (state === 'success') {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] p-4">
        <div className="bg-white dark:bg-gray-800 p-8 rounded-xl shadow-lg max-w-md w-full text-center">
          <CheckCircle size={48} className="mx-auto text-green-500 mb-4" />
          <h2 className="text-xl font-bold text-gray-900 dark:text-white mb-2">Claim Submitted!</h2>
          <p className="text-gray-500 dark:text-gray-400 mb-2">
            Ref: <span className="font-mono font-bold text-brand-600">{refFromUrl}</span>
          </p>
          <p className="text-gray-500 dark:text-gray-400 mb-6">
            Status: <span className="font-medium text-amber-600">In Review</span>
          </p>
          <a
            href={`/cashback/status?ref=${refFromUrl}&token=${tokenFromUrl}`}
            className="text-brand-600 hover:underline"
          >
            Check Claim Status
          </a>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-lg mx-auto py-8 px-4 animate-fade-in">
      <div className="flex items-center justify-between mb-8 text-sm">
        {['Click', 'Purchase', 'Submit', 'Cashback'].map((step, i) => (
          <div key={step} className="flex items-center">
            <div
              className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold ${
                i <= 2 ? 'bg-brand-600 text-white' : 'bg-gray-200 dark:bg-gray-700 text-gray-500'
              }`}
            >
              {i + 1}
            </div>
            <span
              className={`ml-1 hidden sm:inline ${
                i === 2 ? 'font-bold text-gray-900 dark:text-white' : 'text-gray-400'
              }`}
            >
              {step}
            </span>
            {i < 3 && <div className="w-8 sm:w-12 h-0.5 bg-gray-200 dark:bg-gray-700 mx-1" />}
          </div>
        ))}
      </div>

      <div className="bg-white dark:bg-gray-800 rounded-xl shadow-sm border border-gray-200 dark:border-gray-700 p-6">
        <h1 className="text-2xl font-bold text-gray-900 dark:text-white mb-6">
          Submit Cashback Claim
        </h1>

        {error && (
          <div className="mb-4 p-3 bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-lg text-red-700 dark:text-red-300 text-sm">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
              Reference Number
            </label>
            <input
              type="text"
              value={refFromUrl}
              readOnly
              className="w-full px-4 py-2 border rounded-lg bg-gray-50 dark:bg-gray-700 dark:border-gray-600 text-gray-900 dark:text-white font-mono"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
              Email
            </label>
            <input
              type="email"
              required
              placeholder="your@email.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full px-4 py-2 border rounded-lg focus:ring-2 focus:ring-brand-500 dark:bg-gray-700 dark:border-gray-600 dark:text-white"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
              Merchant / Vendor
            </label>
            <input
              type="text"
              required
              placeholder="e.g. BT-Miners"
              value={merchant}
              onChange={(e) => setMerchant(e.target.value)}
              className="w-full px-4 py-2 border rounded-lg focus:ring-2 focus:ring-brand-500 dark:bg-gray-700 dark:border-gray-600 dark:text-white"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
              Order Date
            </label>
            <input
              type="date"
              required
              value={orderDate}
              onChange={(e) => setOrderDate(e.target.value)}
              className="w-full px-4 py-2 border rounded-lg focus:ring-2 focus:ring-brand-500 dark:bg-gray-700 dark:border-gray-600 dark:text-white"
            />
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div className="col-span-2">
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                Order Amount
              </label>
              <input
                type="number"
                required
                min="1"
                step="0.01"
                placeholder="8500.00"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                className="w-full px-4 py-2 border rounded-lg focus:ring-2 focus:ring-brand-500 dark:bg-gray-700 dark:border-gray-600 dark:text-white"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                Currency
              </label>
              <select
                value={currency}
                onChange={(e) => setCurrency(e.target.value)}
                className="w-full px-4 py-2 border rounded-lg focus:ring-2 focus:ring-brand-500 dark:bg-gray-700 dark:border-gray-600 dark:text-white"
              >
                {CURRENCIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
              Order Number (optional)
            </label>
            <input
              type="text"
              placeholder="e.g. #12345"
              value={orderNumber}
              onChange={(e) => setOrderNumber(e.target.value)}
              className="w-full px-4 py-2 border rounded-lg focus:ring-2 focus:ring-brand-500 dark:bg-gray-700 dark:border-gray-600 dark:text-white"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
              Invoice Upload
            </label>
            <div
              onClick={() => fileInputRef.current?.click()}
              className="border-2 border-dashed border-gray-300 dark:border-gray-600 rounded-lg p-6 text-center cursor-pointer hover:border-brand-500 transition-colors"
            >
              <input
                ref={fileInputRef}
                type="file"
                accept=".pdf,.jpg,.jpeg,.png"
                onChange={handleFileChange}
                className="hidden"
              />
              <Upload size={24} className="mx-auto text-gray-400 mb-2" />
              {file ? (
                <p className="text-sm text-gray-900 dark:text-white font-medium">{file.name}</p>
              ) : (
                <p className="text-sm text-gray-500">Click to upload PDF, JPG, or PNG (max 10MB)</p>
              )}
            </div>
          </div>

          <button
            type="submit"
            disabled={state === 'submitting'}
            className="w-full bg-brand-600 text-white py-3 rounded-lg font-bold hover:bg-brand-700 transition disabled:opacity-50"
          >
            {state === 'submitting' ? 'Submitting...' : 'Submit Claim'}
          </button>
        </form>
      </div>
    </div>
  );
};

export default SubmitClaimPage;
