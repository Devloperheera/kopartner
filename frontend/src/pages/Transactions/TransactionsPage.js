import React, { useState, useEffect } from 'react';
import { ChevronLeft, ChevronRight, Filter, Loader2, DollarSign } from 'lucide-react';
import { adminAxios, API } from '../utils/adminAxios';
import { Amount, AmountToggle } from '../admin/access/Amount';

const TransactionsPage = () => {
  const [transactions, setTransactions] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [typeFilter, setTypeFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => { fetchTxns(); }, [page, typeFilter, statusFilter]);

  const fetchTxns = async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (typeFilter) params.append('type', typeFilter);
      if (statusFilter) params.append('status', statusFilter);
      params.append('page', page);
      params.append('page_size', 25);
      const res = await adminAxios.get(`${API}/admin/transactions?${params}`);
      const payload = res.data.data || {};
      setTransactions(payload.transactions || (Array.isArray(payload) ? payload : []));
      setTotal(payload.total ?? res.data.pagination?.total ?? 0);
    } catch (_) {}
    setLoading(false);
  };

  const statusConfig = {
    success: { label: '✅ Success', color: 'bg-emerald-100 text-emerald-700 border-emerald-200' },
    pending: { label: '⏳ Pending', color: 'bg-yellow-100 text-yellow-700 border-yellow-200' },
    failed: { label: '❌ Failed', color: 'bg-rose-100 text-rose-700 border-rose-200' },
    expired: { label: '⏰ Expired', color: 'bg-gray-100 text-gray-600 border-gray-200' },
  };

  return (
    <div>
      <div className="relative mb-6 overflow-hidden bg-gradient-to-r from-emerald-600 via-teal-600 to-emerald-600 rounded-2xl p-6 text-white shadow-xl shadow-emerald-500/25 border border-white/20">
        <div className="relative flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold flex items-center gap-2"><DollarSign className="h-6 w-6" /> Transactions</h1>
            <p className="text-emerald-100 mt-1">View all payment transactions</p>
          </div>
          <div className="bg-white/20 backdrop-blur-sm px-4 py-2 rounded-xl border border-white/20">
            <span className="text-sm font-medium">Total: {(total ?? 0).toLocaleString()}</span>
          </div>
        </div>
      </div>

      <div className="bg-white/80 backdrop-blur-sm rounded-2xl shadow-xl border border-gray-200 p-4 mb-6">
        <div className="flex flex-wrap gap-3">
          <div className="flex items-center gap-2 bg-purple-50 px-4 py-2 rounded-xl border border-purple-200">
            <Filter className="h-4 w-4 text-purple-600" />
            <select value={typeFilter} onChange={(e) => { setTypeFilter(e.target.value); setPage(1); }} className="bg-transparent border-none text-sm focus:ring-0 text-gray-700">
              <option value="">All Types</option>
              <option value="membership">Membership</option>
              <option value="booking">Booking</option>
            </select>
          </div>
          <div className="flex items-center gap-2 bg-amber-50 px-4 py-2 rounded-xl border border-amber-200">
            <DollarSign className="h-4 w-4 text-amber-600" />
            <select value={statusFilter} onChange={(e) => { setStatusFilter(e.target.value); setPage(1); }} className="bg-transparent border-none text-sm focus:ring-0 text-gray-700">
              <option value="">All Statuses</option>
              <option value="success">Success</option>
              <option value="pending">Pending</option>
              <option value="failed">Failed</option>
              <option value="expired">Expired</option>
            </select>
          </div>
        </div>
      </div>

      {loading ? (
        <div className="flex justify-center py-20"><Loader2 className="animate-spin h-12 w-12 text-emerald-600" /></div>
      ) : (
        <div className="bg-white/80 backdrop-blur-sm rounded-2xl shadow-xl border border-gray-200 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-gradient-to-r from-gray-50 via-emerald-50 to-gray-50 border-b border-gray-300">
                  <th className="px-4 py-3 text-left text-xs font-semibold text-gray-600 uppercase tracking-wider border-r border-gray-200">User</th>
                  <th className="px-4 py-3 text-left text-xs font-semibold text-gray-600 uppercase tracking-wider border-r border-gray-200">Type</th>
                  <th className="px-4 py-3 text-left text-xs font-semibold text-gray-600 uppercase tracking-wider border-r border-gray-200">Amount<AmountToggle className="ml-1" /></th>
                  <th className="px-4 py-3 text-left text-xs font-semibold text-gray-600 uppercase tracking-wider border-r border-gray-200">Status</th>
                  <th className="px-4 py-3 text-left text-xs font-semibold text-gray-600 uppercase tracking-wider border-r border-gray-200">Provider</th>
                  <th className="px-4 py-3 text-left text-xs font-semibold text-gray-600 uppercase tracking-wider">Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-200">
                {transactions.map((t) => (
                  <tr key={t.id} className="hover:bg-emerald-50/50 transition-colors">
                    <td className="px-4 py-3 border-r border-gray-100">
                      <div className="font-medium text-gray-900">{t.user_name || '—'}</div>
                      <div className="text-xs text-gray-400">{t.user_phone || ''}</div>
                    </td>
                    <td className="px-4 py-3 border-r border-gray-100">
                      <span className={`px-2.5 py-1 rounded-full text-xs font-medium border ${t.type === 'membership' ? 'bg-purple-100 text-purple-700 border-purple-200' : 'bg-blue-100 text-blue-700 border-blue-200'}`}>
                        {t.type}
                      </span>
                    </td>
                    <td className="px-4 py-3 font-medium text-emerald-600 border-r border-gray-100"><Amount>₹{Number(t.amount || 0).toFixed(2)}</Amount></td>
                    <td className="px-4 py-3 border-r border-gray-100">
                      <span className={`px-2.5 py-1 rounded-full text-xs font-medium border ${statusConfig[t.status]?.color || 'bg-gray-100 text-gray-600'}`}>
                        {statusConfig[t.status]?.label || t.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-gray-600 capitalize border-r border-gray-100">{t.provider}</td>
                    <td className="px-4 py-3 text-gray-600">
                      {t.created_at ? new Date(t.created_at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '—'}
                    </td>
                  </tr>
                ))}
                {transactions.length === 0 && <tr><td colSpan="6" className="px-4 py-12 text-center text-gray-400">No transactions found</td></tr>}
              </tbody>
            </table>
          </div>
          <div className="flex items-center justify-between px-4 py-3 border-t border-gray-300 bg-gradient-to-r from-gray-50 to-gray-100">
            <span className="text-sm text-gray-500">Page {page}</span>
            <div className="flex gap-2">
              <button onClick={() => setPage(p => Math.max(1, p - 1))} disabled={page <= 1} className="px-4 py-2 border border-gray-300 rounded-xl text-sm disabled:opacity-40 hover:bg-white transition bg-white shadow-sm"><ChevronLeft className="h-4 w-4 inline" /> Prev</button>
              <button onClick={() => setPage(p => p + 1)} disabled={transactions.length < 25} className="px-4 py-2 border border-gray-300 rounded-xl text-sm disabled:opacity-40 hover:bg-white transition bg-white shadow-sm">Next <ChevronRight className="h-4 w-4 inline" /></button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default TransactionsPage;