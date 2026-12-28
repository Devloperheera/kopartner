import React from 'react';
import { X } from 'lucide-react';
import { formatDate } from '../utils';

const HistoryModal = ({ open, campaign, rows, onClose }) => {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-3xl max-h-[85vh] overflow-hidden flex flex-col">
        <div className="bg-gradient-to-r from-purple-600 to-pink-600 px-6 py-5 rounded-t-2xl flex justify-between items-center">
          <div>
            <h2 className="font-bold text-lg text-white">Delivery History</h2>
            <p className="text-purple-200 text-sm">{campaign?.title}</p>
          </div>
          <button type="button" onClick={onClose} className="text-white/70 hover:text-white p-1 rounded-full hover:bg-white/20 transition">
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="overflow-auto flex-1 p-0">
          <table className="min-w-full text-sm">
            <thead className="bg-gray-50 sticky top-0">
              <tr>
                <th className="px-4 py-3 text-left text-xs font-semibold uppercase text-gray-600">User</th>
                <th className="px-4 py-3 text-left text-xs font-semibold uppercase text-gray-600">Country</th>
                <th className="px-4 py-3 text-left text-xs font-semibold uppercase text-gray-600">Status</th>
                <th className="px-4 py-3 text-left text-xs font-semibold uppercase text-gray-600">Error</th>
                <th className="px-4 py-3 text-left text-xs font-semibold uppercase text-gray-600">Sent at</th>
              </tr>
            </thead>
            <tbody>
              {rows.length === 0 ? (
                <tr><td colSpan={5} className="px-4 py-8 text-center text-gray-400">No history yet</td></tr>
              ) : rows.map((h, idx) => (
                <tr key={h.id} className={`border-t border-gray-100 ${idx % 2 === 0 ? 'bg-white' : 'bg-slate-50'}`}>
                  <td className="px-4 py-2.5 text-xs">{h.user?.profile?.name || h.user?.phone || h.user_id}</td>
                  <td className="px-4 py-2.5 text-xs">{h.country_code || '—'}</td>
                  <td className="px-4 py-2.5">
                    <span className={`text-xs px-2 py-0.5 rounded-full font-medium border ${
                      h.status === 'sent' ? 'bg-emerald-100 text-emerald-700 border-emerald-200'
                        : h.status === 'failed' ? 'bg-rose-100 text-rose-700 border-rose-200'
                          : h.status === 'skipped' ? 'bg-gray-100 text-gray-600 border-gray-200'
                            : 'bg-yellow-100 text-yellow-800 border-yellow-200'
                    }`}>
                      {h.status}
                    </span>
                  </td>
                  <td className="px-4 py-2.5 text-xs text-rose-500 max-w-[200px] truncate">{h.error_message || '—'}</td>
                  <td className="px-4 py-2.5 text-xs">{h.sent_at ? formatDate(h.sent_at) : '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

export default HistoryModal;
