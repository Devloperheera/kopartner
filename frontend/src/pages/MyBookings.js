import React, { useState, useEffect, useRef } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth, authAxios } from '../context/AuthContext';
import {
  Calendar,
  Star,
  CheckCircle,
  XCircle,
  Loader2,
  AlertCircle,
  Clock,
  Key,
  Send,
  Mail,
  Phone,
  MessageCircle,
} from 'lucide-react';

import Header from '../components/Header';
import Footer from '../components/Footer';

const API = '/api/v1';

const STATUS_STYLES = {
  payment_pending: {
    label: 'Payment Pending',
    color: 'bg-yellow-100 text-yellow-800',
  },
  pending: {
    label: 'Pending Response',
    color: 'bg-blue-100 text-blue-800',
  },
  accepted: {
    label: 'Accepted',
    color: 'bg-green-100 text-green-800',
  },
  rejected: {
    label: 'Rejected',
    color: 'bg-red-100 text-red-800',
  },
  completed: {
    label: 'Completed',
    color: 'bg-purple-100 text-purple-800',
  },
  cancelled: {
    label: 'Cancelled',
    color: 'bg-gray-100 text-gray-800',
  },
  in_progress: {
    label: 'In Progress',
    color: 'bg-indigo-100 text-indigo-800',
  },
  otp_pending: {
    label: 'OTP Pending',
    color: 'bg-orange-100 text-orange-800',
  },
};

const CHAT_STATUSES = ['accepted', 'in_progress', 'otp_pending', 'completed'];

const canOpenChat = (status) => CHAT_STATUSES.includes(status);

