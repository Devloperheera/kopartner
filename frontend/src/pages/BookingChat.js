import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useAuth, authAxios } from '../context/AuthContext';
import useWebSocket from '../hooks/useWebSocket';
import { ArrowLeft, Loader2 } from 'lucide-react';
import Lightbox from '../components/bookingChat/Lightbox';
import MediaPreviewModal from '../components/bookingChat/MediaPreviewModal';
import MessageBubble from '../components/bookingChat/MessageBubble';
import ChatInputBar from '../components/bookingChat/ChatInputBar';
import { CHAT_THEME, groupMessagesByDate } from '../components/bookingChat/chatUtils';

const API = '/api/v1';
const POLL_MS = 4000;

const BookingChat = () => {
  const { bookingId } = useParams();
  const { user } = useAuth();
  const navigate = useNavigate();
  const accessToken = localStorage.getItem('access_token');

  const [meta, setMeta] = useState(null);
  const [messages, setMessages] = useState([]);
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [locationSharing, setLocationSharing] = useState(false);
  const [text, setText] = useState('');
  const [typing, setTyping] = useState(false);
  const [error, setError] = useState(null);
  const [hasMore, setHasMore] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);

  const [replyTo, setReplyTo] = useState(null);
  const [editingMessage, setEditingMessage] = useState(null);
  const [lightboxSrc, setLightboxSrc] = useState(null);
  const [profileLightbox, setProfileLightbox] = useState(null);
  const [mediaPreview, setMediaPreview] = useState(null);
  const [previewCaption, setPreviewCaption] = useState('');

  const bottomRef = useRef(null);
  const typingTimer = useRef(null);
  const lastMessageAt = useRef(null);
  const bookingIdRef = useRef(bookingId);
  const userIdRef = useRef(user?.id);

  useEffect(() => { bookingIdRef.current = bookingId; }, [bookingId]);
  useEffect(() => { userIdRef.current = user?.id; }, [user?.id]);

  const scrollToBottom = (smooth = true) => {
    bottomRef.current?.scrollIntoView({ behavior: smooth ? 'smooth' : 'auto' });
  };

  const upsertMessage = useCallback((msg) => {
    if (!msg?.id) return;
    setMessages((prev) => {
      const idx = prev.findIndex((m) => m.id === msg.id);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = { ...next[idx], ...msg };
        return next;
      }
      return [...prev, msg];
    });
    if (msg.created_at) lastMessageAt.current = msg.created_at;
    setTimeout(() => scrollToBottom(), 80);
  }, []);

  const markRead = useCallback(async () => {
    try {
      await authAxios.post(`${API}/bookings/${bookingId}/chat/read`, {});
    } catch (_) {}
  }, [bookingId]);

  const loadMeta = useCallback(async () => {
    const res = await authAxios.get(`${API}/bookings/${bookingId}/chat`);
    setMeta(res.data?.data || res.data);
  }, [bookingId]);

  const loadMessages = useCallback(async (before = null) => {
    const params = before ? { before, limit: 50 } : { limit: 50 };
    const res = await authAxios.get(`${API}/bookings/${bookingId}/chat/messages`, { params });
    return res.data?.data || res.data || {};
  }, [bookingId]);

  const pollNewMessages = useCallback(async () => {
    if (!lastMessageAt.current) return;
    try {
      const res = await authAxios.get(`${API}/bookings/${bookingId}/chat/messages/since`, {
        params: { since: lastMessageAt.current },
      });
      const list = res.data?.data?.messages || res.data?.messages || [];
      list.forEach((m) => upsertMessage(m));
      if (list.some((m) => !m.is_mine)) markRead();
    } catch (_) {}
  }, [bookingId, upsertMessage, markRead]);

  useEffect(() => {
    if (!user) {
      navigate('/');
      return;
    }
    (async () => {
      setLoading(true);
      setError(null);
      try {
        await loadMeta();
        const data = await loadMessages();
        const list = data.messages || [];
        setMessages(list);
        setHasMore(Boolean(data.has_more));
        if (list.length) lastMessageAt.current = list[list.length - 1].created_at;
        await markRead();
      } catch (err) {
        setError(err.response?.data?.message || 'Chat is not available');
      } finally {
        setLoading(false);
        setTimeout(() => scrollToBottom(false), 100);
      }
    })();
  }, [user, bookingId, navigate, loadMeta, loadMessages, markRead]);

  const { isConnected } = useWebSocket(accessToken, {
    onChatMessage: (data) => {
      if (String(data?.booking_id) !== String(bookingIdRef.current)) return;
      upsertMessage(data.message);
      if (!data.message?.is_mine) markRead();
    },
    onChatRead: (data) => {
      if (String(data?.booking_id) !== String(bookingIdRef.current)) return;
      setMessages((prev) =>
        prev.map((m) =>
          m.is_mine && !m.is_read ? { ...m, is_read: true, read_at: data.read_at } : m
        )
      );
    },
    onChatTyping: (data) => {
      if (String(data?.booking_id) !== String(bookingIdRef.current)) return;
      if (data.user_id === userIdRef.current) return;
      setTyping(Boolean(data.is_typing));
      if (data.is_typing) {
        if (typingTimer.current) clearTimeout(typingTimer.current);
        typingTimer.current = setTimeout(() => setTyping(false), 3000);
      }
    },
    onChatUpdated: (data) => {
      if (String(data?.booking_id) !== String(bookingIdRef.current)) return;
      upsertMessage(data.message);
    },
    onChatDeleted: (data) => {
      if (String(data?.booking_id) !== String(bookingIdRef.current)) return;
      upsertMessage(data.message);
    },
    onChatReaction: (data) => {
      if (String(data?.booking_id) !== String(bookingIdRef.current)) return;
      setMessages((prev) =>
        prev.map((m) =>
          m.id === data.message_id ? { ...m, reactions: data.reactions || [] } : m
        )
      );
    },
  });

  useEffect(() => {
    if (!meta?.can_send) return undefined;
    const id = setInterval(() => {
      loadMeta().catch(() => {});
    }, 30000);
    return () => clearInterval(id);
  }, [meta?.can_send, loadMeta]);

  useEffect(() => {
    const interval = setInterval(() => {
      if (!isConnected) pollNewMessages();
    }, POLL_MS);
    return () => clearInterval(interval);
  }, [isConnected, pollNewMessages]);

  const loadOlder = async () => {
    if (!hasMore || loadingMore || !messages.length) return;
    setLoadingMore(true);
    try {
      const data = await loadMessages(messages[0].id);
      setMessages((prev) => [...(data.messages || []), ...prev]);
      setHasMore(Boolean(data.has_more));
    } catch (_) {}
    setLoadingMore(false);
  };

  const sendTyping = (isTyping) => {
    authAxios.post(`${API}/bookings/${bookingId}/chat/typing`, { is_typing: isTyping }).catch(() => {});
  };

  const handleTextChange = (e) => {
    setText(e.target.value);
    sendTyping(true);
    if (typingTimer.current) clearTimeout(typingTimer.current);
    typingTimer.current = setTimeout(() => sendTyping(false), 1500);
  };

  const handleSend = async (e) => {
    e?.preventDefault();
    const body = text.trim();
    if (!body || sending || !meta?.can_send) return;

    setSending(true);
    sendTyping(false);

    try {
      if (editingMessage) {
        const res = await authAxios.put(
          `${API}/bookings/${bookingId}/chat/messages/${editingMessage.id}`,
          { body }
        );
        const msg = res.data?.data?.message || res.data?.message;
        upsertMessage(msg);
        setEditingMessage(null);
        setText('');
      } else {
        const payload = { body };
        if (replyTo?.id) payload.reply_to_id = replyTo.id;
        const res = await authAxios.post(`${API}/bookings/${bookingId}/chat/messages`, payload);
        const msg = res.data?.data?.message || res.data?.message;
        upsertMessage(msg);
        setText('');
        setReplyTo(null);
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to send message');
    } finally {
      setSending(false);
    }
  };

  const handleFileSelected = (file, isImage) => {
    if (!file || !meta?.can_send) return;
    const url = isImage ? URL.createObjectURL(file) : null;
    setMediaPreview({
      file,
      url,
      name: file.name,
      size: file.size,
      isImage,
    });
    setPreviewCaption('');
  };

  const cancelMediaPreview = () => {
    if (mediaPreview?.url) URL.revokeObjectURL(mediaPreview.url);
    setMediaPreview(null);
    setPreviewCaption('');
  };

  const uploadMediaPreview = async () => {
    if (!mediaPreview?.file || sending) return;
    setSending(true);
    try {
      const form = new FormData();
      form.append(mediaPreview.isImage ? 'image' : 'file', mediaPreview.file);
      if (previewCaption.trim()) form.append('caption', previewCaption.trim());
      if (replyTo?.id) form.append('reply_to_id', replyTo.id);

      const endpoint = mediaPreview.isImage ? 'image' : 'file';
      const res = await authAxios.post(
        `${API}/bookings/${bookingId}/chat/${endpoint}`,
        form,
        { headers: { 'Content-Type': 'multipart/form-data' } }
      );
      const msg = res.data?.data?.message || res.data?.message;
      upsertMessage(msg);
      setReplyTo(null);
      cancelMediaPreview();
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to upload image');
    } finally {
      setSending(false);
    }
  };

  const handleShareLocation = () => {
    if (!meta?.can_send || sending || locationSharing) return;
    if (!navigator.geolocation) {
      setError('Location is not supported on this browser.');
      return;
    }

    setLocationSharing(true);
    setError(null);

    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        try {
          const payload = {
            latitude: pos.coords.latitude,
            longitude: pos.coords.longitude,
          };
          if (replyTo?.id) payload.reply_to_id = replyTo.id;

          const res = await authAxios.post(
            `${API}/bookings/${bookingId}/chat/location`,
            payload
          );
          const msg = res.data?.data?.message || res.data?.message;
          upsertMessage(msg);
          setReplyTo(null);
        } catch (err) {
          setError(err.response?.data?.message || 'Failed to share location');
        } finally {
          setLocationSharing(false);
        }
      },
      (geoErr) => {
        setLocationSharing(false);
        if (geoErr.code === 1) {
          setError('Location permission denied. Browser settings se location allow karein.');
        } else {
          setError('Current location fetch nahi ho payi. Dobara try karein.');
        }
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 }
    );
  };

  const handleReact = async (msg, emoji) => {
    try {
      const res = await authAxios.post(
        `${API}/bookings/${bookingId}/chat/messages/${msg.id}/reactions`,
        { emoji }
      );
      const reactions = res.data?.data?.reactions || res.data?.reactions || [];
      setMessages((prev) =>
        prev.map((m) => (m.id === msg.id ? { ...m, reactions } : m))
      );
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to add reaction');
    }
  };

  const handleDelete = async (msg) => {
    if (!window.confirm('This message will be deleted for everyone. Continue?')) return;
    try {
      const res = await authAxios.delete(
        `${API}/bookings/${bookingId}/chat/messages/${msg.id}`
      );
      const updated = res.data?.data?.message || res.data?.message;
      upsertMessage(updated);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to delete message');
    }
  };

  const handleEdit = (msg) => {
    setEditingMessage(msg);
    setReplyTo(null);
    setText(msg.body || '');
  };

  const groups = groupMessagesByDate(messages);
  const other = meta?.other_user || {};
  const otherOnline = Boolean(other.is_online);

  const headerStatus = () => {
    if (typing) return { label: 'typing...', dot: 'bg-green-400 animate-pulse' };
    if (!meta?.can_send) return { label: 'Chat closed', dot: 'bg-gray-400' };
    if (otherOnline) return { label: 'Online', dot: 'bg-green-300 shadow-[0_0_6px_rgba(134,239,172,0.8)]' };
    return { label: 'Offline', dot: 'bg-gray-300' };
  };
  const status = headerStatus();

  if (loading) {
    return (
      <div className={`min-h-screen flex items-center justify-center ${CHAT_THEME.pageBg}`}>
        <Loader2 className="animate-spin text-purple-600" size={36} />
      </div>
    );
  }

  if (error && !meta) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-gray-100 p-6">
        <p className="text-red-600 mb-4">{error}</p>
        <button onClick={() => navigate('/bookings')} className="text-purple-600 font-semibold">
          ← Back to Bookings
        </button>
      </div>
    );
  }

  return (
    <div className={`h-screen flex flex-col overflow-hidden max-w-full ${CHAT_THEME.pageBg}`}>
      {/* Header */}
      <div className={`${CHAT_THEME.header} text-white px-3 py-2 flex items-center gap-3 shadow-md z-20 shrink-0`}>
        <button
          onClick={() => navigate('/bookings')}
          className={`p-2 rounded-full ${CHAT_THEME.headerHover}`}
        >
          <ArrowLeft size={22} />
        </button>
        <button
          type="button"
          onClick={() => other.profile_photo && setProfileLightbox(other.profile_photo)}
          className="shrink-0"
        >
          {other.profile_photo ? (
            <img
              src={other.profile_photo}
              alt=""
              className="w-10 h-10 rounded-full object-cover border-2 border-white/40"
            />
          ) : (
            <div className="w-10 h-10 rounded-full bg-white/20 flex items-center justify-center font-bold">
              {(other.name || 'K')[0]}
            </div>
          )}
        </button>
        <div className="flex-1 min-w-0">
          <h1 className="font-semibold truncate">{other.name || 'Chat'}</h1>
          <p className="text-xs text-white/90 truncate flex items-center gap-2">
            <span className={`inline-block w-2 h-2 rounded-full shrink-0 ${status.dot}`} aria-hidden />
            <span>{status.label}</span>
            {meta?.can_send && (
              <span className="text-white/70">
                · {isConnected ? 'You: connected' : 'You: syncing'}
              </span>
            )}
          </p>
        </div>
      </div>

      {error && (
        <div className="bg-red-50 text-red-700 text-sm px-4 py-2 text-center">
          {error}
          <button type="button" onClick={() => setError(null)} className="ml-2 underline">Dismiss</button>
        </div>
      )}

      {/* Messages */}
      <div
        className="flex-1 overflow-y-auto overflow-x-hidden px-2 sm:px-3 py-3 space-y-2 w-full min-w-0 max-w-full"
        onScroll={(e) => { if (e.target.scrollTop < 80) loadOlder(); }}
      >
        {loadingMore && (
          <div className="text-center py-2">
            <Loader2 size={18} className="animate-spin text-purple-500 mx-auto" />
          </div>
        )}

        {groups.map((item, idx) => {
          if (item.type === 'date') {
            return (
              <div key={`d-${idx}`} className="flex justify-center my-3">
                <span className="bg-white/90 text-gray-600 text-xs px-3 py-1 rounded-full shadow-sm">
                  {item.label}
                </span>
              </div>
            );
          }
          const m = item.data;
          return (
            <MessageBubble
              key={m.id}
              message={m}
              canSend={meta?.can_send}
              onReply={setReplyTo}
              onEdit={handleEdit}
              onDelete={handleDelete}
              onReact={handleReact}
              onImageClick={setLightboxSrc}
            />
          );
        })}
        <div ref={bottomRef} />
      </div>

      <ChatInputBar
        text={text}
        onTextChange={handleTextChange}
        onSend={handleSend}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault();
            handleSend(e);
          }
        }}
        sending={sending}
        canSend={meta?.can_send}
        replyTo={replyTo}
        onCancelReply={() => setReplyTo(null)}
        editingMessage={editingMessage}
        onCancelEdit={() => { setEditingMessage(null); setText(''); }}
        onImageSelected={(f) => handleFileSelected(f, true)}
        onShareLocation={handleShareLocation}
        locationSharing={locationSharing}
        onEmojiInsert={(emoji) => setText((prev) => prev + emoji)}
      />

      <MediaPreviewModal
        preview={mediaPreview}
        caption={previewCaption}
        onCaptionChange={setPreviewCaption}
        onCancel={cancelMediaPreview}
        onSend={uploadMediaPreview}
        sending={sending}
        isImage={mediaPreview?.isImage}
      />

      <Lightbox src={lightboxSrc} alt="Photo" onClose={() => setLightboxSrc(null)} />
      <Lightbox src={profileLightbox} alt={other.name} onClose={() => setProfileLightbox(null)} />
    </div>
  );
};

export default BookingChat;
