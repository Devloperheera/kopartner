import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth, authAxios } from '../context/AuthContext';
import { Crown, Clock, Infinity, CheckCircle, Loader2 } from 'lucide-react';
import Header from '../components/Header';
import Footer from '../components/Footer';
import CashfreePayment from '../components/CashfreePayment';

const API = '/api/v1';

const PLAN_ICONS = { '6month': Clock, '1year': Crown, 'lifetime': Infinity };

const MembershipPage = () => {
  const { user, refreshUser } = useAuth();
  const navigate = useNavigate();

  const [plans, setPlans] = useState([]);
  const [selectedPlan, setSelectedPlan] = useState('1year');
  const [membershipStatus, setMembershipStatus] = useState(null);
  const [loading, setLoading] = useState(true);
  const [recoveredNotice, setRecoveredNotice] = useState(false);

  useEffect(() => {
    if (!user) { navigate('/'); return; }
    fetchData();
  }, [user]);

  const fetchData = async () => {
    setLoading(true);
    try {
      const [plansRes, statusRes] = await Promise.all([
        authAxios.get(`${API}/payments/plans`),
        authAxios.get(`${API}/payments/membership-status`),
      ]);
      setPlans(plansRes.data.data.plans);
      const status = statusRes.data.data;
      setMembershipStatus(status);
      // Backend found an earlier PAID order that was never recorded and activated it
      if (status?.recovered) {
        setRecoveredNotice(true);
        if (refreshUser) await refreshUser();
      }
    } catch (_) {}
    setLoading(false);
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Loader2 size={32} className="animate-spin text-purple-600" />
      </div>
    );
  }

  const activePlan = plans.find((p) => p.key === selectedPlan);
  const hasActive = membershipStatus?.has_membership && membershipStatus?.is_active;
  const canBuyMembership = user?.role === 'kopartner' || user?.role === 'client';

  return (
    <div className="min-h-screen flex flex-col bg-gradient-to-br from-purple-50 via-white to-pink-50">
      <Header />

      <div className="flex-1 max-w-4xl mx-auto w-full px-4 pt-28 pb-12">
        <h1 className="text-2xl font-bold text-gray-900 mb-2">KoPartner Membership</h1>
        <p className={`mb-4 ${hasActive ? 'text-green-700 font-semibold' : 'text-gray-600'}`}>
          {hasActive
            ? 'Your profile is active'
            : 'Activate your profile to start receiving bookings'}
        </p>

        {user?.role === 'client' && !hasActive && (
          <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 mb-6 text-sm text-amber-900">
            Payment successful hone par aapka role <strong>KoPartner</strong> ban jayega.
          </div>
        )}

        {recoveredNotice && (
          <div className="bg-blue-50 border border-blue-200 rounded-2xl p-4 mb-6 text-sm text-blue-900">
            Aapka pichhla payment mil gaya aur membership renew ho gayi hai. Dobara payment karne ki zarurat nahi hai.
          </div>
        )}

        {/* Active membership banner */}
        {hasActive && (
          <div className="bg-green-50 border border-green-200 rounded-2xl p-6 mb-8">
            <div className="flex items-center gap-3 mb-2">
              <CheckCircle size={24} className="text-green-600" />
              <div>
                <h2 className="text-lg font-bold text-green-800">Membership Active</h2>
                <p className="text-sm font-medium text-green-700">Your profile is active</p>
              </div>
            </div>
            <p className="text-green-700 text-sm">
              Plan: <strong>{membershipStatus.plan_name}</strong>
              {membershipStatus.expires_at && (
                <> · Expires: {new Date(membershipStatus.expires_at).toLocaleDateString()}</>
              )}
              {membershipStatus.days_remaining !== null && membershipStatus.days_remaining !== undefined && (
                <> · {membershipStatus.days_remaining} days remaining</>
              )}
              {!membershipStatus.expires_at && <> · Lifetime (never expires)</>}
            </p>
          </div>
        )}

        {/* Plan selection */}
        {!hasActive && canBuyMembership && (
          <>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-8">
              {plans.map((plan) => {
                const Icon = PLAN_ICONS[plan.key] || Crown;
                const isSelected = selectedPlan === plan.key;
                const discount = plan.original_amount
                  ? Math.round((1 - plan.base_amount / plan.original_amount) * 100)
                  : 0;

                return (
                  <div
                    key={plan.key}
                    onClick={() => setSelectedPlan(plan.key)}
                    className={`relative cursor-pointer rounded-2xl p-6 border-2 transition-all hover:scale-[1.02] ${
                      isSelected
                        ? 'border-purple-600 bg-purple-50 shadow-lg'
                        : 'border-gray-200 bg-white hover:border-purple-300'
                    }`}
                  >
                    {plan.key === '1year' && (
                      <div className="absolute -top-3 left-1/2 -translate-x-1/2">
                        <span className="bg-gradient-to-r from-purple-600 to-pink-500 text-white px-3 py-1 rounded-full text-xs font-bold">
                          MOST POPULAR
                        </span>
                      </div>
                    )}
                    {discount > 0 && (
                      <div className="absolute -top-2 -right-2">
                        <span className="bg-red-500 text-white px-2 py-1 rounded-full text-xs font-bold">
                          {discount}% OFF
                        </span>
                      </div>
                    )}

                    <div className="text-center pt-2">
                      <Icon className={`w-10 h-10 mx-auto mb-3 ${isSelected ? 'text-purple-600' : 'text-gray-400'}`} />
                      <h3 className="font-bold text-lg mb-1">{plan.name}</h3>
                      {plan.original_amount && (
                        <p className="text-sm text-gray-400 line-through">₹{plan.original_amount}</p>
                      )}
                      <p className="text-3xl font-bold text-gray-900">₹{plan.base_amount}</p>
                      <p className="text-xs text-gray-500 mt-1">
                        {plan.duration_days ? `${plan.duration_days} days` : 'Lifetime'}
                      </p>
                      {isSelected && <CheckCircle size={20} className="text-purple-600 mx-auto mt-2" />}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Payment button */}
            <div className="max-w-sm mx-auto">
              <CashfreePayment
                type="membership"
                planKey={selectedPlan}
                amount={activePlan?.base_amount}
                onSuccess={async () => {
                  await refreshUser();
                  navigate('/payment-status?order_id=check');
                }}
                onError={() => {}}
              />
            </div>
          </>
        )}
      </div>

      <Footer />
    </div>
  );
};

export default MembershipPage;
