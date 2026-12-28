import React, { useCallback, useEffect, useState } from 'react';
import {
  FileText, Download, Users as UsersIcon, Calendar, DollarSign,
  Loader2, RefreshCw, CheckCircle, AlertCircle,
} from 'lucide-react';
import { adminAxios, API } from '../utils/adminAxios';
import { useAdminAccess } from '../admin/access/AdminAccess';

const REPORTS = [
  { key: 'users', countKey: 'users', title: 'User Report', icon: UsersIcon, description: 'Registered users — profile, verification, membership.', gradient: 'from-blue-500 via-blue-600 to-blue-700', bg: 'bg-blue-50', file: 'users_export.csv' },
  { key: 'bookings', countKey: 'bookings', title: 'Booking Report', icon: Calendar, description: 'Bookings — hirer, provider, amount, GST, status.', gradient: 'from-orange-500 via-orange-600 to-orange-700', bg: 'bg-orange-50', file: 'bookings_export.csv' },
  { key: 'transactions', countKey: 'transactions', title: 'Transaction Report', icon: DollarSign, description: 'Payments — user, amount, status, provider.', gradient: 'from-emerald-500 via-emerald-600 to-emerald-700', bg: 'bg-emerald-50', file: 'transactions_export.csv' },
  { key: 'gst', countKey: 'gst', title: 'GST Report', icon: FileText, description: 'Completed bookings — GST breakdown.', gradient: 'from-purple-500 via-purple-600 to-purple-700', bg: 'bg-purple-50', file: 'gst_report.csv' },
];

const DATE_PRESETS = [
  { key: 'today', label: 'Aaj' },
  { key: '7d', label: '7 din' },
  { key: '30d', label: '30 din' },
  { key: 'month', label: 'Is mahine' },
  { key: 'all', label: 'Sab data' },
];

const fmt = (d) => d.toISOString().slice(0, 10);

const presetRange = (key) => {
  const now = new Date();
  const today = fmt(now);
  if (key === 'today') return { from: today, to: today };
  if (key === '7d') {
    const d = new Date(now);
    d.setDate(d.getDate() - 6);
    return { from: fmt(d), to: today };
  }
  if (key === '30d') {
    const d = new Date(now);
    d.setDate(d.getDate() - 29);
    return { from: fmt(d), to: today };
  }
  if (key === 'month') {
    const d = new Date(now.getFullYear(), now.getMonth(), 1);
    return { from: fmt(d), to: today };
  }
  return { from: '', to: '' };
};

const formatCount = (n) => {
  if (n == null) return '—';
  if (n >= 1000000) return `${(n / 1000000).toFixed(1)}M`;
  if (n >= 1000) return `${(n / 1000).toFixed(1)}K`;
  return String(n);
};

