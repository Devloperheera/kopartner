import React from 'react';
import { X } from 'lucide-react';

export default function Lightbox({ src, alt, onClose }) {
  if (!src) return null;

  return (
    <div
      className="fixed inset-0 z-[100] bg-black/90 flex items-center justify-center p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
    >
      <button
        type="button"
        onClick={onClose}
        className="absolute top-4 right-4 p-2 text-white/90 hover:bg-white/10 rounded-full"
        aria-label="Close"
      >
        <X size={28} />
      </button>
      <img
        src={src}
        alt={alt || 'Preview'}
        className="max-w-full max-h-[90vh] object-contain rounded-lg"
        onClick={(e) => e.stopPropagation()}
      />
    </div>
  );
}
