import React, { useState } from 'react';
import { authAxios } from '../../context/AuthContext';
import { Lock, Eye, EyeOff, CheckCircle, XCircle, Loader2 } from 'lucide-react';

const API = '/api/v1';

const isStrong = (v) =>
  /^(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&])[A-Za-z\d@$!%*?&]{8,}$/.test(v);

const PasswordTab = () => {
  const [form, setForm] = useState({ old_password: '', new_password: '', confirm: '' });
  const [show, setShow] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const strong = isStrong(form.new_password);
  const match = form.new_password === form.confirm && form.confirm.length > 0;
  const canSubmit = form.old_password && strong && match;

  const handleChange = (e) =>
    setForm((f) => ({ ...f, [e.target.name]: e.target.value }));

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    setSaving(true);
    try {
      await authAxios.post(`${API}/auth/change-password`, {
        old_password: form.old_password,
        new_password: form.new_password,
      });
      setSuccess('Password changed successfully.');
      setForm({ old_password: '', new_password: '', confirm: '' });
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to change password.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="bg-white rounded-2xl shadow-sm border border-purple-100 p-6 max-w-md">
      <h2 className="text-lg font-bold text-gray-900 mb-6">Change Password</h2>

      {error && (
        <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-lg mb-4 text-sm">
          {error}
        </div>
      )}
      {success && (
        <div className="bg-green-50 border border-green-200 text-green-700 px-4 py-3 rounded-lg mb-4 text-sm">
          {success}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4">
        {/* Current password */}
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Current Password</label>
          <div className="relative">
            <Lock size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
            <input
              name="old_password"
              type={show ? 'text' : 'password'}
              value={form.old_password}
              onChange={handleChange}
              placeholder="Enter current password"
              className="w-full pl-9 pr-10 py-2.5 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-purple-500"
              autoComplete="current-password"
            />
            <button
              type="button"
              onClick={() => setShow(!show)}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
            >
              {show ? <EyeOff size={16} /> : <Eye size={16} />}
            </button>
          </div>
        </div>

        {/* New password */}
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">New Password</label>
          <div className="relative">
            <Lock size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
            <input
              name="new_password"
              type={show ? 'text' : 'password'}
              value={form.new_password}
              onChange={handleChange}
              placeholder="Min 8 chars, uppercase, number, special"
              className="w-full pl-9 pr-4 py-2.5 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-purple-500"
              autoComplete="new-password"
            />
          </div>
          {form.new_password.length > 0 && (
            <div className={`flex items-center gap-1.5 mt-1 text-xs ${strong ? 'text-green-600' : 'text-red-500'}`}>
              {strong ? <CheckCircle size={12} /> : <XCircle size={12} />}
              {strong ? 'Strong password' : 'Needs uppercase, number & special char (@$!%*?&)'}
            </div>
          )}
        </div>

        {/* Confirm */}
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Confirm New Password</label>
          <input
            name="confirm"
            type={show ? 'text' : 'password'}
            value={form.confirm}
            onChange={handleChange}
            placeholder="Re-enter new password"
            className="w-full px-3 py-2.5 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-purple-500"
            autoComplete="new-password"
          />
          {form.confirm.length > 0 && (
            <div className={`flex items-center gap-1.5 mt-1 text-xs ${match ? 'text-green-600' : 'text-red-500'}`}>
              {match ? <CheckCircle size={12} /> : <XCircle size={12} />}
              {match ? 'Passwords match' : 'Passwords do not match'}
            </div>
          )}
        </div>

        <button
          type="submit"
          disabled={saving || !canSubmit}
          className="w-full flex items-center justify-center gap-2 py-2.5 bg-gradient-to-r from-purple-600 to-pink-600 text-white text-sm font-semibold rounded-lg hover:shadow-lg disabled:opacity-50 transition mt-2"
        >
          {saving ? <Loader2 size={16} className="animate-spin" /> : <Lock size={16} />}
          {saving ? 'Changing...' : 'Change Password'}
        </button>
      </form>
    </div>
  );
};

export default PasswordTab;
