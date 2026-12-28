import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { MESSAGE_EMOJIS } from './chatUtils';

/**
 * Fixed emoji panel via portal — avoids overflow/z-index clipping
 */
export default function EmojiPickerPortal({ open, anchorRef, onClose, onPick, emojis = MESSAGE_EMOJIS }) {
  const [pos, setPos] = useState({ left: 8, bottom: 80, width: 320 });

  useEffect(() => {
    if (!open || !anchorRef?.current) return;

    const update = () => {
      const rect = anchorRef.current.getBoundingClientRect();
      const width = Math.min(window.innerWidth - 16, 360);
      const left = Math.min(Math.max(8, rect.left), window.innerWidth - width - 8);
      const bottom = window.innerHeight - rect.top + 8;
      setPos({ left, bottom, width });
    };

    update();
    window.addEventListener('resize', update);
    window.addEventListener('scroll', update, true);
    return () => {
      window.removeEventListener('resize', update);
      window.removeEventListener('scroll', update, true);
    };
  }, [open, anchorRef]);

  if (!open || typeof document === 'undefined') return null;

  return createPortal(
    <>
      <div
        className="fixed inset-0 z-[9998] bg-black/10"
        onClick={onClose}
        aria-hidden
      />
      <div
        className="fixed z-[9999] bg-white rounded-2xl shadow-2xl border border-purple-200 px-2 py-2 flex flex-wrap gap-0.5 max-h-40 overflow-y-auto"
        style={{ left: pos.left, bottom: pos.bottom, width: pos.width }}
        role="dialog"
        aria-label="Choose emoji"
      >
        {emojis.map((emoji) => (
          <button
            key={emoji}
            type="button"
            onClick={() => onPick(emoji)}
            className="w-9 h-9 text-xl hover:bg-purple-50 rounded-full flex items-center justify-center shrink-0"
          >
            {emoji}
          </button>
        ))}
      </div>
    </>,
    document.body
  );
}
