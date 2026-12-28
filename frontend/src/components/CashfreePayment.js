/**
 * CashfreePayment — reusable payment component for the new backend API.
 * Handles both membership and booking payments via /api/v1/payments/*.
 *
 * Props:
 *   type: 'membership' | 'booking' | 'service'
 *   planKey: string (for membership — '6month', '1year', 'lifetime')
 *   bookingData: object (for booking)
 *   serviceData: object (for service — {services: [{service_key: 'elder_care'}]})
 *   amount: number (base amount WITHOUT GST — backend adds GST)
 *   rebookBookingId: string|null (in-progress booking id for rebook % OFF)
 *   displayAmount: number|null (optional Pay button amount; defaults to amount)
 *   onSuccess: (data) => void
 *   onError: (error) => void
 */
import React, { useState, useEffect } from 'react';
import { authAxios } from '../context/AuthContext';
import { CreditCard, Loader2, Shield, ExternalLink, AlertCircle } from 'lucide-react';

const API = '/api/v1';

const CashfreePayment = ({
  type,
  planKey,
  bookingData,
  serviceData,
  amount,
  rebookBookingId = null,
  displayAmount = null,
  onSuccess,
  onError,
}) => {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [sdkLoaded, setSdkLoaded] = useState(false);

  useEffect(() => {
    const checkSdk = () => {
      if (window.Cashfree) {
        setSdkLoaded(true);
        return true;
      }
      return false;
    };

    if (checkSdk()) return;

    let attempts = 0;
    const maxAttempts = 20;
    const interval = setInterval(() => {
      attempts++;
      if (checkSdk()) {
        clearInterval(interval);
      } else if (attempts >= maxAttempts) {
        clearInterval(interval);
      }
    }, 500);

    return () => clearInterval(interval);
  }, []);

  const handlePayment = async () => {
    setLoading(true);
    setError('');

    try {
      if (!window.Cashfree) {
        setError('Payment SDK not loaded. Please refresh the page.');
        setLoading(false);
        return;
      }

      let response;
      if (type === 'membership') {
        response = await authAxios.post(`${API}/payments/membership`, {
          plan_key: planKey,
        });
      } else if (type === 'service') {
        response = await authAxios.post(`${API}/payments/create-session`, {
          type: 'service',
          serviceData: serviceData,
          amount: amount,
          ...(rebookBookingId ? { rebook_booking_id: rebookBookingId } : {}),
        });
      } else {
        throw new Error('Invalid payment type');
      }

      const data = response.data.data || response.data;
      const { payment_session_id, environment } = data;

      if (!payment_session_id) {
        throw new Error('Payment session not received. Please try again.');
      }

      const mode = (environment || process.env.REACT_APP_CASHFREE_ENVIRONMENT || 'sandbox').toLowerCase();
      const isSandbox = mode === 'sandbox' || mode === 'test';

      const cashfree = window.Cashfree({
        mode: isSandbox ? 'sandbox' : 'production'
      });

      cashfree.checkout({
        paymentSessionId: payment_session_id,
        redirectTarget: '_self',
        appearance: {
          theme: 'light',
          variables: {
            colorPrimary: '#7e22ce',
            colorBackground: '#ffffff',
            fontFamily: 'Inter, system-ui, sans-serif',
            borderRadius: '12px',
          },
        },
      }).then((result) => {
        if (result.error) {
          setError(result.error.message || 'Payment failed');
          setLoading(false);
          onError?.(result.error);
        } else if (result.payment) {
          setLoading(false);
          onSuccess?.(result.payment);
        }
      }).catch((err) => {
        setError('Failed to open payment page. Please try again.');
        setLoading(false);
        onError?.(err);
      });

    } catch (err) {
      const msg = err.response?.data?.message || err.message || 'Payment initiation failed';
      setError(msg);
      setLoading(false);
      onError?.(err);
    }
  };

  const payLabel = displayAmount != null ? displayAmount : amount;

  return (
    <div>
      {error && (
        <div className="bg-red-50 border border-red-200 text-red-700 px-3 py-2 rounded-lg mb-3 text-sm flex items-start gap-2">
          <AlertCircle size={16} className="mt-0.5 flex-shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {!sdkLoaded && !error && (
        <div className="bg-yellow-50 border border-yellow-200 text-yellow-700 px-3 py-2 rounded-lg mb-3 text-sm flex items-center gap-2">
          <Loader2 size={16} className="animate-spin" />
          <span>Loading payment gateway...</span>
        </div>
      )}

      <button
        onClick={handlePayment}
        disabled={loading || !sdkLoaded}
        className="w-full py-3 bg-gradient-to-r from-purple-600 to-pink-600 text-white rounded-xl font-bold hover:shadow-lg transition disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
      >
        {loading ? (
          <>
            <Loader2 size={18} className="animate-spin" />
            Processing...
          </>
        ) : (
          <>
            <CreditCard size={18} />
            {payLabel != null ? `Pay ₹${Number(payLabel).toLocaleString()}` : 'Pay Now'}
            <ExternalLink size={14} />
          </>
        )}
      </button>

      <div className="flex items-center justify-center gap-1.5 mt-2">
        <Shield size={12} className="text-gray-400" />
        <span className="text-[10px] text-gray-400">Secured by Cashfree • 100% Safe</span>
      </div>
    </div>
  );
};

export default CashfreePayment;
