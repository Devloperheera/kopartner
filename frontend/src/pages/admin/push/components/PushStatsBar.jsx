import React from 'react';
import { CheckCircle, AlertCircle, Loader2 } from 'lucide-react';
import { formatCount } from '../utils';

const PushStatsBar = ({ stats }) => {
  if (!stats) {
    return (
      <div className="bg-blue-50 border border-blue-200 text-blue-800 text-sm rounded-xl px-4 py-3 flex items-center gap-2">
        <Loader2 className="h-4 w-4 animate-spin" />
        Loading push notification data...
      </div>
    );
  }

  return (
    <>
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
        {[
          ['Total Campaigns', stats.total_campaigns, '📊'],
          ['Draft', stats.draft, '📝'],
          ['Sent', stats.sent, '✅'],
          ['Failed', stats.failed, '❌'],
          ['Users w/ FCM', formatCount(stats.users_with_fcm), '📱'],
          ['FCM Ready', stats.fcm_ready ? '✅ Yes' : '❌ No', stats.fcm_ready ? '🟢' : '🔴'],
        ].map(([label, val, icon]) => (
          <div key={label} className="bg-white rounded-xl border border-gray-100 p-4 shadow-sm hover:shadow-md transition hover:border-orange-200">
            <div className="flex items-center gap-2 text-xs text-gray-500 mb-1">
              <span>{icon}</span>
              {label}
            </div>
            <div className={`text-xl font-bold ${label === 'FCM Ready' && val === '❌ No' ? 'text-rose-600' : 'text-gray-900'}`}>
              {val ?? '0'}
            </div>
          </div>
        ))}
      </div>

      {!stats.fcm_ready && (
        <div className="bg-amber-50 border border-amber-200 text-amber-900 text-sm rounded-xl px-4 py-3 space-y-2">
          <div className="font-medium">⚠️ Firebase Admin abhi ready nahi hai — isliye Send fail hoga.</div>
          {stats.fcm_error && (
            <div className="text-xs bg-amber-100/80 rounded px-2 py-1 font-mono break-all">{stats.fcm_error}</div>
          )}
        </div>
      )}

      {stats.fcm_ready && (
        <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm rounded-xl px-4 py-3 flex items-center gap-2">
          <CheckCircle className="h-4 w-4" />
          Firebase FCM ready — campaigns send kar sakte ho.
        </div>
      )}
    </>
  );
};

export const PushAlerts = ({ error, success }) => {
  if (!error && !success) return null;
  return (
    <div className={`rounded-xl px-4 py-3 text-sm flex items-center gap-2 border ${error ? 'bg-rose-50 border-rose-200 text-rose-700' : 'bg-emerald-50 border-emerald-200 text-emerald-700'}`}>
      {error ? <AlertCircle className="h-4 w-4" /> : <CheckCircle className="h-4 w-4" />}
      {error || success}
    </div>
  );
};

export default PushStatsBar;
