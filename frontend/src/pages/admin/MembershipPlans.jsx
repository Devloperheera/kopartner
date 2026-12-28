import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  Search, Edit2, Save, X, Loader2,
  CheckCircle, XCircle, AlertCircle,
  RefreshCw, Download, Trash2,
  Package,
  Clock, Crown, Infinity, Plus,
  TrendingUp, Users, Calendar, Sparkles
} from 'lucide-react';
import { adminAxios, API, downloadAdminFile } from '../../utils/adminAxios';
import { Can } from './access/AdminAccess';

const PLAN_ICONS = {
  '6month': Clock,
  '1year': Crown,
  'lifetime': Infinity,
};

const PLAN_COLORS = {
  '6month': 'from-[#8f2fd9] to-[#d9277a]',
  '1year': 'from-[#f97917] to-[#ae2ebf]',
  'lifetime': 'from-[#d9277a] to-[#f97917]',
};

const PLAN_BADGES = {
  '6month': { label: 'Popular', color: 'bg-[#8f2fd9] text-white' },
  '1year': { label: 'Best Value', color: 'bg-[#f97917] text-white' },
  'lifetime': { label: 'Lifetime', color: 'bg-[#086c6c] text-white' },
};

const MembershipPlans = () => {
  const [plans, setPlans] = useState([]);
  const [loading, setLoading] = useState(true);
  const [total, setTotal] = useState(0);
  const [search, setSearch] = useState('');
  const [filterStatus, setFilterStatus] = useState('');
  const [stats, setStats] = useState(null);

  // Modal states
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingPlan, setEditingPlan] = useState(null);
  const [formData, setFormData] = useState({
    key: '',
    name: '',
    base_amount: '',
    original_amount: '',
    duration_days: '',
    description: '',
    is_active: true,
    display_order: 0,
  });
  const [formError, setFormError] = useState('');
  const [formSuccess, setFormSuccess] = useState('');
  const [formLoading, setFormLoading] = useState(false);

  const isMounted = useRef(true);
  const fetchTimeout = useRef(null);

  useEffect(() => {
    return () => {
      isMounted.current = false;
      if (fetchTimeout.current) clearTimeout(fetchTimeout.current);
    };
  }, []);

  // ✅ FETCH PLANS
  const fetchPlans = useCallback(async () => {
    if (fetchTimeout.current) clearTimeout(fetchTimeout.current);
    setLoading(true);

    try {
      let url = `${API}/admin/membership-plans`;
      if (search) url += `?search=${encodeURIComponent(search)}`;
      if (filterStatus) url += `${search ? '&' : '?'}status=${filterStatus}`;

      const res = await adminAxios.get(url, { timeout: 30000 });

      let plansList = [];
      let totalCount = 0;

      if (res.data?.data) {
        if (Array.isArray(res.data.data)) {
          plansList = res.data.data;
          totalCount = res.data.pagination?.total || plansList.length;
        } else if (res.data.data.plans) {
          plansList = res.data.data.plans;
          totalCount = res.data.data.total || res.data.pagination?.total || plansList.length;
        }
      }

      setPlans(plansList);
      setTotal(totalCount);
    } catch (err) {
      console.error('❌ Failed to fetch plans:', err);
      setPlans([]);
      setTotal(0);
    } finally {
      setLoading(false);
    }
  }, [search, filterStatus]);

  // ✅ FETCH STATS
  const fetchStats = useCallback(async () => {
    try {
      const res = await adminAxios.get(`${API}/admin/membership-plans/stats`, { timeout: 15000 });
      if (!isMounted.current) return;
      setStats(res.data?.data || {
        total_plans: 0,
        active_plans: 0,
        inactive_plans: 0,
        lifetime_plans: 0,
        plans_by_duration: [],
      });
    } catch (err) {
      setStats({
        total_plans: 0,
        active_plans: 0,
        inactive_plans: 0,
        lifetime_plans: 0,
        plans_by_duration: [],
      });
    }
  }, []);

  const fetchAllData = useCallback(() => {
    if (fetchTimeout.current) clearTimeout(fetchTimeout.current);
    fetchTimeout.current = setTimeout(() => {
      fetchPlans();
      fetchStats().catch(() => {});
    }, 300);
  }, [fetchPlans, fetchStats]);

  useEffect(() => {
    fetchAllData();
    return () => {
      if (fetchTimeout.current) clearTimeout(fetchTimeout.current);
    };
  }, [search, filterStatus]);

  // ============================================
  // MODAL HANDLERS
  // ============================================

  const openModal = (plan = null) => {
    if (plan) {
      setEditingPlan(plan);
      setFormData({
        key: plan.key,
        name: plan.name,
        base_amount: plan.base_amount,
        original_amount: plan.original_amount || '',
        duration_days: plan.duration_days || '',
        description: plan.description || '',
        is_active: plan.is_active,
        display_order: plan.display_order || 0,
      });
    } else {
      setEditingPlan(null);
      setFormData({
        key: '',
        name: '',
        base_amount: '',
        original_amount: '',
        duration_days: '',
        description: '',
        is_active: true,
        display_order: 0,
      });
    }
    setIsModalOpen(true);
    setFormError('');
    setFormSuccess('');
  };

  const closeModal = () => {
    setIsModalOpen(false);
    setEditingPlan(null);
    setFormData({
      key: '',
      name: '',
      base_amount: '',
      original_amount: '',
      duration_days: '',
      description: '',
      is_active: true,
      display_order: 0,
    });
    setFormError('');
    setFormSuccess('');
    setFormLoading(false);
  };

  const handleChange = (e) => {
    const { name, value, type, checked } = e.target;
    setFormData((prev) => ({
      ...prev,
      [name]: type === 'checkbox' ? checked : value,
    }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setFormError('');
    setFormSuccess('');
    setFormLoading(true);

    if (!formData.key || !formData.name || !formData.base_amount) {
      setFormError('Key, Name and Base Amount are required');
      setFormLoading(false);
      return;
    }

    try {
      if (editingPlan) {
        await adminAxios.put(
          `${API}/admin/membership-plans/${editingPlan.id}`,
          formData
        );
        setFormSuccess('Plan updated successfully!');
      } else {
        await adminAxios.post(`${API}/admin/membership-plans`, formData);
        setFormSuccess('Plan created successfully!');
      }

      setTimeout(() => {
        fetchPlans();
        closeModal();
      }, 1500);
    } catch (err) {
      setFormError(err.response?.data?.message || 'Failed to save plan');
    } finally {
      setFormLoading(false);
    }
  };

  // ============================================
  // TOGGLE STATUS
  // ============================================

  const toggleStatus = async (plan) => {
    try {
      await adminAxios.patch(`${API}/admin/membership-plans/${plan.id}/toggle-status`);
      fetchPlans();
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to toggle status');
    }
  };

  // ============================================
  // DELETE PLAN
  // ============================================

  const deletePlan = async (plan) => {
    if (!window.confirm(`Are you sure you want to delete "${plan.name}"?`)) return;
    try {
      await adminAxios.delete(`${API}/admin/membership-plans/${plan.id}`);
      fetchPlans();
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to delete plan');
    }
  };

  // ============================================
  // HELPERS
  // ============================================

  const getPlanIcon = (key) => PLAN_ICONS[key] || Crown;
  const getPlanColor = (key) => PLAN_COLORS[key] || 'from-[#8f2fd9] to-[#d9277a]';
  const getPlanBadge = (key) => PLAN_BADGES[key] || { label: 'Standard', color: 'bg-[#8f2fd9] text-white' };

  const formatCurrency = (amount) => {
    return new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: 'INR',
      maximumFractionDigits: 0,
    }).format(amount);
  };

  const clearFilters = () => {
    setSearch('');
    setFilterStatus('');
  };

  // ============================================
  // STATS CARDS
  // ============================================

  const StatsCard = ({ label, value, icon: Icon, color, gradient }) => (
    <div className={`bg-gradient-to-br ${gradient} rounded-2xl p-5 shadow-lg hover:shadow-xl transition-all duration-300 transform hover:-translate-y-1`}>
      <div className="flex items-start justify-between">
        <div>
          <p className="text-white/80 text-sm font-medium">{label}</p>
          <p className="text-3xl font-bold text-white mt-1">{value}</p>
        </div>
        <div className={`p-3 rounded-xl bg-white/20 backdrop-blur-sm`}>
          <Icon className="h-6 w-6 text-white" />
        </div>
      </div>
    </div>
  );

  // ============================================
  // MAIN RENDER
  // ============================================

  return (
    <div className="p-6 space-y-6 bg-gradient-to-br from-gray-50 via-white to-purple-50/30 min-h-screen">
      {/* Header - Gradient Background */}
      <div className="relative overflow-hidden rounded-2xl p-8 bg-gradient-to-r from-[#8f2fd9] via-[#d9277a] to-[#f97917] shadow-2xl">
        {/* Decorative elements */}
        <div className="absolute top-0 right-0 w-64 h-64 bg-white/10 rounded-full blur-3xl -mr-32 -mt-32"></div>
        <div className="absolute bottom-0 left-0 w-48 h-48 bg-white/10 rounded-full blur-2xl -ml-24 -mb-24"></div>
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-96 h-96 bg-white/5 rounded-full blur-3xl"></div>
        
        <div className="relative flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
          <div className="flex items-center gap-4">
            <div className="p-3 bg-white/20 backdrop-blur-sm rounded-2xl">
              <Crown className="h-8 w-8 text-white" />
            </div>
            <div>
              <h1 className="text-3xl font-bold text-white">Membership Plans</h1>
              <p className="text-white/80 mt-1">Manage your subscription plans and pricing</p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              onClick={() => downloadAdminFile('/admin/membership-plans/export', 'membership_plans_export.csv')}
              className="px-5 py-2.5 bg-white/20 backdrop-blur-sm text-white rounded-xl hover:bg-white/30 transition-all duration-200 flex items-center gap-2 text-sm font-medium border border-white/20"
            >
              <Download className="h-4 w-4" />
              Export
            </button>
            <button
              onClick={fetchPlans}
              className="px-5 py-2.5 bg-white/20 backdrop-blur-sm text-white rounded-xl hover:bg-white/30 transition-all duration-200 flex items-center gap-2 text-sm font-medium border border-white/20"
            >
              <RefreshCw className="h-4 w-4" />
              Refresh
            </button>
            <Can perm="membership_plans.create">
              <button
                onClick={() => openModal()}
                className="px-5 py-2.5 bg-white text-[#8f2fd9] rounded-xl hover:shadow-xl hover:scale-105 transition-all duration-200 flex items-center gap-2 text-sm font-semibold"
              >
                <Plus className="h-4 w-4" />
                Add Plan
              </button>
            </Can>
          </div>
        </div>
      </div>

      {/* Stats */}
      {stats && (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <StatsCard
            label="Total Plans"
            value={stats.total_plans || 0}
            icon={Package}
            gradient="from-[#8f2fd9] to-[#ae2ebf]"
          />
          <StatsCard
            label="Active Plans"
            value={stats.active_plans || 0}
            icon={CheckCircle}
            gradient="from-[#086c6c] to-[#0a8a8a]"
          />
          <StatsCard
            label="Lifetime Plans"
            value={stats.lifetime_plans || 0}
            icon={Infinity}
            gradient="from-[#f97917] to-[#d9277a]"
          />
          <StatsCard
            label="Total Users"
            value={stats.duration_plans || 0}
            icon={Users}
            gradient="from-[#ae2ebf] to-[#8f2fd9]"
          />
        </div>
      )}

      {/* Search & Filters - Clean Design */}
      <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-5">
        <div className="flex flex-wrap gap-3 items-center">
          <div className="flex-1 min-w-[200px]">
            <div className="relative">
              <Search className="absolute left-3.5 top-1/2 transform -translate-y-1/2 h-4 w-4 text-[#8f2fd9]" />
              <input
                type="text"
                placeholder="Search plans by name or key..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full pl-11 pr-4 py-2.5 border-2 border-[#8f2fd9]/20 rounded-xl text-sm focus:ring-2 focus:ring-[#8f2fd9] focus:border-transparent bg-gray-50 hover:bg-white transition-all duration-200"
              />
            </div>
          </div>
          <select
            value={filterStatus}
            onChange={(e) => setFilterStatus(e.target.value)}
            className="px-4 py-2.5 border-2 border-[#8f2fd9]/20 rounded-xl text-sm focus:ring-2 focus:ring-[#8f2fd9] focus:border-transparent bg-gray-50 hover:bg-white transition-all duration-200 cursor-pointer"
          >
            <option value="">All Status</option>
            <option value="active">✅ Active</option>
            <option value="inactive">❌ Inactive</option>
          </select>
          {(filterStatus || search) && (
            <button
              onClick={clearFilters}
              className="text-sm text-[#8f2fd9] hover:text-[#d9277a] font-medium px-3 py-2 rounded-lg hover:bg-purple-50 transition-all duration-200"
            >
              Clear all ✕
            </button>
          )}
        </div>
      </div>

      {/* Loading */}
      {loading && (
        <div className="flex items-center justify-center py-20">
          <Loader2 className="animate-spin h-12 w-12 text-[#8f2fd9]" />
        </div>
      )}

      {/* Card Grid */}
      {!loading && (
        <>
          {plans.length === 0 ? (
            <div className="bg-white rounded-2xl border-2 border-[#8f2fd9]/20 shadow-sm p-16 text-center">
              <Package className="h-20 w-20 text-[#8f2fd9]/30 mx-auto mb-4" />
              <h3 className="text-xl font-semibold text-gray-700">No Plans Found</h3>
              <p className="text-sm text-gray-400 mt-2">Click "Add Plan" to create your first membership plan</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {plans.map((plan) => {
                const Icon = getPlanIcon(plan.key);
                const color = getPlanColor(plan.key);
                const badge = getPlanBadge(plan.key);
                const isLifetime = !plan.duration_days;

                return (
                  <div
                    key={plan.id}
                    className={`group relative bg-white rounded-2xl border-2 shadow-lg hover:shadow-2xl transition-all duration-300 hover:-translate-y-2 ${
                      plan.is_active 
                        ? 'border-[#8f2fd9]/20 hover:border-[#8f2fd9]/50' 
                        : 'border-gray-200 opacity-60 hover:opacity-80'
                    }`}
                  >
                    {/* Status Badge */}
                    <div className="absolute top-3 right-3 flex items-center gap-1.5">
                      <span className={`px-3 py-1 rounded-full text-xs font-semibold ${
                        plan.is_active
                          ? 'bg-[#086c6c] text-white'
                          : 'bg-gray-400 text-white'
                      }`}>
                        {plan.is_active ? 'Active' : 'Inactive'}
                      </span>
                    </div>

                    {/* Plan Badge */}
                    {plan.is_active && (
                      <div className="absolute -top-2 left-4">
                        <span className={`px-4 py-0.5 rounded-full text-xs font-semibold ${badge.color} shadow-lg`}>
                          {badge.label}
                        </span>
                      </div>
                    )}

                    {/* Card Content */}
                    <div className="p-6">
                      {/* Icon & Key */}
                      <div className="flex items-center gap-3 mb-4">
                        <div className={`p-3 rounded-xl bg-gradient-to-br ${color} shadow-lg`}>
                          <Icon className="h-6 w-6 text-white" />
                        </div>
                        <span className="text-xs font-mono text-gray-400 bg-gray-100 px-3 py-1 rounded-full">
                          {plan.key}
                        </span>
                      </div>

                      {/* Name */}
                      <h3 className="text-xl font-bold text-gray-900 mb-1">{plan.name}</h3>

                      {/* Description */}
                      {plan.description && (
                        <p className="text-sm text-gray-500 line-clamp-2 mb-4">{plan.description}</p>
                      )}

                      {/* Price */}
                      <div className="flex items-baseline gap-3 mb-3">
                        <span className="text-3xl font-bold text-[#8f2fd9]">{formatCurrency(plan.base_amount)}</span>
                        {plan.original_amount && plan.original_amount > plan.base_amount && (
                          <span className="text-sm text-gray-400 line-through">{formatCurrency(plan.original_amount)}</span>
                        )}
                      </div>

                      {/* Duration */}
                      <div className="flex items-center gap-2 text-sm mb-4">
                        {isLifetime ? (
                          <>
                            <Infinity className="h-5 w-5 text-[#f97917]" />
                            <span className="text-[#f97917] font-semibold">Lifetime Access</span>
                          </>
                        ) : (
                          <>
                            <Clock className="h-5 w-5 text-[#8f2fd9]" />
                            <span className="text-gray-600 font-medium">{plan.duration_days} days validity</span>
                          </>
                        )}
                      </div>

                      {/* Order */}
                      <div className="text-xs text-gray-400 mb-4">Order: {plan.display_order}</div>

                      {/* Actions */}
                      <div className="pt-4 border-t-2 border-gray-100 flex items-center justify-end gap-2">
                        <Can perm="membership_plans.edit">
                          <button
                            onClick={() => openModal(plan)}
                            className="p-2.5 hover:bg-[#8f2fd9]/10 text-[#8f2fd9] rounded-xl transition-all duration-200 hover:scale-110"
                            title="Edit Plan"
                          >
                            <Edit2 className="h-4 w-4" />
                          </button>
                        </Can>
                        <Can perm="membership_plans.edit">
                          <button
                            onClick={() => toggleStatus(plan)}
                            className={`p-2.5 rounded-xl transition-all duration-200 hover:scale-110 ${
                              plan.is_active
                                ? 'hover:bg-red-50 text-red-500'
                                : 'hover:bg-[#086c6c]/10 text-[#086c6c]'
                            }`}
                            title={plan.is_active ? 'Deactivate' : 'Activate'}
                          >
                            {plan.is_active ? <XCircle className="h-4 w-4" /> : <CheckCircle className="h-4 w-4" />}
                          </button>
                        </Can>
                        <Can perm="membership_plans.delete">
                          <button
                            onClick={() => deletePlan(plan)}
                            className="p-2.5 hover:bg-red-50 text-red-500 rounded-xl transition-all duration-200 hover:scale-110"
                            title="Delete Plan"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </Can>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </>
      )}

      {/* Create/Edit Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm" onClick={closeModal}>
          <div className="relative max-w-lg w-full mx-4 bg-white rounded-2xl shadow-2xl" onClick={(e) => e.stopPropagation()}>
            {/* Modal Header - Gradient */}
            <div className={`bg-gradient-to-r ${editingPlan ? 'from-[#f97917] to-[#d9277a]' : 'from-[#8f2fd9] to-[#ae2ebf]'} px-6 py-5 rounded-t-2xl flex items-center justify-between`}>
              <h3 className="text-white font-bold text-xl flex items-center gap-2">
                {editingPlan ? <Edit2 className="h-5 w-5" /> : <Plus className="h-5 w-5" />}
                {editingPlan ? 'Edit Plan' : 'Create New Plan'}
              </h3>
              <button onClick={closeModal} className="text-white hover:text-gray-200 transition">
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="p-6 max-h-[70vh] overflow-y-auto">
              <form onSubmit={handleSubmit} className="space-y-4">
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Plan Key <span className="text-[#d9277a]">*</span>
                    </label>
                    <input
                      type="text"
                      name="key"
                      value={formData.key}
                      onChange={handleChange}
                      placeholder="e.g., 6month"
                      className="w-full px-3 py-2.5 border-2 border-gray-200 rounded-xl text-sm focus:ring-2 focus:ring-[#8f2fd9] focus:border-transparent"
                      disabled={!!editingPlan}
                      required
                    />
                    <p className="text-xs text-gray-400 mt-1">Unique identifier (can't be changed)</p>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Plan Name <span className="text-[#d9277a]">*</span>
                    </label>
                    <input
                      type="text"
                      name="name"
                      value={formData.name}
                      onChange={handleChange}
                      placeholder="e.g., 6 Months"
                      className="w-full px-3 py-2.5 border-2 border-gray-200 rounded-xl text-sm focus:ring-2 focus:ring-[#8f2fd9] focus:border-transparent"
                      required
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Base Amount (₹) <span className="text-[#d9277a]">*</span>
                    </label>
                    <input
                      type="number"
                      name="base_amount"
                      value={formData.base_amount}
                      onChange={handleChange}
                      placeholder="e.g., 599"
                      className="w-full px-3 py-2.5 border-2 border-gray-200 rounded-xl text-sm focus:ring-2 focus:ring-[#8f2fd9] focus:border-transparent"
                      required
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Original Amount (₹)
                    </label>
                    <input
                      type="number"
                      name="original_amount"
                      value={formData.original_amount}
                      onChange={handleChange}
                      placeholder="e.g., 999"
                      className="w-full px-3 py-2.5 border-2 border-gray-200 rounded-xl text-sm focus:ring-2 focus:ring-[#8f2fd9] focus:border-transparent"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Duration (Days)
                    </label>
                    <input
                      type="number"
                      name="duration_days"
                      value={formData.duration_days}
                      onChange={handleChange}
                      placeholder="Leave empty for lifetime"
                      className="w-full px-3 py-2.5 border-2 border-gray-200 rounded-xl text-sm focus:ring-2 focus:ring-[#8f2fd9] focus:border-transparent"
                    />
                    <p className="text-xs text-gray-400 mt-1">Leave blank for Lifetime</p>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Display Order
                    </label>
                    <input
                      type="number"
                      name="display_order"
                      value={formData.display_order}
                      onChange={handleChange}
                      placeholder="e.g., 1"
                      className="w-full px-3 py-2.5 border-2 border-gray-200 rounded-xl text-sm focus:ring-2 focus:ring-[#8f2fd9] focus:border-transparent"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Description</label>
                  <textarea
                    name="description"
                    value={formData.description}
                    onChange={handleChange}
                    rows={3}
                    placeholder="Plan description..."
                    className="w-full px-3 py-2.5 border-2 border-gray-200 rounded-xl text-sm focus:ring-2 focus:ring-[#8f2fd9] focus:border-transparent resize-none"
                  />
                </div>

                <div className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    name="is_active"
                    checked={formData.is_active}
                    onChange={handleChange}
                    className="w-4 h-4 text-[#8f2fd9] border-gray-300 rounded focus:ring-[#8f2fd9]"
                  />
                  <label className="text-sm font-medium text-gray-700">Active (visible to users)</label>
                </div>

                {formError && (
                  <div className="bg-red-50 border-2 border-red-200 rounded-xl p-3 text-red-700 text-sm flex items-center gap-2">
                    <AlertCircle className="h-4 w-4" />
                    {formError}
                  </div>
                )}
                {formSuccess && (
                  <div className="bg-[#086c6c]/10 border-2 border-[#086c6c]/30 rounded-xl p-3 text-[#086c6c] text-sm flex items-center gap-2">
                    <CheckCircle className="h-4 w-4" />
                    {formSuccess}
                  </div>
                )}

                <div className="flex gap-3 pt-2">
                  <button
                    type="button"
                    onClick={closeModal}
                    className="flex-1 px-4 py-3 border-2 border-gray-200 rounded-xl hover:bg-gray-50 transition font-medium"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={formLoading}
                    className={`flex-1 px-4 py-3 bg-gradient-to-r ${editingPlan ? 'from-[#f97917] to-[#d9277a]' : 'from-[#8f2fd9] to-[#ae2ebf]'} text-white rounded-xl hover:shadow-xl transition font-medium disabled:opacity-50 flex items-center justify-center gap-2`}
                  >
                    {formLoading ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        Saving...
                      </>
                    ) : (
                      <>
                        <Save className="h-4 w-4" />
                        {editingPlan ? 'Update Plan' : 'Create Plan'}
                      </>
                    )}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default MembershipPlans;