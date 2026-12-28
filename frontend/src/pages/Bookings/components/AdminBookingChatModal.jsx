import React, { useState, useEffect, useCallback } from 'react';
import { X, MessageCircle, Loader2, Trash2 } from 'lucide-react';
import { adminAxios, API } from '../../../utils/adminAxios';
import { Can } from '../../admin/access/AdminAccess';

const formatChatTime = (iso) => {
  if (!iso) return '';
  return new Date(iso).toLocaleString(undefined, {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
};

export default function AdminBookingChatModal({ booking, onClose }) {
  const [chatData, setChatData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [deleting, setDeleting] = useState(false);

  const loadChat = useCallback(async () => {
    if (!booking?.id) return;
    setLoading(true);
    try {
      const res = await adminAxios.get(`${API}/admin/bookings/${booking.id}/chat`, {
        params: { limit: 100 },
        timeout: 20000,
      });
      setChatData(res.data?.data || res.data);
    } catch (err) {
      setChatData({
        error: err.response?.data?.message || 'Failed to load chat',
        messages: [],
        message_count: 0,
      });
    } finally {
      setLoading(false);
    }
  }, [booking?.id]);

  useEffect(() => {
    loadChat();
  }, [loadChat]);

  const handleDeleteEntireChat = async () => {
    if (!booking?.id) return;
    if (!window.confirm('Delete entire chat for this booking? All messages and S3 images will be removed.')) return;
    setDeleting(true);
    try {
      await adminAxios.delete(`${API}/admin/bookings/${booking.id}/chat`);
      setChatData({ messages: [], message_count: 0, booking_id: booking.id });
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to delete chat');
    } finally {
      setDeleting(false);
    }
  };

  const handleDeleteMessage = async (messageId) => {
    if (!booking?.id || !messageId) return;
    if (!window.confirm('Delete this message?')) return;
    try {
      await adminAxios.delete(`${API}/admin/bookings/${booking.id}/chat/messages/${messageId}`);
      setChatData((prev) => ({
        ...prev,
        messages: (prev?.messages || []).filter((m) => m.id !== messageId),
        message_count: Math.max(0, (prev?.message_count || 0) - 1),
      }));
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to delete message');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-2xl max-h-[90vh] flex flex-col bg-gradient-to-b from-purple-50 to-pink-50 rounded-2xl shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="bg-gradient-to-r from-purple-600 to-pink-600 text-white px-4 py-3 flex items-center justify-between shrink-0">
          <div>
            <h3 className="font-bold text-lg flex items-center gap-2">
              <MessageCircle size={20} />
              Booking Chat
            </h3>
            <p className="text-xs text-white/80 truncate max-w-md">
              {chatData?.client?.name || 'Client'} ↔ {chatData?.kopartner?.name || 'KoPartner'}
              {booking?.id ? ` · #${booking.id.slice(0, 8)}` : ''}
            </p>
          </div>
          <button type="button" onClick={onClose} className="p-2 hover:bg-white/10 rounded-full">
            <X className="h-6 w-6" />
          </button>
        </div>

        <div className="px-4 py-2 bg-white/90 border-b border-purple-100 flex flex-wrap items-center justify-between gap-2 shrink-0">
          <span className="text-xs text-gray-600">
            {loading ? 'Loading...' : `${chatData?.message_count ?? 0} message(s)`}
            {chatData?.has_more ? ' · showing latest 100' : ''}
            {chatData?.booking_status ? ` · Status: ${chatData.booking_status}` : ''}
          </span>
          <Can perm="bookings.chat_delete">
            <button
              type="button"
              onClick={handleDeleteEntireChat}
              disabled={deleting || loading || !(chatData?.message_count > 0)}
              className="px-3 py-1.5 text-xs font-medium bg-red-600 text-white rounded-lg hover:bg-red-700 disabled:opacity-40 flex items-center gap-1"
            >
              {deleting ? <Loader2 className="h-3 w-3 animate-spin" /> : <Trash2 className="h-3 w-3" />}
              Delete Full Chat
            </button>
          </Can>
        </div>

        <div className="flex-1 overflow-y-auto overflow-x-hidden px-4 py-3 space-y-2 min-h-[300px]">
          {loading && (
            <div className="flex justify-center py-12">
              <Loader2 className="animate-spin text-purple-600" size={32} />
            </div>
          )}

          {!loading && chatData?.error && (
            <p className="text-center text-red-600 text-sm py-8">{chatData.error}</p>
          )}

          {!loading && !chatData?.error && (chatData?.messages || []).length === 0 && (
            <p className="text-center text-gray-500 text-sm py-12">No chat messages yet for this booking.</p>
          )}

          {!loading && (chatData?.messages || []).map((msg) => {
            const isClient = msg.sender_role === 'client';
            return (
              <div key={msg.id} className={`flex ${isClient ? 'justify-start' : 'justify-end'}`}>
                <div
                  className={`max-w-[85%] rounded-2xl px-3 py-2 shadow-sm relative group ${
                    isClient
                      ? 'bg-white border border-purple-100 rounded-tl-sm'
                      : 'bg-gradient-to-br from-purple-100 to-pink-100 border border-purple-200 rounded-tr-sm'
                  }`}
                >
                  <p className="text-[10px] font-semibold text-purple-700 mb-0.5">
                    {msg.sender_name} ({isClient ? 'Client' : 'KoPartner'})
                  </p>
                  {msg.is_deleted ? (
                    <p className="text-sm italic text-gray-400">Message deleted</p>
                  ) : (
                    <>
                      {msg.message_type === 'image' && msg.image_url && (
                        <a href={msg.image_url} target="_blank" rel="noopener noreferrer">
                          <img
                            src={msg.image_url}
                            alt="Chat"
                            loading="lazy"
                            className="rounded-md max-h-48 mb-1 border border-purple-100"
                          />
                        </a>
                      )}
                      {msg.message_type === 'file' && msg.file_name && (
                        <a
                          href={msg.image_url || '#'}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-sm text-purple-700 underline"
                        >
                          📎 {msg.file_name}
                        </a>
                      )}
                      {msg.message_type === 'location' && msg.latitude != null && msg.longitude != null && (
                        <a
                          href={`https://www.google.com/maps?q=${msg.latitude},${msg.longitude}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-sm text-purple-700 underline block mb-1"
                        >
                          📍 Location ({Number(msg.latitude).toFixed(5)}, {Number(msg.longitude).toFixed(5)})
                        </a>
                      )}
                      {msg.body && (
                        <p className="text-sm text-gray-900 whitespace-pre-wrap break-words">{msg.body}</p>
                      )}
                    </>
                  )}
                  {Array.isArray(msg.reactions) && msg.reactions.length > 0 && (
                    <div className="flex flex-wrap gap-1 mt-1">
                      {msg.reactions.map((r) => (
                        <span
                          key={r.emoji}
                          className="text-xs bg-white/80 border border-purple-100 rounded-full px-1.5 py-0.5"
                        >
                          {r.emoji} {r.count}
                        </span>
                      ))}
                    </div>
                  )}
                  <div className="flex items-center justify-between gap-2 mt-1">
                    <span className="text-[10px] text-gray-400">
                      {formatChatTime(msg.created_at)}
                      {msg.is_edited ? ' · edited' : ''}
                    </span>
                    {msg.stored_on_s3 && (
                      <span className="text-[9px] text-purple-600">S3</span>
                    )}
                  </div>
                  <Can perm="bookings.chat_delete">
                    <button
                      type="button"
                      onClick={() => handleDeleteMessage(msg.id)}
                      className="absolute -top-2 -right-2 opacity-0 group-hover:opacity-100 p-1 bg-red-500 text-white rounded-full shadow"
                      title="Delete message"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </Can>
                </div>
              </div>
            );
          })}
        </div>

        <div className="px-4 py-2 bg-white/80 text-[10px] text-gray-500 text-center shrink-0 border-t border-purple-100">
          Admin read-only view · Purple theme matches user chat
        </div>
      </div>
    </div>
  );
}
