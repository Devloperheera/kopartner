import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { 
  ChevronLeft, ChevronRight, Search, Filter, Loader2, 
  Calendar, DollarSign, Eye, FileText, Printer, X,
  Settings, CheckCircle, AlertCircle, User, Phone, MapPin
} from 'lucide-react';
import { adminAxios, API } from '../../utils/adminAxios';

// ============================================
// ✅ USER AVATAR COMPONENT
// ============================================
const UserAvatar = ({ 
  user, 
  size = 'md', 
  color = 'blue', 
  onImageClick, 
  onNavigate 
}) => {
  const photo = user?.profile_photo || user?.profile?.profile_photo || null;
  const name = user?.name || user?.profile?.name || '—';
  const phone = user?.phone || '';
  const userId = user?.id || null;

  const sizeClasses = {
    sm: 'w-6 h-6 text-[10px]',
    md: 'w-8 h-8 text-xs',
    lg: 'w-10 h-10 text-sm',
    xl: 'w-12 h-12 text-base'
  };

  const colorClasses = {
    blue: 'from-blue-100 to-blue-200 text-blue-700 border-blue-200 ring-blue-400',
    purple: 'from-purple-100 to-purple-200 text-purple-700 border-purple-200 ring-purple-400',
    emerald: 'from-emerald-100 to-emerald-200 text-emerald-700 border-emerald-200 ring-emerald-400',
    amber: 'from-amber-100 to-amber-200 text-amber-700 border-amber-200 ring-amber-400',
    rose: 'from-rose-100 to-rose-200 text-rose-700 border-rose-200 ring-rose-400'
  };

  const handleImageClick = (e) => {
    e.stopPropagation();
    if (photo && onImageClick) {
      onImageClick(photo, name);
    }
  };

  const handleNavigate = (e) => {
    e.stopPropagation();
    console.log('🔍 UserAvatar clicked:', { userId, name });
    if (userId && onNavigate) {
      onNavigate(userId, name);
    } else {
      console.warn('⚠️ Cannot navigate - missing userId or onNavigate');
    }
  };

  return (
    <div className="flex items-center gap-2">
      {/* Avatar */}
      <div 
        className={`rounded-full border-2 overflow-hidden cursor-pointer hover:ring-2 hover:ring-${color}-400 transition-all flex-shrink-0 group relative ${sizeClasses[size]} ${colorClasses[color]}`}
        onClick={handleImageClick}
        title={photo ? "Click to view photo" : "No photo available"}
      >
        {photo ? (
          <>
            <img 
              src={photo} 
              alt={name} 
              className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-300"
              onError={(e) => {
                e.target.style.display = 'none';
                const parent = e.target.parentElement;
                parent.className = `rounded-full bg-gradient-to-br ${colorClasses[color]} flex items-center justify-center font-bold ${sizeClasses[size]} border-2 flex-shrink-0 cursor-pointer`;
                parent.textContent = (name || '?')[0]?.toUpperCase();
              }}
            />
            <div className="absolute inset-0 bg-black/30 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center rounded-full">
              <Eye className="h-3 w-3 text-white" />
            </div>
          </>
        ) : (
          <div className={`w-full h-full bg-gradient-to-br ${colorClasses[color]} flex items-center justify-center font-bold`}>
            {(name || '?')[0]?.toUpperCase()}
          </div>
        )}
      </div>

      {/* User Info */}
      <div>
        <button 
          onClick={handleNavigate}
          className={`font-medium text-gray-900 hover:text-${color}-600 hover:underline transition text-left group flex items-center gap-1`}
          title={`View ${name} Details`}
          type="button"
        >
          {name}
          <span className={`text-xs text-${color}-400 opacity-0 group-hover:opacity-100 transition`}>→</span>
        </button>
        {phone && <div className="text-xs text-gray-400">{phone}</div>}
      </div>
    </div>
  );
};

// ============================================
// 📄 STATUS BADGE COMPONENT
// ============================================
const StatusBadge = ({ status, type = 'booking' }) => {
  const statusMap = {
    booking: {
      pending: 'bg-yellow-100 text-yellow-700 border-yellow-200',
      accepted: 'bg-blue-100 text-blue-700 border-blue-200',
      completed: 'bg-emerald-100 text-emerald-700 border-emerald-200',
      rejected: 'bg-rose-100 text-rose-700 border-rose-200',
      cancelled: 'bg-gray-100 text-gray-600 border-gray-200',
      payment_pending: 'bg-amber-100 text-amber-700 border-amber-200',
    },
    payment: {
      success: 'bg-emerald-100 text-emerald-700 border-emerald-200',
      pending: 'bg-yellow-100 text-yellow-700 border-yellow-200',
      failed: 'bg-rose-100 text-rose-700 border-rose-200',
    }
  };

  const colors = type === 'payment' ? statusMap.payment : statusMap.booking;
  const colorClass = colors[status] || 'bg-gray-100 text-gray-600 border-gray-200';

  return (
    <span className={`px-2.5 py-1 rounded-full text-xs font-medium border ${colorClass}`}>
      {status?.toUpperCase() || '—'}
    </span>
  );
};

