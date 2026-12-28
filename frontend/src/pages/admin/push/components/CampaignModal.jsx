import React from 'react';
import { X, Send, Loader2 } from 'lucide-react';
import { TARGET_TYPES } from '../constants';
import FilterPanel from './FilterPanel';
import AudiencePreview from './AudiencePreview';
import { Can } from '../../access/AdminAccess';

const CampaignModal = ({
  open,
  editing,
  form,
  setForm,
  groups,
  filterOptions,
  preview,
  formLoading,
  onClose,
  onPreview,
  onSave,
}) => {
  if (!open) return null;

  const showFilters = ['filtered', 'all', 'group'].includes(form.target_type);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-2xl max-h-[90vh] overflow-y-auto">
        <div className="sticky top-0 bg-gradient-to-r from-purple-600 to-pink-600 px-6 py-5 rounded-t-2xl flex justify-between items-center z-10">
          <div>
            <h2 className="font-bold text-lg text-white">{editing ? 'Edit Campaign' : 'New Push Campaign'}</h2>
            <p className="text-purple-200 text-sm">Advanced targeting · preview before send</p>
          </div>
          <button type="button" onClick={onClose} className="text-white/70 hover:text-white p-1 rounded-full hover:bg-white/20 transition">
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="p-6 space-y-4">
          <div>
            <label className="text-xs font-medium text-gray-600">Title <span className="text-red-500">*</span></label>
            <input className="mt-1 w-full border border-gray-300 rounded-lg px-3 py-2.5 text-sm" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
          </div>
          <div>
            <label className="text-xs font-medium text-gray-600">Body <span className="text-red-500">*</span></label>
            <textarea className="mt-1 w-full border border-gray-300 rounded-lg px-3 py-2.5 text-sm min-h-[90px] resize-none" value={form.body} onChange={(e) => setForm({ ...form, body: e.target.value })} />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-medium text-gray-600">Image URL</label>
              <input className="mt-1 w-full border border-gray-300 rounded-lg px-3 py-2.5 text-sm" placeholder="https://..." value={form.image_url} onChange={(e) => setForm({ ...form, image_url: e.target.value })} />
            </div>
            <div>
              <label className="text-xs font-medium text-gray-600">Deep link</label>
              <input className="mt-1 w-full border border-gray-300 rounded-lg px-3 py-2.5 text-sm" placeholder="kopartner://bookings/123" value={form.deep_link} onChange={(e) => setForm({ ...form, deep_link: e.target.value })} />
            </div>
          </div>
          <div>
            <label className="text-xs font-medium text-gray-600">Target type</label>
            <select className="mt-1 w-full border border-gray-300 rounded-lg px-3 py-2.5 text-sm bg-white" value={form.target_type} onChange={(e) => setForm({ ...form, target_type: e.target.value })}>
              {TARGET_TYPES.map((t) => (
                <option key={t.value} value={t.value}>{t.label}</option>
              ))}
            </select>
          </div>

          {form.target_type === 'group' && (
            <div>
              <label className="text-xs font-medium text-gray-600">Group</label>
              <select className="mt-1 w-full border border-gray-300 rounded-lg px-3 py-2.5 text-sm bg-white" value={form.group_id} onChange={(e) => setForm({ ...form, group_id: e.target.value })}>
                <option value="">Select group</option>
                {groups.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
              </select>
            </div>
          )}

          {form.target_type === 'users' && (
            <div>
              <label className="text-xs font-medium text-gray-600">User IDs (comma separated)</label>
              <textarea className="mt-1 w-full border border-gray-300 rounded-lg px-3 py-2.5 text-sm resize-none" value={form.user_ids} onChange={(e) => setForm({ ...form, user_ids: e.target.value })} />
            </div>
          )}

          {showFilters && (
            <FilterPanel
              filters={form.filters}
              onChange={(filters) => setForm({ ...form, filters })}
              filterOptions={filterOptions}
            />
          )}

          <AudiencePreview preview={preview} />
        </div>
        <div className="sticky bottom-0 bg-gray-50 border-t border-gray-100 px-6 py-4 flex flex-wrap gap-2 justify-end rounded-b-2xl">
          <button type="button" disabled={formLoading} onClick={onPreview} className="px-4 py-2 border border-gray-300 rounded-lg text-sm hover:bg-gray-50 transition">
            Preview audience
          </button>
          <button type="button" disabled={formLoading} onClick={() => onSave(false)} className="px-4 py-2 border border-gray-300 rounded-lg text-sm hover:bg-gray-50 transition">
            Save draft
          </button>
          <Can perm="push.send">
            <button type="button" disabled={formLoading} onClick={() => onSave(true)} className="px-5 py-2 bg-gradient-to-r from-purple-600 to-pink-600 text-white rounded-lg text-sm font-medium hover:shadow-lg transition flex items-center gap-2">
              {formLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
              Save & Send
            </button>
          </Can>
        </div>
      </div>
    </div>
  );
};

export default CampaignModal;
