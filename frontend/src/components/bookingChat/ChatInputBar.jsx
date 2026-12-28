import React, { useRef, useState } from 'react';
import { Send, Image as ImageIcon, X, Loader2, Pencil, Smile, MapPin } from 'lucide-react';
import { CHAT_THEME, getReplyPreviewText } from './chatUtils';
import EmojiPickerPortal from './EmojiPickerPortal';

export default function ChatInputBar({
  text,
  onTextChange,
  onSend,
  onKeyDown,
  sending,
  canSend,
  replyTo,
  onCancelReply,
  editingMessage,
  onCancelEdit,
  onImageSelected,
  onShareLocation,
  locationSharing = false,
  onEmojiInsert,
}) {
  const [emojiOpen, setEmojiOpen] = useState(false);
  const barRef = useRef(null);

  if (!canSend) {
    return (
      <div className="bg-gray-50 px-4 py-4 text-center text-sm text-gray-600 border-t">
        Chat closed — booking is completed. Past messages are saved for your reference.
      </div>
    );
  }

  const insertEmoji = (emoji) => {
    setEmojiOpen(false);
    onEmojiInsert?.(emoji);
  };

  return (
    <div ref={barRef} className="relative z-40 bg-white border-t border-gray-200 shrink-0 w-full max-w-full">
      {replyTo && (
        <div className={`px-4 py-2 flex items-center gap-2 ${CHAT_THEME.replyBar}`}>
          <div className="flex-1 min-w-0">
            <p className="text-xs font-semibold text-purple-700">Reply</p>
            <p className="text-sm text-gray-600 truncate">{getReplyPreviewText(replyTo)}</p>
          </div>
          <button type="button" onClick={onCancelReply} className="p-1 hover:bg-purple-100 rounded-full shrink-0">
            <X size={18} />
          </button>
        </div>
      )}

      {editingMessage && (
        <div className="px-4 py-2 flex items-center gap-2 bg-amber-50 border-l-4 border-amber-400">
          <Pencil size={16} className="text-amber-600 shrink-0" />
          <div className="flex-1 min-w-0">
            <p className="text-xs font-semibold text-amber-800">Edit message</p>
            <p className="text-sm text-gray-600 truncate">{editingMessage.body}</p>
          </div>
          <button type="button" onClick={onCancelEdit} className="p-1 hover:bg-amber-100 rounded-full shrink-0">
            <X size={18} />
          </button>
        </div>
      )}

      <EmojiPickerPortal
        open={emojiOpen}
        anchorRef={barRef}
        onClose={() => setEmojiOpen(false)}
        onPick={insertEmoji}
      />

      <form onSubmit={onSend} className="px-2 py-2 flex items-end gap-1 w-full min-w-0 max-w-full">
        <input
          type="file"
          id="chat-image-input"
          accept="image/jpeg,image/png,image/webp,image/gif"
          className="hidden"
          onChange={(e) => {
            onImageSelected?.(e.target.files?.[0]);
            e.target.value = '';
          }}
        />

        <button
          type="button"
          onClick={() => document.getElementById('chat-image-input')?.click()}
          disabled={sending}
          className="p-2.5 text-gray-500 hover:text-purple-600 disabled:opacity-40 shrink-0"
          title="Send photo"
        >
          <ImageIcon size={22} />
        </button>

        <button
          type="button"
          onClick={onShareLocation}
          disabled={sending || locationSharing}
          className="p-2.5 text-gray-500 hover:text-purple-600 disabled:opacity-40 shrink-0"
          title="Share current location"
        >
          {locationSharing ? <Loader2 size={22} className="animate-spin" /> : <MapPin size={22} />}
        </button>

        <button
          type="button"
          onClick={() => setEmojiOpen((v) => !v)}
          disabled={sending}
          className={`p-2.5 shrink-0 disabled:opacity-40 ${
            emojiOpen ? 'text-purple-600 bg-purple-50 rounded-full' : 'text-gray-500 hover:text-purple-600'
          }`}
          title="Emoji"
        >
          <Smile size={22} />
        </button>

        <textarea
          value={text}
          onChange={onTextChange}
          onKeyDown={onKeyDown}
          placeholder={editingMessage ? 'Edit your message...' : 'Type a message...'}
          rows={1}
          className={`flex-1 min-w-0 max-w-full max-h-28 px-3 py-2.5 rounded-2xl border border-gray-200 bg-gray-50 text-sm resize-none focus:outline-none focus:ring-2 ${CHAT_THEME.inputRing}`}
        />

        <button
          type="submit"
          disabled={!text.trim() || sending}
          className={`p-2.5 text-white rounded-full disabled:opacity-40 transition shrink-0 ${CHAT_THEME.sendBtn}`}
        >
          {sending ? <Loader2 size={20} className="animate-spin" /> : <Send size={20} />}
        </button>
      </form>
    </div>
  );
}
