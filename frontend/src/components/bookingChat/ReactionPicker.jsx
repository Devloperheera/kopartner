import React from 'react';
import { createPortal } from 'react-dom';
import { QUICK_REACTIONS } from './chatUtils';

/** Reaction picker above message — portal so it stays on top */
export default function ReactionPicker({ onPick, onClose, emojis = QUICK_REACTIONS }) {
  if (typeof document === 'undefined') return null;

  return createPortal(
    <>
      <div className="fixed inset-0 z-[9998]" onClick={onClose} aria-hidden />
      <div
        className="fixed z-[9999] left-1/2 bottom-24 -translate-x-1/2 w-[min(calc(100vw-2rem),320px)] bg-white rounded-2xl shadow-2xl border border-purple-200 px-2 py-2 flex flex-wrap gap-0.5 justify-center"
        role="dialog"
        aria-label="Choose reaction"
      >
        {emojis.map((emoji) => (
          <button
            key={emoji}
            type="button"
            onClick={() => onPick(emoji)}
            className="w-9 h-9 text-xl hover:bg-purple-50 rounded-full flex items-center justify-center transition shrink-0"
          >
            {emoji}
          </button>
        ))}
      </div>
    </>,
    document.body
  );
}
