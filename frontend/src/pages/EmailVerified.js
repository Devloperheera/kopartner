import React, { useEffect, useState } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import { CheckCircle, XCircle, Loader2 } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import Header from '../components/Header';
import Footer from '../components/Footer';

const EmailVerified = () => {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { refreshUser } = useAuth();
  const status = searchParams.get('status'); // 'success' | 'expired'
  const [countdown, setCountdown] = useState(5);

  useEffect(() => {
    if (status === 'success') {
      // Refresh user so is_email_verified updates in context
      refreshUser().catch(() => {});
    }
  }, [status, refreshUser]);

  useEffect(() => {
    const t = setInterval(() => {
      setCountdown((c) => {
        if (c <= 1) {
          clearInterval(t);
          navigate('/dashboard');
        }
        return c - 1;
      });
    }, 1000);
    return () => clearInterval(t);
  }, [navigate]);

  const isSuccess = status === 'success';

  return (
    <div className="min-h-screen flex flex-col">
      <Header />
      <div className="flex-1 bg-gradient-to-br from-purple-50 to-pink-50 flex items-center justify-center p-4 pt-28 pb-8">
        <div className="bg-white rounded-2xl shadow-xl max-w-md w-full p-8 text-center">
          {isSuccess ? (
            <>
              <CheckCircle className="w-16 h-16 text-green-500 mx-auto mb-4" />
              <h1 className="text-2xl font-bold text-gray-900 mb-2">Email Verified!</h1>
              <p className="text-gray-600 mb-6">
                Your email address has been successfully verified.
              </p>
            </>
          ) : (
            <>
              <XCircle className="w-16 h-16 text-red-400 mx-auto mb-4" />
              <h1 className="text-2xl font-bold text-gray-900 mb-2">Link Expired</h1>
              <p className="text-gray-600 mb-6">
                This verification link has expired or already been used. You can request a new one from your dashboard.
              </p>
            </>
          )}

          <p className="text-sm text-gray-400 mb-4">
            Redirecting to dashboard in {countdown}s...
          </p>

          <button
            onClick={() => navigate('/dashboard')}
            className="bg-gradient-to-r from-purple-600 to-pink-600 text-white px-6 py-3 rounded-lg font-semibold hover:shadow-xl transition"
          >
            Go to Dashboard
          </button>
        </div>
      </div>
      <Footer />
    </div>
  );
};

export default EmailVerified;
