import React, { useState, useEffect } from 'react';
import { Clock, CheckCircle, XCircle, AlertCircle, Loader } from 'lucide-react';
import { usePageTitle } from '@/hooks/usePageTitle';

type Status = 'loading' | 'submitted' | 'under_review' | 'approved' | 'rejected' | 'paid' | 'error';

const STATUS_CONFIG: Record<
  Exclude<Status, 'loading' | 'error'>,
  { icon: React.ReactNode; label: string; color: string }
> = {
  submitted: { icon: <Clock size={32} />, label: 'Submitted', color: 'text-blue-500' },
  under_review: { icon: <AlertCircle size={32} />, label: 'Under Review', color: 'text-amber-500' },
  approved: { icon: <CheckCircle size={32} />, label: 'Approved', color: 'text-green-500' },
  rejected: { icon: <XCircle size={32} />, label: 'Rejected', color: 'text-red-500' },
  paid: { icon: <CheckCircle size={32} />, label: 'Paid', color: 'text-green-600' },
};

const ClaimStatus: React.FC = () => {
  usePageTitle('Claim Status');
  const [ref, setRef] = useState('');
  const [status, setStatus] = useState<Status>('loading');
  const [updatedAt, setUpdatedAt] = useState<string | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const refParam = params.get('ref') ?? '';
    const tokenParam = params.get('token') ?? '';
    setRef(refParam);

    const fetchStatus = async () => {
      if (!refParam || !tokenParam) {
        setStatus('error');
        setError('Missing reference or token');
        return;
      }

      try {
        const res = await fetch(`/api/cashback/claim-status?ref=${refParam}&token=${tokenParam}`);
        if (!res.ok) {
          throw new Error('Failed to fetch status');
        }
        const data = await res.json();
        setStatus(data.status);
        setUpdatedAt(data.updated_at);
      } catch {
        setStatus('error');
        setError('Could not load claim status. Please check your reference number and try again.');
      }
    };

    fetchStatus();
  }, []);

  if (status === 'loading') {
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <Loader size={32} className="animate-spin text-brand-600" />
      </div>
    );
  }

  if (status === 'error') {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] p-4">
        <div className="bg-white dark:bg-gray-800 p-8 rounded-xl shadow-lg max-w-sm w-full text-center">
          <XCircle size={48} className="mx-auto text-red-500 mb-4" />
          <h2 className="text-xl font-bold text-gray-900 dark:text-white mb-2">Error</h2>
          <p className="text-gray-500 dark:text-gray-400 mb-6">{error}</p>
          <a href="/" className="text-brand-600 hover:underline">
            Back to Home
          </a>
        </div>
      </div>
    );
  }

  const config = STATUS_CONFIG[status];

  return (
    <div className="flex flex-col items-center justify-center min-h-[60vh] p-4">
      <div className="bg-white dark:bg-gray-800 p-8 rounded-xl shadow-lg max-w-sm w-full text-center">
        <div className={`${config.color} mx-auto mb-4 flex justify-center`}>{config.icon}</div>
        <h2 className="text-xl font-bold text-gray-900 dark:text-white mb-2">Claim Status</h2>
        <p className="text-gray-500 dark:text-gray-400 mb-2">
          Ref: <span className="font-mono font-bold">{ref}</span>
        </p>
        <p className={`text-lg font-bold ${config.color} mb-4`}>{config.label}</p>
        {updatedAt && (
          <p className="text-xs text-gray-400">
            Last updated: {new Date(updatedAt).toLocaleString()}
          </p>
        )}
        <a href="/" className="block mt-6 text-brand-600 hover:underline text-sm">
          Back to Home
        </a>
      </div>
    </div>
  );
};

export default ClaimStatus;
