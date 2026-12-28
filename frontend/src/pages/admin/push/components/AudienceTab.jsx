import React from 'react';
import { FCM_OPTIONS, ACTIVE_OPTIONS } from '../constants';
import { formatCount } from '../utils';
import PushPagination from './PushPagination';

const AudienceTab = ({
  audienceFilters,
  setAudienceFilters,
  audienceSummary,
  audience,
  audiencePagination,
  onApply,
  onPageChange,
  onPageSizeChange,
}) => (
  <div className="space-y-4">
    <div className="bg-white rounded-2xl border border-gray-100 p-4 shadow-sm space-y-4">
      <div className="flex flex-wrap gap-3 items-end">
        <div>
          <label className="text-xs font-medium text-gray-500 block mb-1">FCM Token</label>
          <select
            className="border border-gray-200 rounded-lg px-3 py-2 text-sm bg-white min-w-[140px]"
            value={audienceFilters.has_fcm}
            onChange={(e) => setAudienceFilters((p) => ({ ...p, has_fcm: e.target.value, page: 1 }))}
          >
            {FCM_OPTIONS.map((o) => (
              <option key={o.value || 'all'} value={o.value}>{o.label}</option>
            ))}
          </select>
        </div>
        <div>
          <label className="text-xs font-medium text-gray-500 block mb-1">Active</label>
          <select
            className="border border-gray-200 rounded-lg px-3 py-2 text-sm bg-white min-w-[140px]"
            value={audienceFilters.is_active}
            onChange={(e) => setAudienceFilters((p) => ({ ...p, is_active: e.target.value, page: 1 }))}
          >
            {ACTIVE_OPTIONS.map((o) => (
              <option key={o.value || 'all'} value={o.value}>{o.label}</option>
            ))}
          </select>
        </div>
        <div>
          <label className="text-xs font-medium text-gray-500 block mb-1">Country codes</label>
          <input
            className="border border-gray-200 rounded-lg px-3 py-2 text-sm w-28"
            placeholder="IN,US"
            value={audienceFilters.countries}
            onChange={(e) => setAudienceFilters((p) => ({ ...p, countries: e.target.value, page: 1 }))}
          />
        </div>
        <div>
          <label className="text-xs font-medium text-gray-500 block mb-1">Roles</label>
          <input
            className="border border-gray-200 rounded-lg px-3 py-2 text-sm w-36"
            placeholder="client,kopartner"
            value={audienceFilters.roles}
            onChange={(e) => setAudienceFilters((p) => ({ ...p, roles: e.target.value, page: 1 }))}
          />
        </div>
        <div>
          <label className="text-xs font-medium text-gray-500 block mb-1">Device</label>
          <input
            className="border border-gray-200 rounded-lg px-3 py-2 text-sm w-28"
            placeholder="android,ios"
            value={audienceFilters.device_types}
            onChange={(e) => setAudienceFilters((p) => ({ ...p, device_types: e.target.value, page: 1 }))}
          />
        </div>
        <div>
          <label className="text-xs font-medium text-gray-500 block mb-1">Search</label>
          <input
            className="border border-gray-200 rounded-lg px-3 py-2 text-sm w-40"
            placeholder="phone / email / name"
            value={audienceFilters.search}
            onChange={(e) => setAudienceFilters((p) => ({ ...p, search: e.target.value, page: 1 }))}
          />
        </div>
        <button
          type="button"
          onClick={onApply}
          className="px-5 py-2 bg-gradient-to-r from-orange-600 to-amber-600 text-white rounded-lg text-sm font-medium hover:from-orange-700 hover:to-amber-700 transition shadow-lg shadow-orange-500/20"
        >
          Apply
        </button>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="bg-orange-50 rounded-lg p-3 text-center border border-orange-100">
          <div className="text-xs text-gray-500">Total matched</div>
          <div className="text-lg font-bold text-orange-700">{formatCount(audienceSummary?.total_users ?? audiencePagination?.total ?? 0)}</div>
        </div>
        <div className="bg-emerald-50 rounded-lg p-3 text-center">
          <div className="text-xs text-gray-500">With FCM</div>
          <div className="text-lg font-bold text-emerald-700">{formatCount(audienceSummary?.with_fcm_token ?? '—')}</div>
        </div>
        <div className="bg-rose-50 rounded-lg p-3 text-center">
          <div className="text-xs text-gray-500">No FCM</div>
          <div className="text-lg font-bold text-rose-600">{formatCount(audienceSummary?.without_fcm_token ?? '—')}</div>
        </div>
        <div className="bg-blue-50 rounded-lg p-3 text-center">
          <div className="text-xs text-gray-500">Page</div>
          <div className="text-lg font-bold text-blue-700">
            {audiencePagination?.page || 1} / {audiencePagination?.total_pages || 1}
          </div>
        </div>
      </div>
    </div>

    <div className="relative bg-white rounded-2xl shadow-lg border border-gray-100 overflow-hidden">
      <div className="p-3 overflow-x-auto max-w-full overscroll-x-contain">
        <table className="min-w-full text-sm">
          <thead>
            <tr className="bg-gradient-to-r from-gray-900 via-orange-900 to-gray-900 border-b border-gray-700">
              <th className="px-2 py-2 text-left text-[10px] font-semibold text-white uppercase tracking-wider border-r border-gray-700/50">User</th>
              <th className="px-2 py-2 text-left text-[10px] font-semibold text-white uppercase tracking-wider border-r border-gray-700/50">Role</th>
              <th className="px-2 py-2 text-left text-[10px] font-semibold text-white uppercase tracking-wider border-r border-gray-700/50">Country</th>
              <th className="px-2 py-2 text-left text-[10px] font-semibold text-white uppercase tracking-wider border-r border-gray-700/50">Device</th>
              <th className="px-2 py-2 text-left text-[10px] font-semibold text-white uppercase tracking-wider border-r border-gray-700/50">Last active</th>
              <th className="px-2 py-2 text-left text-[10px] font-semibold text-white uppercase tracking-wider">FCM</th>
            </tr>
          </thead>
          <tbody>
            {audience.map((u, idx) => (
              <tr key={u.id} className={`border-b border-gray-100 hover:bg-orange-50/70 transition ${idx % 2 === 0 ? 'bg-white' : 'bg-slate-50'}`}>
                <td className="px-2 py-2 border-r border-gray-100">
                  <div className="font-medium text-gray-900 text-xs">{u.profile?.name || u.phone}</div>
                  <div className="text-[10px] text-gray-400 truncate max-w-[180px]">{u.email || u.id}</div>
                </td>
                <td className="px-2 py-2 border-r border-gray-100">
                  <span className="px-2 py-0.5 bg-orange-50 text-orange-700 rounded-full text-[10px] border border-orange-100">{u.role}</span>
                </td>
                <td className="px-2 py-2 text-xs border-r border-gray-100">{u.country_code || '—'}</td>
                <td className="px-2 py-2 text-xs capitalize border-r border-gray-100">{u.device_type || '—'}</td>
                <td className="px-2 py-2 text-[10px] text-gray-500 border-r border-gray-100">
                  {u.last_active_at ? new Date(u.last_active_at).toLocaleDateString('en-IN') : '—'}
                </td>
                <td className="px-2 py-2">
                  {u.has_fcm ? (
                    <span className="text-xs text-emerald-700 bg-emerald-50 px-2.5 py-1 rounded-full font-medium" title={u.fcm_token_preview}>
                      ✅ Yes
                    </span>
                  ) : (
                    <span className="text-xs text-gray-500 bg-gray-100 px-2.5 py-1 rounded-full">❌ No</span>
                  )}
                </td>
              </tr>
            ))}
            {audience.length === 0 && (
              <tr><td colSpan={6} className="px-4 py-8 text-center text-gray-400 text-sm">No users found</td></tr>
            )}
          </tbody>
        </table>
      </div>
      {(audiencePagination?.total > 0 || audience.length > 0) && (
        <PushPagination
          page={audiencePagination?.page || audienceFilters.page || 1}
          totalPages={audiencePagination?.total_pages || 1}
          pageSize={audienceFilters.page_size || 25}
          total={audiencePagination?.total ?? audience.length}
          shownCount={audience.length}
          onPageChange={onPageChange}
          onPageSizeChange={onPageSizeChange}
        />
      )}
    </div>
  </div>
);

export default AudienceTab;
