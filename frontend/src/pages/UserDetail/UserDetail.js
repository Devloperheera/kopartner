import React, { useState, useEffect } from 'react';
import { 
  ChevronLeft, Loader2, Eye, Download, Calendar, DollarSign, 
  CreditCard, User, Mail, Phone, MapPin, Award, Shield, Clock, 
  CheckCircle, XCircle, X, FileText, Printer, Edit2, Save, 
  AlertCircle, Trash2, RefreshCw, Coins, Bell, Smartphone, Globe, Cpu
} from 'lucide-react';
import { adminAxios, API } from '../../utils/adminAxios';
import { Can, useAdminAccess } from '../admin/access/AdminAccess';
import { Amount, AmountToggle } from '../admin/access/Amount';

const UserDetail = ({ userId: userIdProp, onBack }) => {
  const { can } = useAdminAccess();
  const showBookings = can('bookings.view');
  const showTransactions = can('transactions.view');
  const showCredits = can('transactions.view', 'users.credits');
  const userId = userIdProp || window.location.pathname.match(/\/admin\/users\/([^/]+)/)?.[1] || '';
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [activeTab, setActiveTab] = useState('overview');
  const [isImageModalOpen, setIsImageModalOpen] = useState(false);
  const [selectedInvoice, setSelectedInvoice] = useState(null);
  const [isInvoiceModalOpen, setIsInvoiceModalOpen] = useState(false);
  
  const [editingCreditId, setEditingCreditId] = useState(null);
  const [editCreditAmount, setEditCreditAmount] = useState('');
  const [editLoading, setEditLoading] = useState(false);
  const [editError, setEditError] = useState(null);
  const [editSuccess, setEditSuccess] = useState(null);
  
  const [editingAvailableCredit, setEditingAvailableCredit] = useState(false);
  const [editAvailableCount, setEditAvailableCount] = useState('');
  const [editAvailableLoading, setEditAvailableLoading] = useState(false);

  // ============================================
  // ✅ FORMAT FUNCTIONS
  // ============================================
  
  const formatDate = (v) => {
    if (!v) return '—';
    return new Date(v).toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
  };

  const formatDateTime = (v) => {
    if (!v) return '—';
    return new Date(v).toLocaleString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  const formatCurrency = (amount) => {
    return <Amount>₹{Number(amount || 0).toFixed(2)}</Amount>;
  };

  const statusColor = (status) => {
    const map = {
      success: 'bg-emerald-100 text-emerald-700 border-emerald-200',
      pending: 'bg-yellow-100 text-yellow-700 border-yellow-200',
      failed: 'bg-rose-100 text-rose-700 border-rose-200',
      accepted: 'bg-blue-100 text-blue-700 border-blue-200',
      completed: 'bg-emerald-100 text-emerald-700 border-emerald-200',
      rejected: 'bg-rose-100 text-rose-700 border-rose-200',
      cancelled: 'bg-gray-100 text-gray-600 border-gray-200',
      payment_pending: 'bg-amber-100 text-amber-700 border-amber-200',
    };
    return map[status] || 'bg-gray-100 text-gray-600 border-gray-200';
  };

  useEffect(() => {
    fetchFull();
  }, [userId]);

  const fetchFull = async () => {
    if (!userId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setLoadError('');
    try {
      const res = await adminAxios.get(`${API}/admin/users/${userId}/full`, { timeout: 45000 });
      setData(res.data.data);
    } catch (err) {
      setData(null);
      setLoadError(err.response?.data?.message || err.message || 'User load nahi ho paaya.');
      console.error('Failed to fetch user details:', err);
    }
    setLoading(false);
  };

  // ============================================
  // ✅ CREDIT EDIT FUNCTIONS
  // ============================================

  const startEditingCredit = (creditId, currentAmount) => {
    setEditingCreditId(creditId);
    setEditCreditAmount(currentAmount?.toString() || '');
    setEditError(null);
    setEditSuccess(null);
  };

  const cancelEditingCredit = () => {
    setEditingCreditId(null);
    setEditCreditAmount('');
    setEditError(null);
    setEditSuccess(null);
    setEditLoading(false);
  };

  const saveCreditEdit = async (transactionId) => {
    if (!editingCreditId) return;
    
    setEditLoading(true);
    setEditError(null);
    setEditSuccess(null);

    try {
      const numValue = parseFloat(editCreditAmount);
      if (isNaN(numValue) || numValue < 0) {
        setEditError('Please enter a valid amount (must be a number >= 0)');
        setEditLoading(false);
        return;
      }

      await adminAxios.patch(
        `${API}/admin/transactions/${transactionId}/update-amount`,
        { amount: numValue }
      );

      setEditSuccess('Service credit amount updated successfully!');
      
      setTimeout(() => {
        fetchFull();
        cancelEditingCredit();
      }, 1500);

    } catch (err) {
      console.error('❌ Edit error:', err);
      setEditError(err.response?.data?.message || 'Failed to update. Please try again.');
    } finally {
      setEditLoading(false);
    }
  };

  const handleKeyPress = (e, transactionId) => {
    if (e.key === 'Enter') {
      saveCreditEdit(transactionId);
    } else if (e.key === 'Escape') {
      cancelEditingCredit();
    }
  };

  // ============================================
  // ✅ AVAILABLE CREDITS COUNT EDIT
  // ============================================

  const startEditingAvailableCount = (currentCount) => {
    setEditingAvailableCredit(true);
    setEditAvailableCount(currentCount?.toString() || '0');
    setEditError(null);
    setEditSuccess(null);
  };

  const cancelEditingAvailableCount = () => {
    setEditingAvailableCredit(false);
    setEditAvailableCount('');
    setEditError(null);
    setEditSuccess(null);
    setEditAvailableLoading(false);
  };

  const saveAvailableCountEdit = async () => {
    setEditAvailableLoading(true);
    setEditError(null);
    setEditSuccess(null);

    try {
      const targetCount = parseInt(editAvailableCount);
      if (isNaN(targetCount) || targetCount < 0) {
        setEditError('Please enter a valid number >= 0');
        setEditAvailableLoading(false);
        return;
      }

      const currentCount = availableCredits.length;

      if (targetCount === currentCount) {
        setEditSuccess('No change in credit count');
        setTimeout(() => {
          cancelEditingAvailableCount();
        }, 1500);
        setEditAvailableLoading(false);
        return;
      }

      if (targetCount > currentCount) {
        const firstCredit = availableCredits[0];
        if (!firstCredit) {
          setEditError('No existing credit to copy from');
          setEditAvailableLoading(false);
          return;
        }

        const creditsToAdd = targetCount - currentCount;
        const baseAmount = Number(firstCredit.amount || 1180) / (currentCount || 1);
        
        for (let i = 0; i < creditsToAdd; i++) {
          await adminAxios.post(
            `${API}/admin/users/${userId}/credits`,
            {
              amount: Math.round(baseAmount),
              services: firstCredit.provider_data?.services || []
            }
          );
        }
        
        setEditSuccess(`Added ${creditsToAdd} new credit(s)!`);

      } else if (targetCount < currentCount) {
        const creditsToRemove = currentCount - targetCount;
        const sortedCredits = [...availableCredits].sort(
          (a, b) => new Date(a.created_at) - new Date(b.created_at)
        );
        const toRemove = sortedCredits.slice(0, creditsToRemove);
        
        for (const credit of toRemove) {
          await adminAxios.delete(
            `${API}/admin/transactions/${credit.id}`
          );
        }
        
        setEditSuccess(`Removed ${creditsToRemove} credit(s)!`);
      }

      setTimeout(() => {
        fetchFull();
        cancelEditingAvailableCount();
      }, 1500);

    } catch (err) {
      console.error('❌ Edit error:', err);
      setEditError(err.response?.data?.message || 'Failed to update. Please try again.');
    } finally {
      setEditAvailableLoading(false);
    }
  };

  const handleAvailableKeyPress = (e) => {
    if (e.key === 'Enter') {
      saveAvailableCountEdit();
    } else if (e.key === 'Escape') {
      cancelEditingAvailableCount();
    }
  };

  // ============================================
  // DELETE FUNCTIONS
  // ============================================

  const deleteOtps = async () => {
    if (!window.confirm('Delete all OTP records for this user?')) return;
    try {
      await adminAxios.delete(`${API}/admin/users/${userId}/otps`);
      fetchFull();
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to delete OTPs');
    }
  };

  const revokeTokens = async () => {
    if (!window.confirm('Revoke all sessions for this user?')) return;
    try {
      await adminAxios.post(`${API}/admin/users/${userId}/revoke-tokens`);
      fetchFull();
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to revoke tokens');
    }
  };

  const deleteNotifs = async () => {
    if (!window.confirm('Delete all notifications for this user?')) return;
    try {
      await adminAxios.delete(`${API}/admin/users/${userId}/notifications`);
      fetchFull();
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to delete notifications');
    }
  };

  // ============================================
  // IMAGE & INVOICE MODALS
  // ============================================

  const openImageModal = (e) => {
    e.stopPropagation();
    setIsImageModalOpen(true);
  };

  const closeImageModal = () => {
    setIsImageModalOpen(false);
  };

  const openInvoiceModal = (transaction, type) => {
    setSelectedInvoice({ ...transaction, type });
    setIsInvoiceModalOpen(true);
  };

  const closeInvoiceModal = () => {
    setIsInvoiceModalOpen(false);
    setSelectedInvoice(null);
  };

  // ============================================
  // PDF GENERATION
  // ============================================

  const downloadPDF = (transaction) => {
    if (!transaction) return;

    const totalWithGST = Number(transaction.amount || 0);
    const amountWithoutGST = totalWithGST / 1.18;
    const gst = totalWithGST - amountWithoutGST;

    const invoiceHTML = `
      <!DOCTYPE html>
      <html>
      <head>
        <meta charset="UTF-8">
        <title>Invoice</title>
        <style>
          * { margin: 0; padding: 0; box-sizing: border-box; }
          body { font-family: 'Arial', sans-serif; background: #f8f9fa; display: flex; justify-content: center; padding: 40px 20px; }
          .invoice { max-width: 800px; width: 100%; background: white; border-radius: 16px; box-shadow: 0 10px 40px rgba(0,0,0,0.1); overflow: hidden; }
          .invoice-header { background: linear-gradient(135deg, #7c3aed, #4f46e5); padding: 30px 40px; color: white; display: flex; justify-content: space-between; align-items: center; }
          .invoice-header h1 { font-size: 28px; font-weight: 700; }
          .invoice-header .subtitle { font-size: 14px; opacity: 0.8; }
          .invoice-header .invoice-id { text-align: right; font-size: 14px; opacity: 0.9; }
          .invoice-header .invoice-id span { display: block; font-weight: 600; font-size: 18px; }
          .invoice-body { padding: 30px 40px; }
          .bill-to { background: #f8fafc; border-radius: 12px; padding: 20px; margin-bottom: 24px; border: 1px solid #e2e8f0; }
          .bill-to h3 { font-size: 14px; color: #64748b; text-transform: uppercase; }
          .bill-to p { font-size: 15px; color: #1e293b; margin: 3px 0; }
          .bill-to .label { color: #94a3b8; }
          .payment-table { width: 100%; border-collapse: collapse; margin: 20px 0; }
          .payment-table th { background: #f1f5f9; text-align: left; padding: 12px 16px; font-size: 12px; font-weight: 600; color: #475569; text-transform: uppercase; }
          .payment-table td { padding: 12px 16px; border-bottom: 1px solid #e2e8f0; font-size: 14px; color: #1e293b; }
          .payment-table .total-row { background: #f8fafc; font-weight: 700; }
          .status-badge { display: inline-block; padding: 4px 12px; border-radius: 20px; font-size: 12px; font-weight: 600; }
          .status-success { background: #d1fae5; color: #065f46; }
          .status-pending { background: #fef3c7; color: #92400e; }
          .status-failed { background: #fecaca; color: #991b1b; }
          .footer { border-top: 1px solid #e2e8f0; padding: 20px 40px; text-align: center; font-size: 13px; color: #94a3b8; background: #fafbfc; }
          .footer .brand { color: #7c3aed; font-weight: 600; }
          @media print { body { background: white; padding: 0; } .invoice { box-shadow: none; border-radius: 0; } }
        </style>
      </head>
      <body>
        <div class="invoice">
          <div class="invoice-header">
            <div>
              <h1>🧾 Invoice</h1>
              <div class="subtitle">KoPartner • Transaction Receipt</div>
            </div>
            <div class="invoice-id">
              Invoice ID
              <span>INV-${(transaction.id || '').slice(0, 8)}</span>
            </div>
          </div>
          <div class="invoice-body">
            <div class="bill-to">
              <h3>📋 Bill To</h3>
              <p><span class="label">Name:</span> ${profile?.name || 'N/A'}</p>
              <p><span class="label">Phone:</span> ${user?.phone || 'N/A'}</p>
              <p><span class="label">Email:</span> ${user?.email || 'N/A'}</p>
              <p><span class="label">City:</span> ${profile?.city || 'N/A'}</p>
            </div>
            <table class="payment-table">
              <thead>
                <tr><th>Description</th><th>Amount</th></tr>
              </thead>
              <tbody>
                <tr><td>Transaction Type</td><td><strong>${(transaction.type || 'N/A').toUpperCase()}</strong></td></tr>
                <tr><td>Transaction ID</td><td>${transaction.id || 'N/A'}</td></tr>
                <tr><td>Date & Time</td><td>${formatDateTime(transaction.created_at)}</td></tr>
                <tr><td>Provider</td><td>${transaction.provider || 'N/A'}</td></tr>
                <tr><td>Order ID</td><td>${transaction.provider_order_id || 'N/A'}</td></tr>
                <tr><td>Status</td><td><span class="status-badge status-${transaction.status}">${(transaction.status || 'N/A').toUpperCase()}</span></td></tr>
                <tr><td>Amount (Without GST)</td><td>₹${amountWithoutGST.toFixed(2)}</td></tr>
                <tr><td>GST (18%)</td><td>₹${gst.toFixed(2)}</td></tr>
                <tr class="total-row"><td><strong>Total Amount</strong></td><td><strong style="color: #059669; font-size: 18px;">₹${totalWithGST.toFixed(2)}</strong></td></tr>
              </tbody>
            </table>
            <div style="margin-top: 20px; padding: 16px; background: #f0fdf4; border-radius: 8px; border-left: 4px solid #059669;">
              <p style="font-size: 13px; color: #065f46;">✅ Payment processed successfully. Thank you for using KoPartner!</p>
            </div>
          </div>
          <div class="footer">
            <p>This is a system generated invoice from <span class="brand">KoPartner</span></p>
            <p style="margin-top: 4px; font-size: 12px;">For any queries, contact us at support@kopartner.in</p>
            <p style="margin-top: 4px; font-size: 11px;">Generated on: ${formatDateTime(new Date().toISOString())}</p>
          </div>
        </div>
        <script>
          window.onload = function() { window.print(); }
        </script>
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

  const downloadTXT = (transaction) => {
    if (!transaction) return;

    const totalWithGST = Number(transaction.amount || 0);
    const amountWithoutGST = totalWithGST / 1.18;
    const gst = totalWithGST - amountWithoutGST;

    const invoiceContent = `
========================================
         KO PARTNER INVOICE
========================================

Invoice ID: INV-${(transaction.id || '').slice(0, 8)}
Transaction ID: ${transaction.id || 'N/A'}
Date: ${formatDateTime(transaction.created_at)}
Type: ${(transaction.type || 'N/A').toUpperCase()}
Status: ${(transaction.status || 'N/A').toUpperCase()}

----------------------------------------
BILL TO:
----------------------------------------
Name: ${profile?.name || 'N/A'}
Phone: ${user?.phone || 'N/A'}
Email: ${user?.email || 'N/A'}
City: ${profile?.city || 'N/A'}

----------------------------------------
PAYMENT DETAILS:
----------------------------------------
Amount (Without GST): ₹${amountWithoutGST.toFixed(2)}
GST (18%):              ₹${gst.toFixed(2)}
Total Amount:           ₹${totalWithGST.toFixed(2)}
Provider:               ${transaction.provider || 'N/A'}
Order ID:               ${transaction.provider_order_id || 'N/A'}

----------------------------------------
Payment Date: ${formatDateTime(transaction.completed_at || transaction.created_at)}
----------------------------------------

Thank you for using KoPartner!
    `;

    const blob = new Blob([invoiceContent], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `invoice_${(transaction.id || '').slice(0, 8)}.txt`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  // ============================================
  // LOADING / ERROR STATES
  // ============================================

  if (loading) {
    return (
      <div className="flex justify-center py-20">
        <Loader2 className="animate-spin h-12 w-12 text-purple-600" />
      </div>
    );
  }

  if (!data) {
    return (
      <div className="text-center py-10">
        <p className="text-gray-500">Failed to load user</p>
        {loadError && <p className="text-xs text-gray-400 mt-2">{loadError}</p>}
        <button
          onClick={fetchFull}
          className="mt-4 px-4 py-2 bg-purple-600 text-white rounded-xl text-sm hover:bg-purple-700 transition"
        >
          Retry
        </button>
      </div>
    );
  }

  // ============================================
  // DATA EXTRACTION
  // ============================================

  const user = data.user || {};
  const profile = data.profile || {};
  const kpProfile = data.kopartner_profile || null;

  const serviceCredits = (data.transactions || []).filter(
    t => t.type === 'booking' && t.status === 'success'
  );
  const availableCredits = serviceCredits.filter(t => t.reference_id === null) || [];
  const usedCredits = serviceCredits.filter(t => t.reference_id !== null) || [];

  const totalCreditAmountWithGST = serviceCredits.reduce((sum, t) => sum + Number(t.amount || 0), 0);
  const totalCreditAmountWithoutGST = totalCreditAmountWithGST / 1.18;
  const totalCreditGST = totalCreditAmountWithGST - totalCreditAmountWithoutGST;

  const availableCreditAmountWithGST = availableCredits.reduce((sum, t) => sum + Number(t.amount || 0), 0);
  const usedCreditAmountWithGST = usedCredits.reduce((sum, t) => sum + Number(t.amount || 0), 0);

  const totalBookings = (data.bookings_as_client?.length || 0) + (data.bookings_as_kopartner?.length || 0);
  const totalEarnings = data.bookings_as_kopartner?.reduce((sum, b) => sum + Number(b.payout_amount || 0), 0) || 0;
  const totalSpent = data.bookings_as_client?.reduce((sum, b) => sum + Number(b.payout_amount || 0), 0) || 0;
  const totalTransactions = data.transactions?.length || 0;

  const completedBookings = data.bookings_as_client?.filter(b => b.status === 'completed').length || 0;
  const completedAsProvider = data.bookings_as_kopartner?.filter(b => b.status === 'completed').length || 0;

  // ============================================
  // COMPONENTS
  // ============================================

  const Field = ({ label, value, badge, badgeColor }) => (
    <div className="flex justify-between items-center py-2 border-b border-gray-100 last:border-0">
      <span className="text-sm text-gray-500">{label}</span>
      {badge ? (
        <span className={`px-2 py-0.5 rounded text-xs font-medium ${badgeColor || 'bg-gray-100 text-gray-600'}`}>
          {value}
        </span>
      ) : (
        <span className="text-sm font-medium text-gray-900">{value || '—'}</span>
      )}
    </div>
  );

  const EditToast = () => {
    if (!editSuccess && !editError) return null;

    return (
      <div className={`fixed bottom-6 right-6 z-50 p-4 rounded-xl shadow-2xl max-w-md animate-slideUp ${
        editSuccess ? 'bg-emerald-50 border-2 border-emerald-300' : 'bg-rose-50 border-2 border-rose-300'
      }`}>
        <div className="flex items-center gap-3">
          {editSuccess ? (
            <CheckCircle className="h-6 w-6 text-emerald-500 flex-shrink-0" />
          ) : (
            <AlertCircle className="h-6 w-6 text-rose-500 flex-shrink-0" />
          )}
          <div className="flex-1">
            <p className={`text-sm font-medium ${editSuccess ? 'text-emerald-700' : 'text-rose-700'}`}>
              {editSuccess || editError}
            </p>
          </div>
          <button
            onClick={() => {
              setEditSuccess(null);
              setEditError(null);
            }}
            className="p-1 rounded-lg hover:bg-white/50 transition text-gray-400 hover:text-gray-600"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>
    );
  };

  const InfoCard = ({ title, icon: Icon, children, className = '' }) => (
    <div className={`bg-white rounded-xl border shadow-sm hover:shadow-md transition ${className}`}>
      <div className="px-5 py-3 border-b bg-gradient-to-r from-gray-50 to-gray-100 rounded-t-xl flex items-center gap-2">
        {Icon && <Icon className="h-4 w-4 text-purple-600" />}
        <h3 className="font-semibold text-sm text-gray-700">{title}</h3>
      </div>
      <div className="p-5">{children}</div>
    </div>
  );

  const StatCard = ({ label, value, icon: Icon, color }) => (
    <div className="bg-white rounded-xl border shadow-sm p-4 text-center hover:shadow-md transition">
      <div className={`inline-flex p-2 rounded-xl ${color} mb-2`}>
        <Icon className="h-5 w-5 text-white" />
      </div>
      <p className="text-2xl font-bold text-gray-900">{value}</p>
      <p className="text-xs text-gray-500">{label}</p>
    </div>
  );

  const EditableStatCard = ({ label, value, icon: Icon, color, subValue, fieldKey }) => {
    const isEditing = editingAvailableCredit && fieldKey === 'availableCredits';

    return (
      <div className="bg-white rounded-xl border shadow-sm p-4 text-center hover:shadow-md transition relative">
        <div className={`inline-flex p-2 rounded-xl ${color} mb-2`}>
          <Icon className="h-5 w-5 text-white" />
        </div>
        
        {isEditing ? (
          <div className="flex items-center justify-center gap-2 mt-1">
            <input
              type="number"
              value={editAvailableCount}
              onChange={(e) => setEditAvailableCount(e.target.value)}
              onKeyDown={handleAvailableKeyPress}
              className="w-20 px-2 py-1 text-sm border-2 border-purple-400 rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-transparent bg-purple-50 text-center"
              placeholder="Count"
              autoFocus
              step="1"
              min="0"
            />
            <button
              onClick={saveAvailableCountEdit}
              disabled={editAvailableLoading}
              className="p-1 rounded-lg bg-emerald-500 text-white hover:bg-emerald-600 transition disabled:opacity-50"
            >
              {editAvailableLoading ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Save className="h-4 w-4" />
              )}
            </button>
            <button
              onClick={cancelEditingAvailableCount}
              className="p-1 rounded-lg bg-gray-200 text-gray-600 hover:bg-gray-300 transition"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        ) : (
          <>
            <p className="text-2xl font-bold text-gray-900">{value}</p>
            <p className="text-xs text-gray-500">{label}</p>
            {subValue && (
              <p className="text-xs font-medium text-purple-600 mt-1">{subValue}</p>
            )}
            <Can perm="users.credits">
              <button
                onClick={() => startEditingAvailableCount(availableCredits.length)}
                className="absolute top-1 right-1 px-1.5 py-0.5 rounded-lg bg-purple-100 text-purple-600 hover:bg-purple-200 transition border border-purple-200 flex items-center gap-0.5 text-[10px]"
                title={`Edit ${label}`}
              >
                <Edit2 className="h-2.5 w-2.5" />
                Edit
              </button>
            </Can>
          </>
        )}
      </div>
    );
  };

  const tabs = [
    { key: 'overview', label: 'Overview' },
    showBookings && { key: 'bookings', label: `Bookings (${totalBookings})` },
    showTransactions && { key: 'transactions', label: `Transactions (${totalTransactions})` },
    showCredits && { key: 'credits', label: `Credits (${serviceCredits.length})` },
    showTransactions && showBookings && { key: 'payments', label: 'Payments & GST' },
    { key: 'notifications', label: `Notifications (${data.notifications?.length || 0})` },
    can('users.security') && { key: 'security', label: 'Security' },
    can('users.documents') && { key: 'documents', label: `Documents (${data.documents?.length || 0})` },
  ].filter(Boolean);

  // ============================================
  // MAIN RENDER
  // ============================================
  return (
    <div className="space-y-6">
      {/* Back Button */}
      <button
        onClick={onBack}
        className="mb-2 text-sm text-purple-600 hover:text-purple-800 flex items-center gap-1 border border-transparent hover:border-purple-200 px-3 py-1.5 rounded-xl transition"
      >
        <ChevronLeft className="h-4 w-4" />
        Back
      </button>

      {/* ===== USER HEADER ===== */}
      <div className="bg-gradient-to-r from-purple-50 via-white to-purple-50 rounded-2xl border shadow-sm p-6 flex flex-col md:flex-row items-center gap-6">
        <div 
          className="relative w-24 h-24 rounded-full border-4 border-purple-200 overflow-hidden flex-shrink-0 cursor-pointer group hover:ring-4 hover:ring-purple-300 transition-all"
          onClick={profile.profile_photo ? openImageModal : null}
        >
          {profile.profile_photo ? (
            <>
              <img
                src={profile.profile_photo}
                className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-300"
                alt={profile.name || 'User'}
                onError={(e) => {
                  e.target.style.display = 'none';
                  const parent = e.target.parentElement;
                  parent.className = 'w-24 h-24 rounded-full bg-gradient-to-br from-purple-100 to-purple-300 flex items-center justify-center text-3xl font-bold text-purple-700 border-4 border-purple-200 flex-shrink-0';
                  parent.textContent = (profile.name || '?')[0]?.toUpperCase();
                }}
              />
              <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                <Eye className="h-6 w-6 text-white" />
              </div>
            </>
          ) : (
            <div className="w-full h-full bg-gradient-to-br from-purple-100 to-purple-300 flex items-center justify-center text-3xl font-bold text-purple-700">
              {(profile.name || '?')[0]?.toUpperCase()}
            </div>
          )}
        </div>

        <div className="flex-1 text-center md:text-left">
          <h2 className="text-2xl font-bold text-gray-900">{profile.name || 'Unnamed User'}</h2>
          <div className="flex flex-wrap justify-center md:justify-start gap-3 mt-1 text-sm text-gray-500">
            <span className="flex items-center gap-1"><Phone className="h-3 w-3" /> {user.phone}</span>
            {user.email && <span className="flex items-center gap-1"><Mail className="h-3 w-3" /> {user.email}</span>}
            {profile.city && <span className="flex items-center gap-1"><MapPin className="h-3 w-3" /> {profile.city}{profile.pincode ? `, ${profile.pincode}` : ''}</span>}
          </div>
          <div className="flex flex-wrap justify-center md:justify-start gap-2 mt-3">
            <span className={`px-3 py-1 rounded-full text-xs font-medium ${user.role === 'kopartner' ? 'bg-purple-100 text-purple-700' : 'bg-blue-100 text-blue-700'}`}>
              {user.role === 'kopartner' ? '👤 Provider' : '🙋 Hirer'}
            </span>
            <span className={`px-3 py-1 rounded-full text-xs font-medium ${user.is_active ? 'bg-emerald-100 text-emerald-700' : 'bg-rose-100 text-rose-700'}`}>
              {user.is_active ? '✅ Active' : '❌ Inactive'}
            </span>
            {user.is_phone_verified && <span className="px-3 py-1 rounded-full text-xs font-medium bg-green-100 text-green-700">📱 Verified</span>}
            {user.is_email_verified && <span className="px-3 py-1 rounded-full text-xs font-medium bg-blue-100 text-blue-700">✉️ Verified</span>}
          </div>
        </div>

        <div className="flex flex-wrap gap-3">
          {showBookings && (
            <>
          <div className="bg-white rounded-xl border shadow-sm px-4 py-2 text-center min-w-[80px]">
            <p className="text-lg font-bold text-gray-900">{totalBookings}</p>
            <p className="text-xs text-gray-500">Bookings</p>
          </div>
          <div className="bg-white rounded-xl border shadow-sm px-4 py-2 text-center min-w-[80px]">
            <p className="text-lg font-bold text-emerald-600">{formatCurrency(totalEarnings)}</p>
            <p className="text-xs text-gray-500">Earnings<AmountToggle className="ml-1" /></p>
          </div>
          <div className="bg-white rounded-xl border shadow-sm px-4 py-2 text-center min-w-[80px]">
            <p className="text-lg font-bold text-amber-600">{formatCurrency(totalSpent)}</p>
            <p className="text-xs text-gray-500">Spent<AmountToggle className="ml-1" /></p>
          </div>
            </>
          )}
          {showCredits && (
          <div className="bg-white rounded-xl border shadow-sm px-4 py-2 text-center min-w-[80px]">
            <p className="text-lg font-bold text-purple-600">{availableCredits.length}</p>
            <p className="text-xs text-gray-500">Available Credits</p>
          </div>
          )}
        </div>
      </div>

      {/* ===== STATS GRID - 5 CARDS ===== */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
        {showBookings && <StatCard label="Total Bookings" value={totalBookings} icon={Calendar} color="bg-blue-500" />}
        {showBookings && <StatCard label="Completed" value={completedBookings + completedAsProvider} icon={CheckCircle} color="bg-emerald-500" />}
        {showCredits && <StatCard label="Total Credits" value={serviceCredits.length} icon={Coins} color="bg-purple-500" />}
        {showCredits && <EditableStatCard 
          label="Available Credits" 
          value={availableCredits.length} 
          icon={CreditCard} 
          color="bg-amber-500"
          subValue={formatCurrency(availableCreditAmountWithGST)}
          fieldKey="availableCredits"
        />}
        {showCredits && <StatCard label={<>Total Amount (With GST)<AmountToggle className="ml-1" /></>} value={formatCurrency(totalCreditAmountWithGST)} icon={DollarSign} color="bg-indigo-500" />}
      </div>

      {/* ===== EDIT TOAST ===== */}
      <EditToast />

      {/* ===== TABS ===== */}
      <div className="flex flex-wrap gap-1 border-b">
        {tabs.map((t) => (
          <button
            key={t.key}
            onClick={() => setActiveTab(t.key)}
            className={`px-4 py-2.5 text-sm font-medium border-b-2 transition ${
              activeTab === t.key
                ? 'border-purple-600 text-purple-600'
                : 'border-transparent text-gray-500 hover:text-gray-700'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* ===== OVERVIEW TAB — WITH ALL DEVICE FIELDS ===== */}
      {activeTab === 'overview' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {/* Account Details */}
          <InfoCard title="Account Details" icon={User}>
            <Field label="User ID" value={user.id?.slice(0, 8) + '...'} />
            <Field label="Phone" value={user.phone} />
            <Field label="Email" value={user.email} />
            <Field label="Role" value={user.role} />
            <Field label="Phone Verified" value={user.is_phone_verified ? 'Yes' : 'No'} badge badgeColor={user.is_phone_verified ? 'bg-emerald-100 text-emerald-700' : 'bg-rose-100 text-rose-700'} />
            <Field label="Email Verified" value={user.is_email_verified ? 'Yes' : 'No'} badge badgeColor={user.is_email_verified ? 'bg-emerald-100 text-emerald-700' : 'bg-rose-100 text-rose-700'} />
            <Field label="Active" value={user.is_active ? 'Yes' : 'No'} badge badgeColor={user.is_active ? 'bg-emerald-100 text-emerald-700' : 'bg-rose-100 text-rose-700'} />
            <Field label="Terms Accepted" value={user.terms_accepted_at ? formatDate(user.terms_accepted_at) : 'No'} />
            <Field label="Joined" value={formatDate(user.created_at)} />
            <Field label="Last Login" value={formatDateTime(user.last_login)} />
          </InfoCard>

          {/* ✅ Device & Location Info (NEW) */}
          <InfoCard title="Device & Location Info" icon={Smartphone}>
            <Field label="Device Type" value={user.device_type || '—'} />
            <Field label="Device Name" value={user.device_name || '—'} />
            <Field label="Device ID" value={user.device_id ? user.device_id.slice(0, 15) + '...' : '—'} />
            <Field label="Brand" value={user.brand || '—'} />
            <Field label="Model" value={user.model || '—'} />
            <Field label="Brand Model" value={user.brand_model || '—'} />
            <Field label="OS Version" value={user.os_version || '—'} />
            <Field label="App Version" value={user.app_version || '—'} />
            <Field label="Build Number" value={user.build_number || '—'} />
            <Field label="Locale" value={user.locale || '—'} />
            <Field label="Country Code" value={user.country_code || '—'} />
            <Field label="Country Name" value={user.country_name || '—'} />
            <Field label="Phone Country Code" value={user.phone_country_code || '—'} />
            <Field label="Timezone" value={user.timezone || '—'} />
            <Field label="IP Address" value={user.ip_address || '—'} />
            <Field label="Last Active" value={formatDateTime(user.last_active_at)} />
            <Field label="Battery Level" value={user.battery_level !== null ? `${user.battery_level}%` : '—'} />
            <Field label="Is Charging" value={user.is_charging !== null ? (user.is_charging ? 'Yes' : 'No') : '—'} />
            <Field label="FCM Token" value={user.fcm_token ? `${user.fcm_token.slice(0, 20)}...` : '—'} />
          </InfoCard>

          {/* Profile Details */}
          <InfoCard title="Profile Details" icon={User}>
            <Field label="Name" value={profile.name} />
            <Field label="Gender" value={profile.gender} />
            <Field label="City" value={profile.city} />
            <Field label="Pincode" value={profile.pincode} />
            <Field label="Birth Year" value={profile.birth_year} />
            <Field label="Bio" value={profile.bio?.slice(0, 60) || '—'} />
            <Field label="Profile Complete" value={profile.profile_completed ? 'Yes' : 'No'} badge badgeColor={profile.profile_completed ? 'bg-emerald-100 text-emerald-700' : 'bg-yellow-100 text-yellow-700'} />
            <Field label="Hobbies" value={(profile.hobbies || []).join(', ') || '—'} />
          </InfoCard>

          {kpProfile && (
            <InfoCard title="KoPartner Profile" icon={Award}>
              <Field label="Membership Paid" value={kpProfile.membership_paid ? 'Yes' : 'No'} badge badgeColor={kpProfile.membership_paid ? 'bg-emerald-100 text-emerald-700' : 'bg-rose-100 text-rose-700'} />
              <Field label="Profile Activated" value={kpProfile.profile_activated ? 'Yes' : 'No'} badge badgeColor={kpProfile.profile_activated ? 'bg-emerald-100 text-emerald-700' : 'bg-yellow-100 text-yellow-700'} />
              <Field label="Online" value={kpProfile.is_online ? 'Yes' : 'No'} badge badgeColor={kpProfile.is_online ? 'bg-emerald-100 text-emerald-700' : 'bg-gray-100 text-gray-600'} />
              <Field label="Rating" value={`${Number(kpProfile.rating || 0).toFixed(1)} / 5 (${kpProfile.total_reviews} reviews)`} />
              <Field label="UPI ID" value={kpProfile.upi_id || '—'} />
              <Field label="Services" value={(kpProfile.services || []).map((s) => s.name || s.service_key).join(', ') || '—'} />
            </InfoCard>
          )}

          {data.memberships?.length > 0 && (
            <InfoCard title="Membership" icon={Shield}>
              {data.memberships.map((m, i) => (
                <div key={i} className="mb-3 last:mb-0">
                  <Field label="Plan" value={m.plan_key} />
                  <Field label="Active" value={m.is_active ? 'Yes' : 'No'} badge badgeColor={m.is_active ? 'bg-emerald-100 text-emerald-700' : 'bg-rose-100 text-rose-700'} />
                  <Field label="Starts" value={formatDate(m.starts_at)} />
                  <Field label="Expires" value={m.expires_at ? formatDate(m.expires_at) : 'Lifetime'} />
                </div>
              ))}
            </InfoCard>
          )}
        </div>
      )}

      {/* ===== BOOKINGS TAB ===== */}
      {activeTab === 'bookings' && (
        <div className="space-y-5">
          <InfoCard title={`As Hirer (${data.bookings_as_client?.length || 0})`}>
            {!data.bookings_as_client || data.bookings_as_client.length === 0 ? (
              <p className="text-gray-400 text-sm">No bookings as hirer</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="bg-gray-50 border-b">
                    <tr>
                      <th className="px-3 py-2 text-left text-xs font-medium text-gray-500">Service</th>
                      <th className="px-3 py-2 text-left text-xs font-medium text-gray-500">Date</th>
                      <th className="px-3 py-2 text-left text-xs font-medium text-gray-500">Amount<AmountToggle className="ml-1" /></th>
                      <th className="px-3 py-2 text-left text-xs font-medium text-gray-500">Status</th>
                      <th className="px-3 py-2 text-left text-xs font-medium text-gray-500">Rating</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {data.bookings_as_client.map((b, i) => (
                      <tr key={i} className="hover:bg-gray-50">
                        <td className="px-3 py-2.5">{(b.selected_services || []).map((s) => s.name || s.service_key).join(', ') || '—'}</td>
                        <td className="px-3 py-2.5 text-gray-600">{b.preferred_date} {b.preferred_time}</td>
                        <td className="px-3 py-2.5 font-medium"><Amount>₹{Number(b.payout_amount || 0)}</Amount></td>
                        <td className="px-3 py-2.5"><span className={`px-2 py-0.5 rounded text-xs font-medium ${statusColor(b.status)}`}>{b.status}</span></td>
                        <td className="px-3 py-2.5 text-gray-600">{b.rating ? `${b.rating}/5` : '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </InfoCard>

          <InfoCard title={`As Provider (${data.bookings_as_kopartner?.length || 0})`}>
            {!data.bookings_as_kopartner || data.bookings_as_kopartner.length === 0 ? (
              <p className="text-gray-400 text-sm">No bookings as provider</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="bg-gray-50 border-b">
                    <tr>
                      <th className="px-3 py-2 text-left text-xs font-medium text-gray-500">Service</th>
                      <th className="px-3 py-2 text-left text-xs font-medium text-gray-500">Date</th>
                      <th className="px-3 py-2 text-left text-xs font-medium text-gray-500">Amount<AmountToggle className="ml-1" /></th>
                      <th className="px-3 py-2 text-left text-xs font-medium text-gray-500">Status</th>
                      <th className="px-3 py-2 text-left text-xs font-medium text-gray-500">Rating</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {data.bookings_as_kopartner.map((b, i) => (
                      <tr key={i} className="hover:bg-gray-50">
                        <td className="px-3 py-2.5">{(b.selected_services || []).map((s) => s.name || s.service_key).join(', ') || '—'}</td>
                        <td className="px-3 py-2.5 text-gray-600">{b.preferred_date} {b.preferred_time}</td>
                        <td className="px-3 py-2.5 font-medium"><Amount>₹{Number(b.payout_amount || 0)}</Amount></td>
                        <td className="px-3 py-2.5"><span className={`px-2 py-0.5 rounded text-xs font-medium ${statusColor(b.status)}`}>{b.status}</span></td>
                        <td className="px-3 py-2.5 text-gray-600">{b.rating ? `${b.rating}/5` : '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </InfoCard>
        </div>
      )}

      {/* ===== TRANSACTIONS TAB ===== */}
      {activeTab === 'transactions' && (
        <InfoCard title="Transactions" icon={CreditCard}>
          {!data.transactions || data.transactions.length === 0 ? (
            <p className="text-gray-400 text-sm">No transactions</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-gray-50 border-b">
                  <tr>
                    <th className="px-3 py-2 text-left text-xs font-medium text-gray-500">ID</th>
                    <th className="px-3 py-2 text-left text-xs font-medium text-gray-500">Type</th>
                    <th className="px-3 py-2 text-left text-xs font-medium text-gray-500">Amount (Without GST)<AmountToggle className="ml-1" /></th>
                    <th className="px-3 py-2 text-left text-xs font-medium text-gray-500">GST (18%)<AmountToggle className="ml-1" /></th>
                    <th className="px-3 py-2 text-left text-xs font-medium text-gray-500">Total<AmountToggle className="ml-1" /></th>
                    <th className="px-3 py-2 text-left text-xs font-medium text-gray-500">Status</th>
                    <th className="px-3 py-2 text-left text-xs font-medium text-gray-500">Provider</th>
                    <th className="px-3 py-2 text-left text-xs font-medium text-gray-500">Date</th>
                    <th className="px-3 py-2 text-left text-xs font-medium text-gray-500">Invoice</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {data.transactions.map((t, i) => {
                    const totalWithGST = Number(t.amount || 0);
                    const amountWithoutGST = totalWithGST / 1.18;
                    const gst = totalWithGST - amountWithoutGST;
                    return (
                      <tr key={i} className="hover:bg-gray-50">
                        <td className="px-3 py-2.5 font-mono text-xs text-gray-500">{t.id?.slice(0, 8)}...</td>
                        <td className="px-3 py-2.5 capitalize">{t.type}</td>
                        <td className="px-3 py-2.5 font-medium"><Amount>₹{amountWithoutGST.toFixed(2)}</Amount></td>
                        <td className="px-3 py-2.5 text-gray-500"><Amount>₹{gst.toFixed(2)}</Amount></td>
                        <td className="px-3 py-2.5 font-medium text-emerald-600"><Amount>₹{totalWithGST.toFixed(2)}</Amount></td>
                        <td className="px-3 py-2.5"><span className={`px-2 py-0.5 rounded text-xs font-medium ${statusColor(t.status)}`}>{t.status}</span></td>
                        <td className="px-3 py-2.5 text-gray-600 capitalize">{t.provider}</td>
                        <td className="px-3 py-2.5 text-gray-600">{formatDateTime(t.created_at)}</td>
                        <td className="px-3 py-2.5">
                          <button
                            onClick={() => openInvoiceModal(t, 'transaction')}
                            className="p-1.5 hover:bg-purple-50 text-purple-600 rounded-lg transition"
                            title="View & Download Invoice"
                          >
                            <FileText className="h-4 w-4" />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </InfoCard>
      )}

      {/* ===== CREDITS TAB ===== */}
      {activeTab === 'credits' && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="bg-gradient-to-br from-purple-50 to-purple-100 rounded-xl border border-purple-200 p-5 text-center">
              <p className="text-sm text-purple-600 font-medium">Total Credits Purchased<AmountToggle className="ml-1" /></p>
              <p className="text-3xl font-bold text-purple-700">{serviceCredits.length}</p>
              <p className="text-sm text-gray-500 mt-1">{formatCurrency(totalCreditAmountWithGST)}</p>
            </div>
            <div className="bg-gradient-to-br from-emerald-50 to-emerald-100 rounded-xl border border-emerald-200 p-5 text-center">
              <p className="text-sm text-emerald-600 font-medium">Available Credits<AmountToggle className="ml-1" /></p>
              <p className="text-3xl font-bold text-emerald-700">{availableCredits.length}</p>
              <p className="text-sm text-gray-500 mt-1">{formatCurrency(availableCreditAmountWithGST)}</p>
            </div>
            <div className="bg-gradient-to-br from-amber-50 to-amber-100 rounded-xl border border-amber-200 p-5 text-center">
              <p className="text-sm text-amber-600 font-medium">Used Credits<AmountToggle className="ml-1" /></p>
              <p className="text-3xl font-bold text-amber-700">{usedCredits.length}</p>
              <p className="text-sm text-gray-500 mt-1">{formatCurrency(usedCreditAmountWithGST)}</p>
            </div>
          </div>

          <InfoCard title="Available Credits" icon={Coins}>
            {availableCredits.length === 0 ? (
              <p className="text-gray-400 text-sm">No available credits</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="bg-gray-50 border-b">
                    <tr>
                      <th className="px-3 py-2 text-left text-xs font-medium text-gray-500">Transaction ID</th>
                      <th className="px-3 py-2 text-left text-xs font-medium text-gray-500">Amount (Without GST)<AmountToggle className="ml-1" /></th>
                      <th className="px-3 py-2 text-left text-xs font-medium text-gray-500">GST (18%)<AmountToggle className="ml-1" /></th>
                      <th className="px-3 py-2 text-left text-xs font-medium text-gray-500">Total<AmountToggle className="ml-1" /></th>
                      <th className="px-3 py-2 text-left text-xs font-medium text-gray-500">Services</th>
                      <th className="px-3 py-2 text-left text-xs font-medium text-gray-500">Purchased</th>
                      <th className="px-3 py-2 text-left text-xs font-medium text-gray-500">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {availableCredits.map((t, i) => {
                      const totalWithGST = Number(t.amount || 0);
                      const amountWithoutGST = totalWithGST / 1.18;
                      const gst = totalWithGST - amountWithoutGST;
                      const services = t.provider_data?.services || [];
                      const serviceNames = services.map(s => s.name || s.service_key).join(', ') || '—';
                      const isEditing = editingCreditId === t.id;

                      return (
                        <tr key={i} className="hover:bg-gray-50">
                          <td className="px-3 py-2.5 font-mono text-xs text-gray-500">{t.id?.slice(0, 8)}...</td>
                          <td className="px-3 py-2.5 font-medium"><Amount>₹{amountWithoutGST.toFixed(2)}</Amount></td>
                          <td className="px-3 py-2.5 text-gray-500"><Amount>₹{gst.toFixed(2)}</Amount></td>
                          <td className="px-3 py-2.5 font-medium text-emerald-600"><Amount>₹{totalWithGST.toFixed(2)}</Amount></td>
                          <td className="px-3 py-2.5 text-xs text-gray-600 max-w-[150px] truncate">{serviceNames}</td>
                          <td className="px-3 py-2.5 text-gray-600">{formatDateTime(t.created_at)}</td>
                          <td className="px-3 py-2.5">
                            {isEditing ? (
                              <div className="flex items-center gap-1">
                                <input
                                  type="number"
                                  value={editCreditAmount}
                                  onChange={(e) => setEditCreditAmount(e.target.value)}
                                  onKeyDown={(e) => handleKeyPress(e, t.id)}
                                  className="w-20 px-1 py-0.5 text-sm border-2 border-purple-400 rounded bg-purple-50 text-center"
                                  autoFocus
                                  step="0.01"
                                  min="0"
                                />
                                <button
                                  onClick={() => saveCreditEdit(t.id)}
                                  disabled={editLoading}
                                  className="p-1 rounded bg-emerald-500 text-white hover:bg-emerald-600 disabled:opacity-50"
                                >
                                  {editLoading ? (
                                    <Loader2 className="h-3 w-3 animate-spin" />
                                  ) : (
                                    <Save className="h-3 w-3" />
                                  )}
                                </button>
                                <button
                                  onClick={cancelEditingCredit}
                                  className="p-1 rounded bg-gray-200 hover:bg-gray-300"
                                >
                                  <X className="h-3 w-3" />
                                </button>
                              </div>
                            ) : (
                              <Can perm="transactions.edit">
                                <button
                                  onClick={() => startEditingCredit(t.id, t.amount)}
                                  className="px-2 py-1 rounded-lg bg-purple-100 text-purple-600 hover:bg-purple-200 transition border border-purple-200 flex items-center gap-1 text-xs"
                                >
                                  <Edit2 className="h-3 w-3" />
                                  Edit
                                </button>
                              </Can>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </InfoCard>

          <InfoCard title="Used Credits" icon={CheckCircle}>
            {usedCredits.length === 0 ? (
              <p className="text-gray-400 text-sm">No used credits</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="bg-gray-50 border-b">
                    <tr>
                      <th className="px-3 py-2 text-left text-xs font-medium text-gray-500">Transaction ID</th>
                      <th className="px-3 py-2 text-left text-xs font-medium text-gray-500">Amount<AmountToggle className="ml-1" /></th>
                      <th className="px-3 py-2 text-left text-xs font-medium text-gray-500">Services</th>
                      <th className="px-3 py-2 text-left text-xs font-medium text-gray-500">Booking ID</th>
                      <th className="px-3 py-2 text-left text-xs font-medium text-gray-500">Used On</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {usedCredits.map((t, i) => {
                      const totalWithGST = Number(t.amount || 0);
                      const services = t.provider_data?.services || [];
                      const serviceNames = services.map(s => s.name || s.service_key).join(', ') || '—';
                      return (
                        <tr key={i} className="hover:bg-gray-50">
                          <td className="px-3 py-2.5 font-mono text-xs text-gray-500">{t.id?.slice(0, 8)}...</td>
                          <td className="px-3 py-2.5 font-medium"><Amount>₹{totalWithGST.toFixed(2)}</Amount></td>
                          <td className="px-3 py-2.5 text-xs text-gray-600">{serviceNames}</td>
                          <td className="px-3 py-2.5 font-mono text-xs text-gray-500">{t.reference_id?.slice(0, 8)}...</td>
                          <td className="px-3 py-2.5 text-gray-600">{formatDateTime(t.completed_at || t.created_at)}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </InfoCard>
        </div>
      )}

      {/* ===== PAYMENTS & GST TAB ===== */}
      {activeTab === 'payments' && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="bg-gradient-to-br from-blue-50 to-blue-100 rounded-xl border border-blue-200 p-5 text-center">
              <p className="text-sm text-blue-600 font-medium">Total Credits (Without GST)<AmountToggle className="ml-1" /></p>
              <p className="text-3xl font-bold text-blue-700">{formatCurrency(totalCreditAmountWithoutGST)}</p>
            </div>
            <div className="bg-gradient-to-br from-amber-50 to-amber-100 rounded-xl border border-amber-200 p-5 text-center">
              <p className="text-sm text-amber-600 font-medium">GST on Credits (18%)<AmountToggle className="ml-1" /></p>
              <p className="text-3xl font-bold text-amber-700">{formatCurrency(totalCreditGST)}</p>
            </div>
            <div className="bg-gradient-to-br from-emerald-50 to-emerald-100 rounded-xl border border-emerald-200 p-5 text-center">
              <p className="text-sm text-emerald-600 font-medium">Total Credits (With GST)<AmountToggle className="ml-1" /></p>
              <p className="text-3xl font-bold text-emerald-700">{formatCurrency(totalCreditAmountWithGST)}</p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <InfoCard title="Credit Summary" icon={Coins}>
              <Field label="Total Credits Purchased" value={serviceCredits.length} />
              <Field label="Available Credits" value={availableCredits.length} />
              <Field label="Used Credits" value={usedCredits.length} />
              <Field label="Total Credit Amount (Without GST)" value={formatCurrency(totalCreditAmountWithoutGST)} />
              <Field label="GST on Credits (18%)" value={formatCurrency(totalCreditGST)} />
              <Field label="Total Credits (With GST)" value={formatCurrency(totalCreditAmountWithGST)} />
            </InfoCard>

            <InfoCard title="Booking Summary" icon={Calendar}>
              <Field label="Total Bookings" value={totalBookings} />
              <Field label="Completed (As Hirer)" value={completedBookings} />
              <Field label="Completed (As Provider)" value={completedAsProvider} />
              <Field label="Total Earnings" value={formatCurrency(totalEarnings)} />
              <Field label="Total Spent" value={formatCurrency(totalSpent)} />
            </InfoCard>
          </div>
        </div>
      )}

      {/* ===== NOTIFICATIONS TAB ===== */}
      {activeTab === 'notifications' && (
        <InfoCard title="Notifications" icon={Bell}>
          <div className="flex justify-end mb-3">
            <button onClick={deleteNotifs} className="px-3 py-1.5 text-xs bg-rose-50 text-rose-600 rounded-lg font-medium hover:bg-rose-100 transition">Delete All</button>
          </div>
          {!data.notifications || data.notifications.length === 0 ? (
            <p className="text-gray-400 text-sm">No notifications</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-gray-50 border-b">
                  <tr>
                    <th className="px-3 py-2 text-left text-xs font-medium text-gray-500">Title</th>
                    <th className="px-3 py-2 text-left text-xs font-medium text-gray-500">Type</th>
                    <th className="px-3 py-2 text-left text-xs font-medium text-gray-500">Read</th>
                    <th className="px-3 py-2 text-left text-xs font-medium text-gray-500">Date</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {data.notifications.map((n, i) => (
                    <tr key={i} className="hover:bg-gray-50">
                      <td className="px-3 py-2.5">{n.title}</td>
                      <td className="px-3 py-2.5 text-gray-600 text-xs">{n.type}</td>
                      <td className="px-3 py-2.5">{n.is_read ? '✅' : '❌'}</td>
                      <td className="px-3 py-2.5 text-gray-600">{formatDateTime(n.created_at)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </InfoCard>
      )}

      {/* ===== SECURITY TAB ===== */}
      {activeTab === 'security' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          <InfoCard title={`OTP Records (${data.otp_records?.length || 0})`} icon={Shield}>
            <div className="flex justify-end mb-3">
              <button onClick={deleteOtps} className="px-3 py-1.5 text-xs bg-rose-50 text-rose-600 rounded-lg font-medium hover:bg-rose-100 transition">Delete All</button>
            </div>
            {!data.otp_records || data.otp_records.length === 0 ? (
              <p className="text-gray-400 text-sm">No OTP records</p>
            ) : (
              <div className="space-y-2 max-h-64 overflow-y-auto">
                {data.otp_records.map((otp, i) => (
                  <div key={i} className="flex items-center justify-between p-2.5 bg-gray-50 rounded-lg text-xs">
                    <div><span className="font-medium">{otp.purpose}</span><span className="text-gray-400 ml-2">{otp.identifier}</span></div>
                    <div className="flex items-center gap-2">
                      <span className={otp.is_used ? 'text-gray-400' : 'text-emerald-600'}>{otp.is_used ? 'Used' : 'Active'}</span>
                      <span className="text-gray-400">{formatDateTime(otp.expires_at)}</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </InfoCard>

          <InfoCard title={`Sessions (${data.refresh_tokens?.length || 0})`} icon={Clock}>
            <div className="flex justify-end mb-3">
              <button onClick={revokeTokens} className="px-3 py-1.5 text-xs bg-rose-50 text-rose-600 rounded-lg font-medium hover:bg-rose-100 transition">Revoke All</button>
            </div>
            {!data.refresh_tokens || data.refresh_tokens.length === 0 ? (
              <p className="text-gray-400 text-sm">No active sessions</p>
            ) : (
              <div className="space-y-2 max-h-64 overflow-y-auto">
                {data.refresh_tokens.map((tok, i) => (
                  <div key={i} className="flex items-center justify-between p-2.5 bg-gray-50 rounded-lg text-xs">
                    <div><span className={`font-medium ${tok.is_revoked ? 'text-rose-500' : 'text-emerald-600'}`}>{tok.is_revoked ? 'Revoked' : 'Active'}</span></div>
                    <div className="text-gray-400">Created {formatDateTime(tok.created_at)} · Expires {formatDateTime(tok.expires_at)}</div>
                  </div>
                ))}
              </div>
            )}
          </InfoCard>
        </div>
      )}

      {/* ===== DOCUMENTS TAB ===== */}
      {activeTab === 'documents' && (
        <InfoCard title="Documents" icon={FileText}>
          {!data.documents || data.documents.length === 0 ? (
            <p className="text-gray-400 text-sm">No documents uploaded</p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {data.documents.map((doc, i) => (
                <div key={i} className="border rounded-lg p-4 hover:shadow-md transition">
                  <div className="flex justify-between items-start mb-2">
                    <div>
                      <p className="font-medium text-sm">{doc.label || doc.doc_type_key}</p>
                      <p className="text-xs text-gray-400">{doc.doc_type_key}</p>
                    </div>
                    <span className={`px-2 py-0.5 rounded text-xs font-medium ${doc.status === 'verified' ? 'bg-emerald-100 text-emerald-700' : doc.status === 'rejected' ? 'bg-rose-100 text-rose-700' : 'bg-yellow-100 text-yellow-700'}`}>{doc.status}</span>
                  </div>
                  <div className="flex justify-between items-center">
                    <span className="text-xs text-gray-400">Uploaded {formatDate(doc.uploaded_at)}</span>
                    {doc.file_url && (
                      <a href={doc.file_url} target="_blank" rel="noreferrer" className="text-xs text-purple-600 font-medium hover:underline flex items-center gap-1">
                        <Download className="h-3 w-3" /> View File →
                      </a>
                    )}
                  </div>
                  {doc.rejection_reason && <p className="text-xs text-rose-500 mt-2">Reason: {doc.rejection_reason}</p>}
                </div>
              ))}
            </div>
          )}
        </InfoCard>
      )}

      {/* ===== IMAGE MODAL ===== */}
      {isImageModalOpen && profile.profile_photo && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-md" onClick={closeImageModal}>
          <div className="relative max-w-4xl w-full mx-4" onClick={(e) => e.stopPropagation()}>
            <button onClick={closeImageModal} className="absolute -top-12 right-0 text-white hover:text-gray-300 transition p-2">
              <X className="h-8 w-8" />
            </button>
            <div className="bg-white rounded-2xl overflow-hidden shadow-2xl">
              <div className="bg-gradient-to-r from-purple-600 to-indigo-600 px-6 py-4">
                <h3 className="text-white font-semibold text-lg">{profile.name || 'User'}</h3>
                <p className="text-purple-200 text-sm">Profile Photo</p>
              </div>
              <div className="p-4 flex items-center justify-center bg-gray-50 min-h-[300px] max-h-[70vh]">
                <img src={profile.profile_photo} alt={profile.name || 'User'} className="max-w-full max-h-[60vh] object-contain rounded-lg shadow-lg" />
              </div>
              <div className="bg-gray-50 px-6 py-3 border-t border-gray-200 flex justify-between text-xs text-gray-500">
                <span>Click anywhere outside to close</span>
                <span>{profile.name || 'User'}</span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ===== INVOICE MODAL ===== */}
      {isInvoiceModalOpen && selectedInvoice && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm" onClick={closeInvoiceModal}>
          <div className="relative max-w-2xl w-full mx-4 max-h-[90vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
            <button onClick={closeInvoiceModal} className="absolute -top-12 right-0 text-white hover:text-gray-300 transition p-2">
              <X className="h-8 w-8" />
            </button>
            <div className="bg-white rounded-2xl shadow-2xl overflow-hidden">
              <div className="bg-gradient-to-r from-purple-600 to-indigo-600 px-6 py-4 flex items-center justify-between">
                <div>
                  <h3 className="text-white font-bold text-xl">Invoice</h3>
                  <p className="text-purple-200 text-sm">Transaction Details</p>
                </div>
                <button onClick={() => downloadPDF(selectedInvoice)} className="px-4 py-2 bg-white/20 backdrop-blur-sm rounded-xl hover:bg-white/30 transition flex items-center gap-2 text-white text-sm font-medium border border-white/10">
                  <Printer className="h-4 w-4" /> Download PDF
                </button>
              </div>

              <div className="p-6 space-y-4">
                <div className="grid grid-cols-2 gap-4">
                  <div className="bg-gray-50 rounded-lg p-3">
                    <p className="text-xs text-gray-500">Invoice ID</p>
                    <p className="font-mono text-sm font-medium">INV-{selectedInvoice.id?.slice(0, 8)}</p>
                  </div>
                  <div className="bg-gray-50 rounded-lg p-3">
                    <p className="text-xs text-gray-500">Date</p>
                    <p className="font-medium text-sm">{formatDateTime(selectedInvoice.created_at)}</p>
                  </div>
                </div>

                <div className="border-t border-gray-200 pt-4">
                  <p className="font-semibold text-gray-700 mb-2">Bill To:</p>
                  <div className="bg-gray-50 rounded-lg p-3 space-y-1">
                    <p className="text-sm"><span className="text-gray-500">Name:</span> {profile?.name || 'N/A'}</p>
                    <p className="text-sm"><span className="text-gray-500">Phone:</span> {user?.phone || 'N/A'}</p>
                    <p className="text-sm"><span className="text-gray-500">Email:</span> {user?.email || 'N/A'}</p>
                    <p className="text-sm"><span className="text-gray-500">City:</span> {profile?.city || 'N/A'}</p>
                  </div>
                </div>

                <div className="border-t border-gray-200 pt-4">
                  <p className="font-semibold text-gray-700 mb-2">Payment Details:</p>
                  <div className="bg-gray-50 rounded-lg p-3 space-y-2">
                    <div className="flex justify-between py-1 border-b border-gray-200">
                      <span className="text-sm text-gray-500">Type</span>
                      <span className="text-sm font-medium capitalize">{selectedInvoice.type}</span>
                    </div>
                    <div className="flex justify-between py-1 border-b border-gray-200">
                      <span className="text-sm text-gray-500">Amount (Without GST)</span>
                      <span className="text-sm font-medium">₹{(Number(selectedInvoice.amount || 0) / 1.18).toFixed(2)}</span>
                    </div>
                    <div className="flex justify-between py-1 border-b border-gray-200">
                      <span className="text-sm text-gray-500">GST (18%)</span>
                      <span className="text-sm font-medium">₹{(Number(selectedInvoice.amount || 0) - (Number(selectedInvoice.amount || 0) / 1.18)).toFixed(2)}</span>
                    </div>
                    <div className="flex justify-between py-1 border-b border-gray-200">
                      <span className="text-sm text-gray-500 font-semibold">Total Amount</span>
                      <span className="text-sm font-bold text-emerald-600">₹{Number(selectedInvoice.amount || 0).toFixed(2)}</span>
                    </div>
                    <div className="flex justify-between py-1">
                      <span className="text-sm text-gray-500">Status</span>
                      <span className={`px-2 py-0.5 rounded text-xs font-medium ${statusColor(selectedInvoice.status)}`}>{selectedInvoice.status}</span>
                    </div>
                    {selectedInvoice.provider_order_id && (
                      <div className="flex justify-between py-1">
                        <span className="text-sm text-gray-500">Order ID</span>
                        <span className="text-sm font-mono text-gray-600">{selectedInvoice.provider_order_id}</span>
                      </div>
                    )}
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

export default UserDetail;