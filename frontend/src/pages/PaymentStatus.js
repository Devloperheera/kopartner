import React, { useState, useEffect } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth, authAxios } from '../context/AuthContext';
import { CheckCircle, XCircle, RefreshCw, AlertTriangle, ArrowRight, Home, Loader2 } from 'lucide-react';

const API = '/api/v1';

const PaymentStatus = () => {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { refreshUser } = useAuth();

  const [status, setStatus] = useState('verifying');
  const [message, setMessage] = useState('Verifying your payment...');
  const [result, setResult] = useState(null);
  const [retryCount, setRetryCount] = useState(0);

  const orderId = searchParams.get('order_id');

  useEffect(() => {
    if (orderId) {
      // ✅ Wait 2 seconds before verifying (Cashfree needs time)
      const timer = setTimeout(() => {
        verifyPayment();
      }, 2000);

      return () => clearTimeout(timer);
    } else {
      setStatus('error');
      setMessage('No order ID found. Please check your payment link.');
    }
  }, [orderId, retryCount]);

  const verifyPayment = async () => {
    setStatus('verifying');
    setMessage('Verifying your payment...');

    try {
      console.log('🔍 Verifying payment for order:', orderId);
      
      const response = await authAxios.post(`${API}/payments/verify`, { 
        order_id: orderId 
      });
      
      console.log('✅ Verification response:', response.data);
      
      const data = response.data.data;

      if (data.status === 'success') {
        setStatus('success');
        setMessage('Payment successful! Your credits have been added.');
        setResult(data);
        await refreshUser();
      } else if (data.status === 'pending') {
        setStatus('pending');
        setMessage('Payment is still processing. Please wait a moment.');
        setResult(data);
      } else {
        setStatus('failed');
        setMessage(data.message || 'Payment was not completed.');
        setResult(data);
      }
    } catch (err) {
      console.error('❌ Payment verification error:', err);
      console.error('❌ Error response:', err.response?.data);
      
      const errMsg = err.response?.data?.message || 'Unable to verify payment. Please try again.';
      const errorCode = err.response?.data?.error_code || '';
      
      // ✅ If already processed, check status
      if (errMsg.includes('already') || errorCode === 'ALREADY_PROCESSED') {
        setStatus('success');
        setMessage('Payment already processed successfully!');
        await refreshUser();
        return;
      }
      
      // ✅ If transaction not found, show helpful message
      if (errorCode === 'TRANSACTION_NOT_FOUND') {
        setStatus('error');
        setMessage('Payment order not found. Please contact support with your Order ID.');
      } 
      // ✅ If internal server error
      else if (err.response?.status === 500) {
        setStatus('error');
        setMessage('Internal server error. Our team has been notified. Please try again later.');
      }
      // ✅ Default error
      else {
        setStatus('error');
        setMessage(errMsg);
      }
    }
  };

  const handleRetry = () => {
    setRetryCount(prev => prev + 1);
    setStatus('verifying');
    setMessage('Retrying verification...');
  };

  const handleContinue = () => {
    if (result?.type === 'booking' && result?.booking_id) {
      navigate(`/bookings`);
    } else if (result?.type === 'membership') {
      navigate('/dashboard');
    } else {
      navigate('/dashboard');
    }
  };

  // ✅ Render different states
  const renderIcon = () => {
    switch(status) {
      case 'verifying':
        return (
          <div className="w-20 h-20 mx-auto bg-yellow-100 rounded-full flex items-center justify-center">
            <Loader2 className="w-10 h-10 text-yellow-600 animate-spin" />
          </div>
        );
      case 'success':
        return (
          <div className="w-20 h-20 mx-auto bg-green-100 rounded-full flex items-center justify-center">
            <CheckCircle className="w-12 h-12 text-green-600" />
          </div>
        );
      case 'failed':
        return (
          <div className="w-20 h-20 mx-auto bg-red-100 rounded-full flex items-center justify-center">
            <XCircle className="w-12 h-12 text-red-600" />
          </div>
        );
      case 'pending':
        return (
          <div className="w-20 h-20 mx-auto bg-blue-100 rounded-full flex items-center justify-center">
            <RefreshCw className="w-10 h-10 text-blue-600 animate-spin" />
          </div>
        );
      case 'error':
      default:
        return (
          <div className="w-20 h-20 mx-auto bg-orange-100 rounded-full flex items-center justify-center">
            <AlertTriangle className="w-12 h-12 text-orange-600" />
          </div>
        );
    }
  };

  const getTitle = () => {
    switch(status) {
      case 'verifying': return 'Verifying Payment';
      case 'success': return '🎉 Payment Successful!';
      case 'failed': return 'Payment Failed';
      case 'pending': return 'Processing Payment';
      case 'error': return 'Verification Error';
      default: return 'Payment Status';
    }
  };

  const getTitleColor = () => {
    switch(status) {
      case 'success': return 'text-green-700';
      case 'failed': return 'text-red-700';
      case 'pending': return 'text-blue-700';
      case 'error': return 'text-orange-700';
      default: return 'text-gray-700';
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-purple-50 via-pink-50 to-white flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl shadow-2xl p-8 max-w-md w-full text-center border border-gray-100">
        
        {/* Icon */}
        <div className="mb-6">
          {renderIcon()}
        </div>

        {/* Title */}
        <h1 className={`text-2xl font-bold mb-2 ${getTitleColor()}`}>
          {getTitle()}
        </h1>

        <p className="text-gray-600 mb-6">{message}</p>

        {/* Order ID */}
        {orderId && (
          <div className="bg-gray-50 rounded-lg p-3 mb-6 text-left text-sm border border-gray-100">
            <p className="text-gray-500">
              <span className="font-medium">Order ID:</span>{' '}
              <span className="font-mono text-gray-700">{orderId}</span>
            </p>
            {(status === 'failed' || status === 'error') && (
              <p className="text-xs text-gray-400 mt-1">💡 Save this ID if you need support.</p>
            )}
          </div>
        )}

        {/* Success Details */}
        {status === 'success' && result && (
          <div className="bg-green-50 rounded-lg p-4 mb-6 text-left text-sm border border-green-100">
            <p className="text-green-800">
              <span className="font-medium">Type:</span>{' '}
              {result.type === 'membership' ? 'Membership' : 'Service Credit'}
            </p>
            {result.membership && (
              <p className="text-green-800">
                <span className="font-medium">Plan:</span> {result.membership.plan_key}
              </p>
            )}
            {result.booking_id && (
              <p className="text-green-800">
                <span className="font-medium">Booking:</span> {result.booking_id.slice(0, 8)}...
              </p>
            )}
            <p className="text-green-600 text-xs mt-1">✅ Credits have been added to your account</p>
          </div>
        )}

        {/* Actions */}
        <div className="space-y-3">
          {status === 'success' && (
            <button
              onClick={handleContinue}
              className="w-full py-3 bg-gradient-to-r from-purple-600 to-pink-600 text-white rounded-xl font-bold hover:shadow-lg hover:scale-[1.02] transition-all duration-300 flex items-center justify-center gap-2"
            >
              Continue <ArrowRight size={18} />
            </button>
          )}

          {(status === 'pending') && (
            <button
              onClick={handleRetry}
              className="w-full py-3 bg-gradient-to-r from-blue-500 to-blue-600 text-white rounded-xl font-bold hover:shadow-lg transition-all duration-300 flex items-center justify-center gap-2"
            >
              <RefreshCw size={18} className="animate-spin" />
              Check Again
            </button>
          )}

          {(status === 'failed' || status === 'error') && (
            <>
              <button
                onClick={handleRetry}
                className="w-full py-3 bg-gradient-to-r from-purple-600 to-pink-600 text-white rounded-xl font-bold hover:shadow-lg hover:scale-[1.02] transition-all duration-300 flex items-center justify-center gap-2"
              >
                <RefreshCw size={18} />
                Retry Verification
              </button>
              <button
                onClick={() => navigate('/dashboard')}
                className="w-full py-3 border border-gray-300 text-gray-700 rounded-xl font-medium hover:bg-gray-50 transition-all duration-300 flex items-center justify-center gap-2"
              >
                <Home size={16} /> Go to Dashboard
              </button>
            </>
          )}

          {status === 'verifying' && (
            <p className="text-sm text-gray-400 animate-pulse">
              Please wait while we confirm your payment...
            </p>
          )}
        </div>

        {/* Support Link */}
        {(status === 'failed' || status === 'error') && (
          <p className="text-xs text-gray-400 mt-6">
            Need help?{' '}
            <a href="/support" className="text-purple-600 hover:underline">
              Contact Support
            </a>
          </p>
        )}
      </div>
    </div>
  );
};

export default PaymentStatus;