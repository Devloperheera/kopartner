import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { useNavigate, useSearchParams, useLocation } from 'react-router-dom';
import { useAuth, authAxios } from '../context/AuthContext';
import {
  Search, MapPin, Star, Filter, User, Loader2, Heart, CreditCard, AlertCircle,
} from 'lucide-react';
import Header from '../components/Header';
import Footer from '../components/Footer';
import BookingModal from '../components/BookingModal';

const API = '/api/v1';
const PAGE_SIZE = 12;
const SERVICES_CACHE_KEY = 'kp_services_v1';
const SERVICES_CACHE_MS = 2 * 60 * 1000;

const EMPTY_FILTERS = { city: '', service: '', name: '', gender: '' };

function filtersFromSearchParams(searchParams) {
  return {
    city: searchParams.get('city') || '',
    service: searchParams.get('service') || '',
    name: searchParams.get('name') || '',
    gender: searchParams.get('gender') || '',
  };
}

function buildSearchParams(filters, pageNum) {
  const p = new URLSearchParams();
  if (filters.city?.trim()) p.set('city', filters.city.trim());
  if (filters.service) p.set('service', filters.service);
  if (filters.name?.trim()) p.set('name', filters.name.trim());
  if (filters.gender) p.set('gender', filters.gender);
  if (pageNum > 1) p.set('page', String(pageNum));
  return p;
}

function matchesGenderClientSide(kp, genderFilter) {
  if (!genderFilter) return true;
  const allowed =
    genderFilter === 'female'
      ? ['female', 'f', 'woman', 'women']
      : genderFilter === 'male'
        ? ['male', 'm', 'man', 'men']
        : genderFilter === 'other'
          ? ['other', 'non-binary', 'nonbinary', 'others']
          : [genderFilter];
  const g = String(kp.gender || '').trim().toLowerCase();
  if (!g) return false;
  return allowed.includes(g);
}

function parseServicesResponse(res) {
  if (res?.data?.data?.services) return res.data.data.services;
  if (res?.data?.services) return res.data.services;
  if (Array.isArray(res?.data?.data)) return res.data.data;
  if (Array.isArray(res?.data)) return res.data;
  return [];
}

function parsePartnersResponse(res) {
  const data = res?.data?.data || res?.data || {};
  if (data.kopartners) {
    return {
      list: data.kopartners,
      total: data.total ?? data.kopartners.length,
      hasMore: Boolean(data.has_more),
    };
  }
  if (data.partners) return { list: data.partners, total: data.total || 0, hasMore: false };
  if (Array.isArray(data)) return { list: data, total: data.length, hasMore: false };
  return { list: [], total: 0, hasMore: false };
}

