import React from 'react';
import { X, Loader2 } from 'lucide-react';
import FilterPanel from './FilterPanel';
import AudiencePreview from './AudiencePreview';

const GroupModal = ({
  open,
  editingGroup,
  groupForm,
  setGroupForm,
  filterOptions,
  groupPreview,
  formLoading,
  onClose,
  onPreview,
  onSave,
}) => {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-xl max-h-[90vh] overflow-y-auto p-6 space-y-4">
        <div className="flex justify-between items-center">
          <div>
            <h2 className="font-bold text-lg text-gray-900">{editingGroup ? 'Edit Group' : 'New Group'}</h2>
            <p className="text-xs text-gray-500">Filters + optional member IDs</p>
          </div>
          <button type="button" onClick={onClose} className="text-gray-400 hover:text-gray-600 p-1 rounded-full hover:bg-gray-100 transition">
            <X className="h-5 w-5" />
          </button>
        </div>

        <input
          className="w-full border border-gray-300 rounded-lg px-3 py-2.5 text-sm"
          placeholder="Group name *"
          value={groupForm.name}
          onChange={(e) => setGroupForm({ ...groupForm, name: e.target.value })}
        />
        <textarea
          className="w-full border border-gray-300 rounded-lg px-3 py-2.5 text-sm resize-none"
          placeholder="Description"
          value={groupForm.description}
          onChange={(e) => setGroupForm({ ...groupForm, description: e.target.value })}
        />

        <FilterPanel
          filters={groupForm.filters}
          onChange={(filters) => setGroupForm({ ...groupForm, filters })}
          filterOptions={filterOptions}
        />

        <div>
          <label className="text-xs font-medium text-gray-600 block mb-1">Extra member user IDs (optional)</label>
          <textarea
            className="w-full border border-gray-300 rounded-lg px-3 py-2.5 text-sm resize-none"
            placeholder="uuid1, uuid2, ..."
            value={groupForm.user_ids}
            onChange={(e) => setGroupForm({ ...groupForm, user_ids: e.target.value })}
          />
        </div>

        <AudiencePreview preview={groupPreview} />

        <div className="flex justify-end gap-3 pt-2">
          <button type="button" disabled={formLoading} onClick={onPreview} className="px-4 py-2 border border-gray-300 rounded-lg text-sm hover:bg-gray-50 transition">
            Preview audience
          </button>
          <button type="button" onClick={onClose} className="px-4 py-2 border border-gray-300 rounded-lg text-sm hover:bg-gray-50 transition">
            Cancel
          </button>
          <button type="button" disabled={formLoading} onClick={onSave} className="px-5 py-2 bg-gradient-to-r from-purple-600 to-pink-600 text-white rounded-lg text-sm font-medium hover:shadow-lg transition flex items-center gap-2">
            {formLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
            Save Group
          </button>
        </div>
      </div>
    </div>
  );
};

export default GroupModal;
