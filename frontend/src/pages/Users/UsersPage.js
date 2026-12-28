import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ChevronLeft, ChevronRight, Search, Filter, Loader2,
  Users, Shield, Award, Eye, Trash2,
  CheckCircle, XCircle, X, FileText, Printer,
  Calendar, CalendarDays, Settings, MapPin, Globe, AlertCircle
} from 'lucide-react';
import { adminAxios, API } from '../utils/adminAxios';
import { Can } from '../admin/access/AdminAccess';
import { Amount, AmountToggle } from '../admin/access/Amount';

const UsersPage = ({ setActiveTab, setSelectedUserId }) => {
  const navigate = useNavigate();
  
  const [users, setUsers] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  
  const [pageSize, setPageSize] = useState(25);
  const [pageSizeOptions] = useState([10, 25, 50, 100]);
  
  const [search, setSearch] = useState('');
  const [searchInput, setSearchInput] = useState('');
  const [roleFilter, setRoleFilter] = useState('');
  const [cityInput, setCityInput] = useState('');
  const [stateInput, setStateInput] = useState('');
  const [countryInput, setCountryInput] = useState('');
  const [cityFilter, setCityFilter] = useState('');
  const [stateFilter, setStateFilter] = useState('');
  const [countryFilter, setCountryFilter] = useState('');
  const [fetchError, setFetchError] = useState('');
  
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [dateFilter, setDateFilter] = useState('');
  
  const [loading, setLoading] = useState(true);
  
  const [isImageModalOpen, setIsImageModalOpen] = useState(false);
  const [selectedImage, setSelectedImage] = useState(null);
  const [selectedUserName, setSelectedUserName] = useState('');
  
  const [isInvoiceModalOpen, setIsInvoiceModalOpen] = useState(false);
  const [selectedUserForInvoice, setSelectedUserForInvoice] = useState(null);
  const [invoiceData, setInvoiceData] = useState(null);
  const [invoiceLoading, setInvoiceLoading] = useState(false);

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
    setPage(1);
  }, [pageSize, search, roleFilter, startDate, endDate, cityFilter, stateFilter, countryFilter]);

  useEffect(() => { 
    fetchUsers(); 
  }, [page, pageSize, roleFilter, search, startDate, endDate, cityFilter, stateFilter, countryFilter]);

  const fetchUsers = async () => {
    setLoading(true);
    setFetchError('');
    try {
      const params = new URLSearchParams();
      if (search) params.append('search', search);
      if (roleFilter) params.append('role', roleFilter);
      if (cityFilter) params.append('city', cityFilter);
      if (stateFilter) params.append('state', stateFilter);
      if (countryFilter) params.append('country', countryFilter);
      if (startDate) params.append('start_date', startDate);
      if (endDate) params.append('end_date', endDate);
      params.append('page', page);
      params.append('page_size', pageSize);
      
      const res = await adminAxios.get(`${API}/admin/users?${params}`, { timeout: 45000 });
      const payload = res.data?.data || {};
      const list = payload.users || payload.items || (Array.isArray(payload) ? payload : []);
      setUsers(Array.isArray(list) ? list : []);
      setTotal(Number(payload.total ?? res.data?.pagination?.total ?? 0));
    } catch (err) {
      setUsers([]);
      setTotal(0);
      setFetchError(err.response?.data?.message || err.message || 'Users load nahi ho paaye. Backend restart karke phir try karo.');
    }
    setLoading(false);
  };

  const clearAllFilters = () => {
    setSearch('');
    setSearchInput('');
    setRoleFilter('');
    setDateFilter('');
    setStartDate('');
    setEndDate('');
    setCityInput('');
    setStateInput('');
    setCountryInput('');
    setCityFilter('');
    setStateFilter('');
    setCountryFilter('');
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
    setCityFilter(cityInput.trim());
    setStateFilter(stateInput.trim());
    setCountryFilter(countryInput.trim());
    setPage(1); 
  };

  const toggleStatus = async (userId, currentStatus) => {
    try {
      await adminAxios.patch(`${API}/admin/users/${userId}/status`, { 
        is_active: !currentStatus 
      });
      fetchUsers();
    } catch (_) {}
  };

  const deleteUser = async (userId) => {
    if (!window.confirm('Soft-delete this user?')) return;
    try {
      await adminAxios.delete(`${API}/admin/users/${userId}`);
      fetchUsers();
    } catch (_) {}
  };

  const activateKP = async (userId) => {
    try {
      await adminAxios.post(`${API}/admin/kopartners/${userId}/activate`);
      fetchUsers();
    } catch (_) {}
  };

  const grantMembership = async (userId) => {
    const plan = prompt('Enter plan key (6month / 1year / lifetime):', '1year');
    if (!plan) return;
    try {
      await adminAxios.post(`${API}/admin/kopartners/${userId}/membership`, {
        plan_key: plan.trim(),
        action: 'activate',
      });
      alert('✅ Membership granted successfully!');
      fetchUsers();
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to grant membership');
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

  const handleViewUserDetail = (userId) => {
    navigate(`/admin/users/${userId}`);
    setActiveTab('user-detail');
    setSelectedUserId(userId);
  };

  const generateInvoice = async (user) => {
    setSelectedUserForInvoice(user);
    setInvoiceLoading(true);
    try {
      const res = await adminAxios.get(`${API}/admin/users/${user.id}/full`);
      const userData = res.data.data;
      
      const transactionsRes = await adminAxios.get(
        `${API}/admin/transactions?user_id=${user.id}&page=1&page_size=50`
      );
      const transactions = transactionsRes.data.data.transactions || [];

      const totalBookings = (userData.bookings_as_client?.length || 0) + 
                          (userData.bookings_as_kopartner?.length || 0);
      const totalEarnings = userData.bookings_as_kopartner?.reduce(
        (sum, b) => sum + Number(b.payout_amount || 0), 0
      ) || 0;
      const totalSpent = userData.bookings_as_client?.reduce(
        (sum, b) => sum + Number(b.payout_amount || 0), 0
      ) || 0;
      const totalTransactions = transactions.length;
      const totalAmount = transactions.reduce(
        (sum, t) => sum + Number(t.amount || 0), 0
      );
      const gstAmount = totalAmount * 0.18;
      const totalWithGST = totalAmount + gstAmount;

      setInvoiceData({
        user: userData.user,
        profile: userData.profile,
        kopartner_profile: userData.kopartner_profile,
        bookings: {
          as_client: userData.bookings_as_client || [],
          as_kopartner: userData.bookings_as_kopartner || [],
          total: totalBookings,
          earnings: totalEarnings,
          spent: totalSpent
        },
        transactions: {
          list: transactions,
          total: totalTransactions,
          amount: totalAmount,
          gst: gstAmount,
          totalWithGST: totalWithGST
        },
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

    const { user, profile, bookings, transactions, generatedAt } = invoiceData;
    const amount = transactions.amount || 0;
    const gst = transactions.gst || 0;
    const total = transactions.totalWithGST || 0;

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
        <title>Invoice - ${sanitize(profile?.name || 'User')}</title>
        <style>
          * { margin: 0; padding: 0; box-sizing: border-box; }
          body {
            font-family: 'Arial', sans-serif;
            background: #f8f9fa;
            display: flex;
            justify-content: center;
            padding: 40px 20px;
          }
          .invoice {
            max-width: 800px;
            width: 100%;
            background: white;
            border-radius: 16px;
            box-shadow: 0 10px 40px rgba(0,0,0,0.1);
            overflow: hidden;
          }
          .invoice-header {
            background: linear-gradient(135deg, #7c3aed, #4f46e5);
            padding: 30px 40px;
            color: white;
            display: flex;
            justify-content: space-between;
            align-items: center;
          }
          .invoice-header h1 { font-size: 28px; font-weight: 700; letter-spacing: 1px; }
          .invoice-header .subtitle { font-size: 14px; opacity: 0.8; margin-top: 4px; }
          .invoice-header .invoice-id { text-align: right; font-size: 14px; opacity: 0.9; }
          .invoice-header .invoice-id span { display: block; font-weight: 600; font-size: 18px; margin-top: 4px; opacity: 1; }
          .invoice-body { padding: 30px 40px; }
          .bill-to {
            background: #f8fafc;
            border-radius: 12px;
            padding: 20px;
            margin-bottom: 24px;
            border: 1px solid #e2e8f0;
          }
          .bill-to h3 { font-size: 14px; color: #64748b; margin-bottom: 8px; font-weight: 600; text-transform: uppercase; letter-spacing: 0.5px; }
          .bill-to p { font-size: 15px; color: #1e293b; margin: 3px 0; }
          .bill-to .label { color: #94a3b8; font-weight: 400; }
          .stats-grid {
            display: grid;
            grid-template-columns: repeat(3, 1fr);
            gap: 16px;
            margin: 20px 0 24px;
          }
          .stat-box {
            background: #f1f5f9;
            border-radius: 10px;
            padding: 16px;
            text-align: center;
          }
          .stat-box .value { font-size: 22px; font-weight: 700; color: #1e293b; }
          .stat-box .label { font-size: 12px; color: #64748b; margin-top: 4px; }
          .payment-table {
            width: 100%;
            border-collapse: collapse;
            margin: 20px 0 24px;
          }
          .payment-table th {
            background: #f1f5f9;
            text-align: left;
            padding: 12px 16px;
            font-size: 12px;
            font-weight: 600;
            color: #475569;
            text-transform: uppercase;
            letter-spacing: 0.5px;
          }
          .payment-table td {
            padding: 12px 16px;
            border-bottom: 1px solid #e2e8f0;
            font-size: 14px;
            color: #1e293b;
          }
          .payment-table .amount { font-weight: 600; color: #059669; }
          .payment-table .total-row { background: #f8fafc; font-weight: 700; }
          .payment-table .total-row td { border-bottom: none; padding: 16px; }
          .footer {
            border-top: 1px solid #e2e8f0;
            padding: 20px 40px;
            text-align: center;
            font-size: 13px;
            color: #94a3b8;
            background: #fafbfc;
          }
          .footer .brand { color: #7c3aed; font-weight: 600; }
          @media print {
            body { background: white; padding: 0; }
            .invoice { box-shadow: none; border-radius: 0; }
          }
        </style>
      </head>
      <body>
        <div class="invoice">
          <div class="invoice-header">
            <div>
              <h1>🧾 Invoice</h1>
              <div class="subtitle">KoPartner • User Summary</div>
            </div>
            <div class="invoice-id">
              Invoice ID
              <span>INV-${sanitize(user?.id?.slice(0, 8))}</span>
            </div>
          </div>

          <div class="invoice-body">
            <div class="bill-to">
              <h3>📋 User Details</h3>
              <p><span class="label">Name:</span> ${sanitize(profile?.name)}</p>
              <p><span class="label">Phone:</span> ${sanitize(user?.phone)}</p>
              <p><span class="label">Email:</span> ${sanitize(user?.email)}</p>
              <p><span class="label">City:</span> ${sanitize(profile?.city)}</p>
              <p><span class="label">Role:</span> ${sanitize(user?.role)}</p>
            </div>

            <div class="stats-grid">
              <div class="stat-box">
                <div class="value">${bookings.total}</div>
                <div class="label">Total Bookings</div>
              </div>
              <div class="stat-box">
                <div class="value" style="color: #059669;">₹${bookings.earnings.toFixed(2)}</div>
                <div class="label">Total Earnings</div>
              </div>
              <div class="stat-box">
                <div class="value" style="color: #d97706;">₹${bookings.spent.toFixed(2)}</div>
                <div class="label">Total Spent</div>
              </div>
            </div>

            <table class="payment-table">
              <thead>
                <tr>
                  <th>Description</th>
                  <th>Amount</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td>Total Transactions</td>
                  <td>${transactions.total}</td>
                </tr>
                <tr>
                  <td>Total Amount (Without GST)</td>
                  <td>₹${amount.toFixed(2)}</td>
                </tr>
                <tr>
                  <td>GST (18%)</td>
                  <td>₹${gst.toFixed(2)}</td>
                </tr>
                <tr class="total-row">
                  <td><strong>Total Amount (With GST)</strong></td>
                  <td><strong style="color: #059669; font-size: 20px;">₹${total.toFixed(2)}</strong></td>
                </tr>
              </tbody>
            </table>

            <div style="margin-top: 20px; padding: 16px; background: #f0fdf4; border-radius: 8px; border-left: 4px solid #059669;">
              <p style="font-size: 13px; color: #065f46;">
                ✅ Summary generated for ${sanitize(profile?.name || 'User')}. Thank you for using KoPartner!
              </p>
            </div>
          </div>

          <div class="footer">
            <p>This is a system generated summary from <span class="brand">KoPartner</span></p>
            <p style="margin-top: 4px; font-size: 12px;">Generated on: ${new Date(generatedAt).toLocaleString()}</p>
          </div>
        </div>
      </body>
      </html>
    `;

    const blob = new Blob([invoiceHTML], { type: 'text/html' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `Invoice_${user?.id?.slice(0, 8) || 'user'}.html`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const closeInvoiceModal = () => {
    setIsInvoiceModalOpen(false);
    setInvoiceData(null);
    setSelectedUserForInvoice(null);
  };

  const getMembershipStatus = (u) => {
    if (u.role !== 'kopartner') return 'N/A';
    if (u.kopartner_profile?.membership_paid) return '✅ Paid';
    return '❌ Unpaid';
  };

  const getProfileStatus = (u) => {
    if (u.membership_active) return 'Active';
    if (u.role === 'kopartner' && !u.kopartner_profile?.membership_paid) return 'Inactive';
    return 'Inactive';
  };

  const statusColor = (status) => {
    if (status === 'Active') return 'bg-emerald-100 text-emerald-700 border-emerald-200';
    if (status === 'Inactive') return 'bg-rose-100 text-rose-700 border-rose-200';
    return 'bg-gray-100 text-gray-600 border-gray-200';
  };

  const INDIAN_STATES = [
    'Andhra Pradesh', 'Arunachal Pradesh', 'Assam', 'Bihar', 'Chhattisgarh',
    'Delhi', 'Goa', 'Gujarat', 'Haryana', 'Himachal Pradesh', 'Jharkhand',
    'Karnataka', 'Kerala', 'Madhya Pradesh', 'Maharashtra', 'Manipur',
    'Meghalaya', 'Mizoram', 'Nagaland', 'Odisha', 'Punjab', 'Rajasthan',
    'Sikkim', 'Tamil Nadu', 'Telangana', 'Tripura', 'Uttar Pradesh',
    'Uttarakhand', 'West Bengal', 'Chandigarh',
  ];

  const totalPages = Math.max(1, Math.ceil((total ?? 0) / pageSize));

  return (
    <div className="space-y-4 min-w-0 max-w-full overflow-x-hidden">
      <div className="relative overflow-hidden bg-gradient-to-r from-orange-600 via-amber-600 to-orange-600 rounded-2xl p-4 text-white shadow-lg shadow-orange-500/20 border border-white/10">
        <div className="relative flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2 mb-0.5">
              <div className="p-1.5 bg-white/20 backdrop-blur-sm rounded-lg border border-white/10">
                <Users className="h-4 w-4" />
              </div>
              <h1 className="text-lg font-bold">Users</h1>
            </div>
            <p className="text-orange-100 text-xs">Manage all users and their accounts</p>
          </div>
          <div className="bg-white/20 backdrop-blur-sm px-3 py-1.5 rounded-xl border border-white/10">
            <span className="text-xs font-medium">
              Total: <span className="font-bold text-white">{(total ?? 0).toLocaleString()}</span>
            </span>
          </div>
        </div>
      </div>

      <div className="bg-white rounded-2xl shadow-lg border border-gray-100 p-3">
        <div className="flex flex-wrap items-center gap-1.5 mb-2">
          <span className="text-[10px] font-semibold text-gray-500 uppercase tracking-wider flex items-center gap-1 mr-1">
            <Calendar className="h-3 w-3" />
            Date:
          </span>
          {quickDateFilters.map((filter) => (
            <button
              key={filter.key}
              onClick={() => {
                setDateFilter(filter.key);
                setPage(1);
              }}
              className={`px-2 py-1 rounded-lg text-[10px] font-medium transition-all ${
                dateFilter === filter.key
                  ? 'bg-orange-600 text-white shadow-md shadow-orange-500/30'
                  : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
              }`}
            >
              {filter.icon} {filter.label}
            </button>
          ))}
          {(startDate || endDate || roleFilter || search || cityFilter || stateFilter || countryFilter) && (
            <button
              onClick={clearAllFilters}
              className="px-2 py-1 rounded-lg text-[10px] font-medium bg-rose-50 text-rose-600 hover:bg-rose-100 transition"
            >
              Clear All ✕
            </button>
          )}
        </div>

        <form onSubmit={handleSearch} className="flex flex-wrap gap-2 items-center">
          <div className="flex items-center gap-1 bg-orange-50 px-2 py-1 rounded-xl border border-orange-100">
            <CalendarDays className="h-3.5 w-3.5 text-orange-600" />
            <input
              type="date"
              value={startDate}
              onChange={(e) => {
                setStartDate(e.target.value);
                setDateFilter('custom');
                setPage(1);
              }}
              className="bg-transparent border-none text-xs focus:ring-0 text-gray-700 w-28"
            />
            <span className="text-gray-400 text-xs">→</span>
            <input
              type="date"
              value={endDate}
              onChange={(e) => {
                setEndDate(e.target.value);
                setDateFilter('custom');
                setPage(1);
              }}
              className="bg-transparent border-none text-xs focus:ring-0 text-gray-700 w-28"
            />
          </div>

          <div className="flex items-center gap-1 bg-blue-50 px-2 py-1 rounded-xl border border-blue-100">
            <Filter className="h-3.5 w-3.5 text-blue-600" />
            <select 
              value={roleFilter} 
              onChange={(e) => { setRoleFilter(e.target.value); setPage(1); }} 
              className="bg-transparent border-none text-xs focus:ring-0 text-gray-700"
            >
              <option value="">All Roles</option>
              <option value="client">Client</option>
              <option value="kopartner">KoPartner</option>
            </select>
          </div>

          <div className="flex items-center gap-1 bg-emerald-50 px-2 py-1 rounded-xl border border-emerald-100">
            <MapPin className="h-3.5 w-3.5 text-emerald-600" />
            <input
              value={cityInput}
              onChange={(e) => setCityInput(e.target.value)}
              placeholder="City"
              className="bg-transparent border-none text-xs focus:ring-0 text-gray-700 w-24"
            />
          </div>
          <div className="flex items-center gap-1 bg-amber-50 px-2 py-1 rounded-xl border border-amber-100">
            <MapPin className="h-3.5 w-3.5 text-amber-600" />
            <input
              list="user-states"
              value={stateInput}
              onChange={(e) => setStateInput(e.target.value)}
              placeholder="State"
              className="bg-transparent border-none text-xs focus:ring-0 text-gray-700 w-28"
            />
            <datalist id="user-states">
              {INDIAN_STATES.map((s) => (
                <option key={s} value={s} />
              ))}
            </datalist>
          </div>
          <div className="flex items-center gap-1 bg-indigo-50 px-2 py-1 rounded-xl border border-indigo-100">
            <Globe className="h-3.5 w-3.5 text-indigo-600" />
            <input
              value={countryInput}
              onChange={(e) => setCountryInput(e.target.value)}
              placeholder="Country"
              className="bg-transparent border-none text-xs focus:ring-0 text-gray-700 w-24"
            />
          </div>

          <div className="flex gap-1.5 ml-auto">
            <div className="relative">
              <Search className="absolute left-2.5 top-1/2 transform -translate-y-1/2 h-3.5 w-3.5 text-gray-400" />
              <input
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Name, phone, email..."
                className="pl-8 pr-3 py-1.5 border border-gray-200 rounded-xl text-xs w-52 focus:ring-2 focus:ring-orange-500 focus:border-transparent bg-gray-50 hover:bg-white transition"
              />
            </div>
            <button type="submit" className="px-3 py-1.5 bg-gradient-to-r from-orange-600 to-amber-600 text-white rounded-xl text-[10px] font-medium hover:from-orange-700 hover:to-amber-700 transition">
              Search
            </button>
          </div>
        </form>

        {(startDate || endDate || roleFilter || search || cityFilter || stateFilter || countryFilter) && (
          <div className="mt-2 pt-2 border-t border-gray-100 flex flex-wrap items-center gap-1.5">
            <span className="text-[10px] text-gray-400">Active:</span>
            {cityFilter && <span className="bg-emerald-100 text-emerald-700 px-1.5 py-0.5 rounded text-[10px]">City: {cityFilter}</span>}
            {stateFilter && <span className="bg-amber-100 text-amber-700 px-1.5 py-0.5 rounded text-[10px]">State: {stateFilter}</span>}
            {countryFilter && <span className="bg-indigo-100 text-indigo-700 px-1.5 py-0.5 rounded text-[10px]">Country: {countryFilter}</span>}
            {roleFilter && <span className="bg-blue-100 text-blue-700 px-1.5 py-0.5 rounded text-[10px]">Role: {roleFilter}</span>}
            {search && <span className="bg-gray-100 text-gray-700 px-1.5 py-0.5 rounded text-[10px]">Search: {search}</span>}
            <span className="text-[10px] text-gray-400 ml-auto">
              Showing {users.length} of {(total ?? 0).toLocaleString()}
            </span>
          </div>
        )}
      </div>

      {fetchError && (
        <div className="bg-rose-50 border border-rose-200 rounded-xl px-3 py-2 text-rose-700 text-xs flex items-center gap-2">
          <AlertCircle className="h-3.5 w-3.5 flex-shrink-0" />
          {fetchError}
        </div>
      )}

      {loading ? (
        <div className="flex flex-col items-center justify-center py-12">
          <Loader2 className="animate-spin h-8 w-8 text-orange-600" />
          <p className="text-gray-500 mt-3 text-xs">Loading users...</p>
        </div>
      ) : (
        <div className="bg-white rounded-2xl shadow-lg border border-gray-100 p-3 overflow-hidden min-w-0 max-w-full">
          <div className="overflow-x-auto max-w-full">
            <table className="w-full text-xs">
              <thead>
                <tr className="bg-gradient-to-r from-gray-900 via-orange-900 to-gray-900 border-b border-gray-700">
                  <th className="px-2 py-2 text-left text-[10px] font-semibold text-white uppercase tracking-wider border-r border-gray-700/50">User</th>
                  <th className="px-2 py-2 text-left text-[10px] font-semibold text-white uppercase tracking-wider border-r border-gray-700/50">Location</th>
                  <th className="px-2 py-2 text-left text-[10px] font-semibold text-white uppercase tracking-wider border-r border-gray-700/50">Type</th>
                  <th className="px-2 py-2 text-left text-[10px] font-semibold text-white uppercase tracking-wider border-r border-gray-700/50">Membership</th>
                  <th className="px-2 py-2 text-left text-[10px] font-semibold text-white uppercase tracking-wider border-r border-gray-700/50">Profile</th>
                  <th className="px-2 py-2 text-left text-[10px] font-semibold text-white uppercase tracking-wider border-r border-gray-700/50">Status</th>
                  <th className="px-2 py-2 text-left text-[10px] font-semibold text-white uppercase tracking-wider border-r border-gray-700/50">Earnings<AmountToggle className="ml-1" /></th>
                  <th className="px-2 py-2 text-left text-[10px] font-semibold text-white uppercase tracking-wider border-r border-gray-700/50">Joined</th>
                  <th className="px-2 py-2 text-left text-[10px] font-semibold text-white uppercase tracking-wider">Actions</th>
                </tr>
              </thead>

              <tbody className="divide-y divide-gray-100">
                {users.map((u, index) => (
                  <tr 
                    key={u.id} 
                    className={`hover:bg-orange-50/40 transition-colors ${
                      index % 2 === 0 ? 'bg-white' : 'bg-gray-50/30'
                    }`}
                  >
                    <td className="px-2 py-2 border-r border-gray-100">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <div 
                          className="w-7 h-7 rounded-full border border-orange-200 overflow-hidden flex-shrink-0 cursor-pointer"
                          onClick={() => openImageModal(u.profile?.profile_photo, u.profile?.name)}
                        >
                          {u.profile?.profile_photo ? (
                            <img 
                              src={u.profile.profile_photo} 
                              alt={u.profile?.name || 'User'} 
                              className="w-full h-full object-cover"
                              onError={(e) => {
                                e.target.style.display = 'none';
                                const parent = e.target.parentElement;
                                parent.className = 'w-7 h-7 rounded-full bg-gradient-to-br from-blue-100 to-blue-200 flex items-center justify-center text-blue-700 font-bold text-[10px] border border-blue-200 flex-shrink-0 cursor-pointer';
                                parent.textContent = (u.profile?.name || '?')[0]?.toUpperCase();
                              }}
                            />
                          ) : (
                            <div className="w-full h-full bg-gradient-to-br from-blue-100 to-blue-200 flex items-center justify-center text-blue-700 font-bold text-[10px]">
                              {(u.profile?.name || '?')[0]?.toUpperCase()}
                            </div>
                          )}
                        </div>
                        <div className="min-w-0">
                          <div className="font-medium text-gray-900 text-xs truncate">{u.profile?.name || '—'}</div>
                          <div className="text-[10px] text-gray-400 truncate">{u.phone}{u.email ? ` · ${u.email}` : ''}</div>
                        </div>
                      </div>
                    </td>

                    <td className="px-2 py-2 text-gray-600 border-r border-gray-100">
                      <div className="text-[10px] truncate max-w-[140px]" title={[u.profile?.city, u.country_name || u.country_code].filter(Boolean).join(', ')}>
                        {[u.profile?.city, u.profile?.pincode].filter(Boolean).join(', ') || '—'}
                      </div>
                      {(u.country_name || u.country_code) && (
                        <div className="text-[10px] text-gray-400">{u.country_name || u.country_code}</div>
                      )}
                    </td>

                    {/* Role Type */}
                    <td className="px-2 py-2 border-r border-gray-100">
                      <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium border ${
                        u.role === 'kopartner' 
                          ? 'bg-purple-100 text-purple-700 border-purple-200' 
                          : 'bg-blue-100 text-blue-700 border-blue-200'
                      }`}>
                        {u.role === 'kopartner' ? (
                          <>
                            <Shield className="h-3 w-3" />
                            Provider
                          </>
                        ) : (
                          <>
                            <Users className="h-3 w-3" />
                            Hirer
                          </>
                        )}
                      </span>
                    </td>

                    {/* Membership */}
                    <td className="px-2 py-2 border-r border-gray-100">
                      <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium border ${
                        u.role === 'kopartner' && u.kopartner_profile?.membership_paid
                          ? 'bg-emerald-100 text-emerald-700 border-emerald-200'
                          : u.role === 'kopartner'
                          ? 'bg-rose-100 text-rose-700 border-rose-200'
                          : 'bg-gray-100 text-gray-500 border-gray-200'
                      }`}>
                        {u.role === 'kopartner' && u.kopartner_profile?.membership_paid ? (
                          <>
                            <Award className="h-3 w-3" />
                            {getMembershipStatus(u)}
                          </>
                        ) : (
                          getMembershipStatus(u)
                        )}
                      </span>
                    </td>

                    {/* ✅ PROFILE STATUS - NEW COLUMN */}
                    <td className="px-2 py-2 border-r border-gray-100">
                      <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium border ${
                        u.profile?.profile_completed
                          ? 'bg-emerald-100 text-emerald-700 border-emerald-200'
                          : 'bg-amber-100 text-amber-700 border-amber-200'
                      }`}>
                        {u.profile?.profile_completed ? (
                          <>
                            <CheckCircle className="h-3 w-3" />
                            Complete
                          </>
                        ) : (
                          <>
                            <XCircle className="h-3 w-3" />
                            Incomplete
                          </>
                        )}
                      </span>
                    </td>

                    {/* Active Status */}
                    <td className="px-2 py-2 border-r border-gray-100">
                      <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium border ${statusColor(getProfileStatus(u))}`}>
                        {getProfileStatus(u) === 'Active' ? (
                          <CheckCircle className="h-3 w-3" />
                        ) : (
                          <XCircle className="h-3 w-3" />
                        )}
                        {getProfileStatus(u)}
                      </span>
                    </td>

                    {/* Earnings */}
                    <td className="px-2 py-2 font-semibold text-emerald-600 border-r border-gray-100 text-xs">
                      <Amount>₹{(u.earnings || 0).toLocaleString()}</Amount>
                    </td>

                    <td className="px-2 py-2 text-gray-500 text-[10px] border-r border-gray-100 whitespace-nowrap">
                      {u.created_at ? new Date(u.created_at).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '—'}
                    </td>

                    <td className="px-2 py-2">
                      <div className="flex items-center gap-0.5">
                        <button
                          onClick={() => handleViewUserDetail(u.id)}
                          className="p-1 rounded-lg hover:bg-blue-50 text-blue-600 transition"
                          title="View Details"
                        >
                          <Eye className="h-3.5 w-3.5" />
                        </button>

                        <Can perm="users.status">
                          <button
                            onClick={() => toggleStatus(u.id, u.is_active)}
                            className={`p-1 rounded-lg transition ${
                              u.is_active 
                                ? 'hover:bg-rose-50 text-rose-500' 
                                : 'hover:bg-emerald-50 text-emerald-600'
                            }`}
                            title={u.is_active ? 'Deactivate' : 'Activate'}
                          >
                            {u.is_active ? (
                              <XCircle className="h-3.5 w-3.5" />
                            ) : (
                              <CheckCircle className="h-3.5 w-3.5" />
                            )}
                          </button>
                        </Can>

                        <Can perm="transactions.view">
                          <button
                            onClick={() => generateInvoice(u)}
                            className="p-1 rounded-lg hover:bg-indigo-50 text-indigo-600 transition"
                            title="Generate Invoice"
                          >
                            <FileText className="h-3.5 w-3.5" />
                          </button>
                        </Can>

                        {u.role === 'kopartner' && !u.kopartner_profile?.profile_activated && (
                          <Can perm="users.activate">
                            <button
                              onClick={() => activateKP(u.id)}
                              className="p-1 rounded-lg hover:bg-purple-50 text-purple-600 transition"
                              title="Activate KoPartner"
                            >
                              <Shield className="h-3.5 w-3.5" />
                            </button>
                          </Can>
                        )}

                        {u.role === 'kopartner' && !u.kopartner_profile?.membership_paid && (
                          <Can perm="users.membership">
                            <button
                              onClick={() => grantMembership(u.id)}
                              className="p-1 rounded-lg hover:bg-emerald-50 text-emerald-600 transition"
                              title="Grant Membership"
                            >
                              <Award className="h-3.5 w-3.5" />
                            </button>
                          </Can>
                        )}

                        <Can perm="users.delete">
                          <button
                            onClick={() => deleteUser(u.id)}
                            className="p-1 rounded-lg hover:bg-rose-50 text-rose-500 transition"
                            title="Delete User"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </Can>
                      </div>
                    </td>
                  </tr>
                ))}
                {users.length === 0 && (
                  <tr>
                    <td colSpan="9" className="px-4 py-12 text-center">
                      <div className="flex flex-col items-center gap-2">
                        <Users className="h-12 w-12 text-gray-300" />
                        <p className="text-gray-400 font-medium">No users found</p>
                        <p className="text-gray-300 text-sm">Try adjusting your search or filter</p>
                      </div>
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 border-t border-gray-200 bg-gradient-to-r from-gray-50 to-gray-100">
            <div className="flex items-center gap-2">
              <span className="text-xs text-gray-500">
                <span className="font-medium text-gray-700">{users.length}</span> of{' '}
                <span className="font-medium text-gray-700">{(total ?? 0).toLocaleString()}</span>
              </span>
              <div className="flex items-center gap-1">
                <Settings className="h-3 w-3 text-gray-400" />
                <select
                  value={pageSize}
                  onChange={(e) => {
                    setPageSize(Number(e.target.value));
                    setPage(1);
                  }}
                  className="px-1.5 py-1 border border-gray-300 rounded-lg text-[10px] bg-white"
                >
                  {pageSizeOptions.map((size) => (
                    <option key={size} value={size}>{size}</option>
                  ))}
                </select>
              </div>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="text-[10px] text-gray-400">
                Page {page} of {totalPages.toLocaleString()}
              </span>
              <button 
                onClick={() => setPage(1)} 
                disabled={page <= 1} 
                className="px-2 py-1 border border-gray-300 rounded-lg text-[10px] disabled:opacity-40 bg-white"
              >
                First
              </button>
              <button 
                onClick={() => setPage(p => Math.max(1, p - 1))} 
                disabled={page <= 1} 
                className="flex items-center gap-0.5 px-2 py-1 border border-gray-300 rounded-lg text-[10px] disabled:opacity-40 bg-white"
              >
                <ChevronLeft className="h-3.5 w-3.5" /> Prev
              </button>
              <button 
                onClick={() => setPage(p => Math.min(totalPages, p + 1))} 
                disabled={page >= totalPages} 
                className="flex items-center gap-0.5 px-2 py-1 border border-gray-300 rounded-lg text-[10px] disabled:opacity-40 bg-white"
              >
                Next <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* IMAGE MODAL */}
      {isImageModalOpen && selectedImage && (
        <div 
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-md animate-fadeIn"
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

      {/* INVOICE MODAL */}
      {isInvoiceModalOpen && invoiceData && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm" onClick={closeInvoiceModal}>
          <div className="relative max-w-2xl w-full mx-4 max-h-[90vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
            <button onClick={closeInvoiceModal} className="absolute -top-12 right-0 text-white hover:text-gray-300 transition p-2">
              <X className="h-8 w-8" />
            </button>
            <div className="bg-white rounded-2xl shadow-2xl overflow-hidden">
              <div className="bg-gradient-to-r from-purple-600 to-indigo-600 px-6 py-4 flex items-center justify-between">
                <div>
                  <h3 className="text-white font-bold text-xl">User Invoice</h3>
                  <p className="text-purple-200 text-sm">{invoiceData.profile?.name || 'User'} - Summary</p>
                </div>
                <button onClick={downloadPDF} className="px-4 py-2 bg-white/20 backdrop-blur-sm rounded-xl hover:bg-white/30 transition flex items-center gap-2 text-white text-sm font-medium border border-white/10">
                  <Printer className="h-4 w-4" /> Download PDF
                </button>
              </div>

              <div className="p-6 space-y-4">
                <div className="grid grid-cols-2 gap-4">
                  <div className="bg-gray-50 rounded-lg p-3">
                    <p className="text-xs text-gray-500">Invoice ID</p>
                    <p className="font-mono text-sm font-medium">INV-{invoiceData.user?.id?.slice(0, 8)}</p>
                  </div>
                  <div className="bg-gray-50 rounded-lg p-3">
                    <p className="text-xs text-gray-500">Generated</p>
                    <p className="font-medium text-sm">{new Date(invoiceData.generatedAt).toLocaleDateString()}</p>
                  </div>
                </div>

                <div className="border-t border-gray-200 pt-4">
                  <p className="font-semibold text-gray-700 mb-2">User Details:</p>
                  <div className="bg-gray-50 rounded-lg p-3 space-y-1">
                    <p className="text-sm"><span className="text-gray-500">Name:</span> {invoiceData.profile?.name || 'N/A'}</p>
                    <p className="text-sm"><span className="text-gray-500">Phone:</span> {invoiceData.user?.phone || 'N/A'}</p>
                    <p className="text-sm"><span className="text-gray-500">Email:</span> {invoiceData.user?.email || 'N/A'}</p>
                    <p className="text-sm"><span className="text-gray-500">City:</span> {invoiceData.profile?.city || 'N/A'}</p>
                    <p className="text-sm"><span className="text-gray-500">Role:</span> {invoiceData.user?.role || 'N/A'}</p>
                  </div>
                </div>

                <div className="border-t border-gray-200 pt-4">
                  <p className="font-semibold text-gray-700 mb-2">Summary:</p>
                  <div className="bg-gray-50 rounded-lg p-3 space-y-2">
                    <div className="flex justify-between py-1 border-b border-gray-200">
                      <span className="text-sm text-gray-500">Total Bookings</span>
                      <span className="text-sm font-medium">{invoiceData.bookings.total}</span>
                    </div>
                    <div className="flex justify-between py-1 border-b border-gray-200">
                      <span className="text-sm text-gray-500">Total Earnings</span>
                      <span className="text-sm font-medium text-emerald-600">₹{invoiceData.bookings.earnings.toFixed(2)}</span>
                    </div>
                    <div className="flex justify-between py-1 border-b border-gray-200">
                      <span className="text-sm text-gray-500">Total Spent</span>
                      <span className="text-sm font-medium text-amber-600">₹{invoiceData.bookings.spent.toFixed(2)}</span>
                    </div>
                    <div className="flex justify-between py-1 border-b border-gray-200">
                      <span className="text-sm text-gray-500">Total Transactions</span>
                      <span className="text-sm font-medium">{invoiceData.transactions.total}</span>
                    </div>
                    <div className="flex justify-between py-1 border-b border-gray-200">
                      <span className="text-sm text-gray-500">Amount (Without GST)</span>
                      <span className="text-sm font-medium">₹{invoiceData.transactions.amount.toFixed(2)}</span>
                    </div>
                    <div className="flex justify-between py-1 border-b border-gray-200">
                      <span className="text-sm text-gray-500">GST (18%)</span>
                      <span className="text-sm font-medium">₹{invoiceData.transactions.gst.toFixed(2)}</span>
                    </div>
                    <div className="flex justify-between py-1">
                      <span className="text-sm text-gray-500 font-semibold">Total Amount (With GST)</span>
                      <span className="text-sm font-bold text-emerald-600">₹{invoiceData.transactions.totalWithGST.toFixed(2)}</span>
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

export default UsersPage;