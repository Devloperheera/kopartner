import React, { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth, authAxios } from '../context/AuthContext';
import {
  Search, MapPin, Star, Filter, User, Loader2, Heart, CreditCard, AlertCircle,
} from 'lucide-react';
import Header from '../components/Header';
import Footer from '../components/Footer';
import BookingModal from '../components/BookingModal';

const API = '/api/v1';
const PAGE_SIZE = 12;

const FindKoPartner = () => {
  const { user } = useAuth();
  const navigate = useNavigate();

  const [services, setServices] = useState([]);
  const [kopartners, setKopartners] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [needsPayment, setNeedsPayment] = useState(false);
  const [paymentError, setPaymentError] = useState('');

  // ✅ Check if user has purchased any service
  const [hasPurchasedService, setHasPurchasedService] = useState(false);
  const [checkingPurchase, setCheckingPurchase] = useState(true);

  const [inputs, setInputs] = useState({ city: '', service: '', name: '', gender: '' });
  const [activeFilters, setActiveFilters] = useState({ city: '', service: '', name: '', gender: '' });

  const [bookingTarget, setBookingTarget] = useState(null);
  const hasFetchedServices = useRef(false);

  useEffect(() => {
    if (!user) {
      navigate('/');
      return;
    }

    // ✅ Check if user has purchased any service
    checkUserPurchases();

    if (!hasFetchedServices.current) {
      fetchServices();
      hasFetchedServices.current = true;
    }
  }, [user]);

  // ✅ When purchase status changes, fetch KoPartners
  useEffect(() => {
    if (hasPurchasedService) {
      fetchKoPartners(1, activeFilters);
    }
  }, [hasPurchasedService, activeFilters]);

  // ✅ Check if user has purchased any service
  const checkUserPurchases = async () => {
    setCheckingPurchase(true);
    try {
      const res = await authAxios.get(`${API}/payments/credits`);
      
      const allCredits = res.data?.data?.credits || [];
      const hasPurchased = allCredits.some(credit => 
        credit.status === 'success' || credit.used === false || credit.used === true
      );
      
      console.log('📋 User credits:', allCredits);
      console.log('✅ Has purchased service:', hasPurchased);
      
      setHasPurchasedService(hasPurchased);
      
      if (!hasPurchased) {
        setNeedsPayment(true);
        setPaymentError('You need to purchase a service first to find KoPartners.');
      } else {
        setNeedsPayment(false);
        setPaymentError('');
      }
    } catch (err) {
      console.error('❌ Failed to check purchases:', err);
      setHasPurchasedService(false);
      setNeedsPayment(true);
      setPaymentError('Unable to verify purchase status. Please try again.');
    }
    setCheckingPurchase(false);
  };

  const fetchServices = async () => {
    try {
      const res = await authAxios.get(`${API}/services`);
      
      let servicesList = [];
      if (res.data?.data?.services) {
        servicesList = res.data.data.services;
      } else if (res.data?.services) {
        servicesList = res.data.services;
      } else if (Array.isArray(res.data?.data)) {
        servicesList = res.data.data;
      } else if (Array.isArray(res.data)) {
        servicesList = res.data;
      }
      
      setServices(servicesList);
    } catch (err) {
      setServices([]);
      setError('Failed to load services');
    }
  };

  const fetchKoPartners = async (pageNum = 1, currentFilters = activeFilters) => {
    // ✅ Don't fetch if no purchase
    if (!hasPurchasedService) {
      setNeedsPayment(true);
      setPaymentError('You need to purchase a service first to find KoPartners.');
      return;
    }

    setLoading(true);
    setNeedsPayment(false);
    setError(null);
    
    try {
      const params = new URLSearchParams();
      if (currentFilters.city) params.append('city', currentFilters.city);
      if (currentFilters.service) params.append('service', currentFilters.service);
      if (currentFilters.name) params.append('name', currentFilters.name);
      if (currentFilters.gender) params.append('gender', currentFilters.gender);
      params.append('page', pageNum);
      params.append('page_size', PAGE_SIZE);

      const res = await authAxios.get(`${API}/search/kopartners?${params}`);
      
      let partnersList = [];
      let totalCount = 0;
      
      if (res.data?.data?.kopartners) {
        partnersList = res.data.data.kopartners;
        totalCount = res.data.data.total || 0;
      } else if (res.data?.data?.bookings) {
        partnersList = res.data.data.bookings;
        totalCount = res.data.data.total || 0;
      } else if (res.data?.data?.partners) {
        partnersList = res.data.data.partners;
        totalCount = res.data.data.total || 0;
      } else if (Array.isArray(res.data?.data)) {
        partnersList = res.data.data;
        totalCount = partnersList.length;
      } else if (Array.isArray(res.data)) {
        partnersList = res.data;
        totalCount = partnersList.length;
      }
      
      setKopartners(partnersList);
      setTotal(totalCount);
      setPage(pageNum);
      
      if (partnersList.length === 0 && totalCount === 0) {
        setError('No KoPartners found. Try adjusting your filters.');
      }
    } catch (err) {
      const errorCode = err.response?.data?.error_code;
      
      if (errorCode === 'SERVICE_PAYMENT_REQUIRED' || errorCode === 'MEMBERSHIP_REQUIRED') {
        setNeedsPayment(true);
        setPaymentError(err.response?.data?.message || 'Payment required to search');
      } else {
        setKopartners([]);
        setTotal(0);
        setError(err.response?.data?.message || 'Failed to load KoPartners');
      }
    }
    setLoading(false);
  };

  const handleSearchSubmit = (e) => {
    if (e) e.preventDefault();
    // ✅ Only search if purchased
    if (!hasPurchasedService) {
      setNeedsPayment(true);
      setPaymentError('You need to purchase a service first to find KoPartners.');
      return;
    }
    setActiveFilters(inputs);
  };

  const handlePageChange = (targetPage) => {
    fetchKoPartners(targetPage, activeFilters);
  };

  const totalPages = Math.ceil(total / PAGE_SIZE);

  return (
    <div className="min-h-screen flex flex-col bg-gradient-to-br from-purple-50 via-white to-pink-50">
      <Header />

      <div className="flex-1 max-w-6xl mx-auto w-full px-4 pt-28 pb-12">
        <h1 className="text-2xl font-bold text-gray-900 mb-2">Find a KoPartner</h1>
        <p className="text-gray-600 mb-6">Browse verified KoPartners and book services</p>

        {/* ✅ Show purchase required message if not purchased */}
        {needsPayment && !checkingPurchase && (
          <div className="bg-white rounded-2xl shadow-sm border border-amber-200 p-8 text-center mb-6">
            <div className="w-16 h-16 bg-amber-100 rounded-full flex items-center justify-center mx-auto mb-4">
              <CreditCard size={32} className="text-amber-600" />
            </div>
            <h3 className="text-xl font-bold text-gray-800 mb-2">Purchase a Service First</h3>
            <p className="text-gray-600 mb-6 max-w-md mx-auto">
              {paymentError || 'To search and book KoPartners, you need to purchase a service first. Select the services you need and make payment.'}
            </p>
            <button
              onClick={() => navigate('/services')}
              className="px-8 py-3 bg-gradient-to-r from-purple-600 to-pink-600 text-white rounded-xl font-semibold hover:shadow-lg transition"
            >
              Buy Services
            </button>
          </div>
        )}

        {/* ✅ Show loading while checking purchase status */}
        {checkingPurchase && (
          <div className="text-center py-16">
            <Loader2 size={32} className="animate-spin text-purple-600 mx-auto mb-3" />
            <p className="text-gray-500">Checking your purchases...</p>
          </div>
        )}

        {/* ✅ Show search only if purchased */}
        {!checkingPurchase && hasPurchasedService && (
          <>
            <form onSubmit={handleSearchSubmit} className="bg-white rounded-xl shadow-sm border border-gray-100 p-4 mb-6">
              <div className="flex items-center gap-2 mb-3">
                <Filter size={16} className="text-purple-600" />
                <span className="text-sm font-medium text-gray-700">Filters</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-5 gap-3">
                <input
                  placeholder="Name"
                  value={inputs.name}
                  onChange={(e) => setInputs((f) => ({ ...f, name: e.target.value }))}
                  className="px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-purple-500"
                />
                <input
                  placeholder="City"
                  value={inputs.city}
                  onChange={(e) => setInputs((f) => ({ ...f, city: e.target.value }))}
                  className="px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-purple-500"
                />
                <select
                  value={inputs.service}
                  onChange={(e) => setInputs((f) => ({ ...f, service: e.target.value }))}
                  className="px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-purple-500 bg-white"
                >
                  <option value="">All Services</option>
                  {services.map((s) => (
                    <option key={s.key || s.id} value={s.key}>{s.name}</option>
                  ))}
                </select>
                <select
                  value={inputs.gender}
                  onChange={(e) => setInputs((f) => ({ ...f, gender: e.target.value }))}
                  className="px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-purple-500 bg-white"
                >
                  <option value="">All Genders</option>
                  <option value="male">Male</option>
                  <option value="female">Female</option>
                  <option value="other">Other</option>
                </select>
                <button
                  type="submit"
                  className="px-4 py-2 bg-purple-600 text-white rounded-lg text-sm font-semibold hover:bg-purple-700 flex items-center justify-center gap-2"
                >
                  <Search size={14} /> Search
                </button>
              </div>
            </form>

            {error && !needsPayment && (
              <div className="bg-red-50 border border-red-200 rounded-xl p-4 mb-6 flex items-start gap-3">
                <AlertCircle size={20} className="text-red-600 mt-0.5 flex-shrink-0" />
                <div>
                  <p className="text-red-700 font-medium">{error}</p>
                  <button 
                    onClick={() => fetchKoPartners(1, activeFilters)} 
                    className="text-sm text-red-600 hover:text-red-800 font-medium mt-1"
                  >
                    Try Again
                  </button>
                </div>
              </div>
            )}

            {loading && (
              <div className="text-center py-16">
                <Loader2 size={32} className="animate-spin text-purple-600 mx-auto mb-3" />
                <p className="text-gray-500">Loading KoPartners...</p>
              </div>
            )}

            {!loading && kopartners.length === 0 && (
              <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-12 text-center">
                <User size={48} className="text-gray-300 mx-auto mb-4" />
                <h3 className="text-lg font-bold text-gray-600 mb-2">No KoPartners Found</h3>
                <p className="text-gray-400 text-sm">Try adjusting your filters or check back later.</p>
                <button
                  onClick={() => {
                    setInputs({ city: '', service: '', name: '', gender: '' });
                    setActiveFilters({ city: '', service: '', name: '', gender: '' });
                  }}
                  className="mt-4 px-4 py-2 bg-purple-100 text-purple-700 rounded-lg text-sm hover:bg-purple-200"
                >
                  Clear Filters
                </button>
              </div>
            )}

            {!loading && kopartners.length > 0 && (
              <>
                <div className="text-sm text-gray-500 mb-3">
                  Found {total} KoPartners (showing {kopartners.length})
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                  {kopartners.map((kp) => (
                    <div key={kp.id} className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden hover:shadow-md transition">
                      <div className="p-5">
                        <div className="flex items-start gap-3 mb-3">
                          {kp.profile_photo ? (
                            <img src={kp.profile_photo} alt={kp.name} className="w-14 h-14 rounded-full object-cover border-2 border-purple-200" />
                          ) : (
                            <div className="w-14 h-14 rounded-full bg-purple-100 flex items-center justify-center text-purple-600 font-bold text-lg">
                              {(kp.name || 'K')[0]}
                            </div>
                          )}
                          <div className="flex-1 min-w-0">
                            <h3 className="font-bold text-gray-900 truncate">{kp.name}</h3>
                            <div className="flex items-center gap-1 text-sm">
                              <Star size={13} className="text-yellow-500 fill-yellow-500" />
                              <span className="font-medium">{Number(kp.rating || 0).toFixed(2)}</span>
                              <span className="text-gray-400">({kp.total_reviews || 0})</span>
                            </div>
                            <div className="flex items-center gap-1 text-xs text-gray-500 mt-0.5">
                              <MapPin size={11} /> {kp.city || 'India'}
                            </div>
                          </div>
                        </div>

                        {kp.bio && <p className="text-sm text-gray-600 line-clamp-2 mb-3">{kp.bio}</p>}

                        <div className="flex gap-2">
                          <button
                            onClick={() => navigate(`/kopartner/${kp.id}`)}
                            className="flex-1 py-2.5 border border-purple-300 text-purple-700 rounded-xl text-sm font-semibold hover:bg-purple-50 transition"
                          >
                            View Profile
                          </button>
                          <button
                            onClick={() => setBookingTarget(kp)}
                            className="flex-1 py-2.5 bg-gradient-to-r from-purple-600 to-pink-600 text-white rounded-xl text-sm font-semibold hover:shadow-lg transition flex items-center justify-center gap-2"
                          >
                            <Heart size={14} /> Book
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>

                {totalPages > 1 && (
                  <div className="flex justify-center items-center gap-1 mt-8">
                    <button
                      onClick={() => handlePageChange(page - 1)}
                      disabled={page <= 1}
                      className="px-3 py-2 border border-gray-300 rounded-lg text-sm disabled:opacity-40 hover:bg-gray-50"
                    >
                      &larr;
                    </button>
                    {Array.from({ length: totalPages }, (_, i) => i + 1)
                      .filter((p) => {
                        if (p === 1 || p === totalPages) return true;
                        if (Math.abs(p - page) <= 2) return true;
                        return false;
                      })
                      .reduce((acc, p, idx, arr) => {
                        if (idx > 0 && p - arr[idx - 1] > 1) {
                          acc.push(<span key={`dots-${p}-${idx}`} className="px-2 py-2 text-sm text-gray-400">…</span>);
                        }
                        acc.push(
                          <button
                            key={`page-${p}`}
                            onClick={() => handlePageChange(p)}
                            className={`w-9 h-9 rounded-lg text-sm font-medium transition ${p === page
                                ? 'bg-purple-600 text-white shadow'
                                : 'border border-gray-300 text-gray-700 hover:bg-purple-50'
                              }`}
                          >
                            {p}
                          </button>
                        );
                        return acc;
                      }, [])}
                    <button
                      onClick={() => handlePageChange(page + 1)}
                      disabled={page >= totalPages}
                      className="px-3 py-2 border border-gray-300 rounded-lg text-sm disabled:opacity-40 hover:bg-gray-50"
                    >
                      &rarr;
                    </button>
                  </div>
                )}
              </>
            )}
          </>
        )}
      </div>

      <BookingModal
        kopartner={bookingTarget}
        isOpen={!!bookingTarget}
        onClose={() => setBookingTarget(null)}
      />

      <Footer />
    </div>
  );
};

export default FindKoPartner;