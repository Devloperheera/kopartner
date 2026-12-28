import React, { useState, useEffect } from 'react';
import {
  Users as UsersIcon, UserCheck, Calendar, DollarSign, Award,
  Activity, PieChart, Star, Loader2, AlertCircle,
  Clock, CheckCircle, XCircle, Zap, Gem, TrendingUp, TrendingDown,
  Monitor, Smartphone, BarChart3, Crown, UserX, Timer
} from 'lucide-react';
import { adminAxios, API } from '../utils/adminAxios';
import StatCard from '../components/StatCard';
import { useAdminAccess } from '../admin/access/AdminAccess';
import { Amount, AmountToggle } from '../admin/access/Amount';

const LOGIN_PERIODS = [
  { key: 'today', label: 'Aaj' },
  { key: 'week', label: 'Is Hafte' },
  { key: 'total', label: 'Total' },
];

const formatChartDate = (dateStr) => {
  if (!dateStr) return '';
  const d = new Date(dateStr);
  return d.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' });
};

const LoginAnalyticsChart = ({ loginStats, loginTotals, loading, totalsLoading }) => {
  const [period, setPeriod] = useState('today');
  const current = period === 'total'
    ? (loginTotals || { web: 0, app: 0, total: 0 })
    : (loginStats?.[period] || { web: 0, app: 0, total: 0 });
  const chartData = loginStats?.daily_chart || [];
  const maxBar = Math.max(...chartData.map((d) => Math.max(d.web, d.app)), 1);
  const showStatsLoader = loading || (period === 'total' && totalsLoading);

  if (loading) {
    return (
      <div className="bg-white/80 backdrop-blur-sm rounded-2xl shadow-xl border border-gray-200 p-6 mb-8">
        <div className="flex items-center gap-3 mb-6">
          <Loader2 className="h-5 w-5 animate-spin text-purple-600" />
          <p className="text-sm text-gray-500">Login graph load ho raha hai...</p>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-8">
          {[1, 2, 3].map((i) => (
            <div key={i} className="rounded-xl border border-gray-200 bg-gray-50 p-4 h-28 animate-pulse" />
          ))}
        </div>
        <div className="h-52 rounded-xl bg-gray-50 animate-pulse" />
      </div>
    );
  }

  return (
    <div className="bg-white/80 backdrop-blur-sm rounded-2xl shadow-xl border border-gray-200 p-6 mb-8">
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 mb-6">
        <div>
          <h3 className="font-bold text-gray-900 text-lg flex items-center gap-2">
            <BarChart3 className="h-5 w-5 text-purple-600" />
            Web vs App Logins
          </h3>
          <p className="text-sm text-gray-500">FCM token = App login, baki sab Web login</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {LOGIN_PERIODS.map((item) => (
            <button
              key={item.key}
              type="button"
              onClick={() => setPeriod(item.key)}
              className={`px-4 py-2 rounded-xl text-sm font-medium transition ${
                period === item.key
                  ? 'bg-gradient-to-r from-purple-600 to-pink-600 text-white shadow-md'
                  : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-8">
        <div className="rounded-xl border border-blue-200 bg-blue-50 p-4">
          <div className="flex items-center gap-2 text-blue-700 mb-2">
            <Monitor className="h-4 w-4" />
            <span className="text-sm font-medium">Web Login</span>
          </div>
          {showStatsLoader ? (
            <div className="h-9 w-24 bg-blue-100 rounded animate-pulse" />
          ) : (
            <p className="text-3xl font-bold text-blue-900">{current.web?.toLocaleString()}</p>
          )}
          <p className="text-xs text-blue-600 mt-1">
            {!showStatsLoader && current.total ? `${Math.round((current.web / current.total) * 100)}% share` : ' '}
          </p>
        </div>
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4">
          <div className="flex items-center gap-2 text-emerald-700 mb-2">
            <Smartphone className="h-4 w-4" />
            <span className="text-sm font-medium">App Login</span>
          </div>
          {showStatsLoader ? (
            <div className="h-9 w-24 bg-emerald-100 rounded animate-pulse" />
          ) : (
            <p className="text-3xl font-bold text-emerald-900">{current.app?.toLocaleString()}</p>
          )}
          <p className="text-xs text-emerald-600 mt-1">
            {!showStatsLoader && current.total ? `${Math.round((current.app / current.total) * 100)}% share` : ' '}
          </p>
        </div>
        <div className="rounded-xl border border-purple-200 bg-purple-50 p-4">
          <div className="flex items-center gap-2 text-purple-700 mb-2">
            <Activity className="h-4 w-4" />
            <span className="text-sm font-medium">Total Logins</span>
          </div>
          {showStatsLoader ? (
            <div className="h-9 w-24 bg-purple-100 rounded animate-pulse" />
          ) : (
            <p className="text-3xl font-bold text-purple-900">{current.total?.toLocaleString()}</p>
          )}
          <p className="text-xs text-purple-600 mt-1">
            {period === 'total' && totalsLoading ? 'Counting all logins...' : 'Selected period'}
          </p>
        </div>
      </div>

      <div>
        <div className="flex items-center justify-between mb-4">
          <h4 className="font-semibold text-gray-800">Last 7 Days Trend</h4>
          <div className="flex items-center gap-4 text-xs">
            <span className="flex items-center gap-1.5"><span className="w-3 h-3 rounded bg-blue-500" /> Web</span>
            <span className="flex items-center gap-1.5"><span className="w-3 h-3 rounded bg-emerald-500" /> App</span>
          </div>
        </div>
        {chartData.length === 0 ? (
          <p className="text-sm text-gray-400 text-center py-10">Abhi chart data available nahi hai</p>
        ) : (
          <div className="grid grid-cols-7 gap-2 items-end h-52 border-b border-gray-200 pb-2">
            {chartData.map((day) => (
              <div key={day.date} className="flex flex-col items-center gap-2 h-full justify-end">
                <div className="flex items-end justify-center gap-1 w-full h-40">
                  <div
                    className="w-4 sm:w-5 bg-blue-500 rounded-t-md transition-all hover:bg-blue-600"
                    style={{ height: `${Math.max((day.web / maxBar) * 100, day.web ? 6 : 0)}%` }}
                    title={`Web: ${day.web}`}
                  />
                  <div
                    className="w-4 sm:w-5 bg-emerald-500 rounded-t-md transition-all hover:bg-emerald-600"
                    style={{ height: `${Math.max((day.app / maxBar) * 100, day.app ? 6 : 0)}%` }}
                    title={`App: ${day.app}`}
                  />
                </div>
                <span className="text-[10px] sm:text-xs text-gray-500 text-center leading-tight">
                  {formatChartDate(day.date)}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

const STATS_PERMISSIONS = ['dashboard.users', 'dashboard.bookings', 'dashboard.revenue', 'dashboard.memberships'];

const Dashboard = () => {
  const { me, can } = useAdminAccess();
  const canStats = can(...STATS_PERMISSIONS);
  const canLogins = can('dashboard.logins');
  const [stats, setStats] = useState(null);
  const [loginStats, setLoginStats] = useState(null);
  const [loginTotals, setLoginTotals] = useState(null);
  const [loading, setLoading] = useState(canStats);
  const [loginLoading, setLoginLoading] = useState(true);
  const [totalsLoading, setTotalsLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    if (canStats) fetchStats();
    if (canLogins) {
      fetchLoginStats();
      fetchLoginTotals();
    }
  }, [canStats, canLogins]);

  const fetchStats = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await adminAxios.get(`${API}/admin/stats`, { timeout: 45000 });
      setStats(res.data.data);
    } catch (err) {
      setStats(null);
      setError(err.response?.data?.message || err.message || 'Stats load nahi ho paaye. Backend restart karke dubara try karo.');
    }
    setLoading(false);
  };

  const fetchLoginStats = async () => {
    setLoginLoading(true);
    try {
      const res = await adminAxios.get(`${API}/admin/stats/logins`, { timeout: 20000 });
      setLoginStats(res.data.data);
    } catch (_) {
      setLoginStats(null);
    }
    setLoginLoading(false);
  };

  const fetchLoginTotals = async () => {
    setTotalsLoading(true);
    try {
      const res = await adminAxios.get(`${API}/admin/stats/logins/total`, { timeout: 60000 });
      setLoginTotals(res.data.data);
    } catch (_) {
      setLoginTotals(null);
    }
    setTotalsLoading(false);
  };

  if (loading) return (
    <div className="flex items-center justify-center min-h-[60vh]">
      <div className="text-center">
        <div className="relative">
          <Loader2 className="animate-spin h-14 w-14 text-purple-600 mx-auto" />
          <div className="absolute inset-0 h-14 w-14 bg-purple-600/20 rounded-full blur-xl animate-pulse"></div>
        </div>
        <p className="text-gray-500 mt-4 font-medium">Loading dashboard...</p>
      </div>
    </div>
  );

  if (canStats && !stats) return (
    <div className="text-center py-20">
      <AlertCircle className="h-14 w-14 text-rose-500 mx-auto" />
      <p className="text-gray-500 mt-4 font-medium">Failed to load stats</p>
      {error && <p className="text-xs text-gray-400 mt-2 max-w-md mx-auto">{error}</p>}
      <button
        onClick={fetchStats}
        className="mt-4 px-4 py-2 bg-purple-600 text-white rounded-xl text-sm hover:bg-purple-700 transition"
      >
        Retry
      </button>
    </div>
  );

  const cards = !stats ? [] : [
    { perm: 'dashboard.users', label: 'Total Users', value: stats.total_users?.toLocaleString(), icon: UsersIcon, gradient: 'blue', subtitle: `${stats.users_registered_today || 0} new today`, trend: 'up', trendValue: '12%' },
    { perm: 'dashboard.users', label: 'KoPartners', value: stats.total_kopartners?.toLocaleString(), icon: UserCheck, gradient: 'purple', subtitle: `${stats.active_kopartners || 0} active`, trend: 'up', trendValue: '8%' },
    { perm: 'dashboard.bookings', label: 'Total Bookings', value: stats.total_bookings?.toLocaleString(), icon: Calendar, gradient: 'orange', subtitle: `${stats.bookings_by_status?.completed || 0} completed`, trend: 'up', trendValue: '15%' },
    { perm: 'dashboard.revenue', label: 'Revenue', action: <AmountToggle className="ml-2" size="h-4 w-4" />, value: <Amount>₹{(stats.total_revenue || 0).toLocaleString()}</Amount>, icon: DollarSign, gradient: 'green', subtitle: 'Total earnings', trend: 'up', trendValue: '22%' },
    { perm: 'dashboard.memberships', label: 'Active Memberships', value: stats.active_memberships?.toLocaleString(), icon: Award, gradient: 'pink', subtitle: 'Premium users', trend: 'up', trendValue: '5%' },
    { perm: 'dashboard.users', label: 'This Week', value: stats.users_registered_this_week?.toLocaleString(), icon: Activity, gradient: 'teal', subtitle: 'New registrations', trend: 'up', trendValue: '18%' },
    { perm: 'dashboard.users', label: 'Conversion Rate', value: '24.8%', icon: PieChart, gradient: 'indigo', subtitle: 'Visitors to signups', trend: 'up', trendValue: '3.2%' },
    { perm: 'reviews.view', label: 'Avg Rating', value: '4.8 ⭐', icon: Star, gradient: 'amber', subtitle: 'From 1.2k reviews', trend: 'up', trendValue: '0.4' },
  ].filter((card) => can(card.perm));

  const statusConfig = {
    pending: { label: 'Pending', color: 'bg-yellow-100 text-yellow-700 border-yellow-200', bg: 'bg-yellow-50', icon: Clock },
    accepted: { label: 'Accepted', color: 'bg-blue-100 text-blue-700 border-blue-200', bg: 'bg-blue-50', icon: CheckCircle },
    completed: { label: 'Completed', color: 'bg-emerald-100 text-emerald-700 border-emerald-200', bg: 'bg-emerald-50', icon: CheckCircle },
    rejected: { label: 'Rejected', color: 'bg-rose-100 text-rose-700 border-rose-200', bg: 'bg-rose-50', icon: XCircle },
    cancelled: { label: 'Cancelled', color: 'bg-gray-100 text-gray-600 border-gray-200', bg: 'bg-gray-50', icon: XCircle },
    payment_pending: { label: 'Payment Pending', color: 'bg-amber-100 text-amber-700 border-amber-200', bg: 'bg-amber-50', icon: AlertCircle },
  };

  return (
    <div>
      {/* Header */}
      <div className="relative mb-8 overflow-hidden bg-gradient-to-r from-purple-600 via-pink-600 to-purple-600 rounded-2xl p-6 text-white shadow-xl shadow-purple-500/25 border border-white/20">
        <div className="absolute inset-0 bg-[url('data:image/svg+xml;base64,PHN2ZyB3aWR0aD0iNjAiIGhlaWdodD0iNjAiIHZpZXdCb3g9IjAgMCA2MCA2MCIgeG1sbnM9Imh0dHA6Ly93d3cudzMub3JnLzIwMDAvc3ZnIj48ZyBmaWxsPSJub25lIiBmaWxsLXJ1bGU9ImV2ZW5vZGQiPjxnIGZpbGw9IiNmZmYiIGZpbGwtb3BhY2l0eT0iMC4wNSI+PHBhdGggZD0iTTM2IDM0djItSDI0di0yaDEyek0zNiAyNHYySDI0di0yaDEyeiIvPjwvZz48L2c+PC9zdmc+')] opacity-20"></div>
        <div className="absolute -top-20 -right-20 w-56 h-56 bg-pink-500/30 rounded-full blur-3xl animate-pulse"></div>
        <div className="absolute -bottom-20 -left-20 w-56 h-56 bg-purple-500/30 rounded-full blur-3xl animate-pulse delay-1000"></div>
        <div className="relative flex items-center justify-between">
          <div>
            <div className="flex items-center gap-3 mb-2">
              <div className="p-2 bg-white/20 backdrop-blur-sm rounded-xl"><Gem className="h-5 w-5" /></div>
              <span className="text-xs font-semibold uppercase bg-white/20 backdrop-blur-sm px-3 py-1 rounded-full">Premium Dashboard</span>
            </div>
            <h1 className="text-2xl font-bold">Welcome Back, {me.name}! 👋</h1>
            <p className="text-purple-100 mt-1">Here's what's happening with your platform today.</p>
          </div>
          <div className="flex items-center gap-3 bg-white/20 backdrop-blur-sm px-4 py-2 rounded-xl border border-white/20">
            <Zap className="h-5 w-5 text-yellow-300 animate-pulse" />
            <span className="text-sm font-medium">Live</span>
            <span className="w-2 h-2 bg-emerald-400 rounded-full animate-pulse"></span>
          </div>
        </div>
      </div>

      {/* Stats Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
        {cards.map(({ perm, ...card }) => <StatCard key={card.label} {...card} />)}
      </div>

      {/* Membership Stats */}
      {stats && can('dashboard.memberships') && (
      <div className="bg-white/80 backdrop-blur-sm rounded-2xl shadow-xl border border-gray-200 p-6 mb-8">
        <div className="flex items-center justify-between mb-6">
          <div>
            <h3 className="font-bold text-gray-900 text-lg flex items-center gap-2">
              <Crown className="h-5 w-5 text-amber-500" />
              KoPartner Membership
            </h3>
            <p className="text-sm text-gray-500">Paid vs unpaid users aur agle 30 din me expire hone wale subscriptions</p>
          </div>
          <span className="text-sm bg-amber-50 text-amber-700 px-4 py-2 rounded-full font-medium border border-amber-200">
            Total KoPartners: {stats.total_kopartners?.toLocaleString() || 0}
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="rounded-2xl border border-emerald-200 bg-gradient-to-br from-emerald-50 to-green-50 p-5">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2 text-emerald-700">
                <CheckCircle className="h-5 w-5" />
                <span className="text-sm font-semibold">Paid Users</span>
              </div>
              <Crown className="h-5 w-5 text-emerald-500" />
            </div>
            <p className="text-4xl font-bold text-emerald-900">{stats.paid_kopartners?.toLocaleString() || 0}</p>
            <p className="text-xs text-emerald-700 mt-2">Membership paid = active subscription</p>
          </div>

          <div className="rounded-2xl border border-rose-200 bg-gradient-to-br from-rose-50 to-red-50 p-5">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2 text-rose-700">
                <UserX className="h-5 w-5" />
                <span className="text-sm font-semibold">Unpaid Users</span>
              </div>
              <AlertCircle className="h-5 w-5 text-rose-500" />
            </div>
            <p className="text-4xl font-bold text-rose-900">{stats.unpaid_kopartners?.toLocaleString() || 0}</p>
            <p className="text-xs text-rose-700 mt-2">Membership abhi tak pay nahi ki</p>
          </div>

          <div className="rounded-2xl border border-amber-200 bg-gradient-to-br from-amber-50 to-orange-50 p-5">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2 text-amber-700">
                <Timer className="h-5 w-5" />
                <span className="text-sm font-semibold">Expiring in 30 Days</span>
              </div>
              <Clock className="h-5 w-5 text-amber-500" />
            </div>
            <p className="text-4xl font-bold text-amber-900">{stats.expiring_in_30_days?.toLocaleString() || 0}</p>
            <p className="text-xs text-amber-700 mt-2">Agle 1 mahine me subscription khatam hogi (lifetime exclude)</p>
          </div>
        </div>
      </div>
      )}

      {canLogins && (
        <LoginAnalyticsChart
          loginStats={loginStats}
          loginTotals={loginTotals}
          loading={loginLoading}
          totalsLoading={totalsLoading}
        />
      )}

      {/* Bookings by Status */}
      {stats?.bookings_by_status && (
        <div className="bg-white/80 backdrop-blur-sm rounded-2xl shadow-xl border border-gray-200 p-6">
          <div className="flex items-center justify-between mb-6">
            <div>
              <h3 className="font-bold text-gray-900 text-lg flex items-center gap-2">
                <PieChart className="h-5 w-5 text-purple-600" />
                Bookings by Status
              </h3>
              <p className="text-sm text-gray-500">Real-time booking status distribution</p>
            </div>
            <span className="text-sm bg-gradient-to-r from-purple-100 to-pink-100 text-purple-700 px-4 py-2 rounded-full font-medium border border-purple-200">
              Total: {stats.total_bookings}
            </span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-3">
            {Object.entries(stats.bookings_by_status).map(([status, count]) => {
              const config = statusConfig[status] || { label: status, color: 'bg-gray-100 text-gray-600 border-gray-200', bg: 'bg-gray-50', icon: AlertCircle };
              const Icon = config.icon;
              return (
                <div key={status} className={`${config.bg} border ${config.color} rounded-xl p-4 text-center transition-all hover:scale-105 hover:shadow-md cursor-pointer`}>
                  <Icon className="h-6 w-6 mx-auto mb-2" />
                  <p className="text-xs font-medium uppercase text-gray-600">{config.label}</p>
                  <p className="text-2xl font-bold mt-1">{count}</p>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};

export default Dashboard;