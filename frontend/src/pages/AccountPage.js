import React, { useEffect } from 'react';
import { useNavigate, useLocation, Outlet, NavLink } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { User, Lock, CreditCard, ChevronRight } from 'lucide-react';
import Header from '../components/Header';
import Footer from '../components/Footer';

const NAV_ITEMS = [
  { to: '/account/profile',    label: 'Profile',          icon: User       },
  { to: '/account/password',   label: 'Change Password',  icon: Lock       },
  { to: '/account/membership', label: 'Membership',       icon: CreditCard },
];

const AccountPage = () => {
  const { user, loading } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  useEffect(() => {
    if (!loading && !user) navigate('/', { replace: true });
  }, [user, loading, navigate]);

  // Redirect /account → /account/profile
  useEffect(() => {
    if (location.pathname === '/account') navigate('/account/profile', { replace: true });
  }, [location.pathname, navigate]);

  if (loading || !user) return null;

  return (
    <div className="min-h-screen flex flex-col bg-gradient-to-br from-purple-50 via-white to-pink-50">
      <Header />

      <div className="flex-1 max-w-6xl mx-auto w-full px-4 pt-28 pb-12">
        <h1 className="text-2xl font-bold text-gray-900 mb-6">Account Settings</h1>

        <div className="flex flex-col md:flex-row gap-6">
          {/* Sidebar */}
          <aside className="w-full md:w-60 shrink-0">
            <nav className="bg-white rounded-2xl shadow-sm border border-purple-100 overflow-hidden">
              {NAV_ITEMS.map(({ to, label, icon: Icon }) => (
                <NavLink
                  key={to}
                  to={to}
                  className={({ isActive }) =>
                    `flex items-center justify-between px-4 py-3.5 text-sm font-medium transition-colors border-b border-gray-50 last:border-0 ${
                      isActive
                        ? 'bg-purple-50 text-purple-700'
                        : 'text-gray-700 hover:bg-gray-50 hover:text-purple-600'
                    }`
                  }
                >
                  <span className="flex items-center gap-3">
                    <Icon size={17} />
                    {label}
                  </span>
                  <ChevronRight size={15} className="text-gray-400" />
                </NavLink>
              ))}
            </nav>

            {/* User info card */}
            <div className="mt-4 bg-white rounded-2xl shadow-sm border border-purple-100 p-4">
              <div className="flex items-center gap-3">
                {user.profile?.profile_photo ? (
                  <img
                    src={user.profile.profile_photo}
                    alt="avatar"
                    className="w-10 h-10 rounded-full object-cover"
                  />
                ) : (
                  <div className="w-10 h-10 rounded-full bg-purple-100 flex items-center justify-center">
                    <User size={18} className="text-purple-600" />
                  </div>
                )}
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-gray-900 truncate">
                    {user.profile?.name || 'Your Name'}
                  </p>
                  <p className="text-xs text-gray-500 truncate">{user.phone}</p>
                </div>
              </div>
            </div>
          </aside>

          {/* Content area */}
          <main className="flex-1 min-w-0">
            <Outlet />
          </main>
        </div>
      </div>

      <Footer />
    </div>
  );
};

export default AccountPage;