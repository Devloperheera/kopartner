import React, { useCallback, useEffect, useState } from 'react';
import { AlertCircle, CheckCircle, Edit2, KeyRound, Loader2, Lock, Plus, ShieldCheck, Trash2, Users, X } from 'lucide-react';
import { adminAxios, API } from '../../../utils/adminAxios';
import { Can, useAdminAccess } from './AdminAccess';

const Checkbox = ({ checked, partial, ...props }) => (
  <input
    type="checkbox"
    checked={checked}
    ref={(el) => { if (el) el.indeterminate = Boolean(partial); }}
    className="h-4 w-4 rounded border-gray-300 accent-purple-600 disabled:opacity-40"
    {...props}
  />
);

const RoleEditor = ({ role, catalog, onClose, onSaved }) => {
  const { can } = useAdminAccess();
  const [name, setName] = useState(role?.name || '');
  const [description, setDescription] = useState(role?.description || '');
  const [picked, setPicked] = useState(() => new Set(role?.permissions || []));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const allKeys = catalog.flatMap((m) => m.actions.map((a) => `${m.key}.${a.key}`));
  const grantable = allKeys.filter((k) => can(k));

  // Other actions of a module are useless without its "view", so the two stay in step
  const toggle = (module, key) => {
    const next = new Set(picked);
    const view = `${module.key}.view`;
    if (next.has(key)) {
      next.delete(key);
      if (key === view) module.actions.forEach((a) => next.delete(`${module.key}.${a.key}`));
    } else {
      next.add(key);
      if (allKeys.includes(view)) next.add(view);
    }
    setPicked(next);
  };

  const setMany = (keys, on) => {
    const next = new Set(picked);
    keys.forEach((k) => (on ? next.add(k) : next.delete(k)));
    setPicked(next);
  };

  const save = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    const body = { name, description, permissions: [...picked] };
    try {
      if (role) await adminAxios.put(`${API}/admin/roles/${role.id}`, body);
      else await adminAxios.post(`${API}/admin/roles`, body);
      onSaved(role ? 'Role update ho gaya. Is role wale sabhi admin par turant lagu hai.' : 'Naya role ban gaya.');
    } catch (err) {
      setError(err.response?.data?.message || 'Role save nahi hua.');
      setSaving(false);
    }
  };

  const allPicked = grantable.length > 0 && grantable.every((k) => picked.has(k));

  return (
    <div className="!m-0 fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
      <form onSubmit={save} className="w-full max-w-5xl max-h-[92vh] bg-white rounded-2xl shadow-2xl flex flex-col overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b">
          <h3 className="font-bold text-gray-900">{role ? `Edit role: ${role.name}` : 'Naya role banayein'}</h3>
          <button type="button" onClick={onClose} aria-label="Close" className="text-gray-400 hover:text-gray-600"><X className="h-5 w-5" /></button>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-5">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <label className="text-sm font-medium text-gray-700">
              Role ka naam
              <input value={name} onChange={(e) => setName(e.target.value)} required minLength={2} maxLength={60} placeholder="Jaise: Support Team"
                className="mt-1 w-full px-3 py-2.5 border border-gray-200 rounded-xl text-sm focus:ring-2 focus:ring-purple-500" />
            </label>
            <label className="text-sm font-medium text-gray-700">
              Description (optional)
              <input value={description} onChange={(e) => setDescription(e.target.value)} maxLength={255} placeholder="Ye role kya kaam karega"
                className="mt-1 w-full px-3 py-2.5 border border-gray-200 rounded-xl text-sm focus:ring-2 focus:ring-purple-500" />
            </label>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-gray-600"><strong>{picked.size}</strong> of {allKeys.length} permissions selected</p>
            <label className="flex items-center gap-2 text-sm font-medium text-gray-700 cursor-pointer">
              <Checkbox checked={allPicked} partial={!allPicked && picked.size > 0} onChange={() => setMany(grantable, !allPicked)} />
              Sab select karein
            </label>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {catalog.map((module) => {
              const keys = module.actions.map((a) => `${module.key}.${a.key}`);
              const mine = keys.filter((k) => can(k));
              const count = keys.filter((k) => picked.has(k)).length;
              const full = mine.length > 0 && mine.every((k) => picked.has(k));
              return (
                <fieldset key={module.key} className={`rounded-xl border p-4 ${count ? 'border-purple-300 bg-purple-50/40' : 'border-gray-200'}`}>
                  <label className="flex items-center gap-2 font-semibold text-sm text-gray-900 pb-2 mb-2 border-b border-gray-200 cursor-pointer">
                    <Checkbox checked={full} partial={!full && count > 0} disabled={!mine.length} onChange={() => setMany(mine, !full)} />
                    {module.label}
                    <span className="ml-auto text-xs font-normal text-gray-500">{count}/{keys.length}</span>
                  </label>
                  <div className="space-y-1.5">
                    {module.actions.map((action) => {
                      const key = `${module.key}.${action.key}`;
                      const allowed = can(key);
                      return (
                        <label key={key} title={allowed ? undefined : 'Ye permission aapke paas nahi hai'}
                          className={`flex items-center gap-2 text-sm ${allowed ? 'text-gray-700 cursor-pointer' : 'text-gray-400'}`}>
                          <Checkbox checked={picked.has(key)} disabled={!allowed} onChange={() => toggle(module, key)} />
                          {action.label}
                          {action.sensitive && (
                            <span className="ml-auto shrink-0 rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-medium text-amber-800">Sensitive</span>
                          )}
                        </label>
                      );
                    })}
                  </div>
                </fieldset>
              );
            })}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 px-6 py-4 border-t bg-gray-50">
          {error && <p role="alert" className="flex items-center gap-2 text-sm text-rose-700"><AlertCircle className="h-4 w-4 shrink-0" /> {error}</p>}
          <div className="ml-auto flex gap-3">
            <button type="button" onClick={onClose} className="px-4 py-2 border border-gray-300 rounded-xl text-sm hover:bg-white">Cancel</button>
            <button type="submit" disabled={saving || !picked.size} className="px-5 py-2 rounded-xl bg-purple-600 text-white text-sm font-semibold hover:bg-purple-700 disabled:opacity-50 flex items-center gap-2">
              {saving && <Loader2 className="h-4 w-4 animate-spin" />} Role save karein
            </button>
          </div>
        </div>
      </form>
    </div>
  );
};

