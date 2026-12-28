/**
 * AlertModal — shared modal for action alerts across the app.
 * Replaces browser alert() with a styled modal + action button.
 *
 * Usage:
 *   <AlertModal
 *     isOpen={showAlert}
 *     onClose={() => setShowAlert(false)}
 *     title="Complete Your Profile"
 *     message="Fill in all required fields to appear in search."
 *     actionLabel="Go to Profile"
 *     onAction={() => navigate('/account/profile')}
 *     type="warning"  // 'warning' | 'error' | 'success' | 'info'
 *   />
 */
import React from 'react';
import { AlertCircle, CheckCircle, Info, AlertTriangle, X } from 'lucide-react';

const TYPES = {
  warning: { icon: AlertTriangle, color: 'text-amber-600', bg: 'bg-amber-50', border: 'border-amber-200' },
  error: { icon: AlertCircle, color: 'text-red-600', bg: 'bg-red-50', border: 'border-red-200' },
  success: { icon: CheckCircle, color: 'text-green-600', bg: 'bg-green-50', border: 'border-green-200' },
  info: { icon: Info, color: 'text-blue-600', bg: 'bg-blue-50', border: 'border-blue-200' },
};

const AlertModal = ({ isOpen, onClose, title, message, actionLabel, onAction, type = 'warning' }) => {
  if (!isOpen) return null;

  const config = TYPES[type] || TYPES.warning;
  const Icon = config.icon;

  return (
    <div className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center z-[70] p-4" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-sm p-6 animate-in fade-in zoom-in duration-200">
        {/* Close button */}
        <button onClick={onClose} className="absolute top-4 right-4 text-gray-400 hover:text-gray-600">
          <X size={20} />
        </button>

        {/* Icon */}
        <div className={`w-14 h-14 rounded-full ${config.bg} flex items-center justify-center mx-auto mb-4`}>
          <Icon size={28} className={config.color} />
        </div>

        {/* Title */}
        <h3 className="text-lg font-bold text-gray-900 text-center mb-2">{title}</h3>

        {/* Message */}
        <p className="text-sm text-gray-600 text-center mb-6">{message}</p>

        {/* Buttons */}
        <div className="flex gap-3">
          <button
            onClick={onClose}
            className="flex-1 py-2.5 border border-gray-300 rounded-xl text-sm font-medium text-gray-700 hover:bg-gray-50 transition"
          >
            Close
          </button>
          {actionLabel && onAction && (
            <button
              onClick={() => { onAction(); onClose(); }}
              className="flex-1 py-2.5 bg-gradient-to-r from-purple-600 to-pink-600 text-white rounded-xl text-sm font-semibold hover:shadow-lg transition"
            >
              {actionLabel}
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

export default AlertModal;
