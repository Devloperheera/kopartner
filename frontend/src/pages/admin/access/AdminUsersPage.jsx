import React, { useCallback, useEffect, useState } from 'react';
import { AlertCircle, CheckCircle, Edit2, Loader2, Mail, Plus, ShieldCheck, Trash2, UserCog, X } from 'lucide-react';
import { adminAxios, API } from '../../../utils/adminAxios';
import { Can, useAdminAccess } from './AdminAccess';

const formatDateTime = (value) => (value
  ? new Date(value).toLocaleString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })
  : 'Abhi tak nahi');

const inputClass = 'mt-1 w-full px-3 py-2.5 border border-gray-200 rounded-xl text-sm focus:ring-2 focus:ring-purple-500 disabled:bg-gray-50 disabled:text-gray-500';

const AdminForm = ({ admin, roles, onClose, onSaved }) => {
  const [form, setForm] = useState({ name: admin?.name || '', email: admin?.email || '', role_id: admin?.role_id || '' });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const set = (key) => (e) => setForm({ ...form, [key]: e.target.value });

  const save = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    try {
      const res = admin
        ? await adminAxios.patch(`${API}/admin/admin-users/${admin.id}`, { name: form.name, role_id: form.role_id })
        : await adminAxios.post(`${API}/admin/admin-users`, form);
      onSaved(res.data.data);
    } catch (err) {
      setError(err.response?.data?.message || 'Save nahi hua.');
      setSaving(false);
    }
  };

  return (
    <div className="!m-0 fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
      <form onSubmit={save} className="w-full max-w-md bg-white rounded-2xl shadow-2xl p-6 space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="font-bold text-gray-900">{admin ? 'Admin user edit karein' : 'Naya admin user'}</h3>
          <button type="button" onClick={onClose} aria-label="Close" className="text-gray-400 hover:text-gray-600"><X className="h-5 w-5" /></button>
        </div>
        {error && <p role="alert" className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700"><AlertCircle className="h-4 w-4 shrink-0" /> {error}</p>}
        <label className="block text-sm font-medium text-gray-700">
          Naam
          <input value={form.name} onChange={set('name')} required minLength={2} maxLength={100} className={inputClass} />
        </label>
        <label className="block text-sm font-medium text-gray-700">
          Email (yahi login ID hogi)
          <input type="email" value={form.email} onChange={set('email')} required maxLength={100} disabled={Boolean(admin)} className={inputClass} />
        </label>
        <label className="block text-sm font-medium text-gray-700">
          Role
          <select value={form.role_id} onChange={set('role_id')} required className={inputClass}>
            <option value="">Role chunein</option>
            {roles.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
          </select>
        </label>
        {!roles.length && <p className="text-xs text-amber-700">Pehle "Roles & Permissions" me ek role banayein.</p>}
        <p className="flex items-start gap-2 text-xs text-gray-500">
          <Mail className="h-4 w-4 shrink-0" />
          {admin
            ? 'Role badalne par is admin ko email jayega. Password nahi badlega.'
            : 'User ID, password aur login link is email par chala jayega. Pehli baar login par naya password banana hoga.'}
        </p>
        <div className="flex justify-end gap-3">
          <button type="button" onClick={onClose} className="px-4 py-2 border border-gray-300 rounded-xl text-sm hover:bg-gray-50">Cancel</button>
          <button type="submit" disabled={saving} className="px-5 py-2 rounded-xl bg-purple-600 text-white text-sm font-semibold hover:bg-purple-700 disabled:opacity-50 flex items-center gap-2">
            {saving && <Loader2 className="h-4 w-4 animate-spin" />} {admin ? 'Save' : 'Banayein aur email bhejein'}
          </button>
        </div>
      </form>
    </div>
  );
};

const AdminUsersPage = () => {
  const { me } = useAdminAccess();
  const [admins, setAdmins] = useState(null);
  const [roles, setRoles] = useState([]);
  const [editing, setEditing] = useState(null); // null, 'new' or an admin
  const [busyId, setBusyId] = useState(null);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  const load = useCallback(async () => {
    try {
      const [adminsRes, rolesRes] = await Promise.all([
        adminAxios.get(`${API}/admin/admin-users`),
        adminAxios.get(`${API}/admin/roles`),
      ]);
      setAdmins(adminsRes.data.data);
      setRoles(rolesRes.data.data);
    } catch (err) {
      setAdmins((current) => current || []);
      setError(err.response?.data?.message || 'Admin users load nahi hue.');
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const say = (ok, text) => {
    setMessage(ok ? text : '');
    setError(ok ? '' : text);
  };

  const run = async (admin, request, onOk) => {
    setBusyId(admin.id);
    try {
      const res = await request();
      onOk(res.data.data);
      await load();
    } catch (err) {
      say(false, err.response?.data?.message || 'Kaam nahi hua. Dubara try karein.');
    } finally {
      setBusyId(null);
    }
  };

  const resend = (admin) => {
    if (!window.confirm(`${admin.name} ka password reset karke naya password ${admin.email} par bhejna hai? Purana password band ho jayega.`)) return;
    run(admin, () => adminAxios.post(`${API}/admin/admin-users/${admin.id}/resend-credentials`), (data) => (data.email_sent
      ? say(true, `Naya password ${admin.email} par bhej diya.`)
      : say(false, 'Password reset ho gaya lekin email nahi gaya. Dubara "Naya password bhejein" dabayein.')));
  };

  const toggleActive = (admin) => {
    if (admin.is_active && !window.confirm(`${admin.name} ka login band karna hai? Wo turant logout ho jayega.`)) return;
    run(admin, () => adminAxios.patch(`${API}/admin/admin-users/${admin.id}`, { is_active: !admin.is_active }),
      () => say(true, admin.is_active ? `${admin.name} ka login band ho gaya.` : `${admin.name} ka login chalu ho gaya.`));
  };

  const remove = (admin) => {
    if (!window.confirm(`${admin.name} (${admin.email}) ka admin account delete karna hai?`)) return;
    run(admin, () => adminAxios.delete(`${API}/admin/admin-users/${admin.id}`), () => say(true, 'Admin user delete ho gaya.'));
  };

  const onSaved = ({ admin, email_sent: emailSent }) => {
    const created = editing === 'new';
    setEditing(null);
    if (emailSent === false) {
      say(false, created
        ? `Account ban gaya lekin ${admin.email} par email nahi gaya. List me "Naya password bhejein" dabayein.`
        : `Role badal gaya lekin ${admin.email} par email nahi gaya.`);
    } else if (created) {
      say(true, `Account ban gaya. Login details ${admin.email} par bhej di hain.`);
    } else {
      say(true, emailSent ? `Update ho gaya aur ${admin.email} par email bhej diya.` : 'Update ho gaya.');
    }
    load();
  };

  // Roles stronger than your own cannot be given
  const assignable = roles.filter((r) => r.can_manage || r.name === me.role_name);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl bg-gradient-to-r from-indigo-700 to-purple-600 p-6 text-white shadow-xl">
        <div>
          <h1 className="text-2xl font-bold flex items-center gap-2"><UserCog className="h-6 w-6" /> Admin Users</h1>
          <p className="text-purple-100 text-sm mt-1">Team ke login banayein aur unhe role dein</p>
        </div>
        <Can perm="admin_users.create">
          <button type="button" onClick={() => setEditing('new')} className="px-4 py-2 bg-white text-purple-700 rounded-xl text-sm font-semibold flex items-center gap-2 hover:shadow-lg">
            <Plus className="h-4 w-4" /> Naya admin user
          </button>
        </Can>
      </div>

      {error && <p role="alert" className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700"><AlertCircle className="h-4 w-4 shrink-0" /> {error}</p>}
      {message && <p className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700"><CheckCircle className="h-4 w-4 shrink-0" /> {message}</p>}

      {!admins ? (
        <div className="flex justify-center py-20"><Loader2 className="h-10 w-10 animate-spin text-purple-600" /></div>
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-gray-200 bg-white shadow-sm">
          <table className="w-full text-sm">
            <thead className="bg-gray-50 border-b text-left text-xs font-semibold uppercase text-gray-600">
              <tr>
                <th className="px-4 py-3">Naam</th>
                <th className="px-4 py-3">Role</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Last login</th>
                <th className="px-4 py-3">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {admins.map((a) => (
                <tr key={a.id}>
                  <td className="px-4 py-3">
                    <p className="font-medium text-gray-900">{a.name}{a.id === me.id && <span className="ml-1 text-xs text-gray-400">(aap)</span>}</p>
                    <p className="text-xs text-gray-500">{a.email}</p>
                  </td>
                  <td className="px-4 py-3">
                    <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium ${a.is_super_admin ? 'bg-amber-100 text-amber-800' : a.role_name ? 'bg-purple-100 text-purple-700' : 'bg-gray-100 text-gray-600'}`}>
                      {a.is_super_admin && <ShieldCheck className="h-3.5 w-3.5" />}{a.role_name || 'Koi role nahi'}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <span className={`rounded-full px-2.5 py-1 text-xs font-medium ${a.is_active ? 'bg-emerald-100 text-emerald-700' : 'bg-rose-100 text-rose-700'}`}>{a.is_active ? 'Active' : 'Band'}</span>
                    {a.must_change_password && <p className="mt-1 text-xs text-amber-700">Naya password banana baaki</p>}
                  </td>
                  <td className="px-4 py-3 text-xs text-gray-600">{formatDateTime(a.last_login)}</td>
                  <td className="px-4 py-3">
                    {a.can_manage ? (
                      <div className="flex flex-wrap items-center gap-2">
                        <Can perm="admin_users.edit">
                          <button type="button" onClick={() => setEditing(a)} disabled={busyId === a.id} className="flex items-center gap-1 rounded-lg bg-purple-50 px-2.5 py-1.5 text-xs font-medium text-purple-700 hover:bg-purple-100 disabled:opacity-50">
                            <Edit2 className="h-3.5 w-3.5" /> Edit
                          </button>
                          <button type="button" onClick={() => resend(a)} disabled={busyId === a.id || !a.is_active} className="flex items-center gap-1 rounded-lg bg-blue-50 px-2.5 py-1.5 text-xs font-medium text-blue-700 hover:bg-blue-100 disabled:opacity-50">
                            <Mail className="h-3.5 w-3.5" /> Naya password bhejein
                          </button>
                          <button type="button" onClick={() => toggleActive(a)} disabled={busyId === a.id} className="rounded-lg bg-amber-50 px-2.5 py-1.5 text-xs font-medium text-amber-800 hover:bg-amber-100 disabled:opacity-50">
                            {a.is_active ? 'Login band karein' : 'Login chalu karein'}
                          </button>
                        </Can>
                        <Can perm="admin_users.delete">
                          <button type="button" onClick={() => remove(a)} disabled={busyId === a.id} title="Delete admin user" aria-label={`Delete ${a.name}`} className="rounded-lg bg-rose-50 p-1.5 text-rose-600 hover:bg-rose-100 disabled:opacity-50">
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </Can>
                      </div>
                    ) : <span className="text-xs text-gray-400">—</span>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {editing && (
        <AdminForm
          admin={editing === 'new' ? null : editing}
          roles={assignable}
          onClose={() => setEditing(null)}
          onSaved={onSaved}
        />
      )}
    </div>
  );
};

export default AdminUsersPage;
