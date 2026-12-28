import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { authAxios } from '../context/AuthContext';
import {
  Activity, DollarSign, RefreshCw, Star, ArrowRight,
  Search, X, CheckCircle, Edit, Calendar, Users, CreditCard,
  TrendingUp, Clock, Shield, Award, Briefcase, HeartHandshake, Sparkles,
  AlertTriangle, User, MapPin, Calendar as CalendarIcon, FileText, Image,
  Crown, Infinity, Loader2,
} from 'lucide-react';
import Header from '../components/Header';
import Footer from '../components/Footer';
import TermsAcceptanceModal from '../components/TermsAcceptanceModal';
import AlertModal from '../components/AlertModal';
import CashfreePayment from '../components/CashfreePayment';
import { formatCurrency, getBookingListDisplayAmount, getBookingServiceName } from './Bookings/bookingsUtils';

const API = '/api/v1';
const PLAN_ICONS = { '6month': Clock, '1year': Crown, lifetime: Infinity };

const Dashboard = () => {
  const { user, loading, refreshUser } = useAuth();
  const navigate = useNavigate();

  const [bookings, setBookings] = useState([]);
  const [transactions, setTransactions] = useState([]);
  const [showBookings, setShowBookings] = useState(false);
  const [showTransactions, setShowTransactions] = useState(false);
  const [showUpgradeModal, setShowUpgradeModal] = useState(false);
  const [showTermsModal, setShowTermsModal] = useState(false);
  const [membershipPlans, setMembershipPlans] = useState([]);
  const [selectedMembershipPlan, setSelectedMembershipPlan] = useState('1year');
  const [plansLoading, setPlansLoading] = useState(false);
  const [plansLoadError, setPlansLoadError] = useState(null);
  const [alertModal, setAlertModal] = useState({ open: false, title: '', message: '', actionLabel: '', onAction: null, type: 'info' });

  // ✅ Check if user has payment - redirect if not (with loop prevention)
  useEffect(() => {
    if (!loading && user) {
      // ✅ If payment is required
      if (user.payment?.requires_payment && user.payment.redirect_to) {
        const currentPath = window.location.pathname;
        // ✅ Only redirect if not already on the target page
        if (currentPath !== user.payment.redirect_to) {
          console.log('⚠️ Payment required, redirecting to:', user.payment.redirect_to);
          window.location.href = user.payment.redirect_to;
        }
        return;
      }
    }
  }, [user, loading]);

  // Derived user data from the new API shape
  const profile = user?.profile || {};
  const kpProfile = user?.kopartner_profile || {};
  const isKoPartner = user?.role === 'kopartner';
  const userName = profile.name || 'User';
  const profilePhoto = profile.profile_photo;
  const profileCompleted = profile.profile_completed || false;
  const membershipPaid = kpProfile.membership_paid || false;
  const profileActivated = kpProfile.profile_activated || false;

  // ✅ Check if profile is complete (based on required fields)
  const isProfileComplete = () => {
    const name = profile?.name?.trim();
    const city = profile?.city?.trim();
    const pincode = profile?.pincode?.trim();
    const birthYear = profile?.birth_year;
    const bio = profile?.bio?.trim();
    const photo = profile?.profile_photo;
    
    return !!(name && city && pincode && birthYear && bio && photo);
  };

  const profileComplete = isProfileComplete();

  // Get missing fields list
  const getMissingFields = () => {
    const missing = [];
    if (!profile?.name?.trim()) missing.push({ field: 'name', label: 'Full Name', icon: User });
    if (!profile?.city?.trim()) missing.push({ field: 'city', label: 'City', icon: MapPin });
    if (!profile?.pincode?.trim()) missing.push({ field: 'pincode', label: 'Pincode', icon: MapPin });
    if (!profile?.birth_year) missing.push({ field: 'birth_year', label: 'Birth Year', icon: CalendarIcon });
    if (!profile?.bio?.trim()) missing.push({ field: 'bio', label: 'Bio / About You', icon: FileText });
    if (!profile?.profile_photo) missing.push({ field: 'profile_photo', label: 'Profile Photo', icon: Image });
    return missing;
  };

  const missingFields = getMissingFields();

  // Fetch bookings based on role
  const fetchBookings = useCallback(async (role) => {
    try {
      const res = await authAxios.get(`${API}/bookings/my`, { params: { role } });
      setBookings(res.data.data?.bookings || []);
      setShowBookings(true);
    } catch (err) {
      console.error('Failed to fetch bookings:', err);
    }
  }, []);

  // Fetch transactions
  const fetchTransactions = useCallback(async () => {
    try {
      const res = await authAxios.get(`${API}/payments/my`);
      setTransactions(res.data.data?.transactions || []);
      setShowTransactions(true);
    } catch (err) {
      console.error('Failed to fetch transactions:', err);
    }
  }, []);

  // Accept booking
  const handleAcceptBooking = async (bookingId) => {
    try {
      await authAxios.post(`${API}/bookings/${bookingId}/accept`);
      setAlertModal({ open: true, title: 'Booking Accepted', message: 'Client has been notified.', type: 'success' });
      fetchBookings(isKoPartner ? 'kopartner' : 'client');
    } catch (err) {
      setAlertModal({ open: true, title: 'Error', message: err.response?.data?.message || 'Failed to accept booking.', type: 'error' });
    }
  };

  // Reject booking
  const handleRejectBooking = async (bookingId) => {
    const reason = prompt('Reason for rejection:', 'Not available at this time');
    if (reason === null) return;
    try {
      await authAxios.post(`${API}/bookings/${bookingId}/reject`, { reason });
      setAlertModal({ open: true, title: 'Booking Rejected', message: 'Client has been notified.', type: 'info' });
      fetchBookings('kopartner');
    } catch (err) {
      setAlertModal({ open: true, title: 'Error', message: err.response?.data?.message || 'Failed to reject booking.', type: 'error' });
    }
  };

  // Complete booking
  const handleCompleteBooking = async (bookingId, rating, review) => {
    try {
      await authAxios.post(`${API}/bookings/${bookingId}/complete`, { rating, review });
      setAlertModal({ open: true, title: 'Review Submitted', message: 'Thank you for your review.', type: 'success' });
      fetchBookings(isKoPartner ? 'kopartner' : 'client');
    } catch (err) {
      setAlertModal({ open: true, title: 'Error', message: err.response?.data?.message || 'Failed to submit review.', type: 'error' });
    }
  };

  const loadMembershipPlans = async () => {
    setPlansLoadError(null);
    setPlansLoading(true);
    try {
      const res = await authAxios.get(`${API}/payments/plans`);
      const list = res.data?.data?.plans || [];
      setMembershipPlans(list);
      if (list.length > 0 && !list.some((p) => p.key === selectedMembershipPlan)) {
        setSelectedMembershipPlan(list.find((p) => p.key === '1year')?.key || list[0].key);
      }
      if (list.length === 0) {
        setPlansLoadError('Membership plans load nahi ho paye.');
      }
    } catch (err) {
      setPlansLoadError(err.response?.data?.message || 'Plans load nahi ho paye.');
    } finally {
      setPlansLoading(false);
    }
  };

  const openUpgradeModal = async () => {
    setShowUpgradeModal(true);
    if (membershipPlans.length === 0) {
      await loadMembershipPlans();
    }
  };

  const closeUpgradeModal = () => {
    setShowUpgradeModal(false);
  };

  const activeMembershipPlan = membershipPlans.find((p) => p.key === selectedMembershipPlan);

  useEffect(() => {
    if (!loading && !user) {
      navigate('/');
    }
    // Show terms modal if not accepted
    if (user && !user.terms_accepted) {
      setShowTermsModal(true);
    }
  }, [user, loading, navigate]);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-purple-600 mx-auto"></div>
      </div>
    );
  }

  if (!user) return null;

  // ✅ If payment is required, show nothing (redirect happening in useEffect)
  if (user.payment?.requires_payment) {
    return null;
  }

  // Status badge color helper
  const statusColor = (status) => {
    switch (status) {
      case 'accepted': return 'bg-green-100 text-green-700';
      case 'pending': return 'bg-yellow-100 text-yellow-700';
      case 'rejected': return 'bg-red-100 text-red-700';
      case 'completed': return 'bg-blue-100 text-blue-700';
      case 'cancelled': return 'bg-gray-100 text-gray-700';
      default: return 'bg-gray-100 text-gray-700';
    }
  };

  return (
    <div className="min-h-screen bg-gray-50">
      <Header />

      {/* ✅ PROFILE INCOMPLETE MODAL - FULL SCREEN OVERLAY */}
      {!profileComplete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-md">
          <div className="bg-white rounded-3xl shadow-2xl max-w-md w-full mx-4 p-8 animate-scale-in">
            <div className="text-center mb-6">
              <div className="w-20 h-20 bg-gradient-to-r from-amber-500 to-orange-500 rounded-full flex items-center justify-center mx-auto mb-4 shadow-lg shadow-amber-500/30">
                <AlertTriangle size={36} className="text-white" />
              </div>
              <h2 className="text-2xl font-bold text-gray-900">⚠️ Profile Incomplete</h2>
              <p className="text-gray-500 text-sm mt-1">
                Complete your profile to unlock all features and start receiving bookings.
              </p>
            </div>

            {/* Missing Fields List */}
            <div className="bg-amber-50 rounded-xl p-4 mb-6 border border-amber-200">
              <p className="text-sm font-semibold text-amber-800 mb-3 flex items-center gap-2">
                <AlertTriangle size={16} />
                Required Fields ({missingFields.length})
              </p>
              <div className="space-y-2">
                {missingFields.map((item) => {
                  const Icon = item.icon;
                  return (
                    <div key={item.field} className="flex items-center gap-3 text-sm text-amber-700 bg-white/60 rounded-lg px-3 py-2">
                      <Icon size={16} className="text-amber-500 flex-shrink-0" />
                      <span>{item.label}</span>
                      <span className="ml-auto text-xs text-amber-400">✕ Missing</span>
                    </div>
                  );
                })}
              </div>
            </div>

            <button
              onClick={() => navigate('/account/profile')}
              className="w-full py-3.5 bg-gradient-to-r from-purple-600 to-pink-600 text-white rounded-xl font-semibold hover:shadow-lg hover:scale-[1.02] transition-all flex items-center justify-center gap-2"
            >
              <Edit size={18} />
              Complete Profile Now
            </button>
            <p className="text-xs text-gray-400 text-center mt-3">
              Profile completion required to access all features
            </p>
          </div>
        </div>
      )}

      {/* Membership reminder for KoPartners who haven't paid */}
      {isKoPartner && profileCompleted && !membershipPaid && (
        <div className="bg-amber-50 border-b border-amber-200 px-4 py-3 pt-20">
          <div className="max-w-7xl mx-auto flex items-center justify-between gap-4">
            <p className="text-amber-800 text-sm font-medium">
              ⚠️ Your profile is complete! Activate your membership to start receiving bookings.
            </p>
            <button
              onClick={() => navigate('/membership')}
              className="shrink-0 bg-amber-500 hover:bg-amber-600 text-white text-sm font-semibold px-4 py-1.5 rounded-lg transition-colors"
            >
              Activate Now
            </button>
          </div>
        </div>
      )}

      {/* Main Content */}
      <div className="max-w-7xl mx-auto px-4 py-8 pt-28">

        {/* Profile Card */}
        <div className="bg-white rounded-2xl shadow-lg p-8 mb-8">
          <div className="flex items-start justify-between">
            <div className="flex items-center gap-4">
              {profilePhoto ? (
                <img
                  src={profilePhoto}
                  alt={userName}
                  className="w-20 h-20 rounded-full object-cover border-4 border-purple-200"
                />
              ) : (
                <div className="w-20 h-20 rounded-full bg-gradient-to-br from-purple-500 to-pink-500 flex items-center justify-center text-white text-2xl font-bold">
                  {userName[0].toUpperCase()}
                </div>
              )}
              <div>
                <h1 className="text-3xl font-bold mb-1">Welcome, {userName}!</h1>
                <p className="text-gray-600 mb-1 capitalize">Role: {user.role}</p>
                
                {profileComplete ? (
                  <div className="mt-2 inline-flex items-center gap-2 px-3 py-1 bg-green-100 text-green-700 rounded-full text-sm font-medium">
                    <CheckCircle size={14} />
                    Profile Complete ✅
                  </div>
                ) : (
                  <div className="mt-2 inline-flex items-center gap-2 px-3 py-1 bg-amber-100 text-amber-700 rounded-full text-sm font-medium animate-pulse">
                    <AlertTriangle size={14} />
                    Profile Incomplete ⚠️
                  </div>
                )}
                
                {isKoPartner && membershipPaid && (
                  <div className="mt-2 inline-flex items-center gap-2 px-3 py-1 bg-green-100 text-green-700 rounded-full text-sm font-medium ml-2">
                    <CheckCircle size={14} />
                    Membership Active
                  </div>
                )}
                {isKoPartner && profileActivated && (
                  <div className="mt-1 inline-flex items-center gap-2 px-3 py-1 bg-purple-100 text-purple-700 rounded-full text-sm font-medium ml-2">
                    <Star size={14} />
                    Profile Live
                  </div>
                )}
              </div>
            </div>

            <button
              onClick={() => navigate('/account/profile')}
              className="flex items-center gap-2 px-4 py-2 bg-purple-100 text-purple-700 rounded-xl hover:bg-purple-200 transition font-semibold"
            >
              <Edit size={18} />
              Edit Profile
            </button>
          </div>
        </div>

        {/* KoPartner Setup Progress — show if profile incomplete OR membership not paid */}
        {isKoPartner && (!membershipPaid || !profileCompleted) && (
          <div className="bg-white border-2 border-orange-300 rounded-2xl p-6 mb-8">
            <h2 className="text-xl font-bold text-orange-700 mb-1">⏳ Complete your setup</h2>
            <p className="text-gray-500 text-sm mb-5">Finish these steps to go live and start receiving bookings.</p>
            <div className="space-y-3">
              {!profileCompleted && membershipPaid && (
                <div className="flex items-center justify-between p-4 rounded-xl border bg-red-50 border-red-300">
                  <div className="flex items-center gap-3">
                    <span className="text-xl">❌</span>
                    <div>
                      <p className="font-semibold text-gray-800">Complete Profile</p>
                      <p className="text-sm text-gray-500">Fill in: Name, City, Pincode, Birth Year, Bio, Photo, and set Availability</p>
                    </div>
                  </div>
                  <button
                    onClick={() => navigate('/account/profile')}
                    className="px-4 py-2 bg-purple-600 text-white rounded-lg text-sm font-semibold hover:bg-purple-700 transition"
                  >
                    Complete Now
                  </button>
                </div>
              )}
              {!membershipPaid && (
                <div className="flex items-center justify-between p-4 rounded-xl border bg-red-50 border-red-300">
                  <div className="flex items-center gap-3">
                    <span className="text-xl">❌</span>
                    <div>
                      <p className="font-semibold text-gray-800">Membership Payment</p>
                      <p className="text-sm text-gray-500">Pay the membership fee to go live and start receiving bookings</p>
                    </div>
                  </div>
                  <button
                    onClick={() => navigate('/membership')}
                    className="px-4 py-2 bg-purple-600 text-white rounded-lg text-sm font-semibold hover:bg-purple-700 transition"
                  >
                    Pay Now
                  </button>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Profile Complete section for client role */}
        {!isKoPartner && !profileCompleted && (
          <div className="bg-white border-2 border-orange-300 rounded-2xl p-6 mb-8">
            <h2 className="text-xl font-bold text-orange-700 mb-1">⏳ Complete your setup</h2>
            <p className="text-gray-500 text-sm mb-5">Finish these steps to go live and start receiving bookings.</p>
            <div className="space-y-3">
              <div className="flex items-center justify-between p-4 rounded-xl border bg-red-50 border-red-300">
                <div className="flex items-center gap-3">
                  <span className="text-xl">❌</span>
                  <div>
                    <p className="font-semibold text-gray-800">Complete Profile</p>
                    <p className="text-sm text-gray-500">Fill in: Name, City, Pincode, Birth Year, Bio, Photo, and set Availability</p>
                  </div>
                </div>
                <button
                  onClick={() => navigate('/account/profile')}
                  className="px-4 py-2 bg-purple-600 text-white rounded-lg text-sm font-semibold hover:bg-purple-700 transition"
                >
                  Complete Now
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Become a KoPartner Card (for client users) */}
        {user.role === 'client' && (
          <div className="bg-gradient-to-r from-amber-500 to-orange-500 rounded-2xl shadow-lg p-8 mb-8 text-white">
            <div className="flex items-start gap-4">
              <div className="bg-white/20 p-4 rounded-xl">
                <Star size={32} />
              </div>
              <div className="flex-1">
                <h3 className="text-2xl font-bold mb-2">Want to Earn as a KoPartner?</h3>
                <p className="mb-4 opacity-90">
                  Become a KoPartner and start earning by offering your services.
                  Set your own rates and availability!
                </p>
                <ul className="mb-6 space-y-2 text-sm opacity-90">
                  <li>✅ Keep your client access</li>
                  <li>✅ Earn money by helping others</li>
                  <li>✅ Set your own rates and availability</li>
                  <li>✅ Flexible working hours</li>
                </ul>
                <button
                  onClick={openUpgradeModal}
                  className="bg-white text-orange-600 px-8 py-4 rounded-xl font-bold hover:shadow-xl transform hover:scale-105 transition flex items-center gap-2"
                >
                  <Star size={20} />
                  Become a KoPartner
                  <ArrowRight size={20} />
                </button>
              </div>
            </div>
          </div>
        )}

        {/* ✅ TWO CARDS - COL-6 COL-6 (Find a KoPartner + Become a KoPartner with My Bookings) */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-8">
          
          {/* Card 1: Find a KoPartner */}
          <div className="bg-gradient-to-r from-purple-600 to-pink-600 rounded-2xl shadow-lg p-6 text-white">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-xl font-bold mb-2">🔍 Find a KoPartner</h3>
                <p className="text-purple-100 text-sm">
                  Purchase a service and book verified KoPartners for your needs
                </p>
                <div className="mt-4 flex flex-wrap gap-3">
                  <button
                    onClick={() => navigate('/services')}
                    className="bg-white text-purple-600 px-4 py-2 rounded-xl font-semibold hover:shadow-xl transition flex items-center gap-2 text-sm"
                  >
                    <CreditCard size={16} />
                    Buy Services
                  </button>
                  <button
                    onClick={() => navigate('/find-kopartner')}
                    className="bg-white/20 text-white px-4 py-2 rounded-xl font-semibold hover:bg-white/30 transition flex items-center gap-2 text-sm"
                  >
                    <Search size={16} />
                    Browse KoPartners
                  </button>
                </div>
              </div>
              <div className="bg-white/20 p-4 rounded-xl hidden sm:block">
                <HeartHandshake size={32} className="text-white" />
              </div>
            </div>
          </div>

          {/* Card 2: Become a KoPartner with My Bookings Button */}
          <div className="bg-gradient-to-r from-amber-500 to-orange-500 rounded-2xl shadow-lg p-6 text-white">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-xl font-bold mb-2">⭐ Become a KoPartner</h3>
                <p className="text-amber-100 text-sm">
                  Start earning by offering your services to others
                </p>
                <div className="mt-4 flex flex-wrap gap-3">
                  <button
                    onClick={() => navigate('/membership')}
                    className="bg-white text-amber-600 px-4 py-2 rounded-xl font-semibold hover:shadow-xl transition flex items-center gap-2 text-sm"
                  >
                    <Sparkles size={16} />
                    Get Started
                  </button>
                  <button
                    onClick={() => navigate('/bookings')}
                    className="bg-white/20 text-white px-4 py-2 rounded-xl font-semibold hover:bg-white/30 transition flex items-center gap-2 text-sm border border-white/20"
                  >
                    <Calendar size={16} />
                    My Bookings
                  </button>
                </div>
              </div>
              <div className="bg-white/20 p-4 rounded-xl hidden sm:block">
                <Sparkles size={32} className="text-white" />
              </div>
            </div>
          </div>

        </div>

        {/* Quick Action Cards */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 mb-8">
          {/* Bookings Card */}
          <div
            className="bg-white rounded-xl shadow p-6 cursor-pointer hover:shadow-lg transition"
            onClick={() => fetchBookings(isKoPartner ? 'kopartner' : 'client')}
          >
            <div className="flex items-center space-x-2 mb-2">
              <Activity size={24} className="text-purple-600" />
              <h3 className="text-xl font-bold">My Bookings</h3>
            </div>
            <p className="text-gray-600 mb-4">
              {isKoPartner ? 'View booking requests from clients' : 'View your booked KoPartners'}
            </p>
            <button className="text-purple-600 hover:underline font-medium flex items-center gap-1">
              View Bookings <ArrowRight size={16} />
            </button>
          </div>

          {/* Payments Card */}
          <div
            className="bg-white rounded-xl shadow p-6 cursor-pointer hover:shadow-lg transition"
            onClick={() => navigate('/transactions')}
          >
            <div className="flex items-center space-x-2 mb-2">
              <DollarSign size={24} className="text-green-600" />
              <h3 className="text-xl font-bold">Payment History</h3>
            </div>
            <p className="text-gray-600 mb-4">View your payment details and transactions</p>
            <button className="text-purple-600 hover:underline font-medium flex items-center gap-1">
              View Payments <ArrowRight size={16} />
            </button>
          </div>

          {/* Become KoPartner */}
          <div
            className="bg-white rounded-xl shadow p-6 cursor-pointer hover:shadow-lg transition"
            onClick={() => navigate('/membership')}
          >
            <div className="flex items-center space-x-2 mb-2">
              <Sparkles size={24} className="text-amber-600" />
              <h3 className="text-xl font-bold">Become KoPartner</h3>
            </div>
            <p className="text-gray-600 mb-4">Start earning by offering your services</p>
            <button className="text-amber-600 hover:underline font-medium flex items-center gap-1">
              Get Started <ArrowRight size={16} />
            </button>
          </div>
        </div>
      </div>

      {/* Bookings Modal */}
      {showBookings && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-2xl max-h-[80vh] overflow-hidden">
            <div className="bg-gradient-to-r from-purple-600 to-pink-600 p-6 text-white">
              <div className="flex justify-between items-center">
                <h2 className="text-xl font-bold">
                  {isKoPartner ? '📋 Booking Requests' : '🤝 My Bookings'}
                </h2>
                <button onClick={() => setShowBookings(false)} className="text-white/80 hover:text-white">
                  <X size={24} />
                </button>
              </div>
            </div>
            <div className="p-6 overflow-y-auto max-h-[60vh]">
              {bookings.length === 0 ? (
                <div className="text-center py-8 text-gray-500">
                  <Users size={48} className="mx-auto mb-4 opacity-50" />
                  <p>No bookings yet</p>
                </div>
              ) : (
                <div className="space-y-4">
                  {bookings.map((booking) => (
                    <div key={booking.id} className="border rounded-xl p-4 hover:shadow-md transition">
                      <div className="flex justify-between items-start mb-2">
                        <div>
                          <p className="font-semibold">
                            {getBookingServiceName(booking)}
                          </p>
                          <p className="text-sm text-gray-500">
                            {new Date(booking.created_at).toLocaleDateString()}
                          </p>
                          {(() => {
                            const displayAmt = getBookingListDisplayAmount(booking, { forKoPartner: isKoPartner });
                            if (displayAmt == null) return null;
                            return (
                              <p className="text-sm font-medium text-green-600 mt-1">
                                {formatCurrency(displayAmt)}
                                {isKoPartner && (
                                  <span className="text-xs text-gray-500 font-normal ml-1">(your 80%, excl. GST)</span>
                                )}
                              </p>
                            );
                          })()}
                        </div>
                        <span className={`px-3 py-1 rounded-full text-xs font-semibold ${statusColor(booking.status)}`}>
                          {booking.status}
                        </span>
                      </div>

                      {/* Actions for pending bookings (KoPartner) */}
                      {isKoPartner && booking.status === 'pending' && (
                        <div className="flex gap-3 mt-3">
                          <button
                            onClick={() => handleAcceptBooking(booking.id)}
                            className="px-4 py-2 bg-green-600 text-white rounded-lg text-sm font-semibold hover:bg-green-700 transition"
                          >
                            Accept
                          </button>
                          <button
                            onClick={() => handleRejectBooking(booking.id)}
                            className="px-4 py-2 bg-red-600 text-white rounded-lg text-sm font-semibold hover:bg-red-700 transition"
                          >
                            Reject
                          </button>
                        </div>
                      )}

                      {/* Client can rate only after the service is completed (OTP verified) */}
                      {!isKoPartner && booking.status === 'completed' && !booking.rating && (
                        <button
                          onClick={() => {
                            const rating = prompt('Rating (1-5):', '5');
                            const review = prompt('Review:', '');
                            if (rating && review) {
                              handleCompleteBooking(booking.id, parseInt(rating), review);
                            }
                          }}
                          className="mt-3 px-4 py-2 bg-blue-600 text-white rounded-lg text-sm font-semibold hover:bg-blue-700 transition"
                        >
                          Rate & Review
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Transactions Modal */}
      {showTransactions && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl max-w-4xl w-full p-8 max-h-[80vh] overflow-y-auto">
            <div className="flex justify-between items-center mb-6">
              <h2 className="text-2xl font-bold">Payment History</h2>
              <button onClick={() => setShowTransactions(false)} className="text-gray-500 hover:text-gray-700">
                <X size={24} />
              </button>
            </div>
            {transactions.length === 0 ? (
              <p className="text-center text-gray-600 py-8">No transactions yet</p>
            ) : (
              <div className="space-y-3">
                {transactions.map((txn) => (
                  <div key={txn.id} className="border rounded-lg p-4">
                    <div className="flex justify-between items-start">
                      <div>
                        <p className="font-semibold capitalize">{txn.type?.replace('_', ' ')}</p>
                        <p className="text-sm text-gray-600">{new Date(txn.created_at).toLocaleString()}</p>
                      </div>
                      <div className="text-right">
                        <p className="text-2xl font-bold text-green-600">₹{Number(txn.amount || 0).toFixed(2)}</p>
                        <span className={`text-xs px-2 py-1 rounded-full ${txn.status === 'success' ? 'bg-green-100 text-green-800' :
                          txn.status === 'pending' ? 'bg-yellow-100 text-yellow-800' :
                            'bg-red-100 text-red-800'
                          }`}>
                          {txn.status}
                        </span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Upgrade to KoPartner — membership plans */}
      {showUpgradeModal && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl shadow-2xl max-w-xl w-full p-8 max-h-[90vh] overflow-y-auto">
            <div className="text-center mb-6">
              <div className="bg-gradient-to-r from-amber-500 to-orange-500 w-20 h-20 rounded-full flex items-center justify-center mx-auto mb-4">
                <Star size={40} className="text-white" />
              </div>
              <h2 className="text-2xl font-bold text-gray-900 mb-2">Become a KoPartner</h2>
              <p className="text-gray-600 text-sm">
                Membership plan chunein. Payment ke baad aapka role <strong>Client → KoPartner</strong> ban jayega.
                Services baad mein profile se set kar sakte hain.
              </p>
            </div>

            <div className="mb-6">
              <h4 className="font-semibold text-gray-800 mb-3">Select Membership *</h4>
              {plansLoading ? (
                <div className="flex justify-center py-8 text-gray-400">
                  <Loader2 className="animate-spin mr-2" size={20} />
                  <span className="text-sm">Plans load ho rahe hain...</span>
                </div>
              ) : plansLoadError ? (
                <div className="text-center py-4">
                  <p className="text-sm text-red-600 mb-2">{plansLoadError}</p>
                  <button
                    type="button"
                    onClick={loadMembershipPlans}
                    className="text-sm font-semibold text-purple-600 hover:underline"
                  >
                    Dobara load karein
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  {membershipPlans.map((plan) => {
                    const Icon = PLAN_ICONS[plan.key] || Crown;
                    const isSelected = selectedMembershipPlan === plan.key;
                    return (
                      <button
                        key={plan.key}
                        type="button"
                        onClick={() => setSelectedMembershipPlan(plan.key)}
                        className={`text-left rounded-xl p-4 border-2 transition ${
                          isSelected
                            ? 'border-purple-600 bg-purple-50 shadow-md'
                            : 'border-gray-200 hover:border-purple-300'
                        }`}
                      >
                        <Icon className={`w-8 h-8 mb-2 ${isSelected ? 'text-purple-600' : 'text-gray-400'}`} />
                        <p className="font-bold text-sm text-gray-900">{plan.name}</p>
                        {plan.original_amount && (
                          <p className="text-xs text-gray-400 line-through">₹{plan.original_amount}</p>
                        )}
                        <p className="text-xl font-bold text-gray-900">₹{plan.base_amount}</p>
                        <p className="text-[10px] text-gray-500 mt-1">
                          {plan.duration_days ? `${plan.duration_days} days` : 'Lifetime'}
                        </p>
                        {isSelected && <CheckCircle size={16} className="text-purple-600 mt-2" />}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="flex gap-3 items-end">
              <button
                type="button"
                onClick={closeUpgradeModal}
                className="flex-1 px-6 py-3 border-2 border-gray-300 rounded-xl font-semibold text-gray-700 hover:bg-gray-50 transition"
              >
                Cancel
              </button>
              <div className="flex-[1.2]">
                {activeMembershipPlan && !plansLoading && !plansLoadError && (
                  <CashfreePayment
                    type="membership"
                    planKey={selectedMembershipPlan}
                    amount={activeMembershipPlan.base_amount}
                    onSuccess={async () => {
                      closeUpgradeModal();
                      await refreshUser();
                      navigate('/payment-status?order_id=check');
                    }}
                    onError={(err) => {
                      setAlertModal({
                        open: true,
                        title: 'Payment',
                        type: 'error',
                        message: err?.message || 'Payment start nahi ho payi.',
                      });
                    }}
                  />
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      <Footer />

      {/* Terms Acceptance Modal */}
      {showTermsModal && (
        <TermsAcceptanceModal onAccept={() => setShowTermsModal(false)} />
      )}

      {/* Alert Modal */}
      <AlertModal
        isOpen={alertModal.open}
        onClose={() => setAlertModal({ ...alertModal, open: false })}
        title={alertModal.title}
        message={alertModal.message}
        actionLabel={alertModal.actionLabel}
        onAction={alertModal.onAction}
        type={alertModal.type}
      />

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

export default Dashboard;