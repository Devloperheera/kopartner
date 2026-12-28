import React from 'react';
import { Filter, Users } from 'lucide-react';
import PushPagination from './PushPagination';
import { Can } from '../../access/AdminAccess';

const GroupsTab = ({
  groups,
  pagination,
  page,
  pageSize,
  onPageChange,
  onPageSizeChange,
  onEdit,
  onDelete,
}) => (
  <div className="bg-white rounded-2xl shadow-lg border border-gray-100 overflow-hidden">
    {pagination?.total === 0 ? (
      <div className="p-10 text-center text-gray-400 text-sm">
        Koi group nahi. Target audience ke liye group banayein.
      </div>
    ) : (
      <>
        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4 p-4">
          {groups.map((g) => (
            <div key={g.id} className="bg-white rounded-xl border border-gray-100 p-5 shadow-sm hover:shadow-md transition hover:border-orange-200">
              <div className="flex justify-between items-start gap-2">
                <div>
                  <h3 className="font-semibold text-gray-900 flex items-center gap-2">
                    <Users className="h-4 w-4 text-orange-600" />
                    {g.name}
                  </h3>
                  <p className="text-xs text-gray-500 mt-1">{g.description || '—'}</p>
                </div>
                <span className="text-xs bg-orange-50 text-orange-700 px-2.5 py-1 rounded-full font-medium shrink-0 border border-orange-100">
                  {g.member_count || 0} members
                </span>
              </div>
              <div className="mt-3 space-y-1 text-xs text-gray-500">
                {g.filters?.countries?.length > 0 && (
                  <div className="flex items-center gap-1">
                    <Filter className="h-3 w-3" /> Countries: {g.filters.countries.join(', ')}
                  </div>
                )}
                {g.filters?.roles?.length > 0 && (
                  <div>Roles: {g.filters.roles.join(', ')}</div>
                )}
                {g.filters?.device_types?.length > 0 && (
                  <div>Devices: {g.filters.device_types.join(', ')}</div>
                )}
                {g.filters?.has_fcm === true && <div className="text-emerald-600">✓ Sirf FCM wale</div>}
              </div>
              <div className="mt-4 flex gap-2">
                <Can perm="push.manage">
                  <button
                    type="button"
                    className="text-xs px-3 py-1.5 rounded-lg border border-gray-200 hover:border-orange-300 hover:bg-orange-50 transition"
                    onClick={() => onEdit(g)}
                  >
                    Edit & Preview
                  </button>
                </Can>
                <Can perm="push.manage">
                  <button
                    type="button"
                    className="text-xs px-3 py-1.5 rounded-lg border border-rose-200 text-rose-600 hover:bg-rose-50 transition"
                    onClick={() => onDelete(g.id)}
                  >
                    Delete
                  </button>
                </Can>
              </div>
            </div>
          ))}
        </div>
        <PushPagination
          page={page}
          totalPages={pagination?.total_pages || 1}
          pageSize={pageSize}
          total={pagination?.total ?? 0}
          shownCount={groups.length}
          onPageChange={onPageChange}
          onPageSizeChange={onPageSizeChange}
        />
      </>
    )}
  </div>
);

export default GroupsTab;
