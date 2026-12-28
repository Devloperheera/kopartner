import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { 
  ChevronLeft, ChevronRight, Search, Filter, Loader2, 
  Calendar, DollarSign, Eye, FileText, Printer, X, 
  User, Mail, Phone, MapPin, CalendarDays, Settings,
  CheckCircle, XCircle, ExternalLink, Trash2, Star, Key, PlayCircle, MessageCircle
} from 'lucide-react';
import { adminAxios, API } from '../../utils/adminAxios';
import { useAdminAccess } from '../admin/access/AdminAccess';
import { Amount, AmountToggle } from '../admin/access/Amount';
import { useAdminBookings } from './hooks/useAdminBookings';
import AdminBookingChatModal from './components/AdminBookingChatModal';
import BookingTableRow from './components/BookingTableRow';
import {
  useBookingRows,
  getProfilePhoto,
  getUserName,
  getUserPhone,
  calculateAmountBreakdown,
  formatDateTime,
  formatCurrency,
  paymentStatusColors,
} from './bookingsUtils';

const BookingsPage = ({ setActiveTab, setSelectedUserId }) => {
  const { can } = useAdminAccess();
  const canPayout = can('bookings.payout');
  const navigate = useNavigate();
  
  const [page, setPage] = useState(1);
  
  const [pageSize, setPageSize] = useState(15);
  const [pageSizeOptions] = useState([10, 25, 50, 100]);
  
  const [statusFilter, setStatusFilter] = useState('');
  const [payoutFilter, setPayoutFilter] = useState('');
  const [search, setSearch] = useState('');
  const [searchInput, setSearchInput] = useState('');
  
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [dateFilter, setDateFilter] = useState('');
  
  const [isImageModalOpen, setIsImageModalOpen] = useState(false);
  const [selectedImage, setSelectedImage] = useState(null);
  const [selectedUserName, setSelectedUserName] = useState('');
  
  const [isNameModalOpen, setIsNameModalOpen] = useState(false);
  const [selectedUserForModal, setSelectedUserForModal] = useState(null);
  
  const [isInvoiceModalOpen, setIsInvoiceModalOpen] = useState(false);
  const [selectedBooking, setSelectedBooking] = useState(null);
  const [invoiceData, setInvoiceData] = useState(null);
  const [invoiceLoading, setInvoiceLoading] = useState(false);

  const [isCancelModalOpen, setIsCancelModalOpen] = useState(false);
  const [cancelBookingId, setCancelBookingId] = useState(null);
  const [cancelReason, setCancelReason] = useState('');
  const [cancelling, setCancelling] = useState(false);

  const [isCompleteModalOpen, setIsCompleteModalOpen] = useState(false);
  const [completeBooking, setCompleteBooking] = useState(null);
  const [completeLoading, setCompleteLoading] = useState(false);

  const [isMarkPaidModalOpen, setIsMarkPaidModalOpen] = useState(false);
  const [markPaidBooking, setMarkPaidBooking] = useState(null);
  const [markPaidLoading, setMarkPaidLoading] = useState(false);

  const [isChatModalOpen, setIsChatModalOpen] = useState(false);
  const [chatBooking, setChatBooking] = useState(null);

  const CHAT_VIEW_STATUSES = ['accepted', 'in_progress', 'otp_pending', 'completed'];
  const canViewBookingChat = (status) => CHAT_VIEW_STATUSES.includes(status);

  const openChatModal = (booking) => {
    setChatBooking(booking);
    setIsChatModalOpen(true);
  };

  const closeChatModal = () => {
    setIsChatModalOpen(false);
    setChatBooking(null);
  };

  const {
    bookings,
    total,
    initialLoading,
    refreshing,
    fetchBookings,
  } = useAdminBookings({
    page,
    pageSize,
    statusFilter,
    payoutFilter,
    search,
    startDate,
    endDate,
  });

  const bookingRows = useBookingRows(bookings);

  useEffect(() => {
    const today = new Date();
    const formatDate = (date) => date.toISOString().split('T')[0];
    
    switch(dateFilter) {
      case 'today':
        setStartDate(formatDate(today));
        setEndDate(formatDate(today));
        break;
      case 'week': {
        const weekAgo = new Date(today);
        weekAgo.setDate(today.getDate() - 7);
        setStartDate(formatDate(weekAgo));
        setEndDate(formatDate(today));
        break;
      }
      case 'month': {
        const monthAgo = new Date(today);
        monthAgo.setMonth(today.getMonth() - 1);
        setStartDate(formatDate(monthAgo));
        setEndDate(formatDate(today));
        break;
      }
      case 'custom':
        break;
      default:
        setStartDate('');
        setEndDate('');
    }
  }, [dateFilter]);

  useEffect(() => {
    const timer = setTimeout(() => {
      setSearch(searchInput.trim());
    }, 600);
    return () => clearTimeout(timer);
  }, [searchInput]);

  useEffect(() => {
    setPage(1);
  }, [pageSize, search, statusFilter, payoutFilter, startDate, endDate]);

  const clearAllFilters = () => {
    setSearch('');
    setSearchInput('');
    setStatusFilter('');
    setPayoutFilter('');
    setDateFilter('');
    setStartDate('');
    setEndDate('');
    setPage(1);
  };

  const quickDateFilters = [
    { key: 'today', label: 'Today', icon: '📅' },
    { key: 'week', label: 'Last 7 Days', icon: '📊' },
    { key: 'month', label: 'Last 30 Days', icon: '📈' },
    { key: 'custom', label: 'Custom', icon: '✏️' },
  ];

  const handleSearch = (e) => { 
    e.preventDefault(); 
    setSearch(searchInput.trim()); 
    setPage(1); 
  };

  const openCompleteModal = (booking) => {
    setCompleteBooking(booking);
    setIsCompleteModalOpen(true);
  };

  const closeCompleteModal = () => {
    setIsCompleteModalOpen(false);
    setCompleteBooking(null);
    setCompleteLoading(false);
  };

  const openMarkPaidModal = (booking) => {
    setMarkPaidBooking(booking);
    setIsMarkPaidModalOpen(true);
  };

  const closeMarkPaidModal = () => {
    setIsMarkPaidModalOpen(false);
    setMarkPaidBooking(null);
    setMarkPaidLoading(false);
  };

  const submitCompleteAndMarkPaid = async () => {
    if (!completeBooking) return;
    
    setCompleteLoading(true);
    try {
      await adminAxios.post(`${API}/admin/bookings/${completeBooking.id}/complete`);
      if (canPayout) await adminAxios.post(`${API}/admin/bookings/${completeBooking.id}/payout`);
      
      alert(canPayout
        ? '✅ Booking completed and payment released successfully!'
        : '✅ Booking completed. Payout abhi baaki hai.');
      closeCompleteModal();
      fetchBookings();
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to complete booking');
    } finally {
      setCompleteLoading(false);
    }
  };

  const submitMarkPaid = async () => {
    if (!markPaidBooking) return;
    
    setMarkPaidLoading(true);
    try {
      await adminAxios.post(`${API}/admin/bookings/${markPaidBooking.id}/payout`);
      
      alert('✅ Payment released successfully!');
      closeMarkPaidModal();
      fetchBookings();
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to mark as paid');
    } finally {
      setMarkPaidLoading(false);
    }
  };

  const markPayout = async (bookingId) => {
    if (!window.confirm('Mark this booking as paid out to the KoPartner?')) return;
    try {
      await adminAxios.post(`${API}/admin/bookings/${bookingId}/payout`);
      fetchBookings();
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to mark payout');
    }
  };

  const openCancelModal = (bookingId) => {
    setCancelBookingId(bookingId);
    setCancelReason('');
    setIsCancelModalOpen(true);
  };

  const closeCancelModal = () => {
    setIsCancelModalOpen(false);
    setCancelBookingId(null);
    setCancelReason('');
    setCancelling(false);
  };

  const confirmCancelBooking = async () => {
    if (!cancelBookingId) return;
    
    setCancelling(true);
    try {
      await adminAxios.post(
        `${API}/admin/bookings/${cancelBookingId}/cancel`,
        { reason: cancelReason || 'Cancelled by admin' }
      );
      
      alert('✅ Booking cancelled successfully!');
      closeCancelModal();
      fetchBookings();
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to cancel booking');
    } finally {
      setCancelling(false);
    }
  };

  const openImageModal = (imageUrl, userName) => {
    if (imageUrl) {
      setSelectedImage(imageUrl);
      setSelectedUserName(userName || 'User');
      setIsImageModalOpen(true);
    }
  };

  const closeImageModal = () => {
    setIsImageModalOpen(false);
    setSelectedImage(null);
    setSelectedUserName('');
  };

  const getUserId = (user, booking, role) => {
    if (!user) return null;
    
    const userId = user.id || 
                   user.user_id || 
                   user.userId || 
                   user._id || 
                   user.uid || 
                   null;
    
    if (!userId && booking) {
      if (role === 'Hirer') {
        return booking.client_id || booking.hirer_id || booking.user_id || null;
      } else if (role === 'Provider') {
        return booking.kopartner_id || booking.provider_id || booking.user_id || null;
      }
    }
    
    return userId;
  };

  const openNameModal = (user, role, booking) => {
    if (!user) {
      console.warn('⚠️ No user object provided');
      return;
    }
    
    const userId = getUserId(user, booking, role);
    
    setSelectedUserForModal({
      id: userId,
      name: user.name || user.profile?.name || 'User',
      phone: user.phone || '',
      email: user.email || '',
      city: user.city || user.profile?.city || '',
      profile_photo: user.profile_photo || user.profile?.profile_photo || null,
      role: role || 'User',
      _bookingId: booking?.id || null,
      _role: role || 'User'
    });
    setIsNameModalOpen(true);
  };

  const closeNameModal = () => {
    setIsNameModalOpen(false);
    setSelectedUserForModal(null);
  };

  const handleViewProfile = () => {
    if (!selectedUserForModal) {
      console.error('❌ No user selected');
      return;
    }
    
    let userId = selectedUserForModal.id;
    
    if (!userId) {
      const booking = bookings.find(b => 
        b.hirer?.name === selectedUserForModal.name || 
        b.provider?.name === selectedUserForModal.name
      );
      
      if (booking) {
        if (selectedUserForModal.role === 'Hirer') {
          userId = booking.client_id || booking.hirer_id || booking.hirer?.id || null;
        } else if (selectedUserForModal.role === 'Provider') {
          userId = booking.kopartner_id || booking.provider_id || booking.provider?.id || null;
        }
      }
    }
    
    if (!userId) {
      alert(`User ID not found for "${selectedUserForModal.name}". Cannot view profile.`);
      return;
    }
    
    closeNameModal();
    navigate(`/admin/users/${userId}`);
    
    if (typeof setActiveTab === 'function') setActiveTab('user-detail');
    if (typeof setSelectedUserId === 'function') setSelectedUserId(userId);
  };

  const generateInvoice = async (booking) => {
    setSelectedBooking(booking);
    setInvoiceLoading(true);
    try {
      const breakdown = calculateAmountBreakdown(booking, bookings.indexOf(booking));
      
      const amountWithoutGst = breakdown.amountWithoutGst;
      const gst = breakdown.gstAmount;
      const commission = breakdown.commissionAmount;
      const totalWithGst = breakdown.totalWithGst;

      setInvoiceData({
        booking: booking,
        hirer: booking.hirer,
        provider: booking.provider,
        amountWithoutGst: amountWithoutGst,
        gst: gst,
        commission: commission,
        totalWithGst: totalWithGst,
        generatedAt: new Date().toISOString()
      });

      setIsInvoiceModalOpen(true);
    } catch (err) {
      alert('Failed to generate invoice. Please try again.');
      console.error(err);
    } finally {
      setInvoiceLoading(false);
    }
  };

  const downloadPDF = () => {
    if (!invoiceData) return;

    const { booking, hirer, provider, amountWithoutGst, gst, commission, totalWithGst, generatedAt } = invoiceData;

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
              <span>INV-${booking?.id?.slice(0, 8) || 'N/A'}</span>
            </div>
          </div>

          <div class="invoice-body">
            <div class="section">
              <h3>📋 Booking Details</h3>
              <div class="row"><span class="label">Booking ID</span><span class="value">${booking?.id || 'N/A'}</span></div>
              <div class="row"><span class="label">Service</span><span class="value">${booking?.service || 'N/A'}</span></div>
              <div class="row"><span class="label">Date</span><span class="value">${booking?.date || 'N/A'}</span></div>
              <div class="row"><span class="label">Time</span><span class="value">${booking?.time || 'N/A'}</span></div>
              <div class="row"><span class="label">Hours</span><span class="value">${booking?.hours || 0}h</span></div>
              <div class="row"><span class="label">Status</span><span class="value"><span class="status-badge status-${booking?.status}">${booking?.status?.toUpperCase() || 'N/A'}</span></span></div>
            </div>

            <div class="section">
              <h3>👤 Hirer Details</h3>
              <div class="user-info">
                <div class="avatar">${(hirer?.name || '?')[0]?.toUpperCase()}</div>
                <div class="user-details">
                  <div class="name">${hirer?.name || 'N/A'}</div>
                  <div class="contact">${hirer?.phone || 'N/A'} ${hirer?.email ? '· ' + hirer.email : ''}</div>
                </div>
              </div>
            </div>

            <div class="section">
              <h3>👤 Provider Details</h3>
              <div class="user-info">
                <div class="avatar">${(provider?.name || '?')[0]?.toUpperCase()}</div>
                <div class="user-details">
                  <div class="name">${provider?.name || 'N/A'}</div>
                  <div class="contact">${provider?.phone || 'N/A'} ${provider?.email ? '· ' + provider.email : ''}</div>
                </div>
              </div>
            </div>

            <div class="section">
              <h3>💰 Payment Details</h3>
              <div class="row"><span class="label">Amount (Without GST)</span><span class="value">₹${amountWithoutGst.toFixed(2)}</span></div>
              <div class="row"><span class="label">GST (18%)</span><span class="value">₹${gst.toFixed(2)}</span></div>
              <div class="row"><span class="label">Commission (20%)</span><span class="value">₹${commission.toFixed(2)}</span></div>
              <div class="row"><span class="label">Payment Status</span><span class="value">${booking?.payment_status?.toUpperCase() || 'N/A'}</span></div>
              <div class="total-row">
                <span class="label">Total Amount (With GST)</span>
                <span class="value">₹${totalWithGst.toFixed(2)}</span>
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
  };

  const closeInvoiceModal = () => {
    setIsInvoiceModalOpen(false);
    setInvoiceData(null);
    setSelectedBooking(null);
  };

  const renderStars = (rating) => {
    if (!rating) return <span className="text-gray-400 text-xs">No review</span>;
    return (
      <div className="flex items-center gap-0.5">
        {[1, 2, 3, 4, 5].map((star) => (
          <Star
            key={star}
            className={`h-3.5 w-3.5 ${star <= rating ? 'text-yellow-400 fill-yellow-400' : 'text-gray-300'}`}
          />
        ))}
        <span className="ml-1 text-xs font-medium text-gray-500">({rating})</span>
      </div>
    );
  };

  const statusColors = {
    pending: 'bg-yellow-100 text-yellow-700 border-yellow-200',
    accepted: 'bg-blue-100 text-blue-700 border-blue-200',
    in_progress: 'bg-indigo-100 text-indigo-700 border-indigo-200',
    otp_pending: 'bg-violet-100 text-violet-700 border-violet-200',
    completed: 'bg-emerald-100 text-emerald-700 border-emerald-200',
    rejected: 'bg-rose-100 text-rose-700 border-rose-200',
    cancelled: 'bg-gray-100 text-gray-600 border-gray-200',
    payment_pending: 'bg-amber-100 text-amber-700 border-amber-200',
  };

  const statusLabels = {
    pending: 'Pending',
    accepted: 'Accepted',
    in_progress: 'In Progress',
    otp_pending: 'OTP Pending',
    completed: 'Completed',
    rejected: 'Rejected',
    cancelled: 'Cancelled',
    payment_pending: 'Payment Pending',
  };

  const totalPages = Math.max(1, Math.ceil((total ?? 0) / pageSize));

  const handleTableOpenImage = useCallback((imageUrl, userName) => {
    if (imageUrl) {
      setSelectedImage(imageUrl);
      setSelectedUserName(userName || 'User');
      setIsImageModalOpen(true);
    }
  }, []);

  const handleTableOpenName = useCallback((user, role, booking) => {
    openNameModal(user, role, booking);
  }, []);

  const handleTableOpenChat = useCallback((booking) => {
    setChatBooking(booking);
    setIsChatModalOpen(true);
  }, []);

  const handleTableOpenCancel = useCallback((bookingId) => {
    setCancelBookingId(bookingId);
    setIsCancelModalOpen(true);
  }, []);

  const handleTableOpenComplete = useCallback((booking) => {
    setCompleteBooking(booking);
    setIsCompleteModalOpen(true);
  }, []);

  const handleTableOpenMarkPaid = useCallback((booking) => {
    setMarkPaidBooking(booking);
    setIsMarkPaidModalOpen(true);
  }, []);

  return (
    <div className="space-y-6 min-w-0 max-w-full overflow-x-hidden">
      {/* Header */}
      <div className="relative overflow-hidden bg-gradient-to-r from-orange-600 via-amber-600 to-orange-600 rounded-2xl p-6 text-white shadow-2xl shadow-orange-500/20 border border-white/10">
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
                Total: <span className="font-bold text-white">{(total ?? 0).toLocaleString()}</span>
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white rounded-2xl shadow-lg border border-gray-100 p-4">
        <div className="flex flex-wrap items-center gap-2 mb-3">
          <span className="text-xs font-semibold text-gray-500 uppercase tracking-wider flex items-center gap-1 mr-2">
            <Calendar className="h-3.5 w-3.5" />
            Date:
          </span>
          {quickDateFilters.map((filter) => (
            <button
              key={filter.key}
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
          {(startDate || endDate || statusFilter || payoutFilter || search) && (
            <button
              onClick={clearAllFilters}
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
              value={startDate}
              onChange={(e) => {
                setStartDate(e.target.value);
                setDateFilter('custom');
                setPage(1);
              }}
              className="bg-transparent border-none text-sm focus:ring-0 text-gray-700 w-36"
              placeholder="Start Date"
            />
            <span className="text-gray-400">→</span>
            <input
              type="date"
              value={endDate}
              onChange={(e) => {
                setEndDate(e.target.value);
                setDateFilter('custom');
                setPage(1);
              }}
              className="bg-transparent border-none text-sm focus:ring-0 text-gray-700 w-36"
              placeholder="End Date"
            />
          </div>

          <div className="flex items-center gap-2 bg-blue-50 px-4 py-2 rounded-xl border border-blue-100">
            <Filter className="h-4 w-4 text-blue-600" />
            <select 
              value={statusFilter} 
              onChange={(e) => { setStatusFilter(e.target.value); setPage(1); }} 
              className="bg-transparent border-none text-sm focus:ring-0 text-gray-700"
            >
              <option value="">All Statuses</option>
              <option value="pending">Pending</option>
              <option value="accepted">Accepted</option>
              <option value="in_progress">In Progress (OTP Done)</option>
              <option value="completed">Completed</option>
              <option value="rejected">Rejected</option>
              <option value="cancelled">Cancelled</option>
              <option value="payment_pending">Payment Pending</option>
            </select>
          </div>
          
          <div className="flex items-center gap-2 bg-emerald-50 px-4 py-2 rounded-xl border border-emerald-100">
            <DollarSign className="h-4 w-4 text-emerald-600" />
            <select 
              value={payoutFilter} 
              onChange={(e) => { setPayoutFilter(e.target.value); setPage(1); }} 
              className="bg-transparent border-none text-sm focus:ring-0 text-gray-700"
            >
              <option value="">All Payouts</option>
              <option value="false">Unpaid</option>
              <option value="true">Paid</option>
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

        {(startDate || endDate || statusFilter || payoutFilter || search) && (
          <div className="mt-3 pt-3 border-t border-gray-100 flex flex-wrap items-center gap-2">
            <span className="text-xs text-gray-400">Active Filters:</span>
            {startDate && (
              <span className="inline-flex items-center gap-1 bg-orange-100 text-orange-700 px-2 py-0.5 rounded text-xs">
                From: {new Date(startDate).toLocaleDateString()}
              </span>
            )}
            {endDate && (
              <span className="inline-flex items-center gap-1 bg-orange-100 text-orange-700 px-2 py-0.5 rounded text-xs">
                To: {new Date(endDate).toLocaleDateString()}
              </span>
            )}
            {statusFilter && (
              <span className="inline-flex items-center gap-1 bg-blue-100 text-blue-700 px-2 py-0.5 rounded text-xs">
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
            <span className="text-xs text-gray-400 ml-auto">
              Showing {bookings.length} of {total} bookings
            </span>
          </div>
        )}
      </div>

      {/* Table - Compact with only OTP column bigger */}
      {initialLoading && bookings.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-20">
          <div className="relative">
            <Loader2 className="animate-spin h-12 w-12 text-orange-600" />
            <div className="absolute inset-0 h-12 w-12 bg-orange-600/20 rounded-full blur-xl animate-pulse"></div>
          </div>
          <p className="text-gray-500 mt-4 font-medium">Loading bookings...</p>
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
            <table className="min-w-[1800px] w-max text-sm ">
              <thead>
                <tr className="bg-gradient-to-r from-gray-900 via-orange-900 to-gray-900 border-b border-gray-700">
                  <th className="px-2 py-2 text-left text-[10px] font-semibold text-white uppercase tracking-wider border-r border-gray-700/50 w-[120px]">Service</th>
                  <th className="px-2 py-2 text-left text-[10px] font-semibold text-white uppercase tracking-wider border-r border-gray-700/50 w-[150px]">Hirer</th>
                  <th className="px-2 py-2 text-left text-[10px] font-semibold text-white uppercase tracking-wider border-r border-gray-700/50 w-[150px]">Provider</th>
                  <th className="px-2 py-2 text-left text-[10px] font-semibold text-white uppercase tracking-wider border-r border-gray-700/50 w-[100px]">Date / Time</th>
                  <th className="px-2 py-2 text-left text-[10px] font-semibold text-white uppercase tracking-wider border-r border-gray-700/50 w-[80px]">Amt<AmountToggle className="ml-1" /></th>
                  <th className="px-2 py-2 text-left text-[10px] font-semibold text-white uppercase tracking-wider border-r border-gray-700/50 w-[70px]">GST<AmountToggle className="ml-1" /></th>
                  <th className="px-2 py-2 text-left text-[10px] font-semibold text-white uppercase tracking-wider border-r border-gray-700/50 w-[80px]">Comm.<AmountToggle className="ml-1" /></th>
                  <th className="px-2 py-2 text-left text-[10px] font-semibold text-white uppercase tracking-wider border-r border-gray-700/50 w-[90px]">Total<AmountToggle className="ml-1" /></th>
                  <th className="px-2 py-2 text-left text-[10px] font-semibold text-white uppercase tracking-wider border-r border-gray-700/50 w-[80px]">Discount<AmountToggle className="ml-1" /></th>
                  <th className="px-2 py-2 text-left text-[10px] font-semibold text-white uppercase tracking-wider border-r border-gray-700/50 w-[100px]">Status</th>
                  <th className="px-2 py-2 text-left text-[10px] font-semibold text-white uppercase tracking-wider border-r border-gray-700/50 w-[180px]">OTP / Service</th>
                  <th className="px-2 py-2 text-left text-[10px] font-semibold text-white uppercase tracking-wider border-r border-gray-700/50 w-[120px]">Booking Complete</th>
                  <th className="px-2 py-2 text-left text-[10px] font-semibold text-white uppercase tracking-wider border-r border-gray-700/50 w-[80px]">Payment</th>
                  <th className="px-2 py-2 text-left text-[10px] font-semibold text-white uppercase tracking-wider w-[200px]">Actions</th>
                </tr>
              </thead>
              <tbody>
                {bookingRows.map((row, index) => (
                  <BookingTableRow
                    key={row.booking.id}
                    row={row}
                    index={index}
                    onOpenImage={handleTableOpenImage}
                    onOpenName={handleTableOpenName}
                    onOpenChat={handleTableOpenChat}
                    onGenerateInvoice={generateInvoice}
                    onOpenCancel={handleTableOpenCancel}
                    onOpenComplete={handleTableOpenComplete}
                    onOpenMarkPaid={handleTableOpenMarkPaid}
                  />
                ))}
                {bookings.length === 0 && (
                  <tr>
                    <td colSpan="13" className="px-2 py-8 text-center">
                      <div className="flex flex-col items-center gap-1.5">
                        <Calendar className="h-10 w-10 text-gray-300" />
                        <p className="text-gray-400 font-medium text-sm">No bookings found</p>
                        <p className="text-gray-300 text-xs">Try adjusting your search or filter</p>
                      </div>
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          {/* Pagination - Compact */}
          <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 border-t border-gray-200 bg-gradient-to-r from-gray-50 to-gray-100">
            <div className="flex items-center gap-2">
              <span className="text-xs text-gray-500">
                <span className="font-medium text-gray-700">{bookings.length}</span> of{' '}
                <span className="font-medium text-gray-700">{(total ?? 0).toLocaleString()}</span>
              </span>
              
              <div className="flex items-center gap-1">
                <span className="text-[10px] text-gray-400 flex items-center gap-0.5">
                  <Settings className="h-3 w-3" />
                </span>
                <select
                  value={pageSize}
                  onChange={(e) => {
                    setPageSize(Number(e.target.value));
                    setPage(1);
                  }}
                  className="px-1.5 py-1 border border-gray-300 rounded-lg text-[10px] bg-white focus:ring-2 focus:ring-orange-500 focus:border-transparent cursor-pointer hover:border-orange-400 transition"
                >
                  {pageSizeOptions.map((size) => (
                    <option key={size} value={size}>
                      {size}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="flex items-center gap-1.5">
              <span className="text-[10px] text-gray-400">
                Page {page} of {totalPages}
              </span>
              <button 
                onClick={() => setPage(p => Math.max(1, p - 1))} 
                disabled={page <= 1} 
                className="flex items-center gap-0.5 px-2 py-1 border border-gray-300 rounded-lg text-[10px] disabled:opacity-40 hover:bg-white transition bg-white shadow-sm hover:shadow disabled:hover:bg-transparent disabled:hover:shadow-sm"
              >
                <ChevronLeft className="h-3.5 w-3.5" /> Prev
              </button>
              <button 
                onClick={() => setPage(p => p + 1)} 
                disabled={bookings.length < pageSize} 
                className="flex items-center gap-0.5 px-2 py-1 border border-gray-300 rounded-lg text-[10px] disabled:opacity-40 hover:bg-white transition bg-white shadow-sm hover:shadow disabled:hover:bg-transparent disabled:hover:shadow-sm"
              >
                Next <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modals - same as before, keeping them compact */}
      {isCompleteModalOpen && completeBooking && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm" onClick={closeCompleteModal}>
          <div className="relative max-w-2xl w-full mx-4 max-h-[90vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
            <div className="bg-white rounded-2xl shadow-2xl overflow-hidden">
              <div className="bg-gradient-to-r from-purple-600 to-indigo-600 px-6 py-5">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-full bg-white/20 backdrop-blur-sm flex items-center justify-center">
                      <CheckCircle className="h-5 w-5 text-white" />
                    </div>
                    <div>
                      <h3 className="text-white font-bold text-lg">Complete & Mark Paid</h3>
                      <p className="text-purple-200 text-sm">Complete booking and release payment</p>
                    </div>
                  </div>
                  <button 
                    onClick={closeCompleteModal}
                    className="text-white/70 hover:text-white transition p-1 rounded-full hover:bg-white/20"
                  >
                    <X className="h-5 w-5" />
                  </button>
                </div>
              </div>

              <div className="p-6 space-y-4">
                <div className="grid grid-cols-2 gap-3">
                  <div className="bg-gray-50 rounded-lg p-3">
                    <p className="text-xs text-gray-500">Booking ID</p>
                    <p className="font-mono text-sm font-medium">{completeBooking.id?.slice(0, 12)}</p>
                  </div>
                  <div className="bg-gray-50 rounded-lg p-3">
                    <p className="text-xs text-gray-500">Status</p>
                    <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${statusColors[completeBooking.status] || 'bg-gray-100'}`}>
                      {completeBooking.status}
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="bg-blue-50 rounded-lg p-3 border border-blue-100">
                    <p className="text-xs text-blue-600 font-medium">👤 Hirer</p>
                    <p className="font-medium text-sm">{completeBooking.hirer?.name || 'N/A'}</p>
                    <p className="text-xs text-gray-400">{completeBooking.hirer?.phone || ''}</p>
                  </div>
                  <div className="bg-purple-50 rounded-lg p-3 border border-purple-100">
                    <p className="text-xs text-purple-600 font-medium">👤 Provider</p>
                    <p className="font-medium text-sm">{completeBooking.provider?.name || 'N/A'}</p>
                    <p className="text-xs text-gray-400">{completeBooking.provider?.phone || ''}</p>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="bg-amber-50 rounded-lg p-3 border border-amber-100">
                    <p className="text-xs text-amber-600 font-medium">⭐ Client Review</p>
                    {completeBooking.rating ? (
                      <>
                        {renderStars(completeBooking.rating)}
                        <p className="text-sm text-gray-600 mt-1">{completeBooking.review || 'No review text'}</p>
                      </>
                    ) : (
                      <p className="text-sm text-gray-400">No review yet</p>
                    )}
                  </div>
                  <div className="bg-rose-50 rounded-lg p-3 border border-rose-100">
                    <p className="text-xs text-rose-600 font-medium">⭐ KoPartner Review</p>
                    {completeBooking.kopartner_rating ? (
                      <>
                        {renderStars(completeBooking.kopartner_rating)}
                        <p className="text-sm text-gray-600 mt-1">{completeBooking.kopartner_review || 'No review text'}</p>
                      </>
                    ) : (
                      <p className="text-sm text-gray-400">No review yet</p>
                    )}
                  </div>
                </div>

                <div className="bg-gray-50 rounded-lg p-3 space-y-1">
                  <p className="font-semibold text-gray-700 text-sm mb-1">💳 Payment Details<AmountToggle className="ml-1" /></p>
                  <div className="flex justify-between py-1 border-b border-gray-200">
                    <span className="text-sm text-gray-500">Amount (Without GST)</span>
                    <span className="text-sm font-medium"><Amount>₹{calculateAmountBreakdown(completeBooking, 0).amountWithoutGst.toFixed(2)}</Amount></span>
                  </div>
                  <div className="flex justify-between py-1 border-b border-gray-200">
                    <span className="text-sm text-gray-500">GST (18%)</span>
                    <span className="text-sm font-medium"><Amount>₹{calculateAmountBreakdown(completeBooking, 0).gstAmount.toFixed(2)}</Amount></span>
                  </div>
                  <div className="flex justify-between py-1 border-b border-gray-200">
                    <span className="text-sm text-gray-500">Total (With GST)</span>
                    <span className="text-sm font-bold text-emerald-600"><Amount>₹{calculateAmountBreakdown(completeBooking, 0).totalWithGst.toFixed(2)}</Amount></span>
                  </div>
                  <div className="flex justify-between py-1">
                    <span className="text-sm text-gray-500">Payment Status</span>
                    <span className="px-2 py-0.5 rounded text-xs font-medium bg-amber-100 text-amber-700">⏳ Pending</span>
                  </div>
                </div>

                <div className="bg-purple-50 rounded-lg p-3 border border-purple-100">
                  <p className="text-xs text-purple-600 font-medium">👤 Reviewed By</p>
                  <p className="text-sm font-medium text-gray-800">Admin (You)</p>
                  <p className="text-xs text-gray-400">{canPayout ? 'This booking will be completed and marked as paid by you' : 'This booking will be completed by you. Payout will stay pending.'}</p>
                </div>

                <div className="flex gap-3 pt-2">
                  <button
                    onClick={closeCompleteModal}
                    className="flex-1 px-4 py-3 border border-gray-300 rounded-xl text-sm font-medium text-gray-700 hover:bg-gray-50 transition"
                  >
                    Cancel
                  </button>
                  <button
                    onClick={submitCompleteAndMarkPaid}
                    disabled={completeLoading}
                    className="flex-1 px-4 py-3 bg-gradient-to-r from-emerald-600 to-green-600 text-white rounded-xl text-sm font-medium hover:from-emerald-700 hover:to-green-700 transition shadow-lg shadow-emerald-500/25 flex items-center justify-center gap-2 disabled:opacity-50"
                  >
                    {completeLoading ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        Processing...
                      </>
                    ) : (
                      <>
                        <CheckCircle className="h-4 w-4" />
                        {canPayout ? 'Complete & Mark Paid' : 'Complete'}
                      </>
                    )}
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Mark Paid Modal */}
      {isMarkPaidModalOpen && markPaidBooking && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm" onClick={closeMarkPaidModal}>
          <div className="relative max-w-2xl w-full mx-4 max-h-[90vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
            <div className="bg-white rounded-2xl shadow-2xl overflow-hidden">
              <div className="bg-gradient-to-r from-amber-600 to-orange-600 px-6 py-5">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-full bg-white/20 backdrop-blur-sm flex items-center justify-center">
                      <DollarSign className="h-5 w-5 text-white" />
                    </div>
                    <div>
                      <h3 className="text-white font-bold text-lg">Mark Paid</h3>
                      <p className="text-amber-200 text-sm">Release payment for this booking</p>
                    </div>
                  </div>
                  <button 
                    onClick={closeMarkPaidModal}
                    className="text-white/70 hover:text-white transition p-1 rounded-full hover:bg-white/20"
                  >
                    <X className="h-5 w-5" />
                  </button>
                </div>
              </div>

              <div className="p-6 space-y-4">
                <div className="grid grid-cols-2 gap-3">
                  <div className="bg-gray-50 rounded-lg p-3">
                    <p className="text-xs text-gray-500">Booking ID</p>
                    <p className="font-mono text-sm font-medium">{markPaidBooking.id?.slice(0, 12)}</p>
                  </div>
                  <div className="bg-gray-50 rounded-lg p-3">
                    <p className="text-xs text-gray-500">Status</p>
                    <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${statusColors[markPaidBooking.status] || 'bg-gray-100'}`}>
                      {markPaidBooking.status}
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="bg-blue-50 rounded-lg p-3 border border-blue-100">
                    <p className="text-xs text-blue-600 font-medium">👤 Hirer</p>
                    <p className="font-medium text-sm">{markPaidBooking.hirer?.name || 'N/A'}</p>
                    <p className="text-xs text-gray-400">{markPaidBooking.hirer?.phone || ''}</p>
                  </div>
                  <div className="bg-purple-50 rounded-lg p-3 border border-purple-100">
                    <p className="text-xs text-purple-600 font-medium">👤 Provider</p>
                    <p className="font-medium text-sm">{markPaidBooking.provider?.name || 'N/A'}</p>
                    <p className="text-xs text-gray-400">{markPaidBooking.provider?.phone || ''}</p>
                  </div>
                </div>

                <div className="bg-gray-50 rounded-lg p-3 space-y-1">
                  <p className="font-semibold text-gray-700 text-sm mb-1">💳 Payment Details<AmountToggle className="ml-1" /></p>
                  <div className="flex justify-between py-1 border-b border-gray-200">
                    <span className="text-sm text-gray-500">Amount (Without GST)</span>
                    <span className="text-sm font-medium"><Amount>₹{calculateAmountBreakdown(markPaidBooking, 0).amountWithoutGst.toFixed(2)}</Amount></span>
                  </div>
                  <div className="flex justify-between py-1 border-b border-gray-200">
                    <span className="text-sm text-gray-500">GST (18%)</span>
                    <span className="text-sm font-medium"><Amount>₹{calculateAmountBreakdown(markPaidBooking, 0).gstAmount.toFixed(2)}</Amount></span>
                  </div>
                  <div className="flex justify-between py-1 border-b border-gray-200">
                    <span className="text-sm text-gray-500">Total (With GST)</span>
                    <span className="text-sm font-bold text-emerald-600"><Amount>₹{calculateAmountBreakdown(markPaidBooking, 0).totalWithGst.toFixed(2)}</Amount></span>
                  </div>
                  <div className="flex justify-between py-1">
                    <span className="text-sm text-gray-500">Payment Status</span>
                    <span className="px-2 py-0.5 rounded text-xs font-medium bg-amber-100 text-amber-700">⏳ Pending</span>
                  </div>
                </div>

                <div className="bg-amber-50 rounded-lg p-3 border border-amber-100">
                  <p className="text-xs text-amber-600 font-medium">👤 Reviewed By</p>
                  <p className="text-sm font-medium text-gray-800">Admin (You)</p>
                  <p className="text-xs text-gray-400">This payment will be released to the provider</p>
                </div>

                <div className="flex gap-3 pt-2">
                  <button
                    onClick={closeMarkPaidModal}
                    className="flex-1 px-4 py-3 border border-gray-300 rounded-xl text-sm font-medium text-gray-700 hover:bg-gray-50 transition"
                  >
                    Cancel
                  </button>
                  <button
                    onClick={submitMarkPaid}
                    disabled={markPaidLoading}
                    className="flex-1 px-4 py-3 bg-gradient-to-r from-emerald-600 to-green-600 text-white rounded-xl text-sm font-medium hover:from-emerald-700 hover:to-green-700 transition shadow-lg shadow-emerald-500/25 flex items-center justify-center gap-2 disabled:opacity-50"
                  >
                    {markPaidLoading ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        Processing...
                      </>
                    ) : (
                      <>
                        <DollarSign className="h-4 w-4" />
                        Mark as Paid
                      </>
                    )}
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Cancel Booking Modal */}
      {isCancelModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm" onClick={closeCancelModal}>
          <div className="relative max-w-md w-full mx-4" onClick={(e) => e.stopPropagation()}>
            <div className="bg-white rounded-2xl shadow-2xl overflow-hidden animate-scale-in">
              <div className="bg-gradient-to-r from-rose-600 to-red-600 px-6 py-5">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-full bg-white/20 backdrop-blur-sm flex items-center justify-center">
                      <Trash2 className="h-5 w-5 text-white" />
                    </div>
                    <div>
                      <h3 className="text-white font-bold text-lg">Cancel Booking</h3>
                      <p className="text-rose-200 text-sm">This action cannot be undone</p>
                    </div>
                  </div>
                  <button 
                    onClick={closeCancelModal}
                    className="text-white/70 hover:text-white transition p-1 rounded-full hover:bg-white/20"
                  >
                    <X className="h-5 w-5" />
                  </button>
                </div>
              </div>

              <div className="p-6 space-y-4">
                <div className="bg-amber-50 border border-amber-200 rounded-xl p-3 text-sm text-amber-700">
                  <strong>⚠️ Warning:</strong> Cancelling this booking will:
                  <ul className="list-disc list-inside mt-1 text-xs text-amber-600 space-y-0.5">
                    <li>Update booking status to 'cancelled'</li>
                    <li>Refund service credit to the hirer</li>
                    <li>Notify both parties</li>
                  </ul>
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1.5">
                    Reason for Cancellation <span className="text-gray-400">(Optional)</span>
                  </label>
                  <textarea
                    value={cancelReason}
                    onChange={(e) => setCancelReason(e.target.value)}
                    placeholder="Enter reason for cancelling this booking..."
                    className="w-full px-4 py-2.5 border border-gray-300 rounded-xl text-sm focus:ring-2 focus:ring-rose-500 focus:border-transparent resize-none bg-gray-50 hover:bg-white transition"
                    rows="3"
                  />
                </div>

                <div className="flex gap-3 pt-2">
                  <button
                    onClick={closeCancelModal}
                    className="flex-1 px-4 py-3 border border-gray-300 rounded-xl text-sm font-medium text-gray-700 hover:bg-gray-50 transition"
                  >
                    Cancel
                  </button>
                  <button
                    onClick={confirmCancelBooking}
                    disabled={cancelling}
                    className="flex-1 px-4 py-3 bg-gradient-to-r from-rose-600 to-red-600 text-white rounded-xl text-sm font-medium hover:from-rose-700 hover:to-red-700 transition shadow-lg shadow-rose-500/25 flex items-center justify-center gap-2 disabled:opacity-50"
                  >
                    {cancelling ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        Processing...
                      </>
                    ) : (
                      <>
                        <Trash2 className="h-4 w-4" />
                        Confirm Cancel
                      </>
                    )}
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Image Modal */}
      {isImageModalOpen && selectedImage && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-md" onClick={closeImageModal}>
          <div className="relative max-w-4xl w-full mx-4" onClick={(e) => e.stopPropagation()}>
            <button onClick={closeImageModal} className="absolute -top-12 right-0 text-white hover:text-gray-300 transition p-2">
              <X className="h-8 w-8" />
            </button>
            <div className="bg-white rounded-2xl overflow-hidden shadow-2xl">
              <div className="bg-gradient-to-r from-purple-600 to-indigo-600 px-6 py-4">
                <h3 className="text-white font-semibold text-lg">{selectedUserName}</h3>
                <p className="text-purple-200 text-sm">Profile Photo</p>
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

      {/* Name Modal */}
      {isNameModalOpen && selectedUserForModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm" onClick={closeNameModal}>
          <div className="relative max-w-sm w-full mx-4" onClick={(e) => e.stopPropagation()}>
            <div className="bg-white rounded-2xl shadow-2xl overflow-hidden animate-scale-in">
              <div className={`px-6 py-5 ${
                selectedUserForModal.role === 'Hirer' 
                  ? 'bg-gradient-to-r from-blue-600 to-blue-700' 
                  : 'bg-gradient-to-r from-purple-600 to-purple-700'
              }`}>
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div className="w-12 h-12 rounded-full bg-white/20 backdrop-blur-sm flex items-center justify-center text-white font-bold text-xl border-2 border-white/30">
                      {(selectedUserForModal.name || '?')[0]?.toUpperCase()}
                    </div>
                    <div>
                      <h3 className="text-white font-semibold text-lg">{selectedUserForModal.name || 'User'}</h3>
                      <p className="text-white/80 text-sm">{selectedUserForModal.role}</p>
                    </div>
                  </div>
                  <button 
                    onClick={closeNameModal}
                    className="text-white/70 hover:text-white transition p-1 rounded-full hover:bg-white/20"
                  >
                    <X className="h-5 w-5" />
                  </button>
                </div>
              </div>

              <div className="p-6 space-y-4">
                <div className="space-y-2">
                  <div className="flex items-center gap-2 text-sm text-gray-600">
                    <Phone className="h-4 w-4 text-gray-400" />
                    <span>{selectedUserForModal.phone || 'No phone'}</span>
                  </div>
                  {selectedUserForModal.email && (
                    <div className="flex items-center gap-2 text-sm text-gray-600">
                      <Mail className="h-4 w-4 text-gray-400" />
                      <span>{selectedUserForModal.email}</span>
                    </div>
                  )}
                  {selectedUserForModal.city && (
                    <div className="flex items-center gap-2 text-sm text-gray-600">
                      <MapPin className="h-4 w-4 text-gray-400" />
                      <span>{selectedUserForModal.city}</span>
                    </div>
                  )}
                </div>

                <div className="border-t border-gray-100 pt-4">
                  <div className="flex items-center justify-between text-xs text-gray-400">
                    <span>User ID: {selectedUserForModal.id?.slice(0, 8) || 'N/A'}</span>
                    <span>Role: {selectedUserForModal.role}</span>
                  </div>
                </div>

                <button
                  onClick={handleViewProfile}
                  className="w-full py-3 bg-gradient-to-r from-purple-600 to-indigo-600 text-white rounded-xl font-medium hover:from-purple-700 hover:to-indigo-700 transition shadow-lg shadow-purple-500/25 hover:shadow-purple-500/40 flex items-center justify-center gap-2"
                >
                  <ExternalLink className="h-4 w-4" />
                  View Full Profile
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Admin Booking Chat Modal */}
      {isChatModalOpen && chatBooking && (
        <AdminBookingChatModal booking={chatBooking} onClose={closeChatModal} />
      )}

      {/* Invoice Modal */}
      {isInvoiceModalOpen && invoiceData && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm" onClick={closeInvoiceModal}>
          <div className="relative max-w-2xl w-full mx-4 max-h-[90vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
            <button onClick={closeInvoiceModal} className="absolute -top-12 right-0 text-white hover:text-gray-300 transition p-2">
              <X className="h-8 w-8" />
            </button>
            <div className="bg-white rounded-2xl shadow-2xl overflow-hidden">
              <div className="bg-gradient-to-r from-purple-600 to-indigo-600 px-6 py-4 flex items-center justify-between">
                <div>
                  <h3 className="text-white font-bold text-xl">Booking Invoice</h3>
                  <p className="text-purple-200 text-sm">{invoiceData.booking?.service || 'Booking'}</p>
                </div>
                <button onClick={downloadPDF} className="px-4 py-2 bg-white/20 backdrop-blur-sm rounded-xl hover:bg-white/30 transition flex items-center gap-2 text-white text-sm font-medium border border-white/10">
                  <Printer className="h-4 w-4" /> Download PDF
                </button>
              </div>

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
                      <span className="text-sm font-medium">₹{invoiceData.amountWithoutGst.toFixed(2)}</span>
                    </div>
                    <div className="flex justify-between py-1 border-b border-gray-200">
                      <span className="text-sm text-gray-500">GST (18%)</span>
                      <span className="text-sm font-medium">₹{invoiceData.gst.toFixed(2)}</span>
                    </div>
                    <div className="flex justify-between py-1 border-b border-gray-200">
                      <span className="text-sm text-gray-500">Commission (20%)</span>
                      <span className="text-sm font-medium">₹{invoiceData.commission.toFixed(2)}</span>
                    </div>
                    <div className="flex justify-between py-1">
                      <span className="text-sm text-gray-500 font-semibold">Total Amount (With GST)</span>
                      <span className="text-sm font-bold text-emerald-600">₹{invoiceData.totalWithGst.toFixed(2)}</span>
                    </div>
                    <div className="flex justify-between py-1">
                      <span className="text-sm text-gray-500">Payment Status</span>
                      <span className={`px-2 py-0.5 rounded text-xs font-medium ${paymentStatusColors[invoiceData.booking?.payment_status] || 'bg-gray-100 text-gray-500'}`}>
                        {invoiceData.booking?.payment_status || 'N/A'}
                      </span>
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

      <style>{`
        @keyframes scale-in {
          from {
            opacity: 0;
            transform: scale(0.95) translateY(10px);
          }
          to {
            opacity: 1;
            transform: scale(1) translateY(0);
          }
        }
        .animate-scale-in {
          animation: scale-in 0.2s ease-out;
        }
      `}</style>
    </div>
  );
};

export default BookingsPage;