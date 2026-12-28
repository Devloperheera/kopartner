/** Chat edit/delete window (WhatsApp-style) */
const CHAT_EDIT_DELETE_WINDOW_MS = 15 * 60 * 1000;

/** Max attachment size (MB) */
const CHAT_FILE_MAX_MB = 10;

/** Common chat attachment MIME types (~20) */
const CHAT_ATTACHMENT_MIMES = [
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.ms-powerpoint',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  'text/plain',
  'text/csv',
  'application/zip',
  'application/x-zip-compressed',
  'application/x-rar-compressed',
  'application/vnd.rar',
  'audio/mpeg',
  'audio/mp3',
  'audio/wav',
  'audio/x-wav',
  'video/mp4',
  'video/quicktime',
  'application/json',
];

const CHAT_IMAGE_MIMES = [
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/gif',
];

/** WhatsApp-style quick reactions */
const CHAT_QUICK_REACTIONS = ['👍', '❤️', '😂', '😮', '😢', '🙏', '👏', '🔥'];

module.exports = {
  CHAT_EDIT_DELETE_WINDOW_MS,
  CHAT_FILE_MAX_MB,
  CHAT_ATTACHMENT_MIMES,
  CHAT_IMAGE_MIMES,
  CHAT_QUICK_REACTIONS,
};
