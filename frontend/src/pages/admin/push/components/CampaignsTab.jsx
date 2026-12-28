import React from 'react';
import {
  Edit2, Send, Trash2, History, Image as ImageIcon, Globe, Loader2,
} from 'lucide-react';
import { STATUS_COLOR } from '../constants';
import { formatDate } from '../utils';
import PushPagination from './PushPagination';
import { Can } from '../../access/AdminAccess';

const CampaignsTab = ({
  loading,
  campaigns,
  pagination,
  page,
  pageSize,
  onPageChange,
  onPageSizeChange,
  onEdit,
  onSend,
  onDelete,
  onHistory,
}) => (
  <div className="relative bg-white rounded-2xl shadow-lg border border-gray-100 overflow-hidden min-w-0 max-w-full">
    {loading ? (
      <div className="p-10 flex justify-center"><Loader2 className="h-8 w-8 animate-spin text-orange-600" /></div>
    ) : campaigns.length === 0 ? (
      <div className="p-10 text-center text-gray-400 text-sm">No campaigns yet. Create a new campaign.</div>
    ) : (
      <>
        <div className="p-3 overflow-x-auto max-w-full overscroll-x-contain">
          <table className="min-w-full text-sm">
          <thead>
            <tr className="bg-gradient-to-r from-gray-900 via-orange-900 to-gray-900 border-b border-gray-700">
              <th className="px-2 py-2 text-left text-[10px] font-semibold text-white uppercase tracking-wider border-r border-gray-700/50">Title</th>
              <th className="px-2 py-2 text-left text-[10px] font-semibold text-white uppercase tracking-wider border-r border-gray-700/50">Target</th>
              <th className="px-2 py-2 text-left text-[10px] font-semibold text-white uppercase tracking-wider border-r border-gray-700/50">Status</th>
              <th className="px-2 py-2 text-left text-[10px] font-semibold text-white uppercase tracking-wider border-r border-gray-700/50">Results</th>
              <th className="px-2 py-2 text-left text-[10px] font-semibold text-white uppercase tracking-wider border-r border-gray-700/50">Created</th>
              <th className="px-2 py-2 text-center text-[10px] font-semibold text-white uppercase tracking-wider">Actions</th>
            </tr>
          </thead>
          <tbody>
            {campaigns.map((c, idx) => (
              <tr key={c.id} className={`border-b border-gray-100 hover:bg-orange-50/70 transition ${idx % 2 === 0 ? 'bg-white' : 'bg-slate-50'}`}>
                <td className="px-2 py-2 border-r border-gray-100">
                  <div className="font-medium text-gray-900 flex items-center gap-2 text-xs">
                    {c.image_url && <ImageIcon className="h-4 w-4 text-orange-500 shrink-0" />}
                    {c.title}
                  </div>
                  <div className="text-[10px] text-gray-400 truncate max-w-xs">{c.body}</div>
                </td>
                <td className="px-2 py-2 text-gray-600 text-xs border-r border-gray-100">
                  <span className="px-2 py-0.5 bg-orange-50 text-orange-700 rounded-full border border-orange-100">{c.target_type}</span>
                  {c.group?.name ? ` · ${c.group.name}` : ''}
                  {c.filters?.countries?.length ? (
                    <div className="text-xs text-gray-400 flex items-center gap-1 mt-0.5">
                      <Globe className="h-3 w-3" /> {c.filters.countries.join(', ')}
                    </div>
                  ) : null}
                </td>
                <td className="px-2 py-2 border-r border-gray-100">
                  <span className={`text-[10px] px-2 py-0.5 rounded-full font-medium border ${STATUS_COLOR[c.status] || STATUS_COLOR.draft}`}>
                    {c.status}
                  </span>
                </td>
                <td className="px-2 py-2 text-xs text-gray-600 border-r border-gray-100">
                  <span className="text-emerald-600">✓ {c.success_count || 0}</span>
                  <span className="text-rose-600 ml-2">✗ {c.failure_count || 0}</span>
                  <span className="text-gray-400 ml-2">⏭ {c.skip_count || 0}</span>
                  <div className="text-gray-400 text-[10px]">total {c.total_targets || 0}</div>
                </td>
                <td className="px-2 py-2 text-[10px] text-gray-500 border-r border-gray-100">{formatDate(c.created_at)}</td>
                <td className="px-2 py-2">
                  <div className="flex items-center justify-center gap-1">
                    {['draft', 'scheduled', 'failed'].includes(c.status) && (
                      <>
                        <Can perm="push.manage">
                          <button type="button" title="Edit" onClick={() => onEdit(c)} className="p-1.5 rounded-lg hover:bg-orange-50 text-orange-600 transition border border-transparent hover:border-orange-200">
                            <Edit2 className="h-3.5 w-3.5" />
                          </button>
                        </Can>
                        <Can perm="push.send">
                          <button type="button" title="Send" onClick={() => onSend(c.id)} className="p-1.5 rounded-lg hover:bg-emerald-50 text-emerald-600 transition">
                            <Send className="h-3.5 w-3.5" />
                          </button>
                        </Can>
                      </>
                    )}
                    <button type="button" title="History" onClick={() => onHistory(c)} className="p-1.5 rounded-lg hover:bg-indigo-50 text-indigo-600 transition">
                      <History className="h-3.5 w-3.5" />
                    </button>
                    {c.status !== 'sending' && (
                      <Can perm="push.manage">
                        <button type="button" title="Delete" onClick={() => onDelete(c.id)} className="p-1.5 rounded-lg hover:bg-rose-50 text-rose-500 transition">
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </Can>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        </div>
        <PushPagination
          page={page}
          totalPages={pagination?.total_pages || 1}
          pageSize={pageSize}
          total={pagination?.total ?? campaigns.length}
          shownCount={campaigns.length}
          onPageChange={onPageChange}
          onPageSizeChange={onPageSizeChange}
        />
      </>
    )}
  </div>
);

export default CampaignsTab;
