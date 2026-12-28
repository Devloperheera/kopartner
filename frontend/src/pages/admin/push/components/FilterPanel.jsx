import React from 'react';
import { Filter } from 'lucide-react';
import { FCM_OPTIONS, ACTIVE_OPTIONS } from '../constants';

const FilterPanel = ({
  filters,
  onChange,
  filterOptions,
  compact = false,
  showTitle = true,
}) => {
  const countries = filterOptions?.countries || [{ code: 'IN', name: 'India' }];
  const deviceTypes = filterOptions?.device_types || ['android', 'ios'];
  const roles = filterOptions?.roles?.length
    ? filterOptions.roles
    : [{ value: 'client', label: 'Client' }, { value: 'kopartner', label: 'KoPartner' }];

  const toggleArray = (key, value) => {
    const arr = filters[key] || [];
    const next = arr.includes(value) ? arr.filter((x) => x !== value) : [...arr, value];
    onChange({ ...filters, [key]: next });
  };

  const setField = (key, value) => onChange({ ...filters, [key]: value });

  return (
    <div className={`${compact ? 'space-y-3' : 'border border-purple-200 rounded-xl p-4 space-y-3 bg-purple-50/50'}`}>
      {showTitle && (
        <div className="text-xs font-semibold text-purple-700 flex items-center gap-1">
          <Filter className="h-3.5 w-3.5" /> Advanced Filters
        </div>
      )}

      <div>
        <div className="text-xs text-gray-500 mb-1">Countries</div>
        <div className="flex flex-wrap gap-2 max-h-28 overflow-y-auto">
          {countries.map((c) => (
            <button
              key={c.code}
              type="button"
              onClick={() => toggleArray('countries', c.code)}
              className={`text-xs px-2.5 py-1 rounded-full border transition ${
                (filters.countries || []).includes(c.code)
                  ? 'bg-purple-600 text-white border-purple-600'
                  : 'bg-white text-gray-600 border-gray-200 hover:border-purple-300'
              }`}
              title={c.name}
            >
              {c.code}
            </button>
          ))}
        </div>
      </div>

      <div>
        <div className="text-xs text-gray-500 mb-1">Roles</div>
        <div className="flex flex-wrap gap-2">
          {roles.map((r) => {
            const val = r.value || r;
            const label = r.label || r;
            return (
              <button
                key={val}
                type="button"
                onClick={() => toggleArray('roles', val)}
                className={`text-xs px-2.5 py-1 rounded-full border transition ${
                  (filters.roles || []).includes(val)
                    ? 'bg-purple-600 text-white border-purple-600'
                    : 'bg-white text-gray-600 border-gray-200 hover:border-purple-300'
                }`}
              >
                {label}
              </button>
            );
          })}
        </div>
      </div>

      <div>
        <div className="text-xs text-gray-500 mb-1">Device</div>
        <div className="flex flex-wrap gap-2">
          {deviceTypes.map((d) => (
            <button
              key={d}
              type="button"
              onClick={() => toggleArray('device_types', d)}
              className={`text-xs px-2.5 py-1 rounded-full border transition capitalize ${
                (filters.device_types || []).includes(d)
                  ? 'bg-purple-600 text-white border-purple-600'
                  : 'bg-white text-gray-600 border-gray-200 hover:border-purple-300'
              }`}
            >
              {d}
            </button>
          ))}
        </div>
      </div>

      <div className={`grid ${compact ? 'grid-cols-1 sm:grid-cols-2' : 'grid-cols-1 sm:grid-cols-2'} gap-3`}>
        <div>
          <label className="text-xs text-gray-500 block mb-1">FCM Token</label>
          <select
            className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm bg-white"
            value={filters.has_fcm === true || filters.has_fcm === 'true' ? 'true' : filters.has_fcm === false || filters.has_fcm === 'false' ? 'false' : ''}
            onChange={(e) => {
              const v = e.target.value;
              setField('has_fcm', v === '' ? undefined : v === 'true');
            }}
          >
            {FCM_OPTIONS.map((o) => (
              <option key={o.value || 'all'} value={o.value}>{o.label}</option>
            ))}
          </select>
        </div>
        <div>
          <label className="text-xs text-gray-500 block mb-1">Account status</label>
          <select
            className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm bg-white"
            value={filters.is_active === true || filters.is_active === 'true' ? 'true' : filters.is_active === false || filters.is_active === 'false' ? 'false' : ''}
            onChange={(e) => {
              const v = e.target.value;
              setField('is_active', v === '' ? undefined : v === 'true');
            }}
          >
            {ACTIVE_OPTIONS.map((o) => (
              <option key={o.value || 'all'} value={o.value}>{o.label}</option>
            ))}
          </select>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label className="text-xs text-gray-500 block mb-1">Registered from</label>
          <input
            type="date"
            className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm"
            value={filters.registered_from || ''}
            onChange={(e) => setField('registered_from', e.target.value)}
          />
        </div>
        <div>
          <label className="text-xs text-gray-500 block mb-1">Registered to</label>
          <input
            type="date"
            className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm"
            value={filters.registered_to || ''}
            onChange={(e) => setField('registered_to', e.target.value)}
          />
        </div>
        <div>
          <label className="text-xs text-gray-500 block mb-1">Last active from</label>
          <input
            type="date"
            className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm"
            value={filters.last_active_from || ''}
            onChange={(e) => setField('last_active_from', e.target.value)}
          />
        </div>
        <div>
          <label className="text-xs text-gray-500 block mb-1">Last active to</label>
          <input
            type="date"
            className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm"
            value={filters.last_active_to || ''}
            onChange={(e) => setField('last_active_to', e.target.value)}
          />
        </div>
      </div>
    </div>
  );
};

export default FilterPanel;
