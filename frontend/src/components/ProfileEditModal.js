/**
 * ProfileEditModal — redirects to Account > Profile page.
 * Profile editing is now handled by the ProfileTab component which uses the correct API.
 * This component is kept for backward compatibility with any pages that still reference it.
 */
import React from 'react';
import { useNavigate } from 'react-router-dom';
import { Edit, ArrowRight } from 'lucide-react';

const ProfileEditModal = ({ isOpen, onClose }) => {
  const navigate = useNavigate();

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md p-8 text-center">
        <Edit className="w-12 h-12 text-purple-600 mx-auto mb-4" />
        <h2 className="text-xl font-bold mb-2">Edit Your Profile</h2>
        <p className="text-gray-600 mb-6">
          Profile editing has moved to Account Settings for a better experience.
        </p>
        <div className="flex gap-3">
          <button
            onClick={onClose}
            className="flex-1 px-4 py-3 border border-gray-300 rounded-xl font-semibold text-gray-700 hover:bg-gray-50 transition"
          >
            Cancel
          </button>
          <button
            onClick={() => { onClose(); navigate('/account/profile'); }}
            className="flex-1 px-4 py-3 bg-gradient-to-r from-purple-600 to-pink-600 text-white rounded-xl font-semibold hover:shadow-lg transition flex items-center justify-center gap-2"
          >
            Go to Profile <ArrowRight size={16} />
          </button>
        </div>
      </div>
    </div>
  );
};

export default ProfileEditModal;
