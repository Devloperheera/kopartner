import React from 'react';
import { X, Send, Loader2, FileText } from 'lucide-react';
import { CHAT_THEME, formatFileSize } from './chatUtils';

export default function MediaPreviewModal({
  preview,
  caption,
  onCaptionChange,
  onCancel,
  onSend,
  sending,
  isImage,
}) {
  if (!preview) return null;

  return (
    <div className="fixed inset-0 z-[90] bg-black/70 flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="bg-white w-full sm:max-w-md rounded-t-2xl sm:rounded-2xl overflow-hidden shadow-xl">
        <div className="flex items-center justify-between px-4 py-3 border-b">
          <span className="font-semibold text-gray-800">
            {isImage ? 'Photo preview' : 'File preview'}
          </span>
          <button type="button" onClick={onCancel} className="p-1 hover:bg-gray-100 rounded-full">
            <X size={20} />
          </button>
        </div>

        <div className="p-4 max-h-[50vh] overflow-auto flex items-center justify-center bg-gray-50">
          {isImage ? (
            <img src={preview.url} alt="Preview" className="max-h-64 rounded-lg object-contain" />
          ) : (
            <div className="flex flex-col items-center gap-2 py-8">
              <FileText size={48} className="text-purple-500" />
              <p className="text-sm font-medium text-gray-800 text-center break-all px-4">
                {preview.name}
              </p>
              <p className="text-xs text-gray-500">{formatFileSize(preview.size)}</p>
            </div>
          )}
        </div>

        <div className="p-4 space-y-3 border-t">
          <input
            type="text"
            value={caption}
            onChange={(e) => onCaptionChange(e.target.value)}
            placeholder="Add a caption (optional)"
            className={`w-full px-4 py-2.5 rounded-xl border border-gray-200 text-sm ${CHAT_THEME.inputRing}`}
          />
          <div className="flex gap-2">
            <button
              type="button"
              onClick={onCancel}
              className="flex-1 py-2.5 rounded-xl border border-gray-300 text-gray-700 font-medium"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={onSend}
              disabled={sending}
              className={`flex-1 py-2.5 rounded-xl text-white font-medium flex items-center justify-center gap-2 ${CHAT_THEME.sendBtn} disabled:opacity-50`}
            >
              {sending ? <Loader2 size={18} className="animate-spin" /> : <Send size={18} />}
              Send
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