const FindKoPartner = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();

  const activeFilters = useMemo(() => filtersFromSearchParams(searchParams), [searchParams]);
  const page = Math.max(1, Number(searchParams.get('page')) || 1);

  const [services, setServices] = useState([]);
  const [kopartners, setKopartners] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [total, setTotal] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [needsPayment, setNeedsPayment] = useState(false);
  const [paymentError, setPaymentError] = useState('');

  const [hasUnusedCredit, setHasUnusedCredit] = useState(false);
  const [unusedCreditCount, setUnusedCreditCount] = useState(0);
  const [checkingPurchase, setCheckingPurchase] = useState(true);

  const [inputs, setInputs] = useState(activeFilters);

  const [bookingTarget, setBookingTarget] = useState(null);
  const initDone = useRef(false);
  const searchTimer = useRef(null);

  useEffect(() => {
    setInputs(activeFilters);
  }, [activeFilters]);

  const pushSearchToUrl = useCallback(
    (filters, pageNum = 1) => {
      setSearchParams(buildSearchParams(filters, pageNum), { replace: true });
    },
    [setSearchParams]
  );

  const fetchKoPartners = useCallback(async (pageNum = 1, currentFilters = activeFilters) => {
    setLoading(true);
    setError(null);

    try {
      const params = new URLSearchParams();
      if (currentFilters.city) params.append('city', currentFilters.city.trim());
      if (currentFilters.service) params.append('service', currentFilters.service);
      if (currentFilters.name) params.append('name', currentFilters.name.trim());
      if (currentFilters.gender) params.append('gender', currentFilters.gender);
      params.append('page', pageNum);
      params.append('page_size', PAGE_SIZE);

      const res = await authAxios.get(`${API}/search/kopartners?${params}`, {
        timeout: 90000,
      });
      const { list, total: totalCount, hasMore: more } = parsePartnersResponse(res);

      const genderFilter = (currentFilters.gender || '').toLowerCase();
      const filteredList = genderFilter
        ? list.filter((kp) => matchesGenderClientSide(kp, genderFilter))
        : list;

      setKopartners(filteredList);
      setTotal(genderFilter ? filteredList.length : totalCount);
      setHasMore(genderFilter ? false : more);

      if (filteredList.length === 0) {
        setError('No KoPartners found. Try adjusting your filters.');
      }
    } catch (err) {
      const errorCode = err.response?.data?.error_code;
      if (errorCode === 'SERVICE_PAYMENT_REQUIRED' || errorCode === 'MEMBERSHIP_REQUIRED') {
        setNeedsPayment(true);
        setHasUnusedCredit(false);
        setPaymentError(err.response?.data?.message || 'Payment required to search');
      } else if (err.code === 'ECONNABORTED') {
        setKopartners([]);
        setTotal(0);
        setError('Request timeout — server slow hai. Thodi der baad Try Again dabayein.');
      } else {
        setKopartners([]);
        setTotal(0);
        setError(err.response?.data?.message || 'Failed to load KoPartners');
      }
    } finally {
      setLoading(false);
    }
  }, [activeFilters]);

  const loadServices = useCallback(async () => {
    try {
      const cached = sessionStorage.getItem(SERVICES_CACHE_KEY);
      if (cached) {
        const { at, list } = JSON.parse(cached);
        if (Date.now() - at < SERVICES_CACHE_MS && Array.isArray(list)) {
          setServices(list);
          return;
        }
      }
    } catch (_) {}

    try {
      const res = await authAxios.get(`${API}/services`);
      const list = parseServicesResponse(res);
      setServices(list);
      sessionStorage.setItem(SERVICES_CACHE_KEY, JSON.stringify({ at: Date.now(), list }));
    } catch (_) {
      setServices([]);
    }
  }, []);

  const checkCredits = useCallback(async () => {
    setCheckingPurchase(true);
    try {
      const res = await authAxios.get(`${API}/payments/credits/summary`);
      const summary = res.data?.data || res.data || {};
      const available = Number(summary.available_count || 0);
      const hasAvailable = summary.has_available === true || available > 0;

      setHasUnusedCredit(hasAvailable);
      setUnusedCreditCount(available);
      setNeedsPayment(!hasAvailable);
      setPaymentError(
        hasAvailable
          ? ''
          : 'You have used all your credits. Please purchase more services to continue.'
      );
    } catch (_) {
      const fallbackAvailable = user?.payment?.has_payment === true;
      setHasUnusedCredit(fallbackAvailable);
      setUnusedCreditCount(fallbackAvailable ? 1 : 0);
      setNeedsPayment(!fallbackAvailable);
      setPaymentError('Unable to verify purchase status. Please try again.');
    } finally {
      setCheckingPurchase(false);
    }
  }, [user?.payment?.has_payment]);

  useEffect(() => {
    if (!user) {
      navigate('/');
      return;
    }
    if (initDone.current) return;
    initDone.current = true;
    Promise.all([loadServices(), checkCredits()]).catch(() => {});
  }, [user, navigate, loadServices, checkCredits]);

  useEffect(() => {
    if (!hasUnusedCredit || checkingPurchase) return;
    fetchKoPartners(page, activeFilters);
  }, [hasUnusedCredit, checkingPurchase, activeFilters, page, fetchKoPartners]);

  const handleSearchSubmit = (e) => {
    if (e) e.preventDefault();
    if (!hasUnusedCredit) {
      setNeedsPayment(true);
      setPaymentError('You have used all your credits. Please purchase more services.');
      return;
    }
    pushSearchToUrl({ ...inputs }, 1);
  };

  const handleFilterChange = (field, value, applyNow = false) => {
    const next = { ...inputs, [field]: value };
    setInputs(next);
    const apply = () => {
      if (hasUnusedCredit) pushSearchToUrl(next, 1);
    };
    if (applyNow || field === 'gender' || field === 'service') {
      if (searchTimer.current) clearTimeout(searchTimer.current);
      apply();
    } else {
      if (searchTimer.current) clearTimeout(searchTimer.current);
      searchTimer.current = setTimeout(apply, 500);
    }
  };

  const handlePageChange = (targetPage) => {
    pushSearchToUrl(activeFilters, targetPage);
  };

  const goToProfile = (kpId) => {
    const returnTo = `${location.pathname}?${searchParams.toString()}`;
    navigate(`/kopartner/${kpId}`, { state: { returnTo } });
  };

  const refreshStatus = () => {
    checkCredits();
  };

  const totalPages = hasMore ? Math.max(page + 1, Math.ceil(total / PAGE_SIZE)) : Math.ceil(total / PAGE_SIZE) || (kopartners.length ? 1 : 0);

  return (
    <div className="min-h-screen flex flex-col bg-gradient-to-br from-purple-50 via-white to-pink-50">
      <Header />

      <div className="flex-1 max-w-6xl mx-auto w-full px-4 pt-28 pb-12">
        <h1 className="text-2xl font-bold text-gray-900 mb-2">Find a KoPartner</h1>
        <p className="text-gray-600 mb-6">Browse verified KoPartners and book services</p>

        {needsPayment && !checkingPurchase && (
          <div className="bg-white rounded-2xl shadow-sm border border-amber-200 p-8 text-center mb-6">
            <div className="w-16 h-16 bg-amber-100 rounded-full flex items-center justify-center mx-auto mb-4">
              <CreditCard size={32} className="text-amber-600" />
            </div>
            <h3 className="text-xl font-bold text-gray-800 mb-2">No Credits Available</h3>
            <p className="text-gray-600 mb-6 max-w-md mx-auto">
              {paymentError || 'You have used all your credits. Please purchase more services to continue finding KoPartners.'}
            </p>
            <div className="flex flex-wrap gap-3 justify-center">
              <button
                onClick={() => navigate('/services')}
                className="px-8 py-3 bg-gradient-to-r from-purple-600 to-pink-600 text-white rounded-xl font-semibold hover:shadow-lg transition"
              >
                Buy More Services
              </button>
              <button
                onClick={refreshStatus}
                className="px-8 py-3 border border-gray-300 text-gray-700 rounded-xl font-semibold hover:bg-gray-50 transition"
              >
                Refresh Status
              </button>
            </div>
          </div>
        )}

        {checkingPurchase && (
          <div className="text-center py-16">
            <Loader2 size={32} className="animate-spin text-purple-600 mx-auto mb-3" />
            <p className="text-gray-500">Loading...</p>
          </div>
        )}

        {!checkingPurchase && hasUnusedCredit && (
          <>
            <div className="bg-green-50 border border-green-200 rounded-xl p-3 mb-4 flex items-center gap-3">
              <CreditCard size={18} className="text-green-600" />
              <span className="text-sm text-green-700">
                <strong>{unusedCreditCount}</strong> credit{unusedCreditCount !== 1 ? 's' : ''} available for booking
              </span>
            </div>

            <form onSubmit={handleSearchSubmit} className="bg-white rounded-xl shadow-sm border border-gray-100 p-4 mb-6">
              <div className="flex items-center gap-2 mb-3">
                <Filter size={16} className="text-purple-600" />
                <span className="text-sm font-medium text-gray-700">Filters</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-5 gap-3">
                <input
                  placeholder="Name"
                  value={inputs.name}
                  onChange={(e) => handleFilterChange('name', e.target.value)}
                  className="px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-purple-500"
                />
                <input
                  placeholder="City"
                  value={inputs.city}
                  onChange={(e) => handleFilterChange('city', e.target.value)}
                  className="px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-purple-500"
                />
                <select
                  value={inputs.service}
                  onChange={(e) => handleFilterChange('service', e.target.value, true)}
                  className="px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-purple-500 bg-white"
                >
                  <option value="">All Services</option>
                  {services.map((s) => (
                    <option key={s.key || s.id} value={s.key}>{s.name}</option>
                  ))}
                </select>
                <select
                  value={inputs.gender}
                  onChange={(e) => handleFilterChange('gender', e.target.value, true)}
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

            {loading && kopartners.length === 0 && (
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
                  onClick={() => pushSearchToUrl({ ...EMPTY_FILTERS }, 1)}
                  className="mt-4 px-4 py-2 bg-purple-100 text-purple-700 rounded-lg text-sm hover:bg-purple-200"
                >
                  Clear Filters
                </button>
              </div>
            )}

            {kopartners.length > 0 && (
              <>
                <div className="text-sm text-gray-500 mb-3 flex items-center gap-2">
                  Found {total} KoPartners (showing {kopartners.length})
                  {loading && <Loader2 size={14} className="animate-spin text-purple-600" />}
                </div>
                <div className={`grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5 ${loading ? 'opacity-70' : ''}`}>
                  {kopartners.map((kp) => (
                    <div key={kp.id} className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden hover:shadow-md transition">
                      <div className="p-5">
                        <div className="flex items-start gap-3 mb-3">
                          {kp.profile_photo ? (
                            <img src={kp.profile_photo} alt={kp.name} className="w-14 h-14 rounded-full object-cover border-2 border-purple-200" loading="lazy" />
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
                            onClick={() => goToProfile(kp.id)}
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
                      disabled={page <= 1 || loading}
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
                            disabled={loading}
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
                      disabled={page >= totalPages || loading}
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