// ============================================
// 🎯 SKELETON LOADER
// ============================================
const SkeletonRow = () => (
  <tr>
    {[...Array(8)].map((_, i) => (
      <td key={i} className="px-4 py-3">
        <div className="h-6 bg-gray-200 rounded animate-pulse"></div>
      </td>
    ))}
  </tr>
);

// ============================================
// 📦 MAIN COMPONENT
// ============================================
const BookingsPage = ({ setActiveTab, setSelectedUserId }) => {
  // ===== STATE =====
  const [bookings, setBookings] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [statusFilter, setStatusFilter] = useState('');
  const [payoutFilter, setPayoutFilter] = useState('');
  const [search, setSearch] = useState('');
  const [searchInput, setSearchInput] = useState('');
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState({});
  const [error, setError] = useState(null);
  
  // Modal States
  const [isImageModalOpen, setIsImageModalOpen] = useState(false);
  const [selectedImage, setSelectedImage] = useState(null);
  const [selectedUserName, setSelectedUserName] = useState('');
  
  const [isInvoiceModalOpen, setIsInvoiceModalOpen] = useState(false);
  const [invoiceData, setInvoiceData] = useState(null);
  const [invoiceLoading, setInvoiceLoading] = useState(false);

  // ===== PAGE SIZE OPTIONS =====
  const pageSizeOptions = useMemo(() => [10, 25, 50, 100, 200], []);

  // ===== FETCH BOOKINGS =====
  const fetchBookings = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (statusFilter) params.append('status', statusFilter);
      if (payoutFilter) params.append('payout_done', payoutFilter);
      if (search) params.append('search', search);
      params.append('page', page);
      params.append('page_size', pageSize);

      const res = await adminAxios.get(`${API}/admin/bookings?${params}`);
      const payload = res.data.data || {};
      const bookingsList = payload.bookings || (Array.isArray(payload) ? payload : []);

      // Transform data
      const transformedBookings = bookingsList.map(booking => ({
        ...booking,
        hirer: {
          ...booking.hirer,
          profile_photo: booking.hirer?.profile_photo || 
                        booking.hirer?.profile?.profile_photo || 
                        null
        },
        provider: {
          ...booking.provider,
          profile_photo: booking.provider?.profile_photo || 
                        booking.provider?.profile?.profile_photo || 
                        null
        }
      }));
      
      setBookings(transformedBookings);
      setTotal(payload.total ?? res.data.pagination?.total ?? 0);
    } catch (err) {
      console.error('❌ Failed to fetch bookings:', err);
      setError('Failed to load bookings. Please try again.');
    } finally {
      setLoading(false);
    }
  }, [page, pageSize, statusFilter, payoutFilter, search]);

  // ===== EFFECTS =====
  useEffect(() => {
    fetchBookings();
  }, [fetchBookings]);

  // Reset page when filters change
  useEffect(() => {
    setPage(1);
  }, [pageSize, statusFilter, payoutFilter, search]);

  // ===== HANDLERS =====
  const handleSearch = (e) => { 
    e.preventDefault(); 
    setSearch(searchInput.trim()); 
  };

  const clearSearch = () => {
    setSearch('');
    setSearchInput('');
    setPage(1);
  };

  const clearAllFilters = () => {
    setStatusFilter('');
    setPayoutFilter('');
    setSearch('');
    setSearchInput('');
    setPage(1);
  };

  // ============================================
  // ✅ CRITICAL: NAVIGATION TO USER DETAIL
  // ============================================
  const navigateToUserDetail = useCallback((userId, userName) => {
    console.log('🔍 Navigating to user detail:', { userId, userName });
    
    if (!userId) {
      console.warn('⚠️ No user ID provided');
      // Show user feedback
      alert('User ID not found!');
      return;
    }

    // ✅ Check if props are available
    console.log('📦 Props check:', { 
      setActiveTab: typeof setActiveTab, 
      setSelectedUserId: typeof setSelectedUserId 
    });

    // ✅ Method 1: Try using props (from AdminPanel)
    if (typeof setActiveTab === 'function' && typeof setSelectedUserId === 'function') {
      console.log('✅ Using props to navigate');
      try {
        setActiveTab('user-detail');
        setSelectedUserId(userId);
        console.log('✅ Navigation successful via props');
        return;
      } catch (err) {
        console.error('❌ Props navigation failed:', err);
      }
    }

    // ✅ Method 2: Try React Router navigation
    try {
      const navigate = window?.__reactRouterNavigate;
      if (typeof navigate === 'function') {
        console.log('✅ Using React Router navigate');
        navigate(`/admin/users/${userId}`);
        return;
      }
    } catch (err) {
      console.warn('React Router navigation not available');
    }

    // ✅ Method 3: Fallback to URL navigation
    console.log('🔄 Using URL fallback navigation');
    const url = `/admin/users/${userId}`;
    console.log('📍 Redirecting to:', url);
    window.location.href = url;
  }, [setActiveTab, setSelectedUserId]);

  // ===== PAYOUT =====
  const markPayout = useCallback(async (bookingId) => {
    if (!window.confirm('Mark this booking as paid out to the KoPartner?')) return;
    
    setActionLoading(prev => ({ ...prev, [bookingId]: true }));
    
    try {
      await adminAxios.post(`${API}/admin/bookings/${bookingId}/payout`);
      // toast.success('Payout marked successfully!');
      fetchBookings();
    } catch (err) {
      console.error('❌ Payout error:', err);
      alert(err.response?.data?.message || 'Failed to mark payout');
    } finally {
      setActionLoading(prev => ({ ...prev, [bookingId]: false }));
    }
  }, [fetchBookings]);

  // ===== IMAGE MODAL =====
  const openImageModal = useCallback((imageUrl, userName) => {
    if (imageUrl) {
      setSelectedImage(imageUrl);
      setSelectedUserName(userName || 'User');
      setIsImageModalOpen(true);
    }
  }, []);

  const closeImageModal = useCallback(() => {
    setIsImageModalOpen(false);
    setSelectedImage(null);
    setSelectedUserName('');
  }, []);

  // ===== INVOICE =====
  const generateInvoice = useCallback(async (booking) => {
    setInvoiceLoading(true);
    try {
      const amount = Number(booking.amount || 0);
      const gst = amount * 0.18;
      const total = amount + gst;

      setInvoiceData({
        booking: booking,
        hirer: booking.hirer,
        provider: booking.provider,
        amount: amount,
        gst: gst,
        total: total,
        generatedAt: new Date().toISOString()
      });

      setIsInvoiceModalOpen(true);
    } catch (err) {
      console.error('❌ Invoice error:', err);
      alert('Failed to generate invoice. Please try again.');
    } finally {
      setInvoiceLoading(false);
    }
  }, []);

  // ===== PDF DOWNLOAD =====
  const downloadPDF = useCallback(() => {
    if (!invoiceData) return;

    const { booking, hirer, provider, amount, gst, total, generatedAt } = invoiceData;

    // Sanitize function for XSS prevention
    const sanitize = (str) => {
      if (!str) return 'N/A';
      const div = document.createElement('div');
      div.textContent = str;
      return div.innerHTML;
    };

    const invoiceHTML = `
      <!DOCTYPE html>
      <html>
      <head>
        <meta charset="UTF-8">
        <title>Invoice - Booking</title>
        <style>
          * { margin: 0; padding: 0; box-sizing: border-box; }
          body { font-family: 'Arial', sans-serif; background: #f8f9fa; display: flex; justify-content: center; padding: 40px 20px; }
          .invoice { max-width: 800px; width: 100%; background: white; border-radius: 16px; box-shadow: 0 10px 40px rgba(0,0,0,0.1); overflow: hidden; }
          .invoice-header { background: linear-gradient(135deg, #7c3aed, #4f46e5); padding: 30px 40px; color: white; display: flex; justify-content: space-between; align-items: center; }
          .invoice-header h1 { font-size: 28px; font-weight: 700; letter-spacing: 1px; }
          .invoice-header .subtitle { font-size: 14px; opacity: 0.8; margin-top: 4px; }
          .invoice-header .invoice-id { text-align: right; font-size: 14px; opacity: 0.9; }
          .invoice-header .invoice-id span { display: block; font-weight: 600; font-size: 18px; margin-top: 4px; opacity: 1; }
          .invoice-body { padding: 30px 40px; }
          .section { background: #f8fafc; border-radius: 12px; padding: 20px; margin-bottom: 20px; border: 1px solid #e2e8f0; }
          .section h3 { font-size: 14px; color: #64748b; margin-bottom: 12px; font-weight: 600; text-transform: uppercase; letter-spacing: 0.5px; }
          .section .row { display: flex; justify-content: space-between; padding: 6px 0; border-bottom: 1px solid #e2e8f0; }
          .section .row:last-child { border-bottom: none; }
          .section .label { color: #94a3b8; font-size: 14px; }
          .section .value { color: #1e293b; font-size: 14px; font-weight: 500; }
          .total-row { background: #f1f5f9; padding: 16px 20px; border-radius: 8px; display: flex; justify-content: space-between; align-items: center; margin-top: 12px; }
          .total-row .label { font-size: 16px; font-weight: 600; color: #1e293b; }
          .total-row .value { font-size: 20px; font-weight: 700; color: #059669; }
          .avatar { width: 40px; height: 40px; border-radius: 50%; background: #e2e8f0; display: inline-flex; align-items: center; justify-content: center; font-weight: 600; color: #475569; margin-right: 10px; }
          .user-info { display: flex; align-items: center; }
          .user-details { font-size: 14px; }
          .user-details .name { font-weight: 600; color: #1e293b; }
          .user-details .contact { color: #94a3b8; font-size: 12px; }
          .footer { border-top: 1px solid #e2e8f0; padding: 20px 40px; text-align: center; font-size: 13px; color: #94a3b8; background: #fafbfc; }
          .footer .brand { color: #7c3aed; font-weight: 600; }
          .status-badge { display: inline-block; padding: 4px 12px; border-radius: 20px; font-size: 12px; font-weight: 600; }
          .status-success { background: #d1fae5; color: #065f46; }
          .status-pending { background: #fef3c7; color: #92400e; }
          .status-completed { background: #d1fae5; color: #065f46; }
          .status-accepted { background: #dbeafe; color: #1e40af; }
          @media print { body { background: white; padding: 0; } .invoice { box-shadow: none; border-radius: 0; } }
        </style>
      </head>
      <body>
        <div class="invoice">
          <div class="invoice-header">
            <div>
              <h1>🧾 Invoice</h1>
              <div class="subtitle">Booking Receipt</div>
            </div>
            <div class="invoice-id">
              Invoice ID
              <span>INV-${sanitize(booking?.id?.slice(0, 8))}</span>
            </div>
          </div>

          <div class="invoice-body">
            <div class="section">
              <h3>📋 Booking Details</h3>
              <div class="row"><span class="label">Booking ID</span><span class="value">${sanitize(booking?.id)}</span></div>
              <div class="row"><span class="label">Service</span><span class="value">${sanitize(booking?.service)}</span></div>
              <div class="row"><span class="label">Date</span><span class="value">${sanitize(booking?.date)}</span></div>
              <div class="row"><span class="label">Time</span><span class="value">${sanitize(booking?.time)}</span></div>
              <div class="row"><span class="label">Hours</span><span class="value">${booking?.hours || 0}h</span></div>
              <div class="row"><span class="label">Status</span><span class="value"><span class="status-badge status-${sanitize(booking?.status)}">${sanitize(booking?.status?.toUpperCase())}</span></span></div>
            </div>

            <div class="section">
              <h3>👤 Hirer Details</h3>
              <div class="user-info">
                <div class="avatar">${sanitize((hirer?.name || '?')[0]?.toUpperCase())}</div>
                <div class="user-details">
                  <div class="name">${sanitize(hirer?.name)}</div>
                  <div class="contact">${sanitize(hirer?.phone)} ${hirer?.email ? '· ' + sanitize(hirer.email) : ''}</div>
                </div>
              </div>
            </div>

            <div class="section">
              <h3>👤 Provider Details</h3>
              <div class="user-info">
                <div class="avatar">${sanitize((provider?.name || '?')[0]?.toUpperCase())}</div>
                <div class="user-details">
                  <div class="name">${sanitize(provider?.name)}</div>
                  <div class="contact">${sanitize(provider?.phone)} ${provider?.email ? '· ' + sanitize(provider.email) : ''}</div>
                </div>
              </div>
            </div>

            <div class="section">
              <h3>💰 Payment Details</h3>
              <div class="row"><span class="label">Amount (Without GST)</span><span class="value">₹${amount.toFixed(2)}</span></div>
              <div class="row"><span class="label">GST (18%)</span><span class="value">₹${gst.toFixed(2)}</span></div>
              <div class="row"><span class="label">Payment Status</span><span class="value">${sanitize(booking?.payment_status?.toUpperCase())}</span></div>
              <div class="total-row">
                <span class="label">Total Amount</span>
                <span class="value">₹${total.toFixed(2)}</span>
              </div>
            </div>
          </div>

          <div class="footer">
            <p>This is a system generated invoice from <span class="brand">KoPartner</span></p>
            <p style="margin-top: 4px; font-size: 12px;">Generated on: ${new Date(generatedAt).toLocaleString()}</p>
          </div>
        </div>
      </body>
      </html>
    `;

    const printWindow = window.open('', '_blank', 'width=900,height=700');
    if (!printWindow) {
      alert('Please allow popups to download PDF');
      return;
    }

    printWindow.document.write(invoiceHTML);
    printWindow.document.close();

    printWindow.onload = function() {
      setTimeout(() => {
        printWindow.print();
      }, 500);
    };
  }, [invoiceData]);

  const closeInvoiceModal = useCallback(() => {
    setIsInvoiceModalOpen(false);
    setInvoiceData(null);
  }, []);

  // ===== HELPERS =====
  const getUserData = useCallback((user) => ({
    photo: user?.profile_photo || user?.profile?.profile_photo || null,
    name: user?.name || user?.profile?.name || '—',
    phone: user?.phone || '',
    id: user?.id || null
  }), []);

  const totalPages = useMemo(() => Math.max(1, Math.ceil((total || 0) / pageSize)), [total, pageSize]);

  // ============================================
  // ✅ RENDER
  // ============================================
  return (
    <div className="space-y-6">
      {/* ===== HEADER ===== */}
      <div className="relative overflow-hidden bg-gradient-to-r from-orange-600 via-amber-600 to-orange-600 rounded-2xl p-6 text-white shadow-xl shadow-orange-500/25 border border-white/20">
        <div className="absolute inset-0 opacity-10">
          <div className="absolute -top-20 -right-20 w-64 h-64 bg-white/20 rounded-full blur-3xl"></div>
          <div className="absolute -bottom-20 -left-20 w-64 h-64 bg-amber-400/20 rounded-full blur-3xl"></div>
        </div>
        <div className="relative flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-3 mb-1">
              <div className="p-2 bg-white/20 backdrop-blur-sm rounded-xl border border-white/10">
                <Calendar className="h-5 w-5" />
              </div>
              <h1 className="text-2xl font-bold">Bookings</h1>
            </div>
            <p className="text-orange-100 text-sm">Manage all bookings and payments</p>
          </div>
          <div className="flex items-center gap-3">
            <div className="bg-white/20 backdrop-blur-sm px-4 py-2 rounded-xl border border-white/10">
              <span className="text-sm font-medium">
                Total: <span className="font-bold text-white">{(total || 0).toLocaleString()}</span>
              </span>
            </div>
            {(statusFilter || payoutFilter || search) && (
              <button
                onClick={clearAllFilters}
                className="px-4 py-2 bg-white/20 backdrop-blur-sm rounded-xl border border-white/10 hover:bg-white/30 transition text-sm font-medium flex items-center gap-2"
              >
                <X className="h-4 w-4" /> Clear All
              </button>
            )}
          </div>
        </div>
      </div>

      {/* ===== FILTERS ===== */}
      <div className="bg-white/80 backdrop-blur-sm rounded-2xl shadow-xl border border-gray-200 p-4">
        <div className="flex flex-wrap gap-3 items-center">
          {/* Status Filter */}
          <div className="flex items-center gap-2 bg-orange-50 px-4 py-2 rounded-xl border border-orange-200">
            <Filter className="h-4 w-4 text-orange-600" />
            <select 
              value={statusFilter} 
              onChange={(e) => { setStatusFilter(e.target.value); }} 
              className="bg-transparent border-none text-sm focus:ring-0 text-gray-700"
            >
              <option value="">All Statuses</option>
              <option value="pending">Pending</option>
              <option value="accepted">Accepted</option>
              <option value="completed">Completed</option>
              <option value="rejected">Rejected</option>
              <option value="cancelled">Cancelled</option>
              <option value="payment_pending">Payment Pending</option>
            </select>
          </div>
          
          {/* Payout Filter */}
          <div className="flex items-center gap-2 bg-emerald-50 px-4 py-2 rounded-xl border border-emerald-200">
            <DollarSign className="h-4 w-4 text-emerald-600" />
            <select 
              value={payoutFilter} 
              onChange={(e) => { setPayoutFilter(e.target.value); }} 
              className="bg-transparent border-none text-sm focus:ring-0 text-gray-700"
            >
              <option value="">All Payouts</option>
              <option value="false">Unpaid</option>
              <option value="true">Paid</option>
            </select>
          </div>
          
          {/* Search */}
          <form onSubmit={handleSearch} className="flex gap-2 ml-auto">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-gray-400" />
              <input 
                type="text" 
                placeholder="Search mobile, name, email..." 
                value={searchInput} 
                onChange={(e) => setSearchInput(e.target.value)} 
                className="pl-10 pr-4 py-2.5 border border-gray-300 rounded-xl text-sm w-64 focus:ring-2 focus:ring-orange-500 bg-white" 
              />
            </div>
            <button type="submit" className="px-5 py-2.5 bg-gradient-to-r from-orange-600 to-amber-600 text-white rounded-xl text-sm font-medium hover:from-orange-700 hover:to-amber-700 transition shadow-lg shadow-orange-500/25">
              Search
            </button>
            {search && (
              <button 
                type="button" 
                onClick={clearSearch} 
                className="px-4 py-2.5 border border-gray-300 rounded-xl text-sm text-gray-600 hover:bg-gray-50 transition"
              >
                Clear
              </button>
            )}
          </form>
        </div>

        {/* Active Filters Summary */}
        {(statusFilter || payoutFilter || search) && (
          <div className="mt-3 pt-3 border-t border-gray-200 flex flex-wrap items-center gap-2">
            <span className="text-xs text-gray-400">Active Filters:</span>
            {statusFilter && (
              <span className="inline-flex items-center gap-1 bg-orange-100 text-orange-700 px-2 py-0.5 rounded text-xs">
                Status: {statusFilter}
              </span>
            )}
            {payoutFilter && (
              <span className="inline-flex items-center gap-1 bg-emerald-100 text-emerald-700 px-2 py-0.5 rounded text-xs">
                Payout: {payoutFilter === 'true' ? 'Paid' : 'Unpaid'}
              </span>
            )}
            {search && (
              <span className="inline-flex items-center gap-1 bg-gray-100 text-gray-700 px-2 py-0.5 rounded text-xs">
                Search: {search}
              </span>
            )}
          </div>
        )}
      </div>

      {/* ===== ERROR STATE ===== */}
      {error && (
        <div className="bg-red-50 border border-red-200 rounded-2xl p-4 flex items-center gap-3">
          <AlertCircle className="h-5 w-5 text-red-500" />
          <p className="text-sm text-red-700">{error}</p>
          <button 
            onClick={fetchBookings} 
            className="ml-auto px-3 py-1 bg-red-100 text-red-700 rounded-lg text-sm hover:bg-red-200 transition"
          >
            Retry
          </button>
        </div>
      )}

      {/* ===== TABLE ===== */}
      {loading ? (
        <div className="bg-white/80 backdrop-blur-sm rounded-2xl shadow-xl border border-gray-200 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-gradient-to-r from-gray-50 via-orange-50 to-gray-50 border-b border-gray-300">
                  <th className="px-4 py-3 text-left text-xs font-semibold text-gray-600 uppercase tracking-wider border-r border-gray-200">Service</th>
                  <th className="px-4 py-3 text-left text-xs font-semibold text-gray-600 uppercase tracking-wider border-r border-gray-200">Hirer</th>
                  <th className="px-4 py-3 text-left text-xs font-semibold text-gray-600 uppercase tracking-wider border-r border-gray-200">Provider</th>
                  <th className="px-4 py-3 text-left text-xs font-semibold text-gray-600 uppercase tracking-wider border-r border-gray-200">Date</th>
                  <th className="px-4 py-3 text-left text-xs font-semibold text-gray-600 uppercase tracking-wider border-r border-gray-200">Amount</th>
                  <th className="px-4 py-3 text-left text-xs font-semibold text-gray-600 uppercase tracking-wider border-r border-gray-200">Status</th>
                  <th className="px-4 py-3 text-left text-xs font-semibold text-gray-600 uppercase tracking-wider border-r border-gray-200">Payment</th>
                  <th className="px-4 py-3 text-left text-xs font-semibold text-gray-600 uppercase tracking-wider">Actions</th>
                </tr>
              </thead>
              <tbody>
                {[...Array(5)].map((_, i) => <SkeletonRow key={i} />)}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="bg-white/80 backdrop-blur-sm rounded-2xl shadow-xl border border-gray-200 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-gradient-to-r from-gray-50 via-orange-50 to-gray-50 border-b border-gray-300">
                  <th className="px-4 py-3 text-left text-xs font-semibold text-gray-600 uppercase tracking-wider border-r border-gray-200">Service</th>
                  <th className="px-4 py-3 text-left text-xs font-semibold text-gray-600 uppercase tracking-wider border-r border-gray-200">Hirer</th>
                  <th className="px-4 py-3 text-left text-xs font-semibold text-gray-600 uppercase tracking-wider border-r border-gray-200">Provider</th>
                  <th className="px-4 py-3 text-left text-xs font-semibold text-gray-600 uppercase tracking-wider border-r border-gray-200">Date</th>
                  <th className="px-4 py-3 text-left text-xs font-semibold text-gray-600 uppercase tracking-wider border-r border-gray-200">Amount</th>
                  <th className="px-4 py-3 text-left text-xs font-semibold text-gray-600 uppercase tracking-wider border-r border-gray-200">Status</th>
                  <th className="px-4 py-3 text-left text-xs font-semibold text-gray-600 uppercase tracking-wider border-r border-gray-200">Payment</th>
                  <th className="px-4 py-3 text-left text-xs font-semibold text-gray-600 uppercase tracking-wider">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-200">
                {bookings.map((booking) => {
                  return (
                    <tr key={booking.id} className="hover:bg-orange-50/50 transition-colors">
                      <td className="px-4 py-3 font-medium text-gray-900 border-r border-gray-100">
                        {booking.service || '—'}
                      </td>
                      
                      {/* Hirer */}
                      <td className="px-4 py-3 border-r border-gray-100">
                        <UserAvatar 
                          user={booking.hirer}
                          size="md"
                          color="blue"
                          onImageClick={openImageModal}
                          onNavigate={navigateToUserDetail}
                        />
                      </td>

                      {/* Provider */}
                      <td className="px-4 py-3 border-r border-gray-100">
                        <UserAvatar 
                          user={booking.provider}
                          size="md"
                          color="purple"
                          onImageClick={openImageModal}
                          onNavigate={navigateToUserDetail}
                        />
                      </td>

                      <td className="px-4 py-3 text-gray-600 border-r border-gray-100">
                        {booking.date || '—'}
                      </td>
                      
                      <td className="px-4 py-3 font-medium text-emerald-600 border-r border-gray-100">
                        ₹{booking.amount || 0}
                      </td>
                      
                      <td className="px-4 py-3 border-r border-gray-100">
                        <StatusBadge status={booking.status} type="booking" />
                      </td>
                      
                      <td className="px-4 py-3 border-r border-gray-100">
                        <StatusBadge status={booking.payment_status} type="payment" />
                      </td>
                      
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-1.5">
                          {/* Invoice Button */}
                          <button
                            onClick={() => generateInvoice(booking)}
                            className="p-2 rounded-xl hover:bg-indigo-50 text-indigo-600 transition border border-transparent hover:border-indigo-200 group"
                            title="Generate Invoice"
                            disabled={invoiceLoading}
                          >
                            {invoiceLoading ? (
                              <Loader2 className="h-4 w-4 animate-spin" />
                            ) : (
                              <FileText className="h-4 w-4 group-hover:scale-110 transition" />
                            )}
                          </button>

                          {/* Payout Button */}
                          {booking.payout_done ? (
                            <span className="px-2.5 py-1 rounded-full text-xs font-medium bg-emerald-100 text-emerald-700 border border-emerald-200 flex items-center gap-1">
                              <CheckCircle className="h-3 w-3" /> Paid
                            </span>
                          ) : booking.status === 'completed' ? (
                            <button 
                              onClick={() => markPayout(booking.id)} 
                              disabled={actionLoading[booking.id]}
                              className="px-3 py-1 rounded-xl text-xs font-medium bg-amber-100 text-amber-700 border border-amber-200 hover:bg-amber-200 transition disabled:opacity-50 flex items-center gap-1"
                            >
                              {actionLoading[booking.id] ? (
                                <Loader2 className="h-3 w-3 animate-spin" />
                              ) : (
                                <DollarSign className="h-3 w-3" />
                              )}
                              Mark Paid
                            </button>
                          ) : (
                            <span className="text-xs text-gray-400">—</span>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
                {bookings.length === 0 && (
                  <tr>
                    <td colSpan="8" className="px-4 py-12 text-center">
                      <div className="flex flex-col items-center gap-2">
                        <Calendar className="h-12 w-12 text-gray-300" />
                        <p className="text-gray-400 font-medium">No bookings found</p>
                        <p className="text-gray-300 text-sm">Try adjusting your search or filter</p>
                      </div>
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          
          {/* ===== PAGINATION ===== */}
          <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 border-t border-gray-200 bg-gradient-to-r from-gray-50 to-gray-100">
            <div className="flex items-center gap-3">
              <span className="text-sm text-gray-500">
                Showing <span className="font-medium text-gray-700">{bookings.length}</span> of{' '}
                <span className="font-medium text-gray-700">{(total || 0).toLocaleString()}</span> bookings
              </span>
              
              {/* Page Size Selector */}
              <div className="flex items-center gap-2">
                <span className="text-xs text-gray-400 flex items-center gap-1">
                  <Settings className="h-3.5 w-3.5" />
                  Per Page:
                </span>
                <select
                  value={pageSize}
                  onChange={(e) => setPageSize(Number(e.target.value))}
                  className="px-2 py-1.5 border border-gray-300 rounded-lg text-sm bg-white focus:ring-2 focus:ring-orange-500 focus:border-transparent cursor-pointer hover:border-orange-400 transition"
                >
                  {pageSizeOptions.map((size) => (
                    <option key={size} value={size}>{size}</option>
                  ))}
                </select>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <span className="text-xs text-gray-400 mr-1">
                Page {page} of {totalPages}
              </span>
              <button 
                onClick={() => setPage(p => Math.max(1, p - 1))} 
                disabled={page <= 1} 
                className="flex items-center gap-1 px-3 py-1.5 border border-gray-300 rounded-lg text-sm disabled:opacity-40 hover:bg-white transition bg-white shadow-sm hover:shadow disabled:hover:bg-transparent"
              >
                <ChevronLeft className="h-4 w-4" /> Prev
              </button>
              <button 
                onClick={() => setPage(p => p + 1)} 
                disabled={bookings.length < pageSize} 
                className="flex items-center gap-1 px-3 py-1.5 border border-gray-300 rounded-lg text-sm disabled:opacity-40 hover:bg-white transition bg-white shadow-sm hover:shadow disabled:hover:bg-transparent"
              >
                Next <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ===== IMAGE MODAL ===== */}
      {isImageModalOpen && selectedImage && (
        <div 
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-md"
          onClick={closeImageModal}
        >
          <div 
            className="relative max-w-4xl w-full mx-4"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              onClick={closeImageModal}
              className="absolute -top-12 right-0 text-white hover:text-gray-300 transition p-2"
            >
              <X className="h-8 w-8" />
            </button>

            <div className="bg-white rounded-2xl overflow-hidden shadow-2xl">
              <div className="bg-gradient-to-r from-purple-600 to-indigo-600 px-6 py-4 flex items-center justify-between">
                <div>
                  <h3 className="text-white font-semibold text-lg">{selectedUserName}</h3>
                  <p className="text-purple-200 text-sm">Profile Photo</p>
                </div>
                <span className="text-white/60 text-xs">Click outside to close</span>
              </div>
              <div className="p-4 flex items-center justify-center bg-gray-50 min-h-[300px] max-h-[70vh]">
                <img 
                  src={selectedImage} 
                  alt={selectedUserName} 
                  className="max-w-full max-h-[60vh] object-contain rounded-lg shadow-lg"
                  onError={(e) => {
                    e.target.src = 'data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHdpZHRoPSIyMDAiIGhlaWdodD0iMjAwIiB2aWV3Qm94PSIwIDAgMjAwIDIwMCI+PHJlY3Qgd2lkdGg9IjIwMCIgaGVpZ2h0PSIyMDAiIGZpbGw9IiNmM2Y0ZjYiLz48dGV4dCB4PSI1MCUiIHk9IjUwJSIgZm9udC1mYW1pbHk9IkFyaWFsIiBmb250LXNpemU9IjE4IiBmaWxsPSIjOWNhM2FmIiB0ZXh0LWFuY2hvcj0ibWlkZGxlIiBkeT0iLjNlbSI+Tm8gSW1hZ2U8L3RleHQ+PC9zdmc+';
                  }}
                />
              </div>
              <div className="bg-gray-50 px-6 py-3 border-t border-gray-200 flex justify-between text-xs text-gray-500">
                <span>Click anywhere outside to close</span>
                <span>{selectedUserName}</span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ===== INVOICE MODAL ===== */}
      {isInvoiceModalOpen && invoiceData && (
        <div 
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm"
          onClick={closeInvoiceModal}
        >
          <div 
            className="relative max-w-2xl w-full mx-4 max-h-[90vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <button 
              onClick={closeInvoiceModal} 
              className="absolute -top-12 right-0 text-white hover:text-gray-300 transition p-2"
            >
              <X className="h-8 w-8" />
            </button>
            
            <div className="bg-white rounded-2xl shadow-2xl overflow-hidden">
              {/* Invoice Header */}
              <div className="bg-gradient-to-r from-purple-600 to-indigo-600 px-6 py-4 flex items-center justify-between">
                <div>
                  <h3 className="text-white font-bold text-xl">Booking Invoice</h3>
                  <p className="text-purple-200 text-sm">{invoiceData.booking?.service || 'Booking'}</p>
                </div>
                <button 
                  onClick={downloadPDF} 
                  className="px-4 py-2 bg-white/20 backdrop-blur-sm rounded-xl hover:bg-white/30 transition flex items-center gap-2 text-white text-sm font-medium border border-white/10"
                >
                  <Printer className="h-4 w-4" /> Download PDF
                </button>
              </div>

              {/* Invoice Body */}
              <div className="p-6 space-y-4">
                <div className="grid grid-cols-2 gap-4">
                  <div className="bg-gray-50 rounded-lg p-3">
                    <p className="text-xs text-gray-500">Invoice ID</p>
                    <p className="font-mono text-sm font-medium">INV-{invoiceData.booking?.id?.slice(0, 8)}</p>
                  </div>
                  <div className="bg-gray-50 rounded-lg p-3">
                    <p className="text-xs text-gray-500">Date</p>
                    <p className="font-medium text-sm">{invoiceData.booking?.date || 'N/A'}</p>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div className="bg-blue-50 rounded-lg p-3 border border-blue-100">
                    <p className="text-xs text-blue-600 font-medium">👤 Hirer</p>
                    <p className="font-medium text-sm">{invoiceData.hirer?.name || 'N/A'}</p>
                    <p className="text-xs text-gray-400">{invoiceData.hirer?.phone || ''}</p>
                  </div>
                  <div className="bg-purple-50 rounded-lg p-3 border border-purple-100">
                    <p className="text-xs text-purple-600 font-medium">👤 Provider</p>
                    <p className="font-medium text-sm">{invoiceData.provider?.name || 'N/A'}</p>
                    <p className="text-xs text-gray-400">{invoiceData.provider?.phone || ''}</p>
                  </div>
                </div>

                <div className="border-t border-gray-200 pt-4">
                  <p className="font-semibold text-gray-700 mb-2">Payment Details:</p>
                  <div className="bg-gray-50 rounded-lg p-3 space-y-2">
                    <div className="flex justify-between py-1 border-b border-gray-200">
                      <span className="text-sm text-gray-500">Service</span>
                      <span className="text-sm font-medium">{invoiceData.booking?.service || 'N/A'}</span>
                    </div>
                    <div className="flex justify-between py-1 border-b border-gray-200">
                      <span className="text-sm text-gray-500">Hours</span>
                      <span className="text-sm font-medium">{invoiceData.booking?.hours || 0}h</span>
                    </div>
                    <div className="flex justify-between py-1 border-b border-gray-200">
                      <span className="text-sm text-gray-500">Amount (Without GST)</span>
                      <span className="text-sm font-medium">₹{invoiceData.amount.toFixed(2)}</span>
                    </div>
                    <div className="flex justify-between py-1 border-b border-gray-200">
                      <span className="text-sm text-gray-500">GST (18%)</span>
                      <span className="text-sm font-medium">₹{invoiceData.gst.toFixed(2)}</span>
                    </div>
                    <div className="flex justify-between py-1">
                      <span className="text-sm text-gray-500 font-semibold">Total Amount</span>
                      <span className="text-sm font-bold text-emerald-600">₹{invoiceData.total.toFixed(2)}</span>
                    </div>
                    <div className="flex justify-between py-1">
                      <span className="text-sm text-gray-500">Payment Status</span>
                      <StatusBadge status={invoiceData.booking?.payment_status} type="payment" />
                    </div>
                  </div>
                </div>

                <div className="border-t border-gray-200 pt-4 text-center text-xs text-gray-400">
                  Thank you for using KoPartner!
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default BookingsPage;