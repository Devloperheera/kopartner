/**
 * Reusable OTP verification modal.
 * Handles send OTP + enter code + verify in one place.
 * Works for both phone and email verification.
 */
import React, { useState, useEffect, useRef } from 'react';
import { useAuth, authAxios } from '../context/AuthContext';
import { X, ShieldCheck, Loader2, Send } from 'lucide-react';
import axios from 'axios';

const API = '/api/v1';

const VerifyOtpModal = ({ isOpen, onClose, type, value, onVerified }) => {
  // type: 'phone' | 'email'
  const [otp, setOtp] = useState('');
  const [sending, setSending] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [sent, setSent] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState(false);
  const inputRef = useRef(null);

  // Cooldown timer
  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  // Auto-send OTP when modal opens
  useEffect(() => {
    if (isOpen && !sent) {
      handleSend();
    }
  }, [isOpen]);

  // Focus OTP input after send
  useEffect(() => {
    if (sent && inputRef.current) {
      setTimeout(() => inputRef.current?.focus(), 100);
    }
  }, [sent]);

  const reset = () => {
    setOtp('');
    setSending(false);
    setVerifying(false);
    setSent(false);
    setCooldown(0);
    setError('');
    setSuccess(false);
  };

  const handleClose = () => {
    reset();
    onClose();
  };

  const handleSend = async () => {
    setSending(true);
    setError('');
    try {
      await axios.post(`${API}/auth/send-otp`, {
        value,
        identifier_type: type,
      });
      setSent(true);
      setCooldown(60); // 60 second cooldown before resend
    } catch (err) {
      const retryAfter = err.response?.data?.details?.retry_after;
      if (retryAfter) {
        // OTP already sent — show input so user can enter the code they received
        setSent(true);
        setCooldown(retryAfter);
        setError(`OTP already sent. You can enter the code you received, or resend in ${Math.ceil(retryAfter / 60)} min.`);
      } else {
        setError(err.response?.data?.message || 'Failed to send OTP. Please try again.');
      }
    } finally {
      setSending(false);
    }
  };

  const handleVerify = async () => {
    if (otp.length !== 6) return;
    setVerifying(true);
    setError('');
    try {
      if (type === 'phone') {
        await authAxios.post(`${API}/auth/verify-phone`, { otp });
      } else {
        await authAxios.post(`${API}/auth/verify-email-otp`, { otp });
      }
      setSuccess(true);
      setTimeout(() => {
        onVerified?.();
        handleClose();
      }, 1200);
    } catch (err) {
      setError(err.response?.data?.message || 'Invalid or expired OTP. Please try again.');
    } finally {
      setVerifying(false);
    }
  };

  if (!isOpen) return null;

  const label = type === 'phone' ? 'phone number' : 'email address';
  const maskedValue = type === 'phone'
    ? value?.replace(/(\+?\d{2,3})(\d{3})(\d+)(\d{3})/, '$1$2****$4')
    : value?.replace(/(.{2})(.*)(@.*)/, '$1****$3');

  return (
    <div
      className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center z-50 p-4"
      onClick={(e) => e.target === e.currentTarget && handleClose()}
    >
      <div
        className="bg-white rounded-2xl shadow-2xl w-full max-w-sm p-6"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between mb-5">
          <div className="flex items-center gap-2">
            <ShieldCheck size={20} className="text-purple-600" />
            <h3 className="text-base font-bold text-gray-900">
              Verify {type === 'phone' ? 'Phone' : 'Email'}
            </h3>
          </div>
          <button
            onClick={handleClose}
            className="text-gray-400 hover:text-gray-600 transition"
            aria-label="Close"
          >
            <X size={20} />
          </button>
        </div>

        {success ? (
          <div className="text-center py-4">
            <ShieldCheck size={40} className="text-green-500 mx-auto mb-3" />
            <p className="text-green-700 font-semibold">
              {type === 'phone' ? 'Phone' : 'Email'} verified successfully!
            </p>
          </div>
        ) : (
          <>
            {/* Status */}
            {sending ? (
              <div className="flex items-center gap-2 text-sm text-gray-500 mb-4">
                <Loader2 size={16} className="animate-spin text-purple-500" />
                Sending OTP to {maskedValue}...
              </div>
            ) : sent ? (
              <p className="text-sm text-gray-600 mb-4">
                We sent a 6-digit OTP to <strong>{maskedValue}</strong>.
                Enter it below to verify your {label}.
              </p>
            ) : null}

            {/* Error */}
            {error && (
              <div className="bg-red-50 border border-red-200 text-red-700 px-3 py-2 rounded-lg text-xs mb-4">
                {error}
              </div>
            )}

            {/* OTP input */}
            {sent && (
              <div className="space-y-3">
                <input
                  ref={inputRef}
                  type="text"
                  inputMode="numeric"
                  value={otp}
                  onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  onKeyDown={(e) => e.key === 'Enter' && otp.length === 6 && handleVerify()}
                  placeholder="Enter 6-digit OTP"
                  maxLength={6}
                  className="w-full px-4 py-3 border-2 border-gray-300 rounded-xl text-center text-2xl tracking-[0.5em] font-mono focus:ring-2 focus:ring-purple-500 focus:border-purple-500"
                />

                <button
                  type="button"
                  onClick={handleVerify}
                  disabled={verifying || otp.length !== 6}
                  className="w-full flex items-center justify-center gap-2 py-3 bg-gradient-to-r from-purple-600 to-pink-600 text-white text-sm font-semibold rounded-xl hover:shadow-lg disabled:opacity-50 transition"
                >
                  {verifying ? (
                    <><Loader2 size={16} className="animate-spin" /> Verifying...</>
                  ) : (
                    <><ShieldCheck size={16} /> Verify {type === 'phone' ? 'Phone' : 'Email'}</>
                  )}
                </button>

                <div className="text-center">
                  <button
                    type="button"
                    onClick={handleSend}
                    disabled={cooldown > 0 || sending}
                    className="text-xs text-purple-600 hover:text-purple-700 disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    {cooldown > 0
                      ? `Resend OTP in ${cooldown}s`
                      : 'Resend OTP'}
                  </button>
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
};

export default VerifyOtpModal;
