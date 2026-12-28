import React, { useState, useEffect } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import {
  LayoutDashboard, Users, Calendar, DollarSign, LogOut,
  Shield, FileText, Menu, X, Bell, Crown, Award, Coins, Star, Image, Smartphone, Database, ScrollText,
  KeyRound, Lock, UserCog
} from 'lucide-react';

// Import Components
import Dashboard from './Dashboard/Dashboard';
import UsersPage from './Users/UsersPage';
import BookingsPage from './Bookings/BookingsPage';
import TransactionsPage from './Transactions/TransactionsPage';
import ReportsPage from './Reports/ReportsPage';
import UserDetail from './UserDetail/UserDetail';
import Plan from './Plan/Plan';
import ServicePurchases from './admin/ServicePurchases';
import AdminReviews from './admin/AdminReviews';
import MembershipPlans from './admin/MembershipPlans';
// ✅ ADD THIS - Banner Component
import BannerManagement from './admin/BannerManagement';
import PushCampaignsPage from './admin/push/pages/PushCampaignsPage';
import PushGroupsPage from './admin/push/pages/PushGroupsPage';
import PushAudiencePage from './admin/push/pages/PushAudiencePage';
import DatabaseBackup from './admin/DatabaseBackup';
import SiteContentManagement from './admin/SiteContentManagement';
import AdminUsersPage from './admin/access/AdminUsersPage';
import RolesPage from './admin/access/RolesPage';
import ChangePassword from './admin/access/ChangePassword';
import { AdminAccessProvider, useAdminAccess } from './admin/access/AdminAccess';
import { AmountToggle } from './admin/access/Amount';

const ADMIN_TOKEN_KEY = 'admin_token';

