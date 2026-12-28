import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth, authAxios } from '../../context/AuthContext';
import { CreditCard, CheckCircle, Clock, AlertCircle, Crown } from 'lucide-react';

const API = '/api/v1';

const MembershipTab = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [membership, setMembership] = useState(null);
  const [loading, setLoading] = useState(true);

  const isKoPartner = user?.role === 'kopartner';
  const membershipPaid = user?.kopartner_profile?.membership_paid;

  useEffect(() => {
    if (isKoPartner) fetchMembership();
    else setLoading(false);
  }, [user]);

  const fetchMembership = async () => {
    try {
      const res = await authAxios.get(`${API}/payments/membership-status`);
      setMembership(res.data.data);
    } catch (_) {}
    setLoading(false);
  };

  if (!isKoPartner) {
    return (
      <div className="bg-white rounded-2xl shadow-sm border border-purple-100 p-6">
        <h2 className="text-lg font-bold text-gray-900 mb-4">Membership</h2>
        <div className="text-center py-8">
          <Crown size={48} className="mx-auto text-gray-300 mb-3" />
          <p className="text-gray-500 mb-2">Membership is for KoPartners only</p>
          <p className="text-sm text-gray-400">Upgrade to KoPartner from your dashboard to access membership plans.</p>
        </div>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="bg-white rounded-2xl shadow-sm border border-purple-100 p-6">
        <div className="flex justify-center py-8">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-purple-600"></div>
        </div>
      </div>
    );
  }

  const daysRemaining = membership?.expires_at
    ? Math.max(0, Math.ceil((new Date(membership.expires_at) - new Date()) / (1000 * 60 * 60 * 24)))
    : null;

  return (
    <div className="bg-white rounded-2xl shadow-sm border border-purple-100 p-6">
      <h2 className="text-lg font-bold text-gray-900 mb-4">Membership</h2>

      {membershipPaid ? (
        <div>
          {/* Active Membership */}
          <div className="bg-green-50 border border-green-200 rounded-xl p-5 mb-4">
            <div className="flex items-center gap-3 mb-3">
              <div className="w-10 h-10 bg-green-100 rounded-full flex items-center justify-center">
                <CheckCircle size={20} className="text-green-600" />
              </div>
              <div>
                <p className="font-bold text-green-800">Membership Active</p>
                <p className="text-sm text-green-600 capitalize">
                  Plan: {membership?.plan_key?.replace('_', ' ') || 'Active'}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 text-sm">
              {membership?.starts_at && (
                <div>
                  <p className="text-gray-500">Started</p>
                  <p className="font-medium">{new Date(membership.starts_at).toLocaleDateString()}</p>
                </div>
              )}
              {membership?.expires_at ? (
                <div>
                  <p className="text-gray-500">Expires</p>
                  <p className="font-medium">{new Date(membership.expires_at).toLocaleDateString()}</p>
                </div>
              ) : (
                <div>
                  <p className="text-gray-500">Expires</p>
                  <p className="font-medium text-purple-600">Never (Lifetime)</p>
                </div>
              )}
            </div>

            {daysRemaining !== null && daysRemaining <= 30 && (
              <div className="mt-3 flex items-center gap-2 text-amber-700 bg-amber-50 px-3 py-2 rounded-lg">
                <Clock size={14} />
                <span className="text-sm font-medium">
                  {daysRemaining === 0 ? 'Expires today!' : `${daysRemaining} days remaining`}
                </span>
              </div>
            )}
          </div>

          {/* Renew/Extend */}
          {daysRemaining !== null && daysRemaining <= 30 && (
            <button
              onClick={() => navigate('/membership')}
              className="w-full py-3 bg-gradient-to-r from-purple-600 to-pink-600 text-white rounded-xl font-semibold hover:shadow-lg transition"
            >
              Renew Membership
            </button>
          )}
        </div>
      ) : (
        /* No Membership */
        <div className="text-center py-6">
          <div className="w-16 h-16 bg-gray-100 rounded-full flex items-center justify-center mx-auto mb-4">
            <AlertCircle size={32} className="text-gray-400" />
          </div>
          <h3 className="text-lg font-bold text-gray-700 mb-2">No Active Membership</h3>
          <p className="text-sm text-gray-500 mb-6">
            Get a membership to go live and start receiving bookings from clients.
          </p>
          <button
            onClick={() => navigate('/membership')}
            className="px-6 py-3 bg-gradient-to-r from-purple-600 to-pink-600 text-white rounded-xl font-semibold hover:shadow-lg transition"
          >
            <CreditCard size={16} className="inline mr-2" />
            Get Membership
          </button>
        </div>
      )}
    </div>
  );
};

export default MembershipTab;