const RolesPage = () => {
  const { me, reload } = useAdminAccess();
  const [roles, setRoles] = useState(null);
  const [catalog, setCatalog] = useState([]);
  const [editing, setEditing] = useState(null); // null, 'new' or a role
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  const load = useCallback(async () => {
    try {
      const [rolesRes, catalogRes] = await Promise.all([
        adminAxios.get(`${API}/admin/roles`),
        adminAxios.get(`${API}/admin/permissions`),
      ]);
      setRoles(rolesRes.data.data);
      setCatalog(catalogRes.data.data);
      setError('');
    } catch (err) {
      setRoles((current) => current || []);
      setError(err.response?.data?.message || 'Roles load nahi hue.');
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const remove = async (role) => {
    if (!window.confirm(`Role "${role.name}" delete karna hai?`)) return;
    setError('');
    setMessage('');
    try {
      await adminAxios.delete(`${API}/admin/roles/${role.id}`);
      setMessage('Role delete ho gaya.');
      load();
    } catch (err) {
      setError(err.response?.data?.message || 'Role delete nahi hua.');
    }
  };

  const summary = (role) => catalog
    .map((m) => ({ label: m.label, count: m.actions.filter((a) => role.permissions.includes(`${m.key}.${a.key}`)).length, total: m.actions.length }))
    .filter((m) => m.count);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl bg-gradient-to-r from-violet-700 to-purple-600 p-6 text-white shadow-xl">
        <div>
          <h1 className="text-2xl font-bold flex items-center gap-2"><KeyRound className="h-6 w-6" /> Roles & Permissions</h1>
          <p className="text-purple-100 text-sm mt-1">Role banayein aur chunein ki us role wala admin kya dekh aur kar sakta hai</p>
        </div>
        <Can perm="roles.create">
          <button type="button" onClick={() => setEditing('new')} className="px-4 py-2 bg-white text-purple-700 rounded-xl text-sm font-semibold flex items-center gap-2 hover:shadow-lg">
            <Plus className="h-4 w-4" /> Naya role
          </button>
        </Can>
      </div>

      {error && <p role="alert" className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700"><AlertCircle className="h-4 w-4 shrink-0" /> {error}</p>}
      {message && <p className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700"><CheckCircle className="h-4 w-4 shrink-0" /> {message}</p>}

      {!roles ? (
        <div className="flex justify-center py-20"><Loader2 className="h-10 w-10 animate-spin text-purple-600" /></div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          <div className="rounded-2xl border border-amber-200 bg-amber-50 p-5">
            <h3 className="font-bold text-gray-900 flex items-center gap-2"><ShieldCheck className="h-5 w-5 text-amber-600" /> Super Admin</h3>
            <p className="text-sm text-gray-600 mt-2">Poora access. Ye role badla ya delete nahi ho sakta.</p>
          </div>
          {roles.map((role) => (
            <div key={role.id} className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm flex flex-col">
              <div className="flex items-start justify-between gap-2">
                <h3 className="font-bold text-gray-900 break-words min-w-0">{role.name}</h3>
                <span className="shrink-0 flex items-center gap-1 text-xs text-gray-500"><Users className="h-3.5 w-3.5" /> {role.user_count}</span>
              </div>
              {role.description && <p className="text-sm text-gray-500 mt-1 break-words">{role.description}</p>}
              <div className="flex flex-wrap gap-1.5 mt-3 mb-4">
                {summary(role).map((m) => (
                  <span key={m.label} className="rounded-full bg-purple-50 px-2 py-0.5 text-xs text-purple-700">{m.label} {m.count}/{m.total}</span>
                ))}
              </div>
              <div className="mt-auto flex gap-2 pt-3 border-t border-gray-100">
                {role.can_manage ? (
                  <>
                    <Can perm="roles.edit">
                      <button type="button" onClick={() => setEditing(role)} className="px-3 py-1.5 rounded-lg bg-purple-50 text-purple-700 text-xs font-medium flex items-center gap-1 hover:bg-purple-100">
                        <Edit2 className="h-3.5 w-3.5" /> Edit
                      </button>
                    </Can>
                    <Can perm="roles.delete">
                      <button type="button" onClick={() => remove(role)} disabled={role.user_count > 0}
                        title={role.user_count ? 'Pehle is role ke admin users ko dusra role dein' : 'Delete role'}
                        className="px-3 py-1.5 rounded-lg bg-rose-50 text-rose-600 text-xs font-medium flex items-center gap-1 hover:bg-rose-100 disabled:opacity-40">
                        <Trash2 className="h-3.5 w-3.5" /> Delete
                      </button>
                    </Can>
                  </>
                ) : (
                  <span className="flex items-center gap-1 text-xs text-gray-400">
                    <Lock className="h-3.5 w-3.5" /> {role.name === me.role_name ? 'Aapka apna role' : 'Is role ke paas aapse zyada access hai'}
                  </span>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {editing && (
        <RoleEditor
          role={editing === 'new' ? null : editing}
          catalog={catalog}
          onClose={() => setEditing(null)}
          onSaved={(text) => { setEditing(null); setError(''); setMessage(text); load(); reload(); }}
        />
      )}
    </div>
  );
};

export default RolesPage;
