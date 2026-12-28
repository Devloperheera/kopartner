/**
 * KoPartnerSetup — redirects to the appropriate page based on user state.
 * Profile setup is now in Account > Profile.
 * Payment is on /membership.
 */
import React, { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

const KoPartnerSetup = () => {
  const { user, loading } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    if (loading) return;

    if (!user) {
      navigate('/');
      return;
    }

    // Only kopartner role users should be here
    if (user.role !== 'kopartner') {
      navigate('/dashboard');
      return;
    }

    const profile = user.profile || {};
    const kpProfile = user.kopartner_profile || {};

    // If profile not completed, go to account profile page
    if (!profile.profile_completed) {
      navigate('/account/profile');
      return;
    }

    // If membership not paid, go to membership page
    if (!kpProfile.membership_paid) {
      navigate('/membership');
      return;
    }

    // Otherwise go to dashboard
    navigate('/dashboard');
  }, [user, loading, navigate]);

  return (
    <div className="min-h-screen flex items-center justify-center">
      <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-purple-600"></div>
    </div>
  );
};

export default KoPartnerSetup;
