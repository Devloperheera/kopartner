import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Search, Eye, Edit2, Save, X, Loader2,
  CheckCircle, XCircle, AlertCircle, DollarSign,
  Calendar, CalendarDays, User, Phone, Mail, MapPin,
  RefreshCw, Download, Trash2, Printer,
  ChevronLeft, ChevronRight, Coins, CreditCard,
  Filter, ArrowUpDown, ExternalLink, TrendingUp,
  Clock, Users, Package, RotateCw, Settings
} from 'lucide-react';
import { adminAxios, API, downloadAdminFile } from '../../utils/adminAxios';
import { Can } from './access/AdminAccess';
import { Amount, AmountToggle } from './access/Amount';

const ServicePurchases = () => {
  const navigate = useNavigate();
  const [purchases, setPurchases] = useState([]);
  const [loading, setLoading] = useState(true);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(15);
  const [search, setSearch] = useState('');
  const [searchInput, setSearchInput] = useState('');
  const [filterUsed, setFilterUsed] = useState('');
  const [filterService, setFilterService] = useState('');
  const [filterDateFrom, setFilterDateFrom] = useState('');
  const [filterDateTo, setFilterDateTo] = useState('');
  const [dateFilter, setDateFilter] = useState('');
  const [selectedPurchase, setSelectedPurchase] = useState(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [allServices, setAllServices] = useState([]);

  // Edit states
  const [editingId, setEditingId] = useState(null);
  const [editAmount, setEditAmount] = useState('');
  const [editLoading, setEditLoading] = useState(false);
  const [editError, setEditError] = useState(null);
  const [editSuccess, setEditSuccess] = useState(null);

  // Remove credits states
  const [removingId, setRemovingId] = useState(null);
  const [removeAction, setRemoveAction] = useState('remove');
  const [removeReason, setRemoveReason] = useState('');
  const [isRemoveModalOpen, setIsRemoveModalOpen] = useState(false);

  // Filters always visible (Bookings-style layout)
  
  const isMounted = useRef(true);
  const fetchTimeout = useRef(null);

  const pageSizeOptions = [10, 15, 25, 50, 100];

  const quickDateFilters = [
    { key: 'today', label: 'Today', icon: '📅' },
    { key: 'week', label: 'Last 7 Days', icon: '📊' },
    { key: 'month', label: 'Last 30 Days', icon: '📈' },
    { key: 'custom', label: 'Custom', icon: '✏️' },
  ];

  useEffect(() => {
    const timer = setTimeout(() => setSearch(searchInput.trim()), 600);
    return () => clearTimeout(timer);
  }, [searchInput]);

  useEffect(() => {
    const today = new Date();
    const fmt = (d) => d.toISOString().split('T')[0];
    switch (dateFilter) {
      case 'today':
        setFilterDateFrom(fmt(today));
        setFilterDateTo(fmt(today));
        break;
      case 'week': {
        const w = new Date(today);
        w.setDate(today.getDate() - 7);
        setFilterDateFrom(fmt(w));
        setFilterDateTo(fmt(today));
        break;
      }
      case 'month': {
        const m = new Date(today);
        m.setMonth(today.getMonth() - 1);
        setFilterDateFrom(fmt(m));
        setFilterDateTo(fmt(today));
        break;
      }
      case 'custom':
        break;
      default:
        if (!dateFilter) {
          setFilterDateFrom('');
          setFilterDateTo('');
        }
        break;
    }
  }, [dateFilter]);

  useEffect(() => {
    setPage(1);
  }, [pageSize, search, filterUsed, filterService, filterDateFrom, filterDateTo]);

  useEffect(() => {
    return () => {
      isMounted.current = false;
      if (fetchTimeout.current) {
        clearTimeout(fetchTimeout.current);
      }
    };
  }, []);

  // ✅ FETCH PURCHASES - Main Data
  const fetchPurchases = useCallback(async () => {
    if (fetchTimeout.current) {
      clearTimeout(fetchTimeout.current);
    }
    
    setLoading(true);
    
    try {
      let url = `${API}/admin/service-purchases?page=${page}&page_size=${pageSize}`;
      if (search) url += `&search=${encodeURIComponent(search)}`;
      if (filterUsed) url += `&used=${filterUsed}`;
      if (filterService) url += `&service=${encodeURIComponent(filterService)}`;
      if (filterDateFrom) url += `&from=${filterDateFrom}`;
      if (filterDateTo) url += `&to=${filterDateTo}`;
      
      console.log('📤 Request URL:', url);
      
      const res = await adminAxios.get(url, { timeout: 45000 });
      console.log('📥 Full Response:', res.data);
      
      let purchasesList = [];
      let totalCount = 0;
      
      if (res.data?.data) {
        if (res.data.data.purchases && Array.isArray(res.data.data.purchases)) {
          purchasesList = res.data.data.purchases;
          totalCount = res.data.data.total || res.data.pagination?.total || purchasesList.length;
        } else if (res.data.data.items && Array.isArray(res.data.data.items)) {
          purchasesList = res.data.data.items;
          totalCount = res.data.data.total || res.data.pagination?.total || purchasesList.length;
        } else if (Array.isArray(res.data.data)) {
          purchasesList = res.data.data;
          totalCount = res.data.pagination?.total || purchasesList.length;
        } else if (typeof res.data.data === 'object') {
          for (const key of Object.keys(res.data.data)) {
            if (Array.isArray(res.data.data[key])) {
              purchasesList = res.data.data[key];
              totalCount = res.data.data.total || res.data.pagination?.total || purchasesList.length;
              break;
            }
          }
        }
      }
      
      if (purchasesList.length === 0 && res.data.pagination?.total) {
        totalCount = res.data.pagination.total;
      }

      console.log(`✅ Found ${purchasesList.length} purchases, Total: ${totalCount}`);
      
      setPurchases(purchasesList);
      setTotal(totalCount);
      
    } catch (err) {
      console.error('❌ Failed to fetch purchases:', err);
      setPurchases([]);
      setTotal(0);
      setEditError('Failed to load purchases. Please try again.');
      setTimeout(() => setEditError(null), 5000);
    } finally {
      setLoading(false);
    }
  }, [page, pageSize, search, filterUsed, filterService, filterDateFrom, filterDateTo]);

  // ✅ FETCH SERVICES
  const fetchServices = useCallback(async () => {
    try {
      const res = await adminAxios.get(`${API}/admin/service-purchases/services`, { timeout: 30000 });
      if (!isMounted.current) return;
      
      let servicesList = [];
      if (res.data?.data) {
        if (Array.isArray(res.data.data)) {
          servicesList = res.data.data;
        } else if (res.data.data.services) {
          servicesList = res.data.data.services;
        } else {
          servicesList = res.data.data;
        }
      }
      
      setAllServices(servicesList);
    } catch (err) {
      console.warn('⚠️ Services not available:', err.message);
      setAllServices([]);
    }
  }, []);

  // ✅ COMBINED FETCH
  const fetchAllData = useCallback(() => {
    if (fetchTimeout.current) {
      clearTimeout(fetchTimeout.current);
    }
    fetchTimeout.current = setTimeout(() => {
      fetchPurchases();
      fetchServices().catch(() => {});
    }, 300);
  }, [fetchPurchases, fetchServices]);

  useEffect(() => {
    fetchAllData();
    return () => {
      if (fetchTimeout.current) {
        clearTimeout(fetchTimeout.current);
      }
    };
  }, [page, pageSize, search, filterUsed, filterService, filterDateFrom, filterDateTo]);

  const navigateToUser = (userId) => {
    if (userId) {
      navigate(`/admin/users/${userId}`);
    }
  };

  // ============================================
  // MAKE AVAILABLE
  // ============================================

  const makeCreditAvailable = async (purchaseId) => {
    const reason = prompt('Reason for making credit available (optional):');
    try {
      await adminAxios.post(
        `${API}/admin/service-purchases/${purchaseId}/make-available`,
        { reason: reason || 'Made available by admin' },
        { timeout: 30000 }
      );
      alert('✅ Credit made available successfully!');
      fetchPurchases();
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to make credit available');
    }
  };

  // ============================================
  // EDIT AMOUNT
  // ============================================

  const startEditing = (purchase) => {
    setEditingId(purchase.id);
    setEditAmount(purchase.amount?.toString() || '0');
    setEditError(null);
    setEditSuccess(null);
  };

  const cancelEditing = () => {
    setEditingId(null);
    setEditAmount('');
    setEditError(null);
    setEditSuccess(null);
    setEditLoading(false);
  };

  const saveAmountEdit = async (purchaseId) => {
    setEditLoading(true);
    setEditError(null);
    setEditSuccess(null);

    try {
      const numValue = parseFloat(editAmount);
      if (isNaN(numValue) || numValue < 0) {
        setEditError('Please enter a valid amount >= 0');
        setEditLoading(false);
        return;
      }

      await adminAxios.patch(
        `${API}/admin/service-purchases/${purchaseId}/amount`,
        { amount: numValue },
        { timeout: 30000 }
      );

      setEditSuccess('Amount updated successfully!');
      setTimeout(() => {
        fetchPurchases();
        cancelEditing();
      }, 1500);
    } catch (err) {
      setEditError(err.response?.data?.message || 'Failed to update');
    } finally {
      setEditLoading(false);
    }
  };

  // ============================================
  // REMOVE CREDITS
  // ============================================

  const openRemoveModal = (purchase) => {
    setRemovingId(purchase.id);
    setRemoveAction('remove');
    setRemoveReason('');
    setIsRemoveModalOpen(true);
  };

  const closeRemoveModal = () => {
    setIsRemoveModalOpen(false);
    setRemovingId(null);
    setRemoveAction('remove');
    setRemoveReason('');
  };

  const confirmRemoveCredits = async () => {
    if (!removingId) return;
    
    try {
      await adminAxios.post(
        `${API}/admin/service-purchases/${removingId}/remove-credits`,
        { action: removeAction, reason: removeReason },
        { timeout: 30000 }
      );
      fetchPurchases();
      closeRemoveModal();
      alert(`Credits ${removeAction === 'refund' ? 'refunded' : 'removed'} successfully!`);
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to remove credits');
    }
  };

  // ============================================
  // TOGGLE STATUS
  // ============================================

  const toggleStatus = async (purchase) => {
    const newStatus = purchase.status === 'success' ? false : true;
    if (!window.confirm(`Are you sure you want to ${newStatus ? 'activate' : 'deactivate'} this purchase?`)) return;

    try {
      await adminAxios.patch(
        `${API}/admin/service-purchases/${purchase.id}/toggle`,
        { is_active: newStatus },
        { timeout: 30000 }
      );
      fetchPurchases();
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to toggle status');
    }
  };

  // ============================================
  // VIEW DETAILS
  // ============================================

  const viewDetails = async (purchaseId) => {
    try {
      const res = await adminAxios.get(`${API}/admin/service-purchases/${purchaseId}`, { timeout: 30000 });
      setSelectedPurchase(res.data.data || res.data);
      setIsModalOpen(true);
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to fetch details');
    }
  };

  // ============================================
  // FORMAT FUNCTIONS
  // ============================================

  const formatDate = (v) => {
    if (!v) return '—';
    return new Date(v).toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  const formatDateOnly = (v) => {
    if (!v) return '—';
    return new Date(v).toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
  };

  const shortId = (id) => {
    if (!id) return '—';
    return String(id).length > 10 ? `${String(id).slice(0, 8)}…` : String(id);
  };

  const formatCurrency = (amount) => {
    return <Amount>₹{Number(amount || 0).toFixed(2)}</Amount>;
  };

  const statusBadge = (status) => {
    const map = {
      success: 'bg-emerald-100 text-emerald-700 border-emerald-200',
      pending: 'bg-yellow-100 text-yellow-700 border-yellow-200',
      failed: 'bg-rose-100 text-rose-700 border-rose-200',
      refunded: 'bg-blue-100 text-blue-700 border-blue-200',
      cancelled: 'bg-gray-100 text-gray-600 border-gray-200',
      inactive: 'bg-rose-100 text-rose-700 border-rose-200',
    };
    return map[status] || 'bg-gray-100 text-gray-600 border-gray-200';
  };

  // ============================================
  // ✅ FIXED: Get Booking Status Display
  // ============================================

  const getBookingStatusDisplay = (booking) => {
    if (!booking) return { label: '—', color: 'gray' };
    
    // ✅ Priority 1: Check completed_at (Booking Complete)
    if (booking.completed_at) {
      return { 
        label: formatDate(booking.completed_at), 
        color: 'emerald',
        icon: CheckCircle
      };
    }
    
    // ✅ Priority 2: Check cancelled_at or cancelled status
    if (booking.status === 'cancelled' || booking.cancelled_at) {
      return { 
        label: 'Cancelled', 
        color: 'rose',
        icon: XCircle
      };
    }
    
    // ✅ Priority 3: Check if rejected
    if (booking.status === 'rejected') {
      return { 
        label: 'Rejected', 
        color: 'rose',
        icon: XCircle
      };
    }
    
    // ✅ Priority 4: Check if payment pending
    if (booking.status === 'payment_pending') {
      return { 
        label: 'Payment Pending', 
        color: 'yellow',
        icon: Clock
      };
    }
    
    // ✅ Priority 5: Check if in progress
    if (booking.status === 'in_progress' || booking.status === 'otp_pending') {
      return { 
        label: 'In Progress', 
        color: 'amber',
        icon: Clock
      };
    }
    
    // ✅ Priority 6: Check if accepted
    if (booking.status === 'accepted') {
      return { 
        label: 'Accepted', 
        color: 'blue',
        icon: CheckCircle
      };
    }
    
    // ✅ Priority 7: Default - pending
    return { 
      label: 'Pending', 
      color: 'yellow',
      icon: Clock
    };
  };

  const getStatusColorClass = (color) => {
    const map = {
      emerald: 'bg-emerald-50 text-emerald-700 border-emerald-200',
      rose: 'bg-rose-50 text-rose-700 border-rose-200',
      yellow: 'bg-yellow-50 text-yellow-700 border-yellow-200',
      amber: 'bg-amber-50 text-amber-700 border-amber-200',
      blue: 'bg-blue-50 text-blue-700 border-blue-200',
      gray: 'bg-gray-50 text-gray-500 border-gray-200',
    };
    return map[color] || map.gray;
  };

  // ============================================
  // PAGINATION
  // ============================================

  const totalPages = Math.ceil(total / pageSize) || 1;

  const handlePageSizeChange = (newSize) => {
    setPageSize(newSize);
    setPage(1);
  };

  // ============================================
  // CLEAR FILTERS
  // ============================================

  const clearFilters = () => {
    setSearch('');
    setSearchInput('');
    setFilterUsed('');
    setFilterService('');
    setFilterDateFrom('');
    setFilterDateTo('');
    setDateFilter('');
    setPage(1);
  };

  const handleSearch = (e) => {
    e.preventDefault();
    setSearch(searchInput.trim());
    setPage(1);
  };

  const initialLoading = loading && purchases.length === 0;
  const refreshing = loading && purchases.length > 0;

  // ============================================
  // MAIN RENDER
  // ============================================

  return (
    <div className="space-y-6 min-w-0 max-w-full overflow-x-hidden">
      {/* Header — Bookings style */}
      <div className="relative overflow-hidden bg-gradient-to-r from-orange-600 via-amber-600 to-orange-600 rounded-2xl p-6 text-white shadow-2xl shadow-orange-500/20 border border-white/10">
        <div className="absolute inset-0 opacity-10">
          <div className="absolute -top-20 -right-20 w-64 h-64 bg-white/20 rounded-full blur-3xl" />
          <div className="absolute -bottom-20 -left-20 w-64 h-64 bg-amber-400/20 rounded-full blur-3xl" />
        </div>
        <div className="relative flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-3 mb-1">
              <div className="p-2 bg-white/20 backdrop-blur-sm rounded-xl border border-white/10">
                <Package className="h-5 w-5" />
              </div>
              <h1 className="text-2xl font-bold">Service Purchases</h1>
            </div>
            <p className="text-orange-100 text-sm">Manage all service credits purchased by users</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="bg-white/20 backdrop-blur-sm px-4 py-2 rounded-xl border border-white/10">
              <span className="text-sm font-medium">
                Total: <span className="font-bold text-white">{(total ?? 0).toLocaleString()}</span>
              </span>
            </div>
            <Can perm="service_purchases.export">
              <button
                type="button"
                onClick={() => downloadAdminFile('/admin/export/service-purchases', 'service_purchases_export.csv')}
                className="px-4 py-2 bg-white/20 backdrop-blur-sm rounded-xl border border-white/10 text-white text-sm font-medium hover:bg-white/30 transition flex items-center gap-2"
              >
                <Download className="h-4 w-4" />
                Export
              </button>
            </Can>
            <button
              type="button"
              onClick={fetchPurchases}
              className="px-4 py-2 bg-white/20 backdrop-blur-sm rounded-xl border border-white/10 text-white text-sm font-medium hover:bg-white/30 transition flex items-center gap-2"
            >
              <RefreshCw className="h-4 w-4" />
              Refresh
            </button>
          </div>
        </div>
      </div>

      {/* Filters — Bookings style */}
      <div className="bg-white rounded-2xl shadow-lg border border-gray-100 p-4">
        <div className="flex flex-wrap items-center gap-2 mb-3">
          <span className="text-xs font-semibold text-gray-500 uppercase tracking-wider flex items-center gap-1 mr-2">
            <Calendar className="h-3.5 w-3.5" />
            Date:
          </span>
          {quickDateFilters.map((filter) => (
            <button
              key={filter.key}
              type="button"
              onClick={() => {
                setDateFilter(filter.key);
                setPage(1);
              }}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-all ${
                dateFilter === filter.key
                  ? 'bg-orange-600 text-white shadow-lg shadow-orange-500/30'
                  : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
              }`}
            >
              {filter.icon} {filter.label}
            </button>
          ))}
          {(filterDateFrom || filterDateTo || filterUsed || filterService || search) && (
            <button
              type="button"
              onClick={clearFilters}
              className="px-3 py-1.5 rounded-lg text-xs font-medium bg-rose-50 text-rose-600 hover:bg-rose-100 transition"
            >
              Clear All ✕
            </button>
          )}
        </div>

        <div className="flex flex-wrap gap-3 items-center">
          <div className="flex items-center gap-2 bg-orange-50 px-3 py-1.5 rounded-xl border border-orange-100">
            <CalendarDays className="h-4 w-4 text-orange-600" />
            <input
              type="date"
              value={filterDateFrom}
              onChange={(e) => {
                setFilterDateFrom(e.target.value);
                setDateFilter('custom');
                setPage(1);
              }}
              className="bg-transparent border-none text-sm focus:ring-0 text-gray-700 w-36"
            />
            <span className="text-gray-400">→</span>
            <input
              type="date"
              value={filterDateTo}
              onChange={(e) => {
                setFilterDateTo(e.target.value);
                setDateFilter('custom');
                setPage(1);
              }}
              className="bg-transparent border-none text-sm focus:ring-0 text-gray-700 w-36"
            />
          </div>

          <div className="flex items-center gap-2 bg-blue-50 px-4 py-2 rounded-xl border border-blue-100">
            <Filter className="h-4 w-4 text-blue-600" />
            <select
              value={filterUsed}
              onChange={(e) => { setFilterUsed(e.target.value); setPage(1); }}
              className="bg-transparent border-none text-sm focus:ring-0 text-gray-700"
            >
              <option value="">All Credits</option>
              <option value="true">Used</option>
              <option value="false">Available</option>
            </select>
          </div>

          <div className="flex items-center gap-2 bg-emerald-50 px-4 py-2 rounded-xl border border-emerald-100">
            <Package className="h-4 w-4 text-emerald-600" />
            <select
              value={filterService}
              onChange={(e) => { setFilterService(e.target.value); setPage(1); }}
              className="bg-transparent border-none text-sm focus:ring-0 text-gray-700 max-w-[180px]"
            >
              <option value="">All Services</option>
              {allServices.map((s) => (
                <option key={s} value={s}>{s}</option>
              ))}
            </select>
          </div>

          <form onSubmit={handleSearch} className="flex gap-2 ml-auto">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-gray-400" />
              <input
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Search by name, phone, email..."
                className="pl-10 pr-4 py-2.5 border border-gray-200 rounded-xl text-sm w-64 focus:ring-2 focus:ring-orange-500 focus:border-transparent bg-gray-50 hover:bg-white transition"
              />
            </div>
            <button type="submit" className="px-5 py-2.5 bg-gradient-to-r from-orange-600 to-amber-600 text-white rounded-xl text-sm font-medium hover:from-orange-700 hover:to-amber-700 transition shadow-lg shadow-orange-500/25">
              Search
            </button>
            {search && (
              <button
                type="button"
                onClick={() => { setSearch(''); setSearchInput(''); setPage(1); }}
                className="px-4 py-2.5 border border-gray-200 rounded-xl text-sm text-gray-600 hover:bg-gray-50 transition"
              >
                Clear
              </button>
            )}
          </form>
        </div>

        {(filterDateFrom || filterDateTo || filterUsed || filterService || search) && (
          <div className="mt-3 pt-3 border-t border-gray-100 flex flex-wrap items-center gap-2">
            <span className="text-xs text-gray-400">Active Filters:</span>
            {filterDateFrom && (
              <span className="inline-flex items-center gap-1 bg-orange-100 text-orange-700 px-2 py-0.5 rounded text-xs">
                From: {new Date(filterDateFrom).toLocaleDateString()}
              </span>
            )}
            {filterDateTo && (
              <span className="inline-flex items-center gap-1 bg-orange-100 text-orange-700 px-2 py-0.5 rounded text-xs">
                To: {new Date(filterDateTo).toLocaleDateString()}
              </span>
            )}
            {filterUsed && (
              <span className="inline-flex items-center gap-1 bg-blue-100 text-blue-700 px-2 py-0.5 rounded text-xs">
                Credit: {filterUsed === 'true' ? 'Used' : 'Available'}
              </span>
            )}
            {filterService && (
              <span className="inline-flex items-center gap-1 bg-emerald-100 text-emerald-700 px-2 py-0.5 rounded text-xs">
                Service: {filterService}
              </span>
            )}
            {search && (
              <span className="inline-flex items-center gap-1 bg-gray-100 text-gray-700 px-2 py-0.5 rounded text-xs">
                Search: {search}
              </span>
            )}
            <span className="text-xs text-gray-400 ml-auto">
              Showing {purchases.length} of {total} purchases
            </span>
          </div>
        )}
      </div>

      {/* Toast messages */}
      {editError && (
        <div className="bg-rose-50 border border-rose-200 rounded-xl p-3.5 text-rose-700 text-sm flex items-center gap-2 animate-slideDown">
          <AlertCircle className="h-4 w-4 flex-shrink-0" />
          {editError}
        </div>
      )}
      {editSuccess && (
        <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-3.5 text-emerald-700 text-sm flex items-center gap-2 animate-slideDown">
          <CheckCircle className="h-4 w-4 flex-shrink-0" />
          {editSuccess}
        </div>
      )}

      {/* Table — Bookings style */}
      {initialLoading ? (
        <div className="flex flex-col items-center justify-center py-20">
          <div className="relative">
            <Loader2 className="animate-spin h-12 w-12 text-orange-600" />
            <div className="absolute inset-0 h-12 w-12 bg-orange-600/20 rounded-full blur-xl animate-pulse" />
          </div>
          <p className="text-gray-500 mt-4 font-medium">Loading purchases...</p>
        </div>
      ) : (
        <div className="relative bg-white rounded-2xl shadow-lg border border-gray-100 p-3 overflow-hidden min-w-0 max-w-full">
          {refreshing && (
            <div className="absolute top-2 right-3 z-10 flex items-center gap-1.5 text-xs text-orange-600 bg-orange-50 px-2 py-1 rounded-lg border border-orange-100">
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              Updating...
            </div>
          )}
          <div className="overflow-x-auto max-w-full overscroll-x-contain">
            <table className="min-w-[1900px] w-max text-sm">
              <thead>
                <tr className="bg-gradient-to-r from-gray-900 via-orange-900 to-gray-900 border-b border-gray-700">
                  <th className="px-2 py-2 text-left text-[10px] font-semibold text-white uppercase tracking-wider border-r border-gray-700/50 whitespace-nowrap">User</th>
                  <th className="px-2 py-2 text-left text-[10px] font-semibold text-white uppercase tracking-wider border-r border-gray-700/50 whitespace-nowrap">Services</th>
                  <th className="px-2 py-2 text-left text-[10px] font-semibold text-white uppercase tracking-wider border-r border-gray-700/50 whitespace-nowrap">Amt<AmountToggle className="ml-1" /></th>
                  <th className="px-2 py-2 text-left text-[10px] font-semibold text-white uppercase tracking-wider border-r border-gray-700/50 whitespace-nowrap">GST<AmountToggle className="ml-1" /></th>
                  <th className="px-2 py-2 text-left text-[10px] font-semibold text-white uppercase tracking-wider border-r border-gray-700/50 whitespace-nowrap">Discount<AmountToggle className="ml-1" /></th>
                  <th className="px-2 py-2 text-left text-[10px] font-semibold text-white uppercase tracking-wider border-r border-gray-700/50 whitespace-nowrap">Total<AmountToggle className="ml-1" /></th>
                  <th className="px-2 py-2 text-left text-[10px] font-semibold text-white uppercase tracking-wider border-r border-gray-700/50 whitespace-nowrap">Status</th>
                  <th className="px-2 py-2 text-left text-[10px] font-semibold text-white uppercase tracking-wider border-r border-gray-700/50 whitespace-nowrap">Used</th>
                  <th className="px-2 py-2 text-left text-[10px] font-semibold text-white uppercase tracking-wider border-r border-gray-700/50 whitespace-nowrap">Used At</th>
                  <th className="px-2 py-2 text-left text-[10px] font-semibold text-white uppercase tracking-wider border-r border-gray-700/50 whitespace-nowrap">Purchased</th>
                  <th className="px-2 py-2 text-left text-[10px] font-semibold text-white uppercase tracking-wider border-r border-gray-700/50 whitespace-nowrap">Order</th>
                  <th className="px-2 py-2 text-left text-[10px] font-semibold text-white uppercase tracking-wider border-r border-gray-700/50 whitespace-nowrap">Booking</th>
                  <th className="px-2 py-2 text-left text-[10px] font-semibold text-white uppercase tracking-wider border-r border-gray-700/50 whitespace-nowrap">Booking End</th>
                  <th className="px-2 py-2 text-left text-[10px] font-semibold text-white uppercase tracking-wider whitespace-nowrap">Actions</th>
                </tr>
              </thead>
              <tbody>
              {purchases.length === 0 ? (
                <tr>
                  <td colSpan="14" className="px-2 py-8 text-center">
                    <div className="flex flex-col items-center gap-1.5">
                      <Package className="h-10 w-10 text-gray-300" />
                      <p className="text-gray-400 font-medium text-sm">No service purchases found</p>
                      <p className="text-gray-300 text-xs">Try adjusting your search or filter</p>
                    </div>
                  </td>
                </tr>
              ) : (
                purchases.map((p, index) => {
                  // ✅ FIXED: Get booking status display
                  const bookingStatus = getBookingStatusDisplay(p.booking);
                  const StatusIcon = bookingStatus.icon;
                  
                  return (
                    <tr 
                      key={p.id} 
                      className={`transition-colors border-b border-gray-100 hover:bg-orange-50/70 ${
                        index % 2 === 0 ? 'bg-white' : 'bg-slate-50'
                      }`}
                    >
                      <td className="px-2 py-2 border-r border-gray-100 whitespace-nowrap">
                        <div 
                          className="flex items-center gap-3 cursor-pointer"
                          onClick={() => navigateToUser(p.user?.id)}
                        >
                          {p.user?.profile_photo ? (
                            <img
                              src={p.user.profile_photo}
                              className="w-10 h-10 rounded-full object-cover border-2 border-purple-100 group-hover:border-purple-400 transition-all duration-300"
                              alt={p.user.name}
                            />
                          ) : (
                            <div className="w-10 h-10 rounded-full bg-gradient-to-br from-purple-100 to-indigo-100 flex items-center justify-center text-purple-700 font-medium text-sm border-2 border-purple-100 group-hover:border-purple-400 group-hover:scale-110 transition-all duration-300">
                              {p.user?.name?.[0]?.toUpperCase() || 'U'}
                            </div>
                          )}
                          <div className="min-w-0">
                            <p className="font-medium text-gray-900 group-hover:text-orange-600 transition-colors duration-300 flex items-center gap-1 text-xs">
                              {p.user?.name || 'N/A'}
                              <ExternalLink className="h-3 w-3 opacity-0 group-hover:opacity-100 transition-all duration-300" />
                            </p>
                            <p className="text-xs text-gray-500">{p.user?.phone || 'N/A'}</p>
                            {p.user?.city && p.user.city !== 'N/A' && (
                              <p className="text-[11px] text-gray-400 flex items-center gap-0.5">
                                <MapPin className="h-3 w-3" /> {p.user.city}
                              </p>
                            )}
                          </div>
                        </div>
                      </td>
                      <td className="px-2 py-2 border-r border-gray-100">
                        <div className="flex flex-wrap gap-1.5 max-w-[220px]">
                          {(p.services || []).slice(0, 2).map((s, i) => (
                            <span key={i} className="px-2 py-0.5 bg-orange-50 text-orange-700 rounded-full text-[10px] font-medium border border-orange-100 whitespace-nowrap">
                              {s.name || s.service_key || 'Service'}
                            </span>
                          ))}
                          {(p.services || []).length > 2 && (
                            <span className="text-xs text-gray-400 bg-gray-100 px-2 py-1 rounded-full">
                              +{(p.services || []).length - 2} more
                            </span>
                          )}
                          {!(p.services || []).length && (
                            <span className="text-xs text-gray-400">—</span>
                          )}
                        </div>
                        {p.service_count > 0 && (
                          <p className="text-[11px] text-gray-400 mt-1">{p.service_count} service(s)</p>
                        )}
                      </td>
                      <td className="px-2 py-2 border-r border-gray-100 font-medium text-gray-700 whitespace-nowrap">{formatCurrency(p.amount_without_gst || p.amount / 1.18)}</td>
                      <td className="px-2 py-2 border-r border-gray-100 text-gray-500 whitespace-nowrap">{formatCurrency(p.gst || p.amount - (p.amount / 1.18))}</td>
                      <td className="px-2 py-2 border-r border-gray-100 whitespace-nowrap">
                        {Number(p.discount_percent) > 0 ? (
                          <div>
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-semibold bg-amber-50 text-amber-700 border border-amber-200">
                              {Number(p.discount_percent)}% OFF
                            </span>
                            {p.discount_amount != null && (
                              <p className="text-[11px] text-amber-600 mt-0.5">−{formatCurrency(p.discount_amount)}</p>
                            )}
                          </div>
                        ) : (
                          <span className="text-xs text-gray-400">—</span>
                        )}
                      </td>
                      <td className="px-2 py-2 border-r border-gray-100 font-semibold text-emerald-600 whitespace-nowrap">
                        {formatCurrency(p.amount)}
                        {Number(p.original_amount) > Number(p.amount) && (
                          <p className="text-[11px] text-gray-400 line-through font-normal">{formatCurrency(p.original_amount)}</p>
                        )}
                      </td>
                      <td className="px-2 py-2 border-r border-gray-100 whitespace-nowrap">
                        <span className={`px-3 py-1 rounded-full text-xs font-medium ${statusBadge(p.status)} border`}>
                          {p.status || 'success'}
                        </span>
                      </td>
                      <td className="px-2 py-2 border-r border-gray-100 whitespace-nowrap">
                        {p.is_used ? (
                          <span className="text-emerald-600 flex items-center gap-1.5 bg-emerald-50 px-3 py-1 rounded-full text-xs font-medium w-fit">
                            <CheckCircle className="h-3.5 w-3.5" /> Used
                          </span>
                        ) : (
                          <span className="text-amber-600 flex items-center gap-1.5 bg-amber-50 px-3 py-1 rounded-full text-xs font-medium w-fit">
                            <AlertCircle className="h-3.5 w-3.5" /> Available
                          </span>
                        )}
                      </td>
                      <td className="px-2 py-2 border-r border-gray-100 whitespace-nowrap">
                        {p.is_used || p.used_at ? (
                          <div className="flex items-start gap-1.5 text-xs text-gray-700">
                            <Clock className="h-3.5 w-3.5 text-emerald-500 mt-0.5 flex-shrink-0" />
                            <div>
                              <p className="font-medium text-emerald-700">{formatDate(p.used_at || p.booking?.created_at)}</p>
                              {p.used_reason && (
                                <p className="text-[11px] text-gray-400 mt-0.5 max-w-[160px] truncate" title={p.used_reason}>
                                  {p.used_reason}
                                </p>
                              )}
                            </div>
                          </div>
                        ) : (
                          <span className="text-xs text-gray-400">—</span>
                        )}
                      </td>
                      <td className="px-2 py-2 border-r border-gray-100 whitespace-nowrap">
                        <div className="flex items-start gap-1.5 text-xs text-gray-700">
                          <Calendar className="h-3.5 w-3.5 text-purple-500 mt-0.5 flex-shrink-0" />
                          <div>
                            <p className="font-medium">{formatDate(p.purchased_at || p.completed_at || p.created_at)}</p>
                            {p.created_at && p.completed_at && p.created_at !== p.completed_at && (
                              <p className="text-[11px] text-gray-400 mt-0.5">Created: {formatDateOnly(p.created_at)}</p>
                            )}
                          </div>
                        </div>
                      </td>
                      <td className="px-2 py-2 border-r border-gray-100 whitespace-nowrap">
                        <p className="text-xs font-medium text-gray-800 capitalize">{p.provider || 'cashfree'}</p>
                        <p className="text-[11px] text-gray-500 font-mono" title={p.provider_order_id || ''}>
                          {shortId(p.provider_order_id)}
                        </p>
                        {p.provider_payment_id && (
                          <p className="text-[11px] text-gray-400 font-mono" title={p.provider_payment_id}>
                            Pay: {shortId(p.provider_payment_id)}
                          </p>
                        )}
                      </td>
                      <td className="px-2 py-2 border-r border-gray-100 whitespace-nowrap">
                        {p.booking ? (
                          <div className="text-xs">
                            <p className="font-medium text-indigo-700">{p.booking.kopartner_name}</p>
                            <p className="text-gray-500 capitalize">{p.booking.status}</p>
                            <p className="text-gray-400">
                              {p.booking.preferred_date || '—'} {p.booking.preferred_time || ''}
                            </p>
                          </div>
                        ) : (
                          <span className="text-xs text-gray-400">No booking</span>
                        )}
                      </td>
                      <td className="px-2 py-2 border-r border-gray-100 whitespace-nowrap">
                        {p.booking ? (
                          <span className={`px-3 py-1 rounded-full text-xs font-medium border inline-flex items-center gap-1.5 ${getStatusColorClass(bookingStatus.color)}`}>
                            {StatusIcon && <StatusIcon className="h-3.5 w-3.5" />}
                            {bookingStatus.label}
                          </span>
                        ) : (
                          <span className="text-xs text-gray-400">—</span>
                        )}
                      </td>
                      <td className="px-2 py-2">
                        <div className="flex items-center justify-center gap-1 flex-nowrap">
                          <button
                            onClick={() => viewDetails(p.id)}
                            className="p-1.5 rounded-lg hover:bg-indigo-50 text-indigo-600 transition border border-transparent hover:border-indigo-200 flex-shrink-0"
                            title="View Details"
                          >
                            <Eye className="h-4 w-4" />
                          </button>

                          {p.is_used && p.status === 'success' && (
                            <Can perm="service_purchases.edit">
                              <button
                                onClick={() => {
                                  if (window.confirm(
                                    `Are you sure you want to make this credit available again?\n\n` +
                                    `This will cancel the associated booking and make the credit available for new bookings.`
                                  )) {
                                    makeCreditAvailable(p.id);
                                  }
                                }}
                                className="p-2 hover:bg-emerald-50 text-emerald-500 rounded-lg transition-all duration-200 hover:scale-110"
                                title="Make Available"
                              >
                                <RotateCw className="h-4 w-4" />
                              </button>
                            </Can>
                          )}

                          {editingId === p.id ? (
                            <div className="flex items-center gap-1 bg-orange-50 p-1 rounded-lg border border-orange-200">
                              <input
                                type="number"
                                value={editAmount}
                                onChange={(e) => setEditAmount(e.target.value)}
                                className="w-20 px-2 py-1 text-sm border rounded-lg bg-white text-center focus:outline-none focus:ring-2 focus:ring-orange-400"
                                autoFocus
                                step="0.01"
                                min="0"
                              />
                              <button
                                onClick={() => saveAmountEdit(p.id)}
                                disabled={editLoading}
                                className="p-1.5 rounded-lg bg-emerald-500 text-white hover:bg-emerald-600 disabled:opacity-50 transition-all duration-200"
                              >
                                {editLoading ? (
                                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                ) : (
                                  <Save className="h-3.5 w-3.5" />
                                )}
                              </button>
                              <button
                                onClick={cancelEditing}
                                className="p-1.5 rounded-lg bg-gray-200 hover:bg-gray-300 transition-all duration-200"
                              >
                                <X className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          ) : (
                            <Can perm="service_purchases.edit">
                              <button
                                onClick={() => startEditing(p)}
                                className="p-2 hover:bg-orange-50 text-orange-600 rounded-lg transition-all duration-200"
                                title="Edit Amount"
                              >
                                <Edit2 className="h-4 w-4" />
                              </button>
                            </Can>
                          )}

                          {!p.is_used && p.status === 'success' && (
                            <Can perm="service_purchases.edit">
                              <button
                                onClick={() => openRemoveModal(p)}
                                className="p-2 hover:bg-rose-50 text-rose-500 rounded-lg transition-all duration-200"
                                title="Remove Credits"
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                            </Can>
                          )}

                          <Can perm="service_purchases.edit">
                            <button
                              onClick={() => toggleStatus(p)}
                              className={`p-2 rounded-lg transition-all duration-200 hover:scale-110 ${
                                p.status === 'success'
                                  ? 'hover:bg-amber-50 text-amber-500'
                                  : 'hover:bg-emerald-50 text-emerald-500'
                              }`}
                              title={p.status === 'success' ? 'Deactivate' : 'Activate'}
                            >
                              {p.status === 'success' ? (
                                <XCircle className="h-4 w-4" />
                              ) : (
                                <CheckCircle className="h-4 w-4" />
                              )}
                            </button>
                          </Can>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

          {/* Pagination — Bookings style */}
          <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 border-t border-gray-200 bg-gradient-to-r from-gray-50 to-gray-100">
            <div className="flex items-center gap-2">
              <span className="text-xs text-gray-500">
                <span className="font-medium text-gray-700">{purchases.length}</span> of{' '}
                <span className="font-medium text-gray-700">{(total ?? 0).toLocaleString()}</span>
              </span>
              <div className="flex items-center gap-1">
                <span className="text-[10px] text-gray-400 flex items-center gap-0.5">
                  <Settings className="h-3 w-3" />
                </span>
                <select
                  value={pageSize}
                  onChange={(e) => handlePageSizeChange(Number(e.target.value))}
                  className="px-1.5 py-1 border border-gray-300 rounded-lg text-[10px] bg-white focus:ring-2 focus:ring-orange-500 focus:border-transparent cursor-pointer hover:border-orange-400 transition"
                >
                  {pageSizeOptions.map((size) => (
                    <option key={size} value={size}>{size}</option>
                  ))}
                </select>
              </div>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="text-[10px] text-gray-400">
                Page {page} of {Math.max(1, totalPages)}
              </span>
              <button
                type="button"
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                disabled={page <= 1}
                className="flex items-center gap-0.5 px-2 py-1 border border-gray-300 rounded-lg text-[10px] disabled:opacity-40 hover:bg-white transition bg-white shadow-sm"
              >
                <ChevronLeft className="h-3.5 w-3.5" /> Prev
              </button>
              <button
                type="button"
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                disabled={page >= totalPages}
                className="flex items-center gap-0.5 px-2 py-1 border border-gray-300 rounded-lg text-[10px] disabled:opacity-40 hover:bg-white transition bg-white shadow-sm"
              >
                Next <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Detail Modal — orange header */}
      {isModalOpen && selectedPurchase && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm" onClick={() => setIsModalOpen(false)}>
          <div className="relative max-w-3xl w-full mx-4 max-h-[90vh] overflow-y-auto bg-white rounded-2xl shadow-2xl animate-slideUp" onClick={(e) => e.stopPropagation()}>
            <div className="sticky top-0 bg-gradient-to-r from-orange-600 to-amber-600 px-6 py-5 flex items-center justify-between rounded-t-2xl z-10">
              <div>
                <h3 className="text-white font-bold text-xl flex items-center gap-2">
                  <Package className="h-5 w-5" />
                  Purchase Details
                </h3>
                <p className="text-orange-100 text-sm mt-0.5 font-mono">Txn: {selectedPurchase.id}</p>
              </div>
              <button onClick={() => setIsModalOpen(false)} className="text-white hover:text-gray-200 transition-all duration-200 p-2 hover:bg-white/10 rounded-lg">
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="p-6 space-y-4">
              {/* Purchase timing highlight */}
              <div className="bg-gradient-to-r from-indigo-50 to-purple-50 border border-indigo-100 rounded-xl p-4">
                <h4 className="font-semibold text-gray-700 mb-3 flex items-center gap-2">
                  <Clock className="h-4 w-4 text-indigo-500" />
                  When purchased
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-sm">
                  <p><span className="text-gray-500 block text-xs">Purchased At</span> <span className="font-semibold text-indigo-700">{formatDate(selectedPurchase.purchased_at || selectedPurchase.completed_at || selectedPurchase.created_at)}</span></p>
                  <p><span className="text-gray-500 block text-xs">Credit Used At</span> <span className="font-semibold text-emerald-700">{formatDate(selectedPurchase.used_at || selectedPurchase.booking?.created_at)}</span></p>
                  <p><span className="text-gray-500 block text-xs">Created At</span> <span className="font-medium">{formatDate(selectedPurchase.created_at)}</span></p>
                  <p><span className="text-gray-500 block text-xs">Payment Completed</span> <span className="font-medium">{formatDate(selectedPurchase.completed_at)}</span></p>
                  <p><span className="text-gray-500 block text-xs">Order Expires</span> <span className="font-medium">{formatDate(selectedPurchase.expires_at)}</span></p>
                  {selectedPurchase.used_reason && (
                    <p className="sm:col-span-3"><span className="text-gray-500 block text-xs">Used Reason</span> <span className="font-medium">{selectedPurchase.used_reason}</span></p>
                  )}
                  {selectedPurchase.booking?.completed_at && (
                    <p className="sm:col-span-3"><span className="text-gray-500 block text-xs">Booking Completed At</span> <span className="font-semibold text-emerald-700">{formatDate(selectedPurchase.booking.completed_at)}</span></p>
                  )}
                </div>
              </div>

              <div 
                className="bg-gradient-to-r from-gray-50 to-purple-50/30 rounded-xl p-4 hover:from-purple-50 hover:to-indigo-50 transition-all duration-300 cursor-pointer border border-transparent hover:border-purple-200"
                onClick={() => navigateToUser(selectedPurchase.user?.id)}
              >
                <h4 className="font-semibold text-gray-700 mb-3 flex items-center gap-2">
                  <User className="h-4 w-4 text-purple-500" />
                  User Information
                  <ExternalLink className="h-3 w-3 text-purple-400 ml-auto" />
                </h4>
                <div className="grid grid-cols-2 gap-3 text-sm">
                  <p><span className="text-gray-500">Name:</span> <span className="font-medium">{selectedPurchase.user?.name || 'N/A'}</span></p>
                  <p><span className="text-gray-500">Phone:</span> <span className="font-medium">{selectedPurchase.user?.phone || 'N/A'}</span></p>
                  <p><span className="text-gray-500">Email:</span> <span className="font-medium break-all">{selectedPurchase.user?.email || 'N/A'}</span></p>
                  <p><span className="text-gray-500">City:</span> <span className="font-medium">{selectedPurchase.user?.city || 'N/A'}</span></p>
                  <p><span className="text-gray-500">Pincode:</span> <span className="font-medium">{selectedPurchase.user?.pincode || '—'}</span></p>
                  <p><span className="text-gray-500">Gender:</span> <span className="font-medium capitalize">{selectedPurchase.user?.gender || '—'}</span></p>
                  <p><span className="text-gray-500">Role:</span> <span className="font-medium capitalize">{selectedPurchase.user?.role || '—'}</span></p>
                  <p><span className="text-gray-500">Active:</span> <span className="font-medium">{selectedPurchase.user?.is_active == null ? '—' : (selectedPurchase.user.is_active ? 'Yes' : 'No')}</span></p>
                  <p><span className="text-gray-500">Phone Verified:</span> <span className="font-medium">{selectedPurchase.user?.is_phone_verified ? 'Yes' : 'No'}</span></p>
                  <p><span className="text-gray-500">Email Verified:</span> <span className="font-medium">{selectedPurchase.user?.is_email_verified ? 'Yes' : 'No'}</span></p>
                  <p><span className="text-gray-500">Country:</span> <span className="font-medium">{selectedPurchase.user?.country_name || selectedPurchase.user?.country_code || '—'}</span></p>
                  <p><span className="text-gray-500">Device:</span> <span className="font-medium">{selectedPurchase.user?.device_type || '—'}</span></p>
                  <p><span className="text-gray-500">Timezone:</span> <span className="font-medium">{selectedPurchase.user?.timezone || '—'}</span></p>
                  <p><span className="text-gray-500">Registered:</span> <span className="font-medium">{formatDate(selectedPurchase.user?.registered_at)}</span></p>
                  <p><span className="text-gray-500">Last Login:</span> <span className="font-medium">{formatDate(selectedPurchase.user?.last_login)}</span></p>
                  <p><span className="text-gray-500">User ID:</span> <span className="font-mono text-xs">{selectedPurchase.user?.id || selectedPurchase.user_id || '—'}</span></p>
                </div>
              </div>

              <div className="bg-gray-50 rounded-xl p-4">
                <h4 className="font-semibold text-gray-700 mb-3 flex items-center gap-2">
                  <Package className="h-4 w-4 text-purple-500" />
                  Services Purchased ({selectedPurchase.service_count || (selectedPurchase.services || []).length || 0})
                </h4>
                <div className="space-y-2">
                  {(selectedPurchase.services || []).length === 0 ? (
                    <p className="text-sm text-gray-400">No services listed</p>
                  ) : (
                    (selectedPurchase.services || []).map((s, i) => (
                      <div key={i} className="flex justify-between text-sm border-b border-gray-200 pb-2 last:border-0 gap-3">
                        <div>
                          <span className="text-gray-700 font-medium">{s.name || s.service_key || 'Service'}</span>
                          {s.service_key && (
                            <span className="block text-[11px] text-gray-400 font-mono">{s.service_key}</span>
                          )}
                          {s.duration && (
                            <span className="block text-[11px] text-gray-400">{s.duration} hr</span>
                          )}
                        </div>
                        <span className="font-medium text-emerald-600 whitespace-nowrap">{formatCurrency(s.rate || s.price || 0)}</span>
                      </div>
                    ))
                  )}
                </div>
              </div>

              <div className="bg-gray-50 rounded-xl p-4">
                <h4 className="font-semibold text-gray-700 mb-3 flex items-center gap-2">
                  <DollarSign className="h-4 w-4 text-purple-500" />
                  Amount Details<AmountToggle className="ml-1" />
                </h4>
                <div className="space-y-2 text-sm">
                  <div className="flex justify-between">
                    <span className="text-gray-500">Amount (Without GST)</span>
                    <span className="font-medium">{formatCurrency(selectedPurchase.amount_without_gst || selectedPurchase.amount / 1.18)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-gray-500">GST ({selectedPurchase.gst_percentage || 18}%)</span>
                    <span className="font-medium">{formatCurrency(selectedPurchase.gst || selectedPurchase.amount - (selectedPurchase.amount / 1.18))}</span>
                  </div>
                  {Number(selectedPurchase.discount_percent) > 0 && (
                    <div className="flex justify-between text-amber-700">
                      <span>Rebook Discount ({Number(selectedPurchase.discount_percent)}%)</span>
                      <span className="font-medium">−{formatCurrency(selectedPurchase.discount_amount || 0)}</span>
                    </div>
                  )}
                  {selectedPurchase.rebook_from_booking_id && (
                    <div className="flex justify-between text-xs text-gray-500">
                      <span>Rebook from booking</span>
                      <span className="font-mono">{String(selectedPurchase.rebook_from_booking_id).slice(0, 8)}…</span>
                    </div>
                  )}
                  <div className="flex justify-between font-semibold text-emerald-600 border-t border-gray-200 pt-2 mt-1">
                    <span>Total Amount</span>
                    <span className="text-lg">{formatCurrency(selectedPurchase.amount)}</span>
                  </div>
                </div>
              </div>

              <div className="bg-gray-50 rounded-xl p-4">
                <h4 className="font-semibold text-gray-700 mb-3 flex items-center gap-2">
                  <CreditCard className="h-4 w-4 text-purple-500" />
                  Payment / Gateway
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
                  <p><span className="text-gray-500">Status:</span> <span className={`ml-1 px-2 py-0.5 rounded-full text-xs font-medium ${statusBadge(selectedPurchase.status)} border`}>{selectedPurchase.status}</span></p>
                  <p><span className="text-gray-500">Used:</span> {selectedPurchase.is_used ? '✅ Yes' : '❌ No (Available)'}</p>
                  <p><span className="text-gray-500">Used At:</span> <span className="font-medium">{formatDate(selectedPurchase.used_at || selectedPurchase.booking?.created_at)}</span></p>
                  <p><span className="text-gray-500">Provider:</span> <span className="font-medium capitalize">{selectedPurchase.provider || '—'}</span></p>
                  <p><span className="text-gray-500">Type:</span> <span className="font-medium">{selectedPurchase.type || 'booking'}</span></p>
                  <p className="sm:col-span-2"><span className="text-gray-500">Order ID:</span> <span className="font-mono text-xs break-all">{selectedPurchase.provider_order_id || 'N/A'}</span></p>
                  <p className="sm:col-span-2"><span className="text-gray-500">Payment ID:</span> <span className="font-mono text-xs break-all">{selectedPurchase.provider_payment_id || 'N/A'}</span></p>
                  <p className="sm:col-span-2"><span className="text-gray-500">CF Order:</span> <span className="font-mono text-xs break-all">{selectedPurchase.cf_order_id || 'N/A'}</span></p>
                  <p className="sm:col-span-2"><span className="text-gray-500">Session ID:</span> <span className="font-mono text-xs break-all">{selectedPurchase.payment_session_id || 'N/A'}</span></p>
                  <p className="sm:col-span-2"><span className="text-gray-500">Txn ID:</span> <span className="font-mono text-xs break-all">{selectedPurchase.id}</span></p>
                </div>
              </div>

              {selectedPurchase.booking && (
                <div className="bg-indigo-50 border border-indigo-100 rounded-xl p-4">
                  <h4 className="font-semibold text-gray-700 mb-3 flex items-center gap-2">
                    <Users className="h-4 w-4 text-indigo-500" />
                    Linked Booking
                  </h4>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
                    <p><span className="text-gray-500">Booking ID:</span> <span className="font-mono text-xs break-all">{selectedPurchase.booking.id}</span></p>
                    <p><span className="text-gray-500">Status:</span> <span className="font-medium capitalize">{selectedPurchase.booking.status}</span></p>
                    <p><span className="text-gray-500">Partner:</span> <span className="font-medium">{selectedPurchase.booking.kopartner_name}</span></p>
                    <p><span className="text-gray-500">Partner Phone:</span> <span className="font-medium">{selectedPurchase.booking.kopartner_phone}</span></p>
                    <p><span className="text-gray-500">Partner Email:</span> <span className="font-medium break-all">{selectedPurchase.booking.kopartner_email || '—'}</span></p>
                    <p><span className="text-gray-500">Partner City:</span> <span className="font-medium">{selectedPurchase.booking.kopartner_city || '—'}</span></p>
                    <p><span className="text-gray-500">Preferred Date:</span> <span className="font-medium">{selectedPurchase.booking.preferred_date || '—'}</span></p>
                    <p><span className="text-gray-500">Preferred Time:</span> <span className="font-medium">{selectedPurchase.booking.preferred_time || '—'}</span></p>
                    <p><span className="text-gray-500">Accepted:</span> <span className="font-medium">{formatDate(selectedPurchase.booking.accepted_at)}</span></p>
                    <p><span className="text-gray-500">Started:</span> <span className="font-medium">{formatDate(selectedPurchase.booking.started_at)}</span></p>
                    <p><span className="text-gray-500">Completed:</span> <span className="font-medium">{formatDate(selectedPurchase.booking.completed_at)}</span></p>
                    <p><span className="text-gray-500">Payout Done:</span> <span className="font-medium">{selectedPurchase.booking.payout_done ? 'Yes' : 'No'}</span></p>
                    {selectedPurchase.booking.notes && (
                      <p className="sm:col-span-2"><span className="text-gray-500">Notes:</span> <span className="font-medium">{selectedPurchase.booking.notes}</span></p>
                    )}
                    {selectedPurchase.booking.rating != null && (
                      <p><span className="text-gray-500">Rating:</span> <span className="font-medium">{selectedPurchase.booking.rating}/5</span></p>
                    )}
                    {selectedPurchase.booking.review && (
                      <p className="sm:col-span-2"><span className="text-gray-500">Review:</span> <span className="font-medium">{selectedPurchase.booking.review}</span></p>
                    )}
                  </div>
                </div>
              )}

              {(selectedPurchase.credit_history || []).length > 0 && (
                <div className="bg-gray-50 rounded-xl p-4">
                  <h4 className="font-semibold text-gray-700 mb-3 flex items-center gap-2">
                    <TrendingUp className="h-4 w-4 text-purple-500" />
                    Credit History
                  </h4>
                  <div className="space-y-2">
                    {selectedPurchase.credit_history.map((h) => (
                      <div key={h.id} className="flex justify-between items-start text-sm border-b border-gray-200 pb-2 last:border-0 gap-3">
                        <div>
                          <span className="font-medium capitalize text-gray-800">{h.action}</span>
                          {h.reason && <span className="block text-xs text-gray-500">{h.reason}</span>}
                          <span className="block text-[11px] text-gray-400">{formatDate(h.created_at)}</span>
                        </div>
                        <span className="font-medium text-gray-700 whitespace-nowrap">{formatCurrency(h.amount)}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Remove Credits Modal */}
      {isRemoveModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm" onClick={closeRemoveModal}>
          <div className="relative max-w-md w-full mx-4 bg-white rounded-2xl shadow-2xl animate-slideUp" onClick={(e) => e.stopPropagation()}>
            <div className="bg-gradient-to-r from-rose-600 to-red-600 px-6 py-5 rounded-t-2xl">
              <h3 className="text-white font-bold text-xl flex items-center gap-2">
                <Trash2 className="h-5 w-5" />
                Remove Credits
              </h3>
              <p className="text-rose-200 text-sm mt-0.5">This action cannot be undone</p>
            </div>

            <div className="p-6 space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1.5">Action</label>
                <select
                  value={removeAction}
                  onChange={(e) => setRemoveAction(e.target.value)}
                  className="w-full px-4 py-2.5 border rounded-xl text-sm focus:ring-2 focus:ring-rose-500 focus:border-transparent bg-gray-50 hover:bg-white transition-all duration-300"
                >
                  <option value="remove">Remove Credits</option>
                  <option value="refund">Refund Credits</option>
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1.5">Reason (Optional)</label>
                <textarea
                  value={removeReason}
                  onChange={(e) => setRemoveReason(e.target.value)}
                  placeholder="Enter reason for removing credits..."
                  className="w-full px-4 py-2.5 border rounded-xl text-sm focus:ring-2 focus:ring-rose-500 focus:border-transparent resize-none bg-gray-50 hover:bg-white transition-all duration-300"
                  rows="3"
                />
              </div>

              <div className="flex gap-3 pt-2">
                <button
                  onClick={confirmRemoveCredits}
                  className="flex-1 px-4 py-3 bg-gradient-to-r from-rose-600 to-red-600 text-white rounded-xl hover:shadow-lg hover:scale-105 transition-all duration-300 font-medium"
                >
                  Confirm {removeAction === 'refund' ? 'Refund' : 'Remove'}
                </button>
                <button
                  onClick={closeRemoveModal}
                  className="flex-1 px-4 py-3 bg-gray-100 text-gray-600 rounded-xl hover:bg-gray-200 transition-all duration-300 font-medium"
                >
                  Cancel
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* CSS animations */}
      <style>{`
        @keyframes slideDown {
          from {
            opacity: 0;
            transform: translateY(-10px);
          }
          to {
            opacity: 1;
            transform: translateY(0);
          }
        }
        @keyframes slideUp {
          from {
            opacity: 0;
            transform: translateY(20px) scale(0.95);
          }
          to {
            opacity: 1;
            transform: translateY(0) scale(1);
          }
        }
        .animate-slideDown {
          animation: slideDown 0.3s ease-out;
        }
        .animate-slideUp {
          animation: slideUp 0.3s ease-out;
        }
      `}</style>
    </div>
  );
};

export default ServicePurchases;