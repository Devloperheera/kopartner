import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Database, Download, Loader2, RefreshCw, Trash2,
  CheckCircle, AlertCircle, Clock, HardDrive, XCircle,
} from 'lucide-react';
import { adminAxios, API } from '../../utils/adminAxios';
import { Can, useAdminAccess } from './access/AdminAccess';

const STATUS_META = {
  pending: { label: 'Queue me', color: 'text-amber-700 bg-amber-50 border-amber-200', icon: Clock },
  running: { label: 'Export ho rahi hai', color: 'text-blue-700 bg-blue-50 border-blue-200', icon: Loader2 },
  completed: { label: 'Ready', color: 'text-emerald-700 bg-emerald-50 border-emerald-200', icon: CheckCircle },
  failed: { label: 'Fail', color: 'text-rose-700 bg-rose-50 border-rose-200', icon: AlertCircle },
};

const formatDate = (value) => {
  if (!value) return '—';
  return new Date(value).toLocaleString('en-IN', {
    day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit',
  });
};

const DatabaseBackup = () => {
  const { can } = useAdminAccess();
  const canDownload = can('db_backup.download');
  const [jobs, setJobs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [downloadingId, setDownloadingId] = useState(null);
  const [deletingId, setDeletingId] = useState(null);
  const [cancellingId, setCancellingId] = useState(null);
  const [message, setMessage] = useState('');
  const pollRef = useRef(null);
  const autoDownloadJobId = useRef(null);

  const fetchJobs = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const res = await adminAxios.get(`${API}/admin/db-backup/jobs`);
      setJobs(res.data?.data?.jobs || []);
    } catch (err) {
      if (!silent) {
        setMessage(`❌ Status load nahi ho paya: ${err.response?.data?.message || err.message}`);
      }
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  const downloadBackup = useCallback(async (job) => {
    setDownloadingId(job.id);
    setMessage('⬇️ SQL file aapke laptop par download ho rahi hai...');
    try {
      const res = await adminAxios.get(`${API}/admin/db-backup/${job.id}/download`, {
        responseType: 'blob',
        timeout: 0,
      });
      const filename = job.filename || `kopartner_backup_${job.id}.sql.gz`;
      const blob = new Blob([res.data], { type: 'application/gzip' });
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);
      setMessage(`✅ ${filename} aapke laptop par save ho gayi`);
      setTimeout(() => setMessage(''), 5000);
    } catch (err) {
      setMessage(`❌ Download fail: ${err.response?.data?.message || err.message}`);
    } finally {
      setDownloadingId(null);
      setBusy(false);
    }
  }, []);

  useEffect(() => {
    fetchJobs();
  }, [fetchJobs]);

  useEffect(() => {
    const hasActive = jobs.some((job) => job.status === 'pending' || job.status === 'running');
    if (hasActive) {
      pollRef.current = setInterval(() => fetchJobs(true), 2500);
    } else if (pollRef.current) {
      clearInterval(pollRef.current);
      pollRef.current = null;
    }
    return () => {
      if (pollRef.current) clearInterval(pollRef.current);
    };
  }, [jobs, fetchJobs]);

  useEffect(() => {
    const targetId = autoDownloadJobId.current;
    if (!targetId) return;

    const job = jobs.find((item) => item.id === targetId);
    if (!job) return;

    if (job.can_download) {
      autoDownloadJobId.current = null;
      if (canDownload) {
        downloadBackup(job);
      } else {
        setBusy(false);
        setMessage('✅ Backup ban gayi');
      }
    } else if (job.status === 'failed') {
      autoDownloadJobId.current = null;
      setBusy(false);
      setMessage(`❌ Backup fail: ${job.error || 'Unknown error'}`);
    }
  }, [jobs, downloadBackup, canDownload]);

  const downloadFromServer = async () => {
    setBusy(true);
    setMessage('⏳ Server se puri SQL database export ho rahi hai...');
    try {
      const res = await adminAxios.post(`${API}/admin/db-backup/start`);
      const jobId = res.data?.data?.id;
      if (!jobId) throw new Error('Backup job start nahi hui');
      autoDownloadJobId.current = jobId;
      setMessage(`⏳ Server se DB ban rahi hai — ready hote hi ${canDownload ? 'laptop par download shuru ho jayega' : 'list me dikhegi'}`);
      await fetchJobs(true);
    } catch (err) {
      autoDownloadJobId.current = null;
      setBusy(false);
      setMessage(`❌ ${err.response?.data?.message || err.message}`);
    }
  };

  const cancelBackup = async (jobId) => {
    if (!window.confirm('Atki hui backup cancel karke delete karni hai?')) return;
    setCancellingId(jobId);
    setBusy(false);
    autoDownloadJobId.current = null;
    try {
      await adminAxios.delete(`${API}/admin/db-backup/${jobId}?force=1`);
      setMessage('✅ Backup cancel aur delete ho gayi — ab nayi backup le sakte ho');
      await fetchJobs(true);
    } catch (err) {
      setMessage(`❌ Cancel fail: ${err.response?.data?.message || err.message}`);
    } finally {
      setCancellingId(null);
    }
  };

  const deleteBackup = async (jobId, force = false) => {
    if (!window.confirm(force ? 'Atki hui backup force delete karni hai?' : 'Kya aap is backup ko delete karna chahte hain?')) return;
    setDeletingId(jobId);
    try {
      await adminAxios.delete(`${API}/admin/db-backup/${jobId}${force ? '?force=1' : ''}`);
      setMessage('✅ Backup delete ho gaya');
      await fetchJobs(true);
    } catch (err) {
      setMessage(`❌ Delete fail: ${err.response?.data?.message || err.message}`);
    } finally {
      setDeletingId(null);
    }
  };

  const activeJob = jobs.find((job) => job.status === 'pending' || job.status === 'running');
  const latestReady = jobs.find((job) => job.can_download);
  const isWorking = busy || !!activeJob || !!downloadingId;

  return (
    <div className="p-4 md:p-6 max-w-6xl mx-auto space-y-6">
      <div className="rounded-2xl bg-gradient-to-r from-slate-800 via-slate-900 to-purple-900 text-white p-6 shadow-xl">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div>
            <div className="flex items-center gap-3 mb-2">
              <div className="p-2 rounded-xl bg-white/10">
                <Database className="h-6 w-6" />
              </div>
              <h1 className="text-2xl font-bold">Database Download</h1>
            </div>
            <p className="text-slate-300 text-sm max-w-2xl">
              Ek click — server ki puri MySQL database aapke laptop par <strong>.sql.gz</strong> file ke roop me aa jayegi.
              Badi DB (20 lakh+ rows) ke liye bhi timeout nahi aayega.
            </p>
          </div>
          <div className="flex flex-col sm:flex-row gap-2">
            <button
              type="button"
              onClick={() => fetchJobs()}
              className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-white/10 hover:bg-white/20 transition"
            >
              <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
              Refresh
            </button>
            <Can perm="db_backup.create">
              <button
                type="button"
                onClick={downloadFromServer}
                disabled={isWorking}
                className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-emerald-500 hover:bg-emerald-600 disabled:opacity-50 disabled:cursor-not-allowed font-semibold transition text-base"
              >
                {isWorking ? (
                  <Loader2 className="h-5 w-5 animate-spin" />
                ) : (
                  <Download className="h-5 w-5" />
                )}
                {isWorking ? 'Download ho raha hai...' : 'Download SQL DB'}
              </button>
            </Can>
          </div>
        </div>

        {activeJob?.progress_message && (
          <div className="mt-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <p className="text-sm text-emerald-200 bg-white/10 rounded-lg px-4 py-2">
              {activeJob.progress_message}
            </p>
            <Can perm="db_backup.delete">
              <button
                type="button"
                onClick={() => cancelBackup(activeJob.id)}
                disabled={cancellingId === activeJob.id}
                className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-rose-500 hover:bg-rose-600 disabled:opacity-50 text-sm font-medium"
              >
                {cancellingId === activeJob.id ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <XCircle className="h-4 w-4" />
                )}
                Cancel & Delete
              </button>
            </Can>
          </div>
        )}
      </div>

      {message && (
        <div className="rounded-xl border border-purple-200 bg-purple-50 text-purple-900 px-4 py-3 text-sm">
          {message}
        </div>
      )}

      {latestReady && !isWorking && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <p className="font-medium text-emerald-900">Pehle wali backup file abhi bhi available hai</p>
            <p className="text-sm text-emerald-700">{latestReady.filename} · {latestReady.size_human}</p>
          </div>
          <Can perm="db_backup.download">
            <button
              type="button"
              onClick={() => downloadBackup(latestReady)}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm"
            >
              <Download className="h-4 w-4" />
              Dubara Download
            </button>
          </Can>
        </div>
      )}

      <div className="rounded-2xl border border-gray-200 bg-white shadow-sm overflow-hidden">
        <div className="px-5 py-4 border-b border-gray-100 flex items-center justify-between">
          <h2 className="font-semibold text-gray-900 flex items-center gap-2">
            <HardDrive className="h-4 w-4 text-purple-600" />
            Download History
          </h2>
          <span className="text-xs text-gray-500">{jobs.length} backups</span>
        </div>

        {loading ? (
          <div className="p-10 flex justify-center">
            <Loader2 className="h-8 w-8 animate-spin text-purple-600" />
          </div>
        ) : jobs.length === 0 ? (
          <div className="p-10 text-center text-gray-500">
            Abhi koi backup nahi hai. Upar &quot;Download SQL DB&quot; button dabayein.
          </div>
        ) : (
          <div className="divide-y divide-gray-100">
            {jobs.map((job) => {
              const meta = STATUS_META[job.status] || STATUS_META.pending;
              const StatusIcon = meta.icon;
              return (
                <div key={job.id} className="p-4 md:p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2 mb-1">
                      <span className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium border ${meta.color}`}>
                        <StatusIcon className={`h-3.5 w-3.5 ${job.status === 'running' ? 'animate-spin' : ''}`} />
                        {meta.label}
                      </span>
                      {job.size_human && (
                        <span className="text-xs text-gray-500">{job.size_human}</span>
                      )}
                    </div>
                    <p className="font-medium text-gray-900 truncate">{job.filename || job.id}</p>
                    <p className="text-xs text-gray-500 mt-1">
                      {formatDate(job.created_at)}
                      {job.completed_at ? ` · Done ${formatDate(job.completed_at)}` : ''}
                    </p>
                    {job.progress_message && (
                      <p className="text-xs text-blue-600 mt-1">{job.progress_message}</p>
                    )}
                    {job.error && (
                      <p className="text-xs text-rose-600 mt-1 break-words">{job.error}</p>
                    )}
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {(job.status === 'running' || job.status === 'pending') && (
                      <Can perm="db_backup.delete">
                        <button
                          type="button"
                          onClick={() => cancelBackup(job.id)}
                          disabled={cancellingId === job.id}
                          className="inline-flex items-center gap-2 px-3 py-2 rounded-xl border border-rose-200 text-rose-700 hover:bg-rose-50 text-sm disabled:opacity-50"
                        >
                          {cancellingId === job.id ? (
                            <Loader2 className="h-4 w-4 animate-spin" />
                          ) : (
                            <XCircle className="h-4 w-4" />
                          )}
                          Cancel
                        </button>
                      </Can>
                    )}
                    {job.can_download && (
                      <Can perm="db_backup.download">
                        <button
                          type="button"
                          onClick={() => downloadBackup(job)}
                          disabled={downloadingId === job.id}
                          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-purple-600 hover:bg-purple-700 text-white text-sm disabled:opacity-50"
                        >
                          {downloadingId === job.id ? (
                            <Loader2 className="h-4 w-4 animate-spin" />
                          ) : (
                            <Download className="h-4 w-4" />
                          )}
                          Laptop par Download
                        </button>
                      </Can>
                    )}
                    {job.status !== 'running' && job.status !== 'pending' && (
                      <Can perm="db_backup.delete">
                        <button
                          type="button"
                          onClick={() => deleteBackup(job.id)}
                          disabled={deletingId === job.id}
                          className="inline-flex items-center gap-2 px-3 py-2 rounded-xl border border-gray-200 text-gray-600 hover:bg-gray-50 text-sm disabled:opacity-50"
                        >
                          {deletingId === job.id ? (
                            <Loader2 className="h-4 w-4 animate-spin" />
                          ) : (
                            <Trash2 className="h-4 w-4" />
                          )}
                          Delete
                        </button>
                      </Can>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};

export default DatabaseBackup;
