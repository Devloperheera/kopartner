/**
 * ActivationPayment — simplified wrapper that redirects to the Membership page.
 * Kept for backward compatibility with pages that still reference it.
 */
import React from 'react';
import { useNavigate } from 'react-router-dom';
import { CreditCard, ArrowRight } from 'lucide-react';

const ActivationPayment = ({ onSuccess }) => {
  const navigate = useNavigate();

  return (
    <div className="bg-white rounded-2xl shadow-lg p-8 text-center">
      <CreditCard className="w-12 h-12 text-purple-600 mx-auto mb-4" />
      <h2 className="text-xl font-bold mb-2">Activate Your KoPartner Profile</h2>
      <p className="text-gray-600 mb-6">
        Purchase a membership plan to activate your profile and start receiving bookings.
      </p>
      <button
        onClick={() => navigate('/membership')}
        className="w-full py-3 bg-gradient-to-r from-purple-600 to-pink-600 text-white rounded-xl font-bold hover:shadow-lg transition flex items-center justify-center gap-2"
      >
        View Membership Plans <ArrowRight size={18} />
      </button>
    </div>
  );
};

export default ActivationPayment;
