/** KoPartner website chat theme (purple/pink brand) */
export const CHAT_THEME = {
  header: 'bg-gradient-to-r from-purple-600 to-pink-600',
  headerHover: 'hover:bg-white/10',
  pageBg: 'bg-gradient-to-b from-purple-50 via-white to-pink-50',
  outgoing: 'bg-gradient-to-br from-purple-100 to-pink-100 border border-purple-200/60',
  incoming: 'bg-white border border-gray-200',
  sendBtn: 'bg-gradient-to-r from-purple-600 to-pink-600 hover:from-purple-700 hover:to-pink-700',
  accent: 'text-purple-600',
  accentBg: 'bg-purple-600',
  readTick: 'text-purple-500',
  replyBar: 'bg-purple-50 border-l-4 border-purple-500',
  inputRing: 'focus:ring-purple-400/40 focus:border-purple-400',
};

export const EDIT_DELETE_WINDOW_MS = 15 * 60 * 1000;

export const QUICK_REACTIONS = ['👍', '❤️', '😂', '😮', '😢', '🙏', '👏', '🔥'];

export const MESSAGE_EMOJIS = [
  ...QUICK_REACTIONS,
  '😊', '😍', '🥰', '😎', '🤔', '👋', '🙌', '💯', '✅', '❌',
  '🎉', '💪', '🤝', '⭐', '😅', '😭', '🤣', '😡', '🥳',
];

export const ATTACHMENT_ACCEPT = [
  'image/jpeg', 'image/png', 'image/webp', 'image/gif',
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.ms-powerpoint',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  'text/plain', 'text/csv',
  'application/zip', 'application/x-zip-compressed',
  'application/x-rar-compressed', 'application/vnd.rar',
  'audio/mpeg', 'audio/mp3', 'audio/wav', 'audio/x-wav',
  'video/mp4', 'video/quicktime',
  'application/json',
].join(',');

export function canModifyMessage(msg) {
  if (!msg?.created_at || msg.is_deleted) return false;
  return Date.now() - new Date(msg.created_at).getTime() <= EDIT_DELETE_WINDOW_MS;
}

export function formatTime(iso) {
  if (!iso) return '';
  return new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

export function formatDateLabel(iso) {
  const d = new Date(iso);
  const today = new Date();
  const yesterday = new Date();
  yesterday.setDate(today.getDate() - 1);
  if (d.toDateString() === today.toDateString()) return 'Today';
  if (d.toDateString() === yesterday.toDateString()) return 'Yesterday';
  return d.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
}

export function formatFileSize(bytes) {
  if (!bytes) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function groupMessagesByDate(messages) {
  const groups = [];
  let currentDate = null;
  for (const msg of messages) {
    const label = formatDateLabel(msg.created_at);
    if (label !== currentDate) {
      currentDate = label;
      groups.push({ type: 'date', label });
    }
    groups.push({ type: 'msg', data: msg });
  }
  return groups;
}

export function getReplyPreviewText(msg) {
  if (!msg) return '';
  if (msg.is_deleted) return 'Message deleted';
  if (msg.message_type === 'image') return '📷 Photo';
  if (msg.message_type === 'file') return `📎 ${msg.file_name || 'File'}`;
  if (msg.message_type === 'location') return '📍 Location';
  return (msg.body || '').slice(0, 80);
}

export function buildMapsUrl(lat, lng) {
  return `https://www.google.com/maps?q=${lat},${lng}`;
}

export function buildStaticMapUrl(lat, lng) {
  return `https://staticmap.openstreetmap.de/staticmap.php?center=${lat},${lng}&zoom=15&size=400x200&markers=${lat},${lng},red-pushpin`;
}

export function formatCoordinates(lat, lng) {
  if (lat == null || lng == null) return '';
  return `${Number(lat).toFixed(5)}, ${Number(lng).toFixed(5)}`;
}