const MyBookings = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const highlightBookingId = searchParams.get('booking');
  const highlightRef = useRef(null);

  const [bookings, setBookings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);

  const [role, setRole] = useState('');
  const [statusFilter, setStatusFilter] = useState('');

  const [actionLoading, setActionLoading] = useState({});
  const [rejectReason, setRejectReason] = useState('');
  const [rejectingId, setRejectingId] = useState(null);

  const [completingId, setCompletingId] = useState(null);
  const [rating, setRating] = useState(5);
  const [review, setReview] = useState('');

  const [reviewingClientId, setReviewingClientId] = useState(null);
  const [kpRating, setKpRating] = useState(5);
  const [kpReview, setKpReview] = useState('');

  const [otpModal, setOtpModal] = useState(null);
  const [otpMethod, setOtpMethod] = useState('sms');
  const [otpCode, setOtpCode] = useState('');
  const [otpLoading, setOtpLoading] = useState(false);
  const [otpError, setOtpError] = useState('');
  const [otpSuccess, setOtpSuccess] = useState('');
  const [otpTimer, setOtpTimer] = useState(0);

  const [successModal, setSuccessModal] = useState(false);
  const [chatUnread, setChatUnread] = useState({});

  useEffect(() => {
    let interval;
    if (otpTimer > 0) {
      interval = setInterval(() => {
        setOtpTimer((prev) => prev - 1);
      }, 1000);
    }
    return () => clearInterval(interval);
  }, [otpTimer]);

  useEffect(() => {
    if (!user) {
      navigate('/');
      return;
    }
    fetchBookings();
    fetchChatUnread();
  }, [user, page, role, statusFilter]);

  const fetchChatUnread = async () => {
    try {
      const res = await authAxios.get(`${API}/bookings/chat/unread`);
      setChatUnread(res.data?.data?.unread || res.data?.unread || {});
    } catch (_) {
      setChatUnread({});
    }
  };

  // Notification deep-link: clear filters so booking is more likely visible on page 1
  useEffect(() => {
    if (!highlightBookingId) return;
    setPage(1);
    setStatusFilter('');
  }, [highlightBookingId]);

  useEffect(() => {
    const interval = setInterval(() => {
      const hasInProgress = bookings.some((b) => b.status === 'in_progress');
      if (hasInProgress) {
        fetchBookings();
      }
    }, 30000);

    return () => clearInterval(interval);
  }, [bookings]);

  // Scroll / highlight booking opened from notification bell
  useEffect(() => {
    if (!highlightBookingId || loading || bookings.length === 0) return;
    const t = setTimeout(() => {
      highlightRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 150);
    return () => clearTimeout(t);
  }, [highlightBookingId, loading, bookings]);

  const fetchBookings = async () => {
    setLoading(true);
    setError(null);

    try {
      const params = new URLSearchParams();

      if (role) params.append('role', role);
      if (statusFilter) params.append('status', statusFilter);
      params.append('page', page);
      params.append('page_size', 10);

      const url = `${API}/bookings/my?${params}`;
      const res = await authAxios.get(url);

      let bookingsData = [];
      let totalCount = 0;

      if (res.data?.data) {
        if (Array.isArray(res.data.data)) {
          bookingsData = res.data.data;
          totalCount = res.data.pagination?.total || res.data.pagination?.total_items || bookingsData.length;
        } else if (res.data.data.bookings) {
          bookingsData = res.data.data.bookings;
          totalCount = res.data.data.total || bookingsData.length;
        } else if (typeof res.data.data === 'object') {
          const possibleKeys = ['items', 'results', 'list', 'records'];
          for (const key of possibleKeys) {
            if (Array.isArray(res.data.data[key])) {
              bookingsData = res.data.data[key];
              totalCount = res.data.data.total || bookingsData.length;
              break;
            }
          }
          if (bookingsData.length === 0) {
            const values = Object.values(res.data.data);
            for (const val of values) {
              if (Array.isArray(val)) {
                bookingsData = val;
                totalCount = bookingsData.length;
                break;
              }
            }
          }
        }

        if (bookingsData.length === 0 && res.data.pagination?.total) {
          totalCount = res.data.pagination.total;
        }
      }

      if (bookingsData.length > 0) {
        setBookings(bookingsData);
        setTotal(totalCount);
      } else {
        setBookings([]);
        setTotal(0);
      }
    } catch (err) {
      let errorMessage = 'Failed to fetch bookings. Please try again.';
      if (err.response?.status === 401) {
        errorMessage = 'Your session has expired. Please login again.';
      } else if (err.response?.status === 404) {
        errorMessage = 'Bookings API not found. Please check backend.';
      } else if (err.response?.data?.message) {
        errorMessage = err.response.data.message;
      } else if (err.message === 'Network Error') {
        errorMessage = 'Network error. Please check your internet connection.';
      }

      setError(errorMessage);
      setBookings([]);
      setTotal(0);
    }

    setLoading(false);
  };

  const handleAccept = async (bookingId) => {
    setActionLoading((s) => ({ ...s, [bookingId]: true }));

    try {
      await authAxios.post(`${API}/bookings/${bookingId}/accept`);
      setSuccessModal(true);
      fetchBookings();
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to accept booking');
    } finally {
      setActionLoading((s) => ({ ...s, [bookingId]: false }));
    }
  };

  const openOtpModal = (bookingId) => {
    setOtpModal({ 
      bookingId, 
      step: 'send' 
    });
    setOtpMethod('sms');
    setOtpCode('');
    setOtpError('');
    setOtpSuccess('');
    setOtpTimer(0);
  };

  const closeOtpModal = () => {
    setOtpModal(null);
    setOtpCode('');
    setOtpError('');
    setOtpSuccess('');
    setOtpTimer(0);
  };

  const handleSendOtp = async () => {
    if (!otpModal?.bookingId) return;

    setOtpLoading(true);
    setOtpError('');

    try {
      const res = await authAxios.post(`${API}/bookings/${otpModal.bookingId}/send-otp`, {
        method: otpMethod,
      });

      setOtpSuccess('✅ OTP sent successfully!');
      setOtpTimer(60);
      
      setOtpModal((prev) => ({ ...prev, step: 'verify' }));
      
      console.log('✅ OTP sent:', res.data);
    } catch (err) {
      setOtpError(err.response?.data?.message || 'Failed to send OTP. Please try again.');
    } finally {
      setOtpLoading(false);
    }
  };

  const handleVerifyOtp = async () => {
    if (!otpModal?.bookingId || !otpCode || otpCode.length !== 6) {
      setOtpError('Please enter a valid 6-digit OTP');
      return;
    }

    setOtpLoading(true);
    setOtpError('');

    try {
      const res = await authAxios.post(`${API}/bookings/${otpModal.bookingId}/verify-otp`, {
        otp: otpCode,
      });

      setOtpSuccess('✅ OTP verified! Service started.');
      const durationLabel = res.data?.data?.duration_label || res.data?.duration_label;
      setOtpModal((prev) => ({ ...prev, step: 'success', durationLabel }));
      
      setTimeout(() => {
        closeOtpModal();
        fetchBookings();
      }, 2000);

      console.log('✅ OTP verified, service started:', res.data);
    } catch (err) {
      setOtpError(err.response?.data?.message || 'Invalid OTP. Please try again.');
    } finally {
      setOtpLoading(false);
    }
  };

  const handleResendOtp = async () => {
    if (!otpModal?.bookingId) return;
    if (otpTimer > 0) return;

    setOtpLoading(true);
    setOtpError('');

    try {
      await authAxios.post(`${API}/bookings/${otpModal.bookingId}/send-otp`, {
        method: otpMethod,
      });
      setOtpSuccess('✅ OTP resent successfully!');
      setOtpTimer(60);
      setTimeout(() => setOtpSuccess(''), 3000);
    } catch (err) {
      setOtpError(err.response?.data?.message || 'Failed to resend OTP');
    } finally {
      setOtpLoading(false);
    }
  };

  const handleReject = async (bookingId) => {
    if (!rejectReason.trim()) {
      setError('Please provide a reason for rejection');
      return;
    }

    setActionLoading((s) => ({
      ...s,
      [bookingId]: true,
    }));

    try {
      await authAxios.post(`${API}/bookings/${bookingId}/reject`, {
        reason: rejectReason,
      });

      setRejectingId(null);
      setRejectReason('');
      fetchBookings();
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to reject booking');
    }

    setActionLoading((s) => ({
      ...s,
      [bookingId]: false,
    }));
  };

  const handleComplete = async (bookingId) => {
    setActionLoading((s) => ({
      ...s,
      [bookingId]: true,
    }));

    try {
      await authAxios.post(`${API}/bookings/${bookingId}/complete`, {
        rating,
        review: review || undefined,
      });

      setCompletingId(null);
      setRating(5);
      setReview('');
      fetchBookings();
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to complete booking');
    }

    setActionLoading((s) => ({
      ...s,
      [bookingId]: false,
    }));
  };

  const handleReviewClient = async (bookingId) => {
    setActionLoading((s) => ({ ...s, [bookingId]: true }));
    try {
      await authAxios.post(`${API}/bookings/${bookingId}/review-client`, {
        rating: kpRating,
        review: kpReview || undefined,
      });
      setReviewingClientId(null);
      setKpRating(5);
      setKpReview('');
      fetchBookings();
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to submit review');
    }
    setActionLoading((s) => ({ ...s, [bookingId]: false }));
  };

  const handleRetry = () => {
    fetchBookings();
  };

  const formatTimeRemaining = (expiresAt) => {
    if (!expiresAt) return null;
    const diff = new Date(expiresAt) - new Date();
    if (diff <= 0) return 'Expired';
    const minutes = Math.floor(diff / 60000);
    const seconds = Math.floor((diff % 60000) / 1000);
    return `${minutes}m ${seconds}s`;
  };

  return (
    <div className="min-h-screen flex flex-col bg-gradient-to-br from-purple-50 via-white to-pink-50">
      <Header />

      <div className="flex-1 max-w-5xl mx-auto w-full px-4 pt-28 pb-12">
        <h1 className="text-3xl font-bold text-gray-900 mb-6">My Bookings</h1>

        {error && (
          <div className="bg-red-50 border border-red-200 rounded-lg p-4 mb-4 flex items-start gap-3">
            <AlertCircle size={20} className="text-red-600 mt-0.5 flex-shrink-0" />
            <div className="flex-1">
              <p className="text-red-700 font-medium">{error}</p>
              <button
                onClick={handleRetry}
                className="mt-2 px-3 py-1 bg-red-100 text-red-700 rounded-lg text-sm hover:bg-red-200 transition"
              >
                Try Again
              </button>
            </div>
          </div>
        )}

        <div className="flex flex-wrap gap-3 mb-6">
          {user?.role === 'kopartner' && (
            <select
              value={role}
              onChange={(e) => {
                setRole(e.target.value);
                setPage(1);
              }}
              className="px-3 py-2 border border-gray-300 rounded-lg text-sm bg-white focus:ring-2 focus:ring-purple-500 focus:border-transparent"
            >
              <option value="">All Bookings</option>
              <option value="client">As Client</option>
              <option value="kopartner">As KoPartner</option>
            </select>
          )}

          <select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
            className="px-3 py-2 border border-gray-300 rounded-lg text-sm bg-white focus:ring-2 focus:ring-purple-500 focus:border-transparent"
          >
            <option value="">All Statuses</option>
            <option value="pending">Pending</option>
            <option value="accepted">Accepted</option>
            <option value="completed">Completed</option>
            <option value="rejected">Rejected</option>
            <option value="cancelled">Cancelled</option>
            <option value="in_progress">In Progress</option>
          </select>

          <button
            onClick={handleRetry}
            disabled={loading}
            className="px-4 py-2 bg-purple-100 text-purple-700 rounded-lg text-sm hover:bg-purple-200 transition disabled:opacity-50"
          >
            {loading ? 'Loading...' : '🔄 Refresh'}
          </button>

          {!loading && (
            <div className="text-xs text-gray-400 ml-auto flex items-center">
              Total: {total} | Page: {page}
            </div>
          )}
        </div>

        {loading ? (
          <div className="text-center py-12">
            <Loader2 size={30} className="animate-spin text-purple-600 mx-auto" />
            <p className="text-gray-500 mt-2">Loading bookings...</p>
          </div>
        ) : bookings.length === 0 ? (
          <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-12 text-center">
            <Calendar size={42} className="text-gray-300 mx-auto mb-3" />
            <p className="text-gray-500 text-lg font-medium">No bookings found</p>
            <p className="text-sm text-gray-400 mt-1">
              {role || statusFilter ? 'Try changing your filters' : 'Book a service to get started'}
            </p>
            {(role || statusFilter) && (
              <button
                onClick={() => {
                  setRole('');
                  setStatusFilter('');
                  setPage(1);
                }}
                className="mt-3 px-4 py-2 bg-purple-100 text-purple-700 rounded-lg text-sm hover:bg-purple-200 transition"
              >
                Clear Filters
              </button>
            )}
          </div>
        ) : (
          <div className="space-y-5">
            <div className="text-sm text-gray-500 mb-2">
              Showing {bookings.length} booking{bookings.length > 1 ? 's' : ''}
            </div>

            {bookings.map((b) => {
              const statusStyle = STATUS_STYLES[b.status] || STATUS_STYLES.pending;
              const isMyBookingAsClient = b.client_id === user?.id;
              const isMyBookingAsKP = b.kopartner_id === user?.id;
              const oppositeParty = isMyBookingAsClient ? b.kopartner_info : b.client_info;
              const isHighlighted = highlightBookingId && String(b.id) === String(highlightBookingId);

              return (
                <div
                  key={b.id}
                  ref={isHighlighted ? highlightRef : null}
                  id={`booking-${b.id}`}
                  className={`bg-white rounded-2xl shadow-sm border p-5 hover:shadow-md transition ${
                    isHighlighted
                      ? 'border-purple-500 ring-2 ring-purple-300 shadow-md'
                      : 'border-gray-100'
                  }`}
                >
                  {/* Profile Photo & Name */}
                  <div className="flex items-start gap-4 mb-4">
                    <img
                      src={
                        oppositeParty?.profile_photo ||
                        `https://ui-avatars.com/api/?name=${encodeURIComponent(
                          oppositeParty?.name || 'User'
                        )}&background=7c3aed&color=fff&size=64`
                      }
                      alt={oppositeParty?.name}
                      className="w-16 h-16 rounded-2xl object-cover border border-purple-200"
                      onError={(e) => {
                        e.target.src = `https://ui-avatars.com/api/?name=${encodeURIComponent(
                          oppositeParty?.name || 'User'
                        )}&background=7c3aed&color=fff&size=64`;
                      }}
                    />

                    <div className="flex-1">
                      <div className="flex items-start justify-between gap-3 flex-wrap">
                        <div>
                          <h2 className="text-lg font-bold text-gray-900">
                            {oppositeParty?.name || 'Unknown User'}
                          </h2>

                          <p className="text-sm text-gray-500">
                            {oppositeParty?.city || 'Unknown City'}
                            {oppositeParty?.pincode && ` • ${oppositeParty.pincode}`}
                          </p>

                          <p className="text-xs text-gray-400 mt-1">
                            Booking Created: {new Date(b.created_at).toLocaleDateString()}
                          </p>

                          {/* TIMER - Client + KoPartner dono ko dikhega */}
                          {(b.status === 'accepted' || b.status === 'in_progress') && b.expires_at && (
                            <div className={`flex items-center gap-2 mt-1 ${
                              b.status === 'accepted' ? 'text-amber-600' : 'text-indigo-600'
                            }`}>
                              <Clock size={14} className={`animate-pulse ${
                                b.status === 'accepted' ? 'text-amber-500' : 'text-indigo-500'
                              }`} />
                              <span className={`text-xs font-medium ${
                                b.status === 'accepted' ? 'text-amber-600' : 'text-indigo-600'
                              }`}>
                                {b.status === 'accepted' 
                                  ? '⏳ Waiting for OTP verification...' 
                                  : `⏰ Time Remaining: ${formatTimeRemaining(b.expires_at)}`
                                }
                              </span>
                            </div>
                          )}
                        </div>

                        <span className={`inline-block px-3 py-1 rounded-full text-xs font-semibold ${statusStyle.color}`}>
                          {statusStyle.label}
                        </span>
                      </div>

                      {oppositeParty?.bio && (
                        <p className="text-sm text-gray-600 mt-3 leading-relaxed">
                          {oppositeParty.bio}
                        </p>
                      )}

                      <div className="flex flex-wrap gap-2 mt-3">
                        {oppositeParty?.birth_year && (
                          <span className="px-2.5 py-1 bg-gray-100 rounded-lg text-xs text-gray-700">
                            Age: {new Date().getFullYear() - oppositeParty.birth_year}
                          </span>
                        )}
                        {oppositeParty?.gender && (
                          <span className="px-2.5 py-1 bg-gray-100 rounded-lg text-xs text-gray-700 capitalize">
                            {oppositeParty.gender}
                          </span>
                        )}
                        {oppositeParty?.profile_completed && (
                          <span className="px-2.5 py-1 bg-green-100 text-green-700 rounded-lg text-xs">
                            ✅ Verified Profile
                          </span>
                        )}
                      </div>

                      {oppositeParty?.hobbies?.length > 0 && (
                        <div className="flex flex-wrap gap-2 mt-3">
                          {oppositeParty.hobbies.map((hobby, idx) => (
                            <span
                              key={idx}
                              className="px-2.5 py-1 bg-purple-50 text-purple-700 rounded-full text-xs"
                            >
                              {hobby}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* OTP MESSAGE - Client ko (jisne book kiya hai) */}
                  {isMyBookingAsClient && b.status === 'accepted' && (
                    <div className="mt-3 bg-blue-50 border border-blue-200 rounded-xl p-3">
                      <div className="flex items-start gap-2">
                        <Key size={16} className="text-blue-600 mt-0.5 flex-shrink-0" />
                        <div>
                          <p className="text-sm font-medium text-blue-800">🔐 Verify Before You Start</p>
                          <p className="text-sm text-blue-700 mt-0.5">
                            The OTP is only to start your booking. Share it only after the KoPartner is physically present. Never disclose it over a call or message. Booking duration starts after successful OTP verification.
                          </p>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* OTP MESSAGE - KoPartner ko */}
                  {isMyBookingAsKP && b.status === 'accepted' && (
                    <div className="mt-3 bg-amber-50 border border-amber-200 rounded-xl p-3">
                      <div className="flex items-start gap-2">
                        <Send size={16} className="text-amber-600 mt-0.5 flex-shrink-0" />
                        <div>
                          <p className="text-sm font-medium text-amber-800">📌 Action Required</p>
                          <p className="text-sm text-amber-700 mt-0.5">
                            Click <strong>"Start Service"</strong> to send an OTP via SMS to the client.
                            Ask for the OTP only when you meet them in person, then enter it to start the service timer.
                          </p>
                        </div>
                      </div>
                    </div>
                  )}

                  <div className="grid sm:grid-cols-2 gap-3 mb-4">
                    <div className="bg-gray-50 rounded-xl p-3">
                      <p className="text-xs text-gray-500 mb-1">Preferred Date</p>
                      <p className="font-medium text-gray-800">{b.preferred_date}</p>
                    </div>
                    <div className="bg-gray-50 rounded-xl p-3">
                      <p className="text-xs text-gray-500 mb-1">Preferred Time</p>
                      <p className="font-medium text-gray-800">{b.preferred_time}</p>
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-2 mb-4">
                    {(b.selected_services || []).map((s, i) => (
                      <span
                        key={i}
                        className="px-3 py-1 bg-purple-100 text-purple-700 rounded-full text-xs font-medium"
                      >
                        {(s.service_key || s || '')
                          .toString()
                          .replace(/_/g, ' ')
                          .replace(/\b\w/g, (l) => l.toUpperCase())}
                      </span>
                    ))}
                  </div>

                  {b.notes && (
                    <div className="bg-blue-50 border border-blue-100 rounded-xl p-3 mb-4">
                      <p className="text-sm text-blue-700">"{b.notes}"</p>
                    </div>
                  )}

                  {b.rejection_reason && (
                    <div className="bg-red-50 border border-red-100 rounded-xl p-3 mb-4">
                      <p className="text-sm text-red-700">
                        Rejection Reason: {b.rejection_reason}
                      </p>
                    </div>
                  )}

                  {/* Client Rating Show */}
                  {b.rating && (
                    <div className="flex items-center gap-1 mb-4">
                      {[1, 2, 3, 4, 5].map((s) => (
                        <Star
                          key={s}
                          size={16}
                          className={
                            s <= b.rating
                              ? 'text-yellow-500 fill-yellow-500'
                              : 'text-gray-300'
                          }
                        />
                      ))}
                      {b.review && (
                        <span className="text-sm text-gray-500 ml-2">"{b.review}"</span>
                      )}
                    </div>
                  )}

                  {/* Show Contact Details with Name */}
                  {oppositeParty && (
                    <div className="mt-4 border-t border-gray-100 pt-3">
                      {['accepted', 'in_progress', 'otp_pending', 'completed'].includes(b.status) ? (
                        (oppositeParty.phone || oppositeParty.email) ? (
                          <details className="group">
                            <summary className="cursor-pointer text-sm font-medium text-purple-600 hover:text-purple-700 list-none flex items-center gap-1">
                              <span className="transition-transform group-open:rotate-90">▶</span>
                              Show Contact Details
                            </summary>
                            <div className="mt-3 grid sm:grid-cols-2 gap-3 bg-purple-50/50 rounded-xl p-4 border border-purple-100/50">
                              {oppositeParty.name && (
                                <div className="col-span-2">
                                  <p className="text-xs font-semibold text-purple-700 uppercase tracking-wider mb-0.5">
                                    Name
                                  </p>
                                  <p className="text-sm font-medium text-gray-900">
                                    {oppositeParty.name}
                                  </p>
                                </div>
                              )}
                              {oppositeParty.phone && (
                                <div>
                                  <p className="text-xs font-semibold text-purple-700 uppercase tracking-wider mb-0.5">
                                    Phone Number
                                  </p>
                                  <a
                                    href={`tel:${oppositeParty.phone}`}
                                    className="text-sm font-medium text-gray-900 hover:underline hover:text-purple-600 transition"
                                  >
                                    {oppositeParty.phone}
                                  </a>
                                </div>
                              )}
                              {oppositeParty.email && (
                                <div>
                                  <p className="text-xs font-semibold text-purple-700 uppercase tracking-wider mb-0.5">
                                    Email Address
                                  </p>
                                  <a
                                    href={`mailto:${oppositeParty.email}`}
                                    className="text-sm font-medium text-gray-900 hover:underline hover:text-purple-600 transition break-all"
                                  >
                                    {oppositeParty.email}
                                  </a>
                                </div>
                              )}
                            </div>
                          </details>
                        ) : (
                          <p className="text-sm text-gray-500 italic">No contact details provided.</p>
                        )
                      ) : (
                        <div className="bg-amber-50 border border-amber-100 rounded-xl p-3 text-sm text-amber-800 flex items-center gap-2">
                          <span>🔒</span>
                          <p>
                            {isMyBookingAsKP ? (
                              <span><strong>Accept this booking</strong> to unlock the client&apos;s contact details.</span>
                            ) : (
                              <span>Contact details will be visible once the <strong>KoPartner accepts</strong> your booking.</span>
                            )}
                          </p>
                        </div>
                      )}
                    </div>
                  )}

                  {/* CHAT — active after accept until completed (read-only after complete) */}
                  {canOpenChat(b.status) && (
                    <div className="mt-4 pt-3 border-t border-gray-100">
                      <button
                        onClick={() => navigate(`/bookings/${b.id}/chat`)}
                        className="w-full py-2.5 bg-gradient-to-r from-purple-600 to-pink-600 text-white rounded-xl text-sm font-semibold hover:from-purple-700 hover:to-pink-700 transition flex items-center justify-center gap-2 relative"
                      >
                        <MessageCircle size={18} />
                        {['accepted', 'in_progress', 'otp_pending'].includes(b.status)
                          ? 'Open Chat'
                          : 'View Chat History'}
                        {(chatUnread[b.id] || 0) > 0 && (
                          <span className="absolute -top-1 -right-1 min-w-[20px] h-5 px-1 bg-red-500 text-white text-xs font-bold rounded-full flex items-center justify-center">
                            {chatUnread[b.id] > 9 ? '9+' : chatUnread[b.id]}
                          </span>
                        )}
                      </button>
                      {['accepted', 'in_progress', 'otp_pending'].includes(b.status) && (
                        <p className="text-xs text-gray-500 text-center mt-2">
                          Chat with your {isMyBookingAsClient ? 'KoPartner' : 'client'} until booking completes
                        </p>
                      )}
                    </div>
                  )}

                  {/* ACCEPT / REJECT BUTTONS */}
                  {isMyBookingAsKP && b.status === 'pending' && (
                    <div className="flex gap-2 mt-5 pt-4 border-t border-gray-100">
                      <button
                        onClick={() => handleAccept(b.id)}
                        disabled={actionLoading[b.id]}
                        className="flex-1 py-2.5 bg-green-600 text-white rounded-xl text-sm font-semibold hover:bg-green-700 disabled:opacity-50 flex items-center justify-center gap-2 transition"
                      >
                        {actionLoading[b.id] ? (
                          <Loader2 size={16} className="animate-spin" />
                        ) : (
                          <CheckCircle size={16} />
                        )}
                        Accept
                      </button>
                      <button
                        onClick={() => {
                          setRejectingId(b.id);
                          setRejectReason('');
                        }}
                        className="flex-1 py-2.5 bg-red-50 text-red-600 border border-red-200 rounded-xl text-sm font-semibold hover:bg-red-100 flex items-center justify-center gap-2 transition"
                      >
                        <XCircle size={16} />
                        Reject
                      </button>
                    </div>
                  )}

                  {/* REJECT MODAL */}
                  {rejectingId === b.id && (
                    <div className="mt-4 pt-4 border-t border-gray-100">
                      <input
                        value={rejectReason}
                        onChange={(e) => setRejectReason(e.target.value)}
                        placeholder="Reason for rejection..."
                        className="w-full px-3 py-2 border border-gray-300 rounded-xl text-sm mb-2 focus:ring-2 focus:ring-red-500 focus:border-transparent"
                        autoFocus
                      />
                      <div className="flex gap-2">
                        <button
                          onClick={() => {
                            setRejectingId(null);
                            setRejectReason('');
                          }}
                          className="flex-1 py-2 border border-gray-300 rounded-xl text-sm hover:bg-gray-50 transition"
                        >
                          Cancel
                        </button>
                        <button
                          onClick={() => handleReject(b.id)}
                          disabled={!rejectReason.trim() || actionLoading[b.id]}
                          className="flex-1 py-2 bg-red-600 text-white rounded-xl text-sm font-semibold disabled:opacity-50 hover:bg-red-700 transition"
                        >
                          {actionLoading[b.id] ? (
                            <Loader2 size={16} className="animate-spin mx-auto" />
                          ) : (
                            'Confirm Reject'
                          )}
                        </button>
                      </div>
                    </div>
                  )}

                  {/* START SERVICE BUTTON - Only for Accepted bookings (KoPartner) */}
                  {isMyBookingAsKP && b.status === 'accepted' && (
                    <div className="mt-4 pt-3 border-t border-gray-100">
                      <button
                        onClick={() => openOtpModal(b.id)}
                        className="w-full py-2.5 bg-gradient-to-r from-amber-600 to-orange-600 text-white rounded-xl text-sm font-semibold hover:shadow-lg transition flex items-center justify-center gap-2"
                      >
                        <Key size={16} />
                        Start Service
                      </button>
                    </div>
                  )}

                  {/* IN PROGRESS Status - Both Client & KoPartner can see */}
                  {b.status === 'in_progress' && (
                    <div className="mt-4 pt-3 border-t border-gray-100">
                      <div className="bg-indigo-50 border border-indigo-200 rounded-xl p-3 flex items-center gap-3">
                        <Clock size={18} className="text-indigo-600 animate-pulse" />
                        <div>
                          <p className="text-sm font-medium text-indigo-800">Service In Progress</p>
                          {b.expires_at && (
                            <p className="text-xs text-indigo-600">
                              Time Remaining: {formatTimeRemaining(b.expires_at)}
                            </p>
                          )}
                        </div>
                      </div>
                    </div>
                  )}

                  {/* ============================================
                      ✅ FIXED: CLIENT - Complete & Rate
                      Only show when status is 'completed'
                      ============================================ */}

                  {/* ✅ CLIENT: Completed but not reviewed - Show Rate & Review */}
                  {isMyBookingAsClient && b.status === 'completed' && !b.rating && (
                    <div className="mt-5 pt-4 border-t border-gray-100">
                      {completingId === b.id ? (
                        <div>
                          <p className="text-sm font-medium text-gray-700 mb-3">
                            Rate your experience
                          </p>
                          <div className="flex gap-1 mb-3">
                            {[1, 2, 3, 4, 5].map((s) => (
                              <button key={s} onClick={() => setRating(s)}>
                                <Star
                                  size={26}
                                  className={
                                    s <= rating
                                      ? 'text-yellow-500 fill-yellow-500'
                                      : 'text-gray-300'
                                  }
                                />
                              </button>
                            ))}
                          </div>
                          <textarea
                            value={review}
                            onChange={(e) => setReview(e.target.value)}
                            placeholder="Write a review..."
                            rows={3}
                            className="w-full px-3 py-2 border border-gray-300 rounded-xl text-sm mb-3 resize-none focus:ring-2 focus:ring-purple-500 focus:border-transparent"
                          />
                          <div className="flex gap-2">
                            <button
                              onClick={() => {
                                setCompletingId(null);
                                setReview('');
                                setRating(5);
                              }}
                              className="flex-1 py-2 border border-gray-300 rounded-xl text-sm hover:bg-gray-50 transition"
                            >
                              Cancel
                            </button>
                            <button
                              onClick={() => handleComplete(b.id)}
                              disabled={actionLoading[b.id]}
                              className="flex-1 py-2 bg-purple-600 text-white rounded-xl text-sm font-semibold disabled:opacity-50 hover:bg-purple-700 transition"
                            >
                              {actionLoading[b.id] ? (
                                <Loader2 size={16} className="animate-spin mx-auto" />
                              ) : (
                                'Submit Review'
                              )}
                            </button>
                          </div>
                        </div>
                      ) : (
                        <button
                          onClick={() => setCompletingId(b.id)}
                          className="w-full py-2.5 bg-gradient-to-r from-purple-600 to-pink-600 text-white rounded-xl text-sm font-semibold hover:shadow-lg transition"
                        >
                          ⭐ Rate & Review Now
                        </button>
                      )}
                    </div>
                  )}

                  {/* ✅ CLIENT: Already reviewed */}
                  {isMyBookingAsClient && b.status === 'completed' && b.rating && (
                    <div className="mt-4 pt-3 border-t border-gray-100">
                      <p className="text-xs text-gray-500 mb-1">Your review for this booking:</p>
                      <div className="flex items-center gap-1">
                        {[1, 2, 3, 4, 5].map((s) => (
                          <Star
                            key={s}
                            size={14}
                            className={s <= b.rating ? 'text-yellow-500 fill-yellow-500' : 'text-gray-300'}
                          />
                        ))}
                        <span className="text-xs text-gray-600 ml-1">{b.rating}/5</span>
                      </div>
                      {b.review && <p className="text-sm text-gray-600 mt-1">"{b.review}"</p>}
                    </div>
                  )}

                  {/* ============================================
                      ✅ KOPARTNER - Rate & Review Client
                      Only show when status is 'completed'
                      ============================================ */}

                  {/* ✅ KOPARTNER: Completed but not reviewed client */}
                  {isMyBookingAsKP && b.status === 'completed' && !b.kopartner_rating && (
                    <div className="mt-5 pt-4 border-t border-gray-100">
                      {reviewingClientId === b.id ? (
                        <div>
                          <p className="text-sm font-medium text-gray-700 mb-3">
                            Rate your client
                          </p>
                          <div className="flex gap-1 mb-3">
                            {[1, 2, 3, 4, 5].map((s) => (
                              <button key={s} onClick={() => setKpRating(s)}>
                                <Star
                                  size={26}
                                  className={
                                    s <= kpRating
                                      ? 'text-yellow-500 fill-yellow-500'
                                      : 'text-gray-300'
                                  }
                                />
                              </button>
                            ))}
                          </div>
                          <textarea
                            value={kpReview}
                            onChange={(e) => setKpReview(e.target.value)}
                            placeholder="Write a review about the client..."
                            rows={3}
                            className="w-full px-3 py-2 border border-gray-300 rounded-xl text-sm mb-3 resize-none focus:ring-2 focus:ring-purple-500 focus:border-transparent"
                          />
                          <div className="flex gap-2">
                            <button
                              onClick={() => {
                                setReviewingClientId(null);
                                setKpReview('');
                                setKpRating(5);
                              }}
                              className="flex-1 py-2 border border-gray-300 rounded-xl text-sm hover:bg-gray-50 transition"
                            >
                              Cancel
                            </button>
                            <button
                              onClick={() => handleReviewClient(b.id)}
                              disabled={actionLoading[b.id]}
                              className="flex-1 py-2 bg-purple-600 text-white rounded-xl text-sm font-semibold disabled:opacity-50 hover:bg-purple-700 transition"
                            >
                              {actionLoading[b.id] ? (
                                <Loader2 size={16} className="animate-spin mx-auto" />
                              ) : (
                                'Submit Review'
                              )}
                            </button>
                          </div>
                        </div>
                      ) : (
                        <button
                          onClick={() => setReviewingClientId(b.id)}
                          className="w-full py-2.5 bg-gradient-to-r from-purple-600 to-pink-600 text-white rounded-xl text-sm font-semibold hover:shadow-lg transition"
                        >
                          Rate & Review Client
                        </button>
                      )}
                    </div>
                  )}

                  {/* ✅ KOPARTNER: Already reviewed client */}
                  {isMyBookingAsKP && b.status === 'completed' && b.kopartner_rating && (
                    <div className="mt-4 pt-3 border-t border-gray-100">
                      <p className="text-xs text-gray-500 mb-1">Your review for this client:</p>
                      <div className="flex items-center gap-1">
                        {[1, 2, 3, 4, 5].map((s) => (
                          <Star
                            key={s}
                            size={14}
                            className={
                              s <= b.kopartner_rating
                                ? 'text-yellow-500 fill-yellow-500'
                                : 'text-gray-300'
                            }
                          />
                        ))}
                        <span className="text-xs text-gray-600 ml-1">{b.kopartner_rating}/5</span>
                      </div>
                      {b.kopartner_review && (
                        <p className="text-sm text-gray-600 mt-1">{b.kopartner_review}</p>
                      )}
                    </div>
                  )}

                  {/* Payout Status */}
                  {isMyBookingAsKP && b.status === 'completed' && (
                    <div className="mt-4 pt-3 border-t border-gray-100">
                      {b.payout_done ? (
                        <div className="flex items-center gap-2 bg-green-50 border border-green-200 rounded-xl p-3">
                          <CheckCircle size={18} className="text-green-600" />
                          <div>
                            <p className="text-sm font-medium text-green-800">Payment Released</p>
                            <p className="text-xs text-green-600">
                              Admin has processed your payout for this booking.
                            </p>
                          </div>
                        </div>
                      ) : (
                        <div className="flex items-center gap-2 bg-amber-50 border border-amber-200 rounded-xl p-3">
                          <span className="text-amber-500">⏳</span>
                          <div>
                            <p className="text-sm font-medium text-amber-800">Payout Pending</p>
                            <p className="text-xs text-amber-600">
                              Your payment will be released by admin after deducting platform commission.
                            </p>
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {total > 10 && (
          <div className="flex justify-center gap-2 mt-8">
            <button
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              disabled={page === 1}
              className="px-4 py-2 border border-gray-300 rounded-xl text-sm disabled:opacity-40 hover:bg-gray-50 transition"
            >
              Previous
            </button>
            <span className="px-4 py-2 text-sm text-gray-600">
              Page {page} of {Math.ceil(total / 10)}
            </span>
            <button
              onClick={() => setPage((p) => p + 1)}
              disabled={bookings.length < 10}
              className="px-4 py-2 border border-gray-300 rounded-xl text-sm disabled:opacity-40 hover:bg-gray-50 transition"
            >
              Next
            </button>
          </div>
        )}
      </div>

      {/* SUCCESS MODAL */}
      {successModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm">
          <div className="bg-white rounded-2xl shadow-2xl max-w-md w-full mx-4 p-6 animate-scale-in">
            <div className="text-center">
              <div className="w-20 h-20 bg-green-100 rounded-full flex items-center justify-center mx-auto mb-4">
                <CheckCircle size={40} className="text-green-600" />
              </div>
              <h3 className="text-2xl font-bold text-gray-900 mb-2">✅ Booking Accepted!</h3>
              <p className="text-gray-600 mb-4">
                Booking has been accepted successfully!
              </p>
              <p className="text-sm text-gray-500 mb-6">
                Click "Start Service" to begin the service.
              </p>
              <button
                onClick={() => setSuccessModal(false)}
                className="px-6 py-2.5 bg-gradient-to-r from-purple-600 to-pink-600 text-white rounded-xl font-semibold hover:shadow-lg transition"
              >
                Got it!
              </button>
            </div>
          </div>
        </div>
      )}

      {/* OTP MODAL - Step 1: Send OTP */}
      {otpModal && otpModal.step === 'send' && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm">
          <div className="bg-white rounded-2xl shadow-2xl max-w-md w-full mx-4 p-6 animate-scale-in">
            <div className="text-center mb-6">
              <div className="w-16 h-16 bg-gradient-to-r from-purple-600 to-indigo-600 rounded-full flex items-center justify-center mx-auto mb-3">
                <Send size={32} className="text-white" />
              </div>
              <h3 className="text-xl font-bold text-gray-900">Start Service</h3>
              <p className="text-sm text-gray-500 mt-1">
                OTP will be sent to the client via SMS
              </p>
            </div>

            <div className="space-y-3 mb-4">
              <p className="text-sm font-medium text-gray-700">Send OTP via:</p>
              <div className="grid grid-cols-1 gap-3">
                <button
                  onClick={() => setOtpMethod('sms')}
                  className={`py-3 rounded-xl border-2 transition ${
                    otpMethod === 'sms'
                      ? 'border-purple-600 bg-purple-50 text-purple-700'
                      : 'border-gray-200 hover:border-purple-300'
                  }`}
                >
                  <Phone size={24} className="mx-auto mb-1" />
                  <span className="text-xs font-medium">SMS</span>
                </button>
              </div>
            </div>

            {otpError && (
              <div className="bg-red-50 border border-red-200 rounded-xl p-3 mb-4 text-red-700 text-sm">
                {otpError}
              </div>
            )}

            <div className="flex gap-3">
              <button
                onClick={closeOtpModal}
                className="flex-1 py-2.5 border border-gray-300 rounded-xl text-sm font-medium hover:bg-gray-50 transition"
              >
                Cancel
              </button>
              <button
                onClick={handleSendOtp}
                disabled={otpLoading}
                className="flex-1 py-2.5 bg-gradient-to-r from-purple-600 to-indigo-600 text-white rounded-xl text-sm font-semibold hover:shadow-lg transition disabled:opacity-50 flex items-center justify-center gap-2"
              >
                {otpLoading ? (
                  <Loader2 size={16} className="animate-spin" />
                ) : (
                  <>
                    <Send size={16} /> Send OTP
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* OTP MODAL - Step 2: Verify OTP */}
      {otpModal && otpModal.step === 'verify' && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm">
          <div className="bg-white rounded-2xl shadow-2xl max-w-md w-full mx-4 p-6 animate-scale-in">
            <div className="text-center mb-6">
              <div className="w-16 h-16 bg-gradient-to-r from-amber-600 to-orange-600 rounded-full flex items-center justify-center mx-auto mb-3">
                <Key size={32} className="text-white" />
              </div>
              <h3 className="text-xl font-bold text-gray-900">Enter OTP</h3>
              <p className="text-sm text-gray-500 mt-1">
                Enter the OTP sent to the client
              </p>
            </div>

            {otpSuccess && (
              <div className="bg-green-50 border border-green-200 rounded-xl p-3 mb-4 text-green-700 text-sm text-center">
                {otpSuccess}
              </div>
            )}

            <div className="bg-blue-50 border border-blue-200 rounded-xl p-3 mb-4">
              <p className="text-sm text-blue-700">
                <strong>📌 Note:</strong> OTP has been sent to the client's phone via SMS.
                Ask for it only after you meet them in person.
              </p>
            </div>

            <div className="mb-4">
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Enter 6-digit OTP
              </label>
              <input
                type="text"
                maxLength={6}
                value={otpCode}
                onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, ''))}
                placeholder="000000"
                className="w-full px-4 py-3 text-center text-2xl tracking-widest font-mono border-2 border-gray-300 rounded-xl focus:ring-2 focus:ring-purple-500 focus:border-transparent"
                autoFocus
              />
            </div>

            {otpError && (
              <div className="bg-red-50 border border-red-200 rounded-xl p-3 mb-4 text-red-700 text-sm">
                {otpError}
              </div>
            )}

            <div className="flex items-center justify-between mb-4">
              <button
                onClick={handleResendOtp}
                disabled={otpTimer > 0 || otpLoading}
                className="text-sm text-purple-600 hover:text-purple-700 disabled:opacity-50"
              >
                {otpTimer > 0 ? `Resend in ${otpTimer}s` : 'Resend OTP'}
              </button>
            </div>

            <div className="flex gap-3">
              <button
                onClick={closeOtpModal}
                className="flex-1 py-2.5 border border-gray-300 rounded-xl text-sm font-medium hover:bg-gray-50 transition"
              >
                Cancel
              </button>
              <button
                onClick={handleVerifyOtp}
                disabled={otpCode.length !== 6 || otpLoading}
                className="flex-1 py-2.5 bg-gradient-to-r from-green-600 to-emerald-600 text-white rounded-xl text-sm font-semibold hover:shadow-lg transition disabled:opacity-50 flex items-center justify-center gap-2"
              >
                {otpLoading ? (
                  <Loader2 size={16} className="animate-spin" />
                ) : (
                  <>
                    <CheckCircle size={16} /> Start Service
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* OTP MODAL - Step 3: Success */}
      {otpModal && otpModal.step === 'success' && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm">
          <div className="bg-white rounded-2xl shadow-2xl max-w-md w-full mx-4 p-6 animate-scale-in">
            <div className="text-center">
              <div className="w-20 h-20 bg-green-100 rounded-full flex items-center justify-center mx-auto mb-4">
                <CheckCircle size={40} className="text-green-600" />
              </div>
              <h3 className="text-2xl font-bold text-gray-900 mb-2">✅ Service Started!</h3>
              <p className="text-gray-600 mb-2">OTP verified successfully!</p>
              <p className="text-sm text-gray-500">{otpModal.durationLabel || 'Service'} timer has started.</p>
              <div className="mt-4">
                <Loader2 size={24} className="animate-spin text-purple-600 mx-auto" />
                <p className="text-xs text-gray-400 mt-2">Redirecting...</p>
              </div>
            </div>
          </div>
        </div>
      )}

      <Footer />

      <style>{`
        @keyframes scale-in {
          from {
            opacity: 0;
            transform: scale(0.95) translateY(10px);
          }
          to {
            opacity: 1;
            transform: scale(1) translateY(0);
          }
        }
        .animate-scale-in {
          animation: scale-in 0.2s ease-out;
        }
      `}</style>
    </div>
  );
};

export default MyBookings;