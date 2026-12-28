import React from 'react';
import { formatCount } from '../utils';

const AudiencePreview = ({ preview }) => {
  if (!preview) return null;

  const topCountries = Object.entries(preview.by_country || {})
    .sort((a, b) => b[1] - a[1])
    .slice(0, 8);

  return (
    <div className="bg-blue-50 border border-blue-200 rounded-xl p-4 text-sm text-blue-900 space-y-3">
      <p className="font-medium">Audience Preview</p>
      <div className="flex flex-wrap gap-4 text-xs">
        <span>Total: <b>{formatCount(preview.total_users)}</b></span>
        <span className="text-emerald-700">FCM: <b>{formatCount(preview.with_fcm_token)}</b></span>
        <span className="text-rose-600">No token: <b>{formatCount(preview.without_fcm_token)}</b></span>
      </div>

      {topCountries.length > 0 && (
        <div>
          <div className="text-xs font-medium mb-1">Top countries</div>
          <div className="flex flex-wrap gap-1.5">
            {topCountries.map(([code, count]) => (
              <span key={code} className="text-[11px] bg-white border border-blue-100 px-2 py-0.5 rounded-full">
                {code}: {formatCount(count)}
              </span>
            ))}
          </div>
        </div>
      )}

      {preview.by_role && Object.keys(preview.by_role).length > 0 && (
        <div className="flex flex-wrap gap-2 text-xs">
          {Object.entries(preview.by_role).map(([role, count]) => (
            <span key={role} className="bg-white px-2 py-0.5 rounded border border-blue-100 capitalize">
              {role}: {formatCount(count)}
            </span>
          ))}
        </div>
      )}

      {preview.sample?.length > 0 && (
        <div className="overflow-x-auto">
          <table className="min-w-full text-[11px]">
            <thead>
              <tr className="text-left text-blue-700">
                <th className="pr-3 py-1">User</th>
                <th className="pr-3 py-1">Role</th>
                <th className="pr-3 py-1">Country</th>
                <th className="pr-3 py-1">FCM</th>
              </tr>
            </thead>
            <tbody>
              {preview.sample.map((u) => (
                <tr key={u.id} className="border-t border-blue-100">
                  <td className="pr-3 py-1">{u.name || u.phone || u.id}</td>
                  <td className="pr-3 py-1">{u.role}</td>
                  <td className="pr-3 py-1">{u.country_code || '—'}</td>
                  <td className="pr-3 py-1">{u.has_fcm ? '✅' : '❌'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};

export default AudiencePreview;
