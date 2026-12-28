import React, { useState } from 'react';
import { AlertCircle, Eye, EyeOff, KeyRound, Loader2, X } from 'lucide-react';
import { adminAxios, API } from '../../../utils/adminAxios';

const FIELDS = [
  { key: 'current_password', label: 'Current password', autoComplete: 'current-password' },
  { key: 'new_password', label: 'New password', autoComplete: 'new-password' },
  { key: 'confirm', label: 'Confirm new password', autoComplete: 'new-password' },
];

const EMPTY = { current_password: '', new_password: '', confirm: '' };

/** `forced` is the first-login version: it fills the page and cannot be closed */
const ChangePassword = ({ forced = false, onDone, onClose, onLogout }) => {
  const [form, setForm] = useState(EMPTY);
  const [show, setShow] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const submit = async (e) => {
    e.preventDefault();
    const next = form.new_password;
    if (next.length < 8 || !/[a-z]/i.test(next) || !/\d/.test(next)) {
      setError('New password kam se kam 8 characters ka ho, jisme ek letter aur ek number ho.');
      return;
    }
    if (next !== form.confirm) {
      setError('Dono naye password same nahi hain.');
      return;
    }
    setSaving(true);
    setError('');
    try {
      const res = await adminAxios.post(`${API}/admin/me/password`, {
        current_password: form.current_password,
        new_password: next,
      });
      localStorage.setItem('admin_token', res.data.data.access_token);
      setForm(EMPTY);
      onDone();
    } catch (err) {
      setError(err.response?.data?.message || 'Password change nahi hua. Dubara try karein.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className={`${forced ? 'min-h-screen bg-gray-50' : 'fixed inset-0 z-50 bg-black/50 backdrop-blur-sm'} flex items-center justify-center p-4`}>
      <form onSubmit={submit} className="w-full max-w-md bg-white rounded-2xl shadow-2xl p-6 space-y-4">
        <div className="flex items-start gap-3">
          <div className="p-2.5 rounded-xl bg-purple-100 text-purple-700"><KeyRound className="h-5 w-5" /></div>
          <div className="flex-1">
            <h2 className="font-bold text-gray-900">{forced ? 'Apna naya password banayein' : 'Change password'}</h2>
            <p className="text-sm text-gray-500">
              {forced ? 'Email me aaya password sirf pehli baar ke liye hai.' : 'Iske baad dusre devices se logout ho jayega.'}
            </p>
          </div>
          {!forced && (
            <button type="button" onClick={onClose} aria-label="Close" className="text-gray-400 hover:text-gray-600"><X className="h-5 w-5" /></button>
          )}
        </div>

        {error && (
          <p role="alert" className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">
            <AlertCircle className="h-4 w-4 shrink-0" /> {error}
          </p>
        )}

        {FIELDS.map((f) => (
          <label key={f.key} className="block text-sm font-medium text-gray-700">
            {f.label}
            <input
              type={show ? 'text' : 'password'}
              value={form[f.key]}
              autoComplete={f.autoComplete}
              onChange={(e) => setForm({ ...form, [f.key]: e.target.value })}
              required
              className="mt-1 w-full px-3 py-2.5 border border-gray-200 rounded-xl text-sm focus:ring-2 focus:ring-purple-500 focus:border-transparent"
            />
          </label>
        ))}

        <button type="button" onClick={() => setShow(!show)} className="flex items-center gap-1.5 text-xs text-gray-500 hover:text-gray-700">
          {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />} {show ? 'Password chhupayein' : 'Password dikhayein'}
        </button>

        <button type="submit" disabled={saving} className="w-full py-2.5 rounded-xl bg-purple-600 text-white text-sm font-semibold hover:bg-purple-700 disabled:opacity-50 flex items-center justify-center gap-2">
          {saving && <Loader2 className="h-4 w-4 animate-spin" />} Password save karein
        </button>
        {forced && (
          <button type="button" onClick={onLogout} className="w-full text-sm text-gray-500 hover:text-gray-700">Logout</button>
        )}
      </form>
    </div>
  );
};

export default ChangePassword;
