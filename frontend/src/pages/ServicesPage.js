import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth, authAxios } from '../context/AuthContext';
import { ShoppingBag, Check, CreditCard, Loader2, ArrowRight, CheckCircle, Clock, Plus, AlertCircle, Tag, Percent, Sparkles } from 'lucide-react';
import Header from '../components/Header';
import Footer from '../components/Footer';
import CashfreePayment from '../components/CashfreePayment';
import { getServiceDisplayPrice } from '../utils/servicePricing';

const API = '/api/v1';

const ServicesPage = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const [services, setServices] = useState([]);
  const [credits, setCredits] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [showBuyModal, setShowBuyModal] = useState(false);
  const [selected, setSelected] = useState([]);
  const [showPayment, setShowPayment] = useState(false);
  const [rebookOffer, setRebookOffer] = useState(null);

  const fetchRebookOffer = useCallback(async () => {
    try {
      const res = await authAxios.get(`${API}/payments/rebook-offer`);
      const data = res.data?.data || res.data;
      if (data?.eligible) {
        setRebookOffer(data);
      } else {
        setRebookOffer(null);
      }
    } catch {
      setRebookOffer(null);
    }
  }, []);

  useEffect(() => {
    if (!user) {
      navigate('/');
      return;
    }
    fetchData();
    fetchRebookOffer();
  }, [user]);

  useEffect(() => {
    if (searchParams.get('rebook') === '1' && user) {
      setShowBuyModal(true);
      fetchRebookOffer();
    }
  }, [searchParams, user, fetchRebookOffer]);

  const fetchData = async () => {
    setLoading(true);
    setError(null);
    try {
      const [svcRes, credRes] = await Promise.all([
        authAxios.get(`${API}/services`),
        authAxios.get(`${API}/payments/credits`),
      ]);

      let servicesList = [];
      if (svcRes.data?.services) {
        servicesList = svcRes.data.services;
      } else if (svcRes.data?.data?.services) {
        servicesList = svcRes.data.data.services;
      } else if (Array.isArray(svcRes.data?.data)) {
        servicesList = svcRes.data.data;
      } else if (Array.isArray(svcRes.data)) {
        servicesList = svcRes.data;
      }

      let creditsList = [];
      if (credRes.data?.data?.credits) {
        creditsList = credRes.data.data.credits;
      } else if (credRes.data?.credits) {
        creditsList = credRes.data.credits;
      } else if (Array.isArray(credRes.data?.data)) {
        creditsList = credRes.data.data;
      }

      setServices(servicesList);
      setCredits(creditsList);
    } catch (err) {
      console.error('❌ Error fetching data:', err);
      setError(err.response?.data?.message || 'Failed to load services. Please try again.');
    }
    setLoading(false);
  };

  const unusedCredits = credits.filter(c => !c.used);
  const usedCredits = credits.filter(c => c.used);

  const toggleService = (key) => {
    setSelected((prev) => prev.includes(key) ? prev.filter(k => k !== key) : [...prev, key]);
  };

  const total = selected.reduce((sum, key) => {
    const svc = services.find(s => s.key === key);
    return sum + (svc?.default_rate || 0);
  }, 0);

  const discountPercent = rebookOffer?.eligible ? Number(rebookOffer.discount_percent || 0) : 0;
  const discountBase = discountPercent > 0 ? Math.round((total * discountPercent) / 100) : 0;
  const payableBase = Math.max(0, total - discountBase);
  const totalWithGst = Math.round(total * 1.18);
  const payableWithGst = Math.round(payableBase * 1.18);

  const handlePaymentSuccess = () => {
    setShowPayment(false);
    setShowBuyModal(false);
    setSelected([]);
    fetchData();
    fetchRebookOffer();
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50">
        <Header />
        <div className="flex justify-center pt-32">
          <div className="text-center">
            <Loader2 size={32} className="animate-spin text-purple-600 mx-auto" />
            <p className="text-gray-500 mt-3">Loading services...</p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-gradient-to-br from-purple-50 via-white to-pink-50">
      <Header />

      <div className="flex-1 max-w-4xl mx-auto w-full px-4 pt-28 pb-12">
        <div className="flex items-center justify-between mb-6">
          <div>
            <h1 className="text-2xl font-bold text-gray-900">My Services</h1>
            <p className="text-gray-600 text-sm">Purchased service credits for booking KoPartners</p>
          </div>
          <button
            onClick={() => { setShowBuyModal(true); fetchRebookOffer(); }}
            className="px-4 py-2.5 bg-gradient-to-r from-purple-600 to-pink-600 text-white rounded-xl font-semibold hover:shadow-lg transition flex items-center gap-2"
          >
            <Plus size={16} /> Buy Services
          </button>
        </div>

        {rebookOffer?.eligible && (
          <div className="mb-6 rounded-xl border border-amber-200 bg-gradient-to-r from-amber-50 to-orange-50 p-4 flex items-start gap-3">
            <div className="w-10 h-10 rounded-full bg-amber-500 text-white flex items-center justify-center flex-shrink-0">
              <Percent size={18} />
            </div>
            <div className="flex-1">
              <p className="font-bold text-amber-900">
                {rebookOffer.discount_percent}% OFF — Rebook before session ends
              </p>
              <p className="text-sm text-amber-800 mt-0.5">
                ~{rebookOffer.minutes_left} min left. Buy again now and save on this purchase.
              </p>
              <button
                type="button"
                onClick={() => setShowBuyModal(true)}
                className="mt-2 text-sm font-semibold text-amber-700 hover:text-amber-900 underline"
              >
                Buy with discount →
              </button>
            </div>
          </div>
        )}

        {error && (
          <div className="bg-red-50 border border-red-200 rounded-xl p-4 mb-6 flex items-start gap-3">
            <AlertCircle size={20} className="text-red-600 mt-0.5 flex-shrink-0" />
            <div>
              <p className="text-red-700 font-medium">{error}</p>
              <button
                onClick={fetchData}
                className="text-sm text-red-600 hover:text-red-800 font-medium mt-1"
              >
                Try Again
              </button>
            </div>
          </div>
        )}

        {unusedCredits.length > 0 && (
          <div className="mb-6">
            <h3 className="font-semibold text-gray-800 mb-3 flex items-center gap-2">
              <Clock size={16} className="text-amber-500" />
              Available Credits ({unusedCredits.length})
            </h3>
            <div className="space-y-3">
              {unusedCredits.map((c) => (
                <div key={c.transaction_id || c.id} className="bg-white rounded-xl border border-green-200 p-4 flex items-center justify-between">
                  <div>
                    <p className="font-medium text-gray-900">
                      {(c.services || []).map(s => s.name || s.service_key?.replace(/_/g, ' ')).join(', ') || 'Service Credit'}
                    </p>
                    <p className="text-sm text-gray-500">₹{c.amount} · Purchased {new Date(c.created_at).toLocaleDateString()}</p>
                  </div>
                  <button
                    onClick={() => navigate('/find-kopartner')}
                    className="px-4 py-2 bg-green-600 text-white rounded-lg text-sm font-medium hover:bg-green-700 flex items-center gap-1"
                  >
                    Book Now <ArrowRight size={14} />
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {usedCredits.length > 0 && (
          <div className="mb-6">
            <h3 className="font-semibold text-gray-800 mb-3 flex items-center gap-2">
              <CheckCircle size={16} className="text-green-500" />
              Used Credits ({usedCredits.length})
            </h3>
            <div className="space-y-3">
              {usedCredits.map((c) => (
                <div key={c.transaction_id || c.id} className="bg-gray-50 rounded-xl border border-gray-200 p-4 flex items-center justify-between opacity-75">
                  <div>
                    <p className="font-medium text-gray-700">
                      {(c.services || []).map(s => s.name || s.service_key?.replace(/_/g, ' ')).join(', ') || 'Service Credit'}
                    </p>
                    <p className="text-sm text-gray-500">₹{c.amount} · Used · Booking: {c.booking_id?.slice(0, 8) || '—'}</p>
                  </div>
                  <span className="px-3 py-1 bg-gray-200 text-gray-600 rounded-full text-xs font-medium">Used</span>
                </div>
              ))}
            </div>
          </div>
        )}

        {credits.length === 0 && !error && (
          <div className="bg-white rounded-2xl border border-gray-100 p-12 text-center">
            <ShoppingBag size={48} className="mx-auto text-gray-300 mb-4" />
            <h3 className="text-lg font-bold text-gray-700 mb-2">No Service Credits</h3>
            <p className="text-gray-500 text-sm mb-6">Purchase services to search and book KoPartners</p>
            <button
              onClick={() => setShowBuyModal(true)}
              className="px-6 py-3 bg-gradient-to-r from-purple-600 to-pink-600 text-white rounded-xl font-semibold hover:shadow-lg transition"
            >
              Buy Services
            </button>
          </div>
        )}

        {/* Become a KoPartner — clients without credits can't reach Dashboard, so offer it here too */}
        {user?.role === 'client' && (
          <div className="mt-6 bg-gradient-to-r from-amber-500 to-orange-500 rounded-2xl shadow-lg p-6 text-white flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div>
              <h3 className="text-xl font-bold mb-1 flex items-center gap-2">
                <Sparkles size={20} /> Become a KoPartner
              </h3>
              <p className="text-amber-100 text-sm">
                Start earning by offering your services. Your client access stays as it is.
              </p>
            </div>
            <button
              onClick={() => navigate('/membership')}
              className="bg-white text-amber-600 px-5 py-2.5 rounded-xl font-semibold hover:shadow-xl transition flex items-center gap-2 text-sm whitespace-nowrap"
            >
              Get Started <ArrowRight size={16} />
            </button>
          </div>
        )}
      </div>

      {/* Buy Services Modal */}
      {showBuyModal && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center z-50 p-4" onClick={(e) => e.target === e.currentTarget && !showPayment && setShowBuyModal(false)}>
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-lg max-h-[90vh] overflow-y-auto">
            <div className="p-6">
              <h2 className="text-lg font-bold text-gray-900 mb-1">Buy Services</h2>
              <p className="text-sm text-gray-500 mb-4">Select services you want to book</p>

              {rebookOffer?.eligible && (
                <div className="mb-4 flex items-center gap-2 rounded-lg bg-amber-50 border border-amber-200 px-3 py-2 text-sm text-amber-900">
                  <Tag size={14} className="flex-shrink-0" />
                  <span>
                    Rebook offer: <strong>{rebookOffer.discount_percent}% OFF</strong>
                    {' '}(~{rebookOffer.minutes_left} min left)
                  </span>
                </div>
              )}

              {!showPayment ? (
                <>
                  {services.length === 0 ? (
                    <div className="text-center py-8">
                      <AlertCircle size={40} className="text-gray-300 mx-auto mb-3" />
                      <p className="text-gray-500">No services available</p>
                      <p className="text-sm text-gray-400 mt-1">Please check back later</p>
                      <button
                        onClick={fetchData}
                        className="mt-4 px-4 py-2 bg-purple-100 text-purple-600 rounded-lg text-sm hover:bg-purple-200"
                      >
                        Refresh
                      </button>
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 gap-2 mb-4">
                      {services.map((svc) => {
                        const isSelected = selected.includes(svc.key);
                        return (
                          <button
                            key={svc.key}
                            type="button"
                            onClick={() => toggleService(svc.key)}
                            className={`text-left p-4 rounded-xl border-2 transition ${
                              isSelected ? 'border-purple-600 bg-purple-50' : 'border-gray-200 hover:border-purple-300'
                            }`}
                          >
                            <div className="flex items-center justify-between">
                              <div>
                                <p className="font-semibold text-gray-900">{svc.name}</p>
                                <p className="text-sm text-purple-600 font-bold">{getServiceDisplayPrice(svc)}</p>
                              </div>
                              {isSelected && (
                                <div className="w-6 h-6 bg-purple-600 rounded-full flex items-center justify-center">
                                  <Check size={14} className="text-white" />
                                </div>
                              )}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  )}

                  {selected.length > 0 && (
                    <div className="bg-gray-50 rounded-lg p-3 mb-4 space-y-1">
                      <div className="flex justify-between text-sm">
                        <span>{selected.length} service{selected.length > 1 ? 's' : ''}</span>
                        {discountPercent > 0 ? (
                          <span className="font-bold text-purple-600">
                            <span className="line-through text-gray-400 font-normal mr-2">₹{totalWithGst}</span>
                            ₹{payableWithGst} (incl. GST)
                          </span>
                        ) : (
                          <span className="font-bold text-purple-600">₹{totalWithGst} (incl. GST)</span>
                        )}
                      </div>
                      {discountPercent > 0 && (
                        <p className="text-xs text-amber-700">
                          {discountPercent}% rebook discount applied (−₹{Math.round(discountBase * 1.18)})
                        </p>
                      )}
                    </div>
                  )}

                  <div className="flex gap-3">
                    <button
                      onClick={() => setShowBuyModal(false)}
                      className="flex-1 py-2.5 border border-gray-300 rounded-xl text-sm font-medium hover:bg-gray-50"
                    >
                      Cancel
                    </button>
                    <button
                      onClick={() => setShowPayment(true)}
                      disabled={selected.length === 0 || services.length === 0}
                      className="flex-1 py-2.5 bg-gradient-to-r from-purple-600 to-pink-600 text-white rounded-xl text-sm font-semibold hover:shadow-lg disabled:opacity-50"
                    >
                      Pay ₹{discountPercent > 0 ? payableWithGst : (totalWithGst || 0)}
                    </button>
                  </div>
                </>
              ) : (
                <div>
                  <div className="bg-purple-50 rounded-lg p-3 mb-4 text-sm">
                    <p className="font-medium text-purple-800">
                      {selected.length} service{selected.length > 1 ? 's' : ''} · ₹{discountPercent > 0 ? payableWithGst : totalWithGst}
                      {discountPercent > 0 && (
                        <span className="ml-2 text-amber-700">({discountPercent}% OFF)</span>
                      )}
                    </p>
                  </div>
                  <CashfreePayment
                    type="service"
                    serviceData={{ services: selected.map(key => ({ service_key: key })) }}
                    amount={total}
                    displayAmount={discountPercent > 0 ? payableWithGst : totalWithGst}
                    rebookBookingId={rebookOffer?.eligible ? rebookOffer.booking_id : null}
                    onSuccess={handlePaymentSuccess}
                    onError={() => setShowPayment(false)}
                  />
                  <button
                    onClick={() => setShowPayment(false)}
                    className="w-full mt-3 py-2 text-sm text-gray-500 hover:text-gray-700"
                  >
                    ← Back
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      <Footer />
    </div>
  );
};

export default ServicesPage;
