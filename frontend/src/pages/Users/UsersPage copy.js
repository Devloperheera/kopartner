import React, { useState, useEffect } from 'react';
import { ChevronLeft, ChevronRight, Search, Filter, Loader2, Users, UserPlus, Shield, Award, Eye, Edit, Trash2, CheckCircle, XCircle } from 'lucide-react';
import { adminAxios, API } from '../utils/adminAxios';

const UsersPage = ({ setActiveTab, setSelectedUserId }) => {
  const [users, setUsers] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [searchInput, setSearchInput] = useState('');
  const [roleFilter, setRoleFilter] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => { fetchUsers(); }, [page, roleFilter, search]);

  const fetchUsers = async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (search) params.append('search', search);
      if (roleFilter) params.append('role', roleFilter);
      params.append('page', page);
      params.append('page_size', 25);
      const res = await adminAxios.get(`${API}/admin/users?${params}`);
      setUsers(res.data.data.users);
      setTotal(res.data.data.total);
    } catch (_) {}
    setLoading(false);
  };

  const handleSearch = (e) => { e.preventDefault(); setSearch(searchInput.trim()); setPage(1); };

  const toggleStatus = async (userId, currentStatus) => {
    try {
      await adminAxios.patch(`${API}/admin/users/${userId}/status`, { is_active: !currentStatus });
      fetchUsers();
    } catch (_) {}
  };

  const deleteUser = async (userId) => {
    if (!window.confirm('Soft-delete this user?')) return;
    try {
      await adminAxios.delete(`${API}/admin/users/${userId}`);
      fetchUsers();
    } catch (_) {}
  };

  const activateKP = async (userId) => {
    try {
      await adminAxios.post(`${API}/admin/kopartners/${userId}/activate`);
      fetchUsers();
    } catch (_) {}
  };

  const grantMembership = async (userId) => {
    const plan = prompt('Enter plan key (6month / 1year / lifetime):', '1year');
    if (!plan) return;
    try {
      await adminAxios.post(`${API}/admin/kopartners/${userId}/membership`, {
        plan_key: plan.trim(),
        action: 'activate',
      });
      alert('✅ Membership granted successfully!');
      fetchUsers();
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to grant membership');
    }
  };

  const getMembershipStatus = (u) => {
    if (u.role !== 'kopartner') return 'N/A';
    if (u.kopartner_profile?.membership_paid) return '✅ Paid';
    return '❌ Unpaid';
  };

  const getProfileStatus = (u) => {
    if (u.membership_active) return 'Active';
    if (u.role === 'kopartner' && !u.kopartner_profile?.membership_paid) return 'Inactive';
    return 'Inactive';
  };

  const statusColor = (status) => {
    if (status === 'Active') return 'bg-emerald-100 text-emerald-700 border-emerald-200';
    if (status === 'Inactive') return 'bg-rose-100 text-rose-700 border-rose-200';
    return 'bg-gray-100 text-gray-600 border-gray-200';
  };

  return (
    <div className="space-y-6">
      {/* ===== PREMIUM HEADER ===== */}
      <div className="relative overflow-hidden bg-gradient-to-r from-blue-600 via-indigo-600 to-purple-600 rounded-2xl p-6 text-white shadow-2xl shadow-blue-500/20 border border-white/10">
        <div className="absolute inset-0 opacity-10">
          <div className="absolute -top-20 -right-20 w-64 h-64 bg-white/20 rounded-full blur-3xl"></div>
          <div className="absolute -bottom-20 -left-20 w-64 h-64 bg-purple-400/20 rounded-full blur-3xl"></div>
        </div>
        <div className="relative flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-3 mb-1">
              <div className="p-2 bg-white/20 backdrop-blur-sm rounded-xl border border-white/10">
                <Users className="h-5 w-5" />
              </div>
              <h1 className="text-2xl font-bold">Users</h1>
            </div>
            <p className="text-blue-100 text-sm">Manage all users and their accounts</p>
          </div>
          <div className="flex items-center gap-3">
            <div className="bg-white/20 backdrop-blur-sm px-4 py-2 rounded-xl border border-white/10">
              <span className="text-sm font-medium">
                Total: <span className="font-bold text-white">{total.toLocaleString()}</span>
              </span>
            </div>
            <button className="px-4 py-2 bg-white/20 backdrop-blur-sm rounded-xl border border-white/10 hover:bg-white/30 transition text-sm font-medium flex items-center gap-2">
              <UserPlus className="h-4 w-4" />
              Add User
            </button>
          </div>
        </div>
      </div>

      {/* ===== FILTERS ===== */}
      <div className="bg-white rounded-2xl shadow-lg border border-gray-100 p-4">
        <div className="flex flex-wrap gap-3 items-center">
          <div className="flex items-center gap-2 bg-purple-50 px-4 py-2 rounded-xl border border-purple-100">
            <Filter className="h-4 w-4 text-purple-600" />
            <select 
              value={roleFilter} 
              onChange={(e) => { setRoleFilter(e.target.value); setPage(1); }} 
              className="bg-transparent border-none text-sm focus:ring-0 text-gray-700"
            >
              <option value="">All Roles</option>
              <option value="client">Client</option>
              <option value="kopartner">KoPartner</option>
            </select>
          </div>

          <form onSubmit={handleSearch} className="flex gap-2 ml-auto">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-gray-400" />
              <input
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Search by name, phone, email..."
                className="pl-10 pr-4 py-2.5 border border-gray-200 rounded-xl text-sm w-64 focus:ring-2 focus:ring-purple-500 focus:border-transparent bg-gray-50 hover:bg-white transition"
              />
            </div>
            <button type="submit" className="px-5 py-2.5 bg-gradient-to-r from-purple-600 to-purple-700 text-white rounded-xl text-sm font-medium hover:from-purple-700 hover:to-purple-800 transition shadow-lg shadow-purple-500/25 hover:shadow-purple-500/40">
              Search
            </button>
            {search && (
              <button 
                type="button" 
                onClick={() => { setSearch(''); setSearchInput(''); setPage(1); }} 
                className="px-4 py-2.5 border border-gray-200 rounded-xl text-sm text-gray-600 hover:bg-gray-50 transition"
              >
                Clear
              </button>
            )}
          </form>
        </div>
      </div>

      {/* ===== TABLE ===== */}
      {loading ? (
        <div className="flex flex-col items-center justify-center py-20">
          <div className="relative">
            <Loader2 className="animate-spin h-12 w-12 text-purple-600" />
            <div className="absolute inset-0 h-12 w-12 bg-purple-600/20 rounded-full blur-xl animate-pulse"></div>
          </div>
          <p className="text-gray-500 mt-4 font-medium">Loading users...</p>
        </div>
      ) : (
        <div className="bg-white rounded-2xl shadow-lg border border-gray-100 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              {/* ===== TABLE HEADER ===== */}
              <thead>
                <tr className="bg-gradient-to-r from-blue-900 via-indigo-900 to-blue-900 border-b border-gray-700">
                  <th className="px-4 py-3.5 text-left text-xs font-semibold text-white uppercase tracking-wider border-r border-gray-700/50">User</th>
                  <th className="px-4 py-3.5 text-left text-xs font-semibold text-white uppercase tracking-wider border-r border-gray-700/50">Location</th>
                  <th className="px-4 py-3.5 text-left text-xs font-semibold text-white uppercase tracking-wider border-r border-gray-700/50">Type</th>
                  <th className="px-4 py-3.5 text-left text-xs font-semibold text-white uppercase tracking-wider border-r border-gray-700/50">Membership</th>
                  <th className="px-4 py-3.5 text-left text-xs font-semibold text-white uppercase tracking-wider border-r border-gray-700/50">Status</th>
                  <th className="px-4 py-3.5 text-left text-xs font-semibold text-white uppercase tracking-wider border-r border-gray-700/50">Earnings</th>
                  <th className="px-4 py-3.5 text-left text-xs font-semibold text-white uppercase tracking-wider border-r border-gray-700/50">Joined</th>
                  <th className="px-4 py-3.5 text-left text-xs font-semibold text-white uppercase tracking-wider">Actions</th>
                </tr>
              </thead>

              {/* ===== TABLE BODY ===== */}
              <tbody className="divide-y divide-gray-100">
                {users.map((u, index) => (
                  <tr 
                    key={u.id} 
                    className={`hover:bg-purple-50/50 transition-colors ${
                      index % 2 === 0 ? 'bg-white' : 'bg-gray-50/30'
                    }`}
                  >
                    {/* User Info */}
                    <td className="px-4 py-3.5 border-r border-gray-100">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-full bg-gradient-to-br from-purple-100 to-purple-200 flex items-center justify-center text-purple-700 font-bold text-sm border-2 border-purple-200">
                          {(u.profile?.name || '?')[0]?.toUpperCase()}
                        </div>
                        <div>
                          <div className="font-semibold text-gray-900">{u.profile?.name || '—'}</div>
                          <div className="text-xs text-gray-400 flex items-center gap-1">
                            <span>{u.phone}</span>
                            {u.email && (
                              <>
                                <span className="text-gray-300">·</span>
                                <span className="truncate max-w-[150px]">{u.email}</span>
                              </>
                            )}
                          </div>
                        </div>
                      </div>
                    </td>

                    {/* Location */}
                    <td className="px-4 py-3.5 text-gray-600 text-sm border-r border-gray-100">
                      {[u.profile?.city, u.profile?.pincode].filter(Boolean).join(', ') || '—'}
                    </td>

                    {/* Role Type */}
                    <td className="px-4 py-3.5 border-r border-gray-100">
                      <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium border ${
                        u.role === 'kopartner' 
                          ? 'bg-purple-100 text-purple-700 border-purple-200' 
                          : 'bg-blue-100 text-blue-700 border-blue-200'
                      }`}>
                        {u.role === 'kopartner' ? (
                          <>
                            <Shield className="h-3 w-3" />
                            Provider
                          </>
                        ) : (
                          <>
                            <Users className="h-3 w-3" />
                            Hirer
                          </>
                        )}
                      </span>
                    </td>

                    {/* Membership */}
                    <td className="px-4 py-3.5 border-r border-gray-100">
                      <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium border ${
                        u.role === 'kopartner' && u.kopartner_profile?.membership_paid
                          ? 'bg-emerald-100 text-emerald-700 border-emerald-200'
                          : u.role === 'kopartner'
                          ? 'bg-rose-100 text-rose-700 border-rose-200'
                          : 'bg-gray-100 text-gray-500 border-gray-200'
                      }`}>
                        {u.role === 'kopartner' && u.kopartner_profile?.membership_paid ? (
                          <>
                            <Award className="h-3 w-3" />
                            {getMembershipStatus(u)}
                          </>
                        ) : (
                          getMembershipStatus(u)
                        )}
                      </span>
                    </td>

                    {/* Active Status */}
                    <td className="px-4 py-3.5 border-r border-gray-100">
                      <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium border ${statusColor(getProfileStatus(u))}`}>
                        {getProfileStatus(u) === 'Active' ? (
                          <CheckCircle className="h-3 w-3" />
                        ) : (
                          <XCircle className="h-3 w-3" />
                        )}
                        {getProfileStatus(u)}
                      </span>
                    </td>

                    {/* Earnings */}
                    <td className="px-4 py-3.5 font-semibold text-emerald-600 border-r border-gray-100">
                      ₹{(u.earnings || 0).toLocaleString()}
                    </td>

                    {/* Joined Date */}
                    <td className="px-4 py-3.5 text-gray-500 text-sm border-r border-gray-100">
                      {u.created_at ? new Date(u.created_at).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '—'}
                    </td>

                    {/* Actions */}
                    <td className="px-4 py-3.5">
                      <div className="flex items-center gap-1.5">
                        {/* View Details */}
                        <button
                          onClick={() => { setActiveTab('user-detail'); setSelectedUserId(u.id); }}
                          className="p-2 rounded-xl hover:bg-blue-50 text-blue-600 transition border border-transparent hover:border-blue-200 group"
                          title="View Details"
                        >
                          <Eye className="h-4 w-4 group-hover:scale-110 transition" />
                        </button>

                        {/* Toggle Status */}
                        <button
                          onClick={() => toggleStatus(u.id, u.is_active)}
                          className={`p-2 rounded-xl transition border border-transparent ${
                            u.is_active 
                              ? 'hover:bg-rose-50 text-rose-500 hover:border-rose-200' 
                              : 'hover:bg-emerald-50 text-emerald-600 hover:border-emerald-200'
                          }`}
                          title={u.is_active ? 'Deactivate' : 'Activate'}
                        >
                          {u.is_active ? (
                            <XCircle className="h-4 w-4" />
                          ) : (
                            <CheckCircle className="h-4 w-4" />
                          )}
                        </button>

                        {/* Activate KoPartner */}
                        {u.role === 'kopartner' && !u.kopartner_profile?.profile_activated && (
                          <button
                            onClick={() => activateKP(u.id)}
                            className="p-2 rounded-xl hover:bg-purple-50 text-purple-600 transition border border-transparent hover:border-purple-200"
                            title="Activate KoPartner"
                          >
                            <Shield className="h-4 w-4" />
                          </button>
                        )}

                        {/* Grant Membership */}
                        {u.role === 'kopartner' && !u.kopartner_profile?.membership_paid && (
                          <button
                            onClick={() => grantMembership(u.id)}
                            className="p-2 rounded-xl hover:bg-emerald-50 text-emerald-600 transition border border-transparent hover:border-emerald-200"
                            title="Grant Membership"
                          >
                            <Award className="h-4 w-4" />
                          </button>
                        )}

                        {/* Delete User */}
                        <button
                          onClick={() => deleteUser(u.id)}
                          className="p-2 rounded-xl hover:bg-rose-50 text-rose-500 transition border border-transparent hover:border-rose-200"
                          title="Delete User"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
                {users.length === 0 && (
                  <tr>
                    <td colSpan="8" className="px-4 py-12 text-center">
                      <div className="flex flex-col items-center gap-2">
                        <Users className="h-12 w-12 text-gray-300" />
                        <p className="text-gray-400 font-medium">No users found</p>
                        <p className="text-gray-300 text-sm">Try adjusting your search or filter</p>
                      </div>
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          {/* ===== PAGINATION ===== */}
          <div className="flex items-center justify-between px-4 py-3 border-t border-gray-200 bg-gradient-to-r from-gray-50 to-gray-100">
            <span className="text-sm text-gray-500">
              Page {page} of {Math.ceil(total / 25)}
            </span>
            <div className="flex gap-2">
              <button 
                onClick={() => setPage(p => Math.max(1, p - 1))} 
                disabled={page <= 1} 
                className="flex items-center gap-1 px-4 py-2 border border-gray-300 rounded-xl text-sm disabled:opacity-40 hover:bg-white transition bg-white shadow-sm hover:shadow"
              >
                <ChevronLeft className="h-4 w-4" /> Prev
              </button>
              <button 
                onClick={() => setPage(p => p + 1)} 
                disabled={users.length < 25} 
                className="flex items-center gap-1 px-4 py-2 border border-gray-300 rounded-xl text-sm disabled:opacity-40 hover:bg-white transition bg-white shadow-sm hover:shadow"
              >
                Next <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default UsersPage;