/**
 * Change Password page — for authenticated users who want to update their password.
 * Replaces the old "set-password" flow (password is now set at registration).
 */
import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth, authAxios } from '../context/AuthContext';
import { Lock, Eye, EyeOff, CheckCircle, XCircle } from 'lucide-react';
import Header from './Header';
import Footer from './Footer';

const API = '/api/v1';

const isStrongPassword = (v) =>
  /^(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&])[A-Za-z\d@$!%*?&]{8,}$/.test(v);

const SetPassword = ({ onSuccess }) => {
  const { user } = useAuth();
  const navigate = useNavigate();

  const [oldPassword, setOldPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const isStrong = isStrongPassword(newPassword);
  const isMatch = newPassword === confirmPassword && confirmPassword.length > 0;
  const canSubmit = oldPassword && isStrong && isMatch;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError(''); setSuccess('');

    if (!isStrong) {
      setError('Password needs 8+ chars, 1 uppercase, 1 number, 1 special character (@$!%*?&)');
      return;
    }
    if (!isMatch) {
      setError('Passwords do not match');
      return;
    }

    setLoading(true);
    try {
      await authAxios.post(`${API}/auth/change-password`, {
        old_password: oldPassword,
        new_password: newPassword,
      });
      setSuccess('Password changed successfully.');
      setTimeout(() => {
        if (onSuccess) onSuccess();
        else navigate('/dashboard');
      }, 1200);
    } catch (err) {
      const status = err.response?.status;
      if (status === 401) setError('Session expired. Please log in again.');
      else if (status === 429) setError('Too many attempts. Please wait and try again.');
      else setError(err.response?.data?.message || 'Failed to change password. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col">
      <Header />
      <div className="flex-1 bg-gradient-to-br from-purple-50 to-pink-50 flex items-center justify-center p-4 pt-28 pb-8">
        <div className="bg-white rounded-2xl shadow-xl max-w-md w-full p-8">
          <div className="text-center mb-8">
            <div className="w-20 h-20 bg-purple-100 rounded-full flex items-center justify-center mx-auto mb-4">
              <Lock className="w-10 h-10 text-purple-600" />
            </div>
            <h1 className="text-2xl font-bold text-gray-900 mb-2">Change Password</h1>
            <p className="text-gray-600">Update your account password</p>
          </div>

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
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Current Password *
              </label>
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={oldPassword}
                  onChange={(e) => setOldPassword(e.target.value)}
                  placeholder="Enter current password"
                  className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-purple-500 pr-12"
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-500 hover:text-gray-700"
                >
                  {showPassword ? <EyeOff size={20} /> : <Eye size={20} />}
                </button>
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                New Password *
              </label>
              <input
                type={showPassword ? 'text' : 'password'}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Min 8 chars, 1 uppercase, 1 number, 1 special"
                className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-purple-500"
                required
              />
              {newPassword.length > 0 && (
                <div className={`flex items-center gap-1.5 mt-1.5 text-sm ${isStrong ? 'text-green-600' : 'text-red-500'}`}>
                  {isStrong ? <CheckCircle size={14} /> : <XCircle size={14} />}
                  <span>{isStrong ? 'Strong password' : 'Needs uppercase, number & special char (@$!%*?&)'}</span>
                </div>
              )}
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Confirm New Password *
              </label>
              <input
                type={showPassword ? 'text' : 'password'}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Re-enter new password"
                className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-purple-500"
                required
              />
              {confirmPassword.length > 0 && (
                <div className={`flex items-center gap-1.5 mt-1.5 text-sm ${isMatch ? 'text-green-600' : 'text-red-500'}`}>
                  {isMatch ? <CheckCircle size={14} /> : <XCircle size={14} />}
                  <span>{isMatch ? 'Passwords match' : 'Passwords do not match'}</span>
                </div>
              )}
            </div>

            <button
              type="submit"
              disabled={loading || !canSubmit}
              className="w-full bg-gradient-to-r from-purple-600 to-pink-600 text-white px-6 py-4 rounded-lg font-semibold hover:shadow-xl transition disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {loading ? 'Changing Password...' : 'Change Password'}
            </button>
          </form>
        </div>
      </div>
      <Footer />
    </div>
  );
};

export default SetPassword;