const ReportsPage = () => {
  const { can } = useAdminAccess();
  const reports = REPORTS.filter((r) => can(`reports.${r.key}`));
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [preset, setPreset] = useState('all');
  const [counts, setCounts] = useState(null);
  const [countsLoading, setCountsLoading] = useState(false);
  const [downloading, setDownloading] = useState({});
  const [message, setMessage] = useState('');

  const buildParams = useCallback(() => {
    const params = new URLSearchParams();
    if (fromDate) params.set('from', fromDate);
    if (toDate) params.set('to', toDate);
    return params;
  }, [fromDate, toDate]);

  const fetchCounts = useCallback(async () => {
    setCountsLoading(true);
    try {
      const res = await adminAxios.get(`${API}/admin/export/counts?${buildParams()}`);
      setCounts(res.data?.data || null);
    } catch {
      setCounts(null);
    } finally {
      setCountsLoading(false);
    }
  }, [buildParams]);

  useEffect(() => {
    fetchCounts();
  }, [fetchCounts]);

  const applyPreset = (key) => {
    setPreset(key);
    const { from, to } = presetRange(key);
    setFromDate(from);
    setToDate(to);
  };

  const downloadReport = async (report) => {
    setDownloading((p) => ({ ...p, [report.key]: true }));
    setMessage('');
    try {
      const params = buildParams();
      const res = await adminAxios.get(`${API}/admin/export/${report.key}?${params}`, {
        responseType: 'blob',
      });
      const blob = new Blob([res.data], { type: 'text/csv;charset=utf-8' });
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      const suffix = fromDate || toDate ? `_${fromDate || 'start'}_${toDate || 'end'}` : '';
      a.download = report.file.replace('.csv', `${suffix}.csv`);
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);
      setMessage(`✅ ${report.title} download ho gaya`);
      setTimeout(() => setMessage(''), 3000);
    } catch (err) {
      setMessage(`❌ ${report.title} fail: ${err.response?.data?.message || err.message}`);
    } finally {
      setDownloading((p) => ({ ...p, [report.key]: false }));
    }
  };

  const downloadAll = async () => {
    for (const report of reports) {
      await downloadReport(report);
    }
  };

  const anyDownloading = Object.values(downloading).some(Boolean);

  return (
    <div className="space-y-6">
      <div className="relative overflow-hidden bg-gradient-to-r from-purple-600 via-pink-600 to-purple-600 rounded-2xl p-6 text-white shadow-xl shadow-purple-500/25 border border-white/20">
        <div className="relative flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold flex items-center gap-2">
              <FileText className="h-6 w-6" /> Reports
            </h1>
            <p className="text-purple-100 mt-1">{reports.length} CSV reports — ek hi page, date filter ke saath fast download</p>
          </div>
          <button
            type="button"
            onClick={downloadAll}
            disabled={anyDownloading || !reports.length}
            className="px-4 py-2 bg-white text-purple-700 rounded-xl font-semibold text-sm hover:shadow-lg transition flex items-center gap-2 disabled:opacity-50"
          >
            {anyDownloading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
            Sab {reports.length} Download
          </button>
        </div>
      </div>

      {message && (
        <div className={`rounded-xl px-4 py-3 text-sm flex items-center gap-2 border ${message.startsWith('❌') ? 'bg-rose-50 border-rose-200 text-rose-700' : 'bg-emerald-50 border-emerald-200 text-emerald-700'}`}>
          {message.startsWith('❌') ? <AlertCircle className="h-4 w-4" /> : <CheckCircle className="h-4 w-4" />}
          {message}
        </div>
      )}

      <div className="bg-white rounded-2xl shadow-xl border border-gray-200 p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="text-sm font-semibold text-gray-700">📅 Date filter (sabhi reports ke liye)</h3>
          <button
            type="button"
            onClick={fetchCounts}
            disabled={countsLoading}
            className="text-xs px-3 py-1.5 border border-gray-200 rounded-lg hover:bg-gray-50 flex items-center gap-1"
          >
            <RefreshCw className={`h-3 w-3 ${countsLoading ? 'animate-spin' : ''}`} /> Refresh count
          </button>
        </div>

        <div className="flex flex-wrap gap-2">
          {DATE_PRESETS.map((p) => (
            <button
              key={p.key}
              type="button"
              onClick={() => applyPreset(p.key)}
              className={`text-xs px-3 py-1.5 rounded-full border transition ${
                preset === p.key
                  ? 'bg-purple-600 text-white border-purple-600'
                  : 'bg-white text-gray-600 border-gray-200 hover:border-purple-300'
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap gap-4 items-end">
          <div>
            <label className="block text-xs text-gray-500 mb-1">From</label>
            <input
              type="date"
              value={fromDate}
              onChange={(e) => { setFromDate(e.target.value); setPreset('custom'); }}
              className="px-3 py-2 border border-gray-300 rounded-xl text-sm focus:ring-2 focus:ring-purple-500 bg-white"
            />
          </div>
          <div>
            <label className="block text-xs text-gray-500 mb-1">To</label>
            <input
              type="date"
              value={toDate}
              onChange={(e) => { setToDate(e.target.value); setPreset('custom'); }}
              className="px-3 py-2 border border-gray-300 rounded-xl text-sm focus:ring-2 focus:ring-purple-500 bg-white"
            />
          </div>
          {(fromDate || toDate) && (
            <button
              type="button"
              onClick={() => applyPreset('all')}
              className="px-3 py-2 text-sm text-gray-600 border border-gray-300 rounded-xl hover:bg-gray-50 transition"
            >
              Clear
            </button>
          )}
        </div>

        <p className="text-xs text-gray-500">
          {fromDate || toDate
            ? `Filter: ${fromDate || 'shuru'} → ${toDate || 'aaj'} (created_at ke hisaab se)`
            : 'Koi date filter nahi — poora database export hoga (slow ho sakta hai)'}
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {reports.map((report) => {
          const count = counts?.[report.countKey];
          const isLoading = downloading[report.key];
          return (
            <div
              key={report.key}
              className={`${report.bg} rounded-2xl shadow-xl border border-gray-200 p-6 hover:shadow-2xl transition-all duration-300`}
            >
              <div className="flex items-start justify-between gap-3 mb-4">
                <div>
                  <div className={`inline-flex p-3 rounded-xl bg-gradient-to-r ${report.gradient} text-white shadow-lg`}>
                    <report.icon className="h-6 w-6" />
                  </div>
                  <h3 className="font-bold text-gray-900 mt-3">{report.title}</h3>
                  <p className="text-sm text-gray-600 mt-1">{report.description}</p>
                </div>
                <div className="text-right shrink-0">
                  <div className="text-xs text-gray-500">Rows</div>
                  <div className="text-xl font-bold text-gray-900">
                    {countsLoading ? '...' : formatCount(count)}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => downloadReport(report)}
                disabled={isLoading || anyDownloading}
                className="w-full flex items-center justify-center gap-2 px-4 py-2.5 bg-gradient-to-r from-purple-600 to-purple-700 text-white rounded-xl text-sm font-medium hover:from-purple-700 hover:to-purple-800 transition shadow-lg shadow-purple-500/25 disabled:opacity-60"
              >
                {isLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
                {isLoading ? 'Downloading...' : 'Download CSV'}
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
};

export default ReportsPage;
