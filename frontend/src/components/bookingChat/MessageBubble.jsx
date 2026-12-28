import React, { useState } from 'react';
import {
  Check, CheckCheck, Reply, Pencil, Trash2, Download, FileText, Film, Music,
  MoreVertical, Smile, MapPin,
} from 'lucide-react';
import {
  CHAT_THEME, formatTime, getReplyPreviewText, canModifyMessage,
  buildMapsUrl, buildStaticMapUrl, formatCoordinates,
} from './chatUtils';
import ReactionPicker from './ReactionPicker';

function FileIcon({ mime }) {
  if (mime?.startsWith('video/')) return <Film size={28} className="text-purple-500 shrink-0" />;
  if (mime?.startsWith('audio/')) return <Music size={28} className="text-purple-500 shrink-0" />;
  return <FileText size={28} className="text-purple-500 shrink-0" />;
}

export default function MessageBubble({
  message: m,
  onReply,
  onEdit,
  onDelete,
  onReact,
  onImageClick,
  canSend,
}) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [reactOpen, setReactOpen] = useState(false);
  const mine = m.is_mine;
  const modifiable = mine && canSend && canModifyMessage(m) && m.message_type === 'text' && !m.is_deleted;
  const deletable = mine && canSend && canModifyMessage(m) && !m.is_deleted;

  const closeMenus = () => {
    setMenuOpen(false);
    setReactOpen(false);
  };

  const toggleMenu = (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (!canSend || m.is_deleted) return;
    setReactOpen(false);
    setMenuOpen((v) => !v);
  };

  const handleReact = (emoji) => {
    closeMenus();
    onReact?.(m, emoji);
  };

  const openReactPicker = () => {
    setMenuOpen(false);
    setReactOpen(true);
  };

  return (
    <div className={`flex w-full min-w-0 items-start gap-1 ${mine ? 'justify-end' : 'justify-start'}`}>
      {!mine && canSend && !m.is_deleted && (
        <MenuButton open={menuOpen} onClick={toggleMenu} />
      )}

      <div className="relative max-w-[88%] sm:max-w-[72%] min-w-0 shrink">
        {reactOpen && (
          <ReactionPicker onPick={handleReact} onClose={() => setReactOpen(false)} />
        )}

        {menuOpen && (
          <>
            <div className="fixed inset-0 z-[100]" onClick={closeMenus} aria-hidden />
            <div
              className={`absolute z-[110] bottom-full mb-1 max-w-[calc(100vw-2rem)] ${
                mine ? 'right-0' : 'left-0'
              } bg-white rounded-xl shadow-lg border border-gray-200 py-1 min-w-[148px]`}
            >
              <button
                type="button"
                onClick={openReactPicker}
                className="w-full px-3 py-2 text-left text-sm hover:bg-purple-50 flex items-center gap-2 text-gray-800"
              >
                <Smile size={16} className="text-purple-600 shrink-0" /> React
              </button>
              <button
                type="button"
                onClick={() => { closeMenus(); onReply(m); }}
                className="w-full px-3 py-2 text-left text-sm hover:bg-purple-50 flex items-center gap-2 text-gray-800"
              >
                <Reply size={16} className="text-purple-600 shrink-0" /> Reply
              </button>
              {modifiable && (
                <button
                  type="button"
                  onClick={() => { closeMenus(); onEdit(m); }}
                  className="w-full px-3 py-2 text-left text-sm hover:bg-purple-50 flex items-center gap-2 text-gray-800"
                >
                  <Pencil size={16} className="text-purple-600 shrink-0" /> Edit
                </button>
              )}
              {deletable && (
                <button
                  type="button"
                  onClick={() => { closeMenus(); onDelete(m); }}
                  className="w-full px-3 py-2 text-left text-sm hover:bg-red-50 text-red-600 flex items-center gap-2"
                >
                  <Trash2 size={16} className="shrink-0" /> Delete
                </button>
              )}
            </div>
          </>
        )}

        <div
          className={`rounded-2xl px-3 py-2 shadow-sm min-w-0 break-words ${
            mine ? `${CHAT_THEME.outgoing} rounded-tr-sm` : `${CHAT_THEME.incoming} rounded-tl-sm`
          }`}
        >
          {m.reply_to && (
            <div className={`mb-2 px-2 py-1.5 rounded-lg text-xs border-l-4 border-purple-500 min-w-0 ${mine ? 'bg-white/50' : 'bg-purple-50/80'}`}>
              <p className="font-semibold text-purple-700 text-[11px]">
                {m.reply_to.is_mine ? 'You' : 'Reply'}
              </p>
              <p className="text-gray-600 truncate">{getReplyPreviewText(m.reply_to)}</p>
            </div>
          )}

          {m.is_deleted ? (
            <p className="text-sm text-gray-500 italic flex items-center gap-1 break-words">
              <Trash2 size={14} className="shrink-0" /> This message was deleted
            </p>
          ) : (
            <>
              {m.message_type === 'image' && m.image_url && (
                <button
                  type="button"
                  onClick={() => onImageClick(m.image_url)}
                  className="block w-full max-w-full text-left"
                >
                  <img
                    src={m.image_url}
                    alt="Shared"
                    className="rounded-lg max-h-64 max-w-full h-auto object-cover mb-1"
                    loading="lazy"
                  />
                </button>
              )}

              {m.message_type === 'file' && (
                <a
                  href={m.image_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  download={m.file_name}
                  className="flex items-center gap-2 p-2 rounded-lg bg-white/60 hover:bg-white/80 mb-1 min-w-0 max-w-full"
                >
                  <FileIcon mime={m.mime_type} />
                  <div className="min-w-0 flex-1 overflow-hidden">
                    <p className="text-sm font-medium truncate">{m.file_name || 'File'}</p>
                    {m.file_size && (
                      <p className="text-[10px] text-gray-500">{(m.file_size / 1024).toFixed(1)} KB</p>
                    )}
                  </div>
                  <Download size={18} className="text-purple-600 shrink-0" />
                </a>
              )}

              {m.message_type === 'location' && m.latitude != null && m.longitude != null && (
                <a
                  href={buildMapsUrl(m.latitude, m.longitude)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="block mb-1 max-w-full"
                >
                  <img
                    src={buildStaticMapUrl(m.latitude, m.longitude)}
                    alt="Shared location map"
                    className="rounded-lg w-full max-h-40 object-cover border border-purple-100 bg-purple-50"
                    loading="lazy"
                  />
                  <div className="mt-1.5 flex items-start gap-1.5 text-purple-700">
                    <MapPin size={14} className="shrink-0 mt-0.5" />
                    <div className="min-w-0">
                      <p className="text-xs font-semibold">Current location</p>
                      <p className="text-[10px] text-gray-500">{formatCoordinates(m.latitude, m.longitude)}</p>
                      <p className="text-[10px] text-purple-600 underline mt-0.5">Open in Google Maps</p>
                    </div>
                  </div>
                </a>
              )}

              {m.body && (
                <p className="text-[15px] text-gray-900 whitespace-pre-wrap break-words [overflow-wrap:anywhere]">
                  {m.body}
                </p>
              )}
            </>
          )}

          <div className={`flex items-center gap-1 mt-1 flex-wrap ${mine ? 'justify-end' : 'justify-start'}`}>
            {m.is_edited && !m.is_deleted && (
              <span className="text-[10px] text-gray-400 italic">edited</span>
            )}
            <span className="text-[10px] text-gray-500">{formatTime(m.created_at)}</span>
            {mine && !m.is_deleted && (
              m.is_read
                ? <CheckCheck size={14} className={CHAT_THEME.readTick} />
                : <Check size={14} className="text-gray-400" />
            )}
          </div>
        </div>

        {m.reactions?.length > 0 && (
          <div className={`flex flex-wrap gap-1 mt-0.5 max-w-full ${mine ? 'justify-end' : 'justify-start'}`}>
            {m.reactions.map((r) => (
              <button
                key={r.emoji}
                type="button"
                onClick={() => canSend && onReact?.(m, r.emoji)}
                className={`inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full text-sm border shadow-sm shrink-0 ${
                  r.mine
                    ? 'bg-purple-100 border-purple-300 text-purple-800'
                    : 'bg-white border-gray-200 text-gray-700'
                }`}
              >
                <span>{r.emoji}</span>
                {r.count > 1 && <span className="text-[11px] font-medium">{r.count}</span>}
              </button>
            ))}
          </div>
        )}
      </div>

      {mine && canSend && !m.is_deleted && (
        <MenuButton open={menuOpen} onClick={toggleMenu} />
      )}
    </div>
  );
}

function MenuButton({ open, onClick }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`mt-1 shrink-0 w-8 h-8 rounded-full bg-white border border-gray-200 shadow-sm flex items-center justify-center text-gray-600 hover:bg-purple-50 hover:text-purple-700 hover:border-purple-200 transition ${
        open ? 'ring-2 ring-purple-300 bg-purple-50 text-purple-700' : ''
      }`}
      aria-label="Message options"
      title="Options"
    >
      <MoreVertical size={18} strokeWidth={2.5} />
    </button>
  );
}