const AdminPanelContent = () => {
  const { me, can, reload } = useAdminAccess();
  const navigate = useNavigate();
  const location = useLocation();
  const [activeTab, setActiveTab] = useState('dashboard');
  const [selectedUserId, setSelectedUserId] = useState(null);
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [changingPassword, setChangingPassword] = useState(false);

  useEffect(() => {
    const path = location.pathname;
    
    const userDetailMatch = path.match(/\/admin\/users\/([^/]+)/);
    if (userDetailMatch) {
      setActiveTab('user-detail');
      setSelectedUserId(userDetailMatch[1]);
      return;
    }

    if (path.includes('/admin/push-notifications') || path.includes('/admin/PushNotifications')) {
      navigate('/admin/push/campaigns', { replace: true });
      return;
    }

    const routeMap = {
      '/admin/users': 'users',
      '/admin/bookings': 'bookings',
      '/admin/transactions': 'transactions',
      '/admin/reports': 'reports',
      '/admin/plan': 'Plan',
      '/admin/Plan': 'Plan',
      '/admin/service-purchases': 'service-purchases',
      '/admin/ServicePurchases': 'service-purchases',
      '/admin/reviews': 'reviews',
      '/admin/AdminReviews': 'reviews',
      '/admin/membership-plans': 'membership-plans',
      '/admin/MembershipPlans': 'membership-plans',
      // ✅ ADD THIS
      '/admin/banners': 'banners',
      '/admin/BannerManagement': 'banners',
      '/admin/push-notifications': 'push-campaigns',
      '/admin/PushNotifications': 'push-campaigns',
      '/admin/push/campaigns': 'push-campaigns',
      '/admin/push/groups': 'push-groups',
      '/admin/push/audience': 'push-audience',
      '/admin/database-backup': 'database-backup',
      '/admin/site-content': 'site-content',
      '/admin/admin-users': 'admin-users',
      '/admin/roles': 'roles',
    };

    for (const [route, tab] of Object.entries(routeMap)) {
      if (path.includes(route)) {
        setActiveTab(tab);
        setSelectedUserId(null);
        return;
      }
    }

    if (path === '/admin' || path === '/admin/') {
      setActiveTab('dashboard');
      setSelectedUserId(null);
    }
  }, [location, navigate]);

  const handleLogout = () => {
    localStorage.removeItem(ADMIN_TOKEN_KEY);
    navigate('/');
  };

  const handleTabClick = (tab) => {
    setActiveTab(tab.key);
    setSelectedUserId(null);
    navigate(tab.path);
  };

  const handleBackToUsers = () => {
    setActiveTab('users');
    setSelectedUserId(null);
    navigate('/admin/users');
  };

  const handleBackToBookings = () => {
    setActiveTab('bookings');
    setSelectedUserId(null);
    navigate('/admin/bookings');
  };

  const tabs = [
    { 
      key: 'dashboard', 
      perm: ['dashboard.users', 'dashboard.bookings', 'dashboard.revenue', 'dashboard.memberships', 'dashboard.logins'],
      label: 'Dashboard', 
      icon: LayoutDashboard, 
      path: '/admin', 
      gradient: 'from-purple-600 to-purple-700', 
      emoji: '📊' 
    },
    { 
      key: 'users', 
      perm: 'users.view',
      label: 'Users', 
      icon: Users, 
      path: '/admin/users', 
      gradient: 'from-blue-600 to-blue-700', 
      emoji: '👥' 
    },
    { 
      key: 'bookings', 
      perm: 'bookings.view',
      label: 'Bookings', 
      icon: Calendar, 
      path: '/admin/bookings', 
      gradient: 'from-orange-600 to-amber-700', 
      emoji: '📅' 
    },
    { 
      key: 'transactions', 
      perm: 'transactions.view',
      label: 'Transactions', 
      icon: DollarSign, 
      path: '/admin/transactions', 
      gradient: 'from-emerald-600 to-teal-700', 
      emoji: '💰' 
    },
    { 
      key: 'service-purchases', 
      perm: 'service_purchases.view',
      label: 'Service Purchases', 
      icon: Coins,
      path: '/admin/service-purchases', 
      gradient: 'from-cyan-600 to-blue-700', 
      emoji: '🛒' 
    },
    { 
      key: 'membership-plans', 
      perm: 'membership_plans.view',
      label: 'Membership Plans', 
      icon: Crown,
      path: '/admin/membership-plans', 
      gradient: 'from-yellow-500 to-orange-600', 
      emoji: '👑' 
    },
    // ✅ ADD THIS - Banners Tab
    { 
      key: 'banners', 
      perm: 'banners.view',
      label: 'Banners', 
      icon: Image,
      path: '/admin/banners', 
      gradient: 'from-[#f97917] to-[#d9277a]', 
      emoji: '🖼️' 
    },
    {
      key: 'push-campaigns',
      perm: 'push.view',
      label: 'Push Campaigns',
      icon: Bell,
      path: '/admin/push/campaigns',
      gradient: 'from-orange-600 to-amber-700',
      emoji: '📣',
    },
    {
      key: 'push-groups',
      perm: 'push.view',
      label: 'Push Groups',
      icon: Users,
      path: '/admin/push/groups',
      gradient: 'from-orange-500 to-amber-600',
      emoji: '👥',
    },
    {
      key: 'push-audience',
      perm: 'push.view',
      label: 'FCM Audience',
      icon: Smartphone,
      path: '/admin/push/audience',
      gradient: 'from-amber-600 to-orange-700',
      emoji: '📱',
    },
    { 
      key: 'reviews',
      perm: 'reviews.view',
      label: 'Reviews', 
      icon: Star,
      path: '/admin/reviews', 
      gradient: 'from-yellow-500 to-orange-600', 
      emoji: '⭐' 
    },
    { 
      key: 'reports', 
      perm: 'reports.view',
      label: 'Reports', 
      icon: FileText, 
      path: '/admin/reports', 
      gradient: 'from-rose-600 to-pink-700', 
      emoji: '📋' 
    },
    {
      key: 'site-content',
      perm: 'site_content.view',
      label: 'Site Content',
      icon: ScrollText,
      path: '/admin/site-content',
      gradient: 'from-teal-600 to-cyan-700',
      emoji: '📝',
    },
    {
      key: 'database-backup',
      perm: 'db_backup.view',
      label: 'DB Backup',
      icon: Database,
      path: '/admin/database-backup',
      gradient: 'from-slate-600 to-slate-800',
      emoji: '💾',
    },
    { 
      key: 'Plan',
      perm: 'service_plans.view',
      label: 'Service Plans', 
      icon: Award,
      path: '/admin/plan', 
      gradient: 'from-indigo-600 to-purple-700',
      emoji: '⭐'
    },
    {
      key: 'admin-users',
      perm: 'admin_users.view',
      label: 'Admin Users',
      icon: UserCog,
      path: '/admin/admin-users',
      gradient: 'from-indigo-600 to-purple-700',
      emoji: '🧑‍💼',
    },
    {
      key: 'roles',
      perm: 'roles.view',
      label: 'Roles & Permissions',
      icon: KeyRound,
      path: '/admin/roles',
      gradient: 'from-violet-600 to-purple-700',
      emoji: '🔑',
    },
  ].filter((tab) => can(...[].concat(tab.perm)));

  // Open the first page this role has when it has no dashboard
  const isAdminHome = /^\/admin\/?$/.test(location.pathname);
  const firstPath = tabs[0]?.path;
  useEffect(() => {
    if (isAdminHome && firstPath && firstPath !== '/admin') navigate(firstPath, { replace: true });
  }, [isAdminHome, firstPath, navigate]);

  const isAllowed = activeTab === 'user-detail' ? can('users.view') : tabs.some((t) => t.key === activeTab);

  // ============================================
  // ✅ RENDER CONTENT
  // ============================================
  const renderContent = () => {
    if (!isAllowed) {
      return (
        <div className="flex flex-col items-center justify-center gap-3 py-24 text-center">
          <Lock className="h-12 w-12 text-gray-300" />
          <p className="font-semibold text-gray-700">Aapke paas is page ki permission nahi hai</p>
          <p className="text-sm text-gray-500">Zaroorat ho toh apne Super Admin se access maangein.</p>
        </div>
      );
    }

    if (activeTab === 'user-detail' && selectedUserId) {
      return (
        <UserDetail 
          userId={selectedUserId} 
          onBack={handleBackToUsers}
        />
      );
    }

    switch (activeTab) {
      case 'users':
        return (
          <UsersPage 
            setActiveTab={setActiveTab} 
            setSelectedUserId={setSelectedUserId}
            navigate={navigate}
          />
        );
      
      case 'bookings':
        return (
          <BookingsPage 
            setActiveTab={setActiveTab} 
            setSelectedUserId={setSelectedUserId}
          />
        );
      
      case 'transactions':
        return <TransactionsPage />;
      
      case 'service-purchases':
        return <ServicePurchases />;
      
      case 'membership-plans':
        return <MembershipPlans />;
      
      // ✅ ADD THIS
      case 'banners':
        return <BannerManagement />;

      case 'push-campaigns':
        return <PushCampaignsPage />;

      case 'push-groups':
        return <PushGroupsPage />;

      case 'push-audience':
        return <PushAudiencePage />;

      // legacy URL still loads campaigns
      case 'push-notifications':
        return <PushCampaignsPage />;
      
      case 'reviews':
        return <AdminReviews />;
      
      case 'reports':
        return <ReportsPage />;

      case 'database-backup':
        return <DatabaseBackup />;

      case 'site-content':
        return <SiteContentManagement />;
      
      case 'Plan':
        return <Plan />;

      case 'admin-users':
        return <AdminUsersPage />;

      case 'roles':
        return <RolesPage />;
      
      default:
        return <Dashboard />;
    }
  };

  const currentTabLabel = () => {
    if (activeTab === 'user-detail') {
      return 'User Details';
    }
    return tabs.find(t => t.key === activeTab)?.label || 'Admin Panel';
  };

  if (me.must_change_password) {
    return <ChangePassword forced onDone={reload} onLogout={handleLogout} />;
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-gray-50 via-white to-purple-50/30 flex overflow-x-hidden">
      {/* Sidebar */}
      <div className={`${sidebarOpen ? 'w-64' : 'w-20'} bg-gradient-to-b from-gray-900 via-gray-800 to-gray-900 text-white flex flex-col transition-all duration-300 fixed h-full z-30 shadow-2xl border-r border-gray-700`}>
        <div className="p-4 border-b border-gray-700 flex items-center gap-3">
          <div className="flex items-center justify-center w-10 h-10 rounded-xl bg-gradient-to-r from-purple-500 via-pink-500 to-purple-600 shadow-lg shadow-purple-500/30">
            <Shield className="h-5 w-5 text-white" />
          </div>
          {sidebarOpen && (
            <span className="font-bold text-lg bg-gradient-to-r from-purple-400 via-pink-400 to-purple-400 bg-clip-text text-transparent">
              KoPartner Admin
            </span>
          )}
          <button 
            onClick={() => setSidebarOpen(!sidebarOpen)} 
            className="ml-auto text-gray-400 hover:text-white transition-transform duration-300 hover:rotate-90"
          >
            {sidebarOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>

        <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
          {tabs.map((tab) => (
            <button
              key={tab.key}
              onClick={() => handleTabClick(tab)}
              className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-all duration-300 border border-transparent ${
                activeTab === tab.key 
                  ? `bg-gradient-to-r ${tab.gradient} text-white shadow-lg border-white/20` 
                  : 'text-gray-300 hover:bg-gray-800/50 hover:text-white hover:border-gray-700'
              }`}
            >
              <tab.icon className={`h-5 w-5 ${activeTab === tab.key ? 'text-white' : 'text-gray-400'}`} />
              {sidebarOpen && (
                <>
                  <span>{tab.label}</span>
                  <span className="ml-auto text-xs opacity-50">{tab.emoji}</span>
                </>
              )}
            </button>
          ))}
        </nav>

        <div className="p-3 border-t border-gray-700">
          <button 
            onClick={handleLogout} 
            className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm text-gray-300 hover:bg-rose-500/20 hover:text-rose-400 transition-all duration-300 border border-transparent hover:border-rose-500/30"
          >
            <LogOut className="h-5 w-5" />
            {sidebarOpen && 'Logout'}
          </button>
        </div>
      </div>

      {/* Main Content — min-w-0 so wide tables don't scroll the whole page */}
      <div className={`${sidebarOpen ? 'ml-64' : 'ml-20'} flex-1 min-w-0 max-w-full overflow-x-hidden transition-all duration-300`}>
        <header className="bg-white/80 backdrop-blur-md border-b border-gray-200 sticky top-0 z-20 shadow-sm">
          <div className="flex items-center justify-between px-6 py-3">
            <div>
              <h2 className="text-lg font-semibold bg-gradient-to-r from-purple-600 to-pink-600 bg-clip-text text-transparent">
                {currentTabLabel()}
              </h2>
              {activeTab === 'user-detail' && selectedUserId && (
                <p className="text-xs text-gray-500 mt-0.5">
                  User ID: {selectedUserId}
                </p>
              )}
            </div>
            <div className="flex items-center gap-4">
              <AmountToggle
                label="Amount"
                size="h-5 w-5"
                className="px-3 py-2 rounded-xl border border-gray-200 text-sm text-gray-600 hover:bg-gray-100"
              />
              <button className="p-2 rounded-xl hover:bg-gray-100 transition relative border border-transparent hover:border-gray-200">
                <Bell className="h-5 w-5 text-gray-500" />
                <span className="absolute top-1 right-1 w-2.5 h-2.5 bg-rose-500 rounded-full animate-pulse ring-2 ring-white"></span>
              </button>
              <button
                type="button"
                onClick={() => setChangingPassword(true)}
                title="Change password"
                className="flex items-center gap-2 px-3 py-1.5 bg-gradient-to-r from-purple-50 to-pink-50 rounded-xl border border-purple-200 shadow-inner text-left"
              >
                <div className="w-7 h-7 rounded-full bg-gradient-to-r from-purple-500 to-pink-500 flex items-center justify-center text-white text-xs font-bold">
                  {(me.name || 'A')[0].toUpperCase()}
                </div>
                <span className="leading-tight">
                  <span className="block text-sm font-medium text-gray-700">{me.name}</span>
                  <span className="block text-[11px] text-gray-500">{me.role_name || 'Koi role nahi'}</span>
                </span>
                {me.is_super_admin && <Crown className="h-3 w-3 text-yellow-500" />}
              </button>
            </div>
          </div>
        </header>

        <div className="p-6 min-w-0 max-w-full overflow-x-hidden">
          {renderContent()}
        </div>
      </div>

      {changingPassword && (
        <ChangePassword
          onClose={() => setChangingPassword(false)}
          onDone={() => { setChangingPassword(false); alert('✅ Password badal gaya'); }}
        />
      )}
    </div>
  );
};

const AdminPanel = () => (
  <AdminAccessProvider>
    <AdminPanelContent />
  </AdminAccessProvider>
);

export default AdminPanel;