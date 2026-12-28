/**
 * Booking Chat Service — WhatsApp-style chat per booking
 */

const { Op } = require('sequelize');
const { sequelize } = require('../../db');
const {
  User,
  Profile,
  KoPartnerProfile,
  Booking,
  BookingChatMessage,
  BookingChatReaction,
  Notification,
} = require('../../models');
const { handleUpload, generatePresignedUrl, deleteFromS3 } = require('../utils/s3');
const { sendMulticast, isFcmConfigured } = require('../utils/fcm');
const { CHAT_EDIT_DELETE_WINDOW_MS, CHAT_IMAGE_MIMES, CHAT_QUICK_REACTIONS } = require('../constants/chatConstants');
const {
  BadRequestError,
  ForbiddenError,
  NotFoundError,
} = require('../errors');

const CHAT_ACTIVE_STATUSES = ['accepted', 'in_progress', 'otp_pending'];
const CHAT_READ_STATUSES = [...CHAT_ACTIVE_STATUSES, 'completed'];

function pushWs(userId, event, data) {
  const sendToUser = global.__sendToUser || null;
  if (typeof sendToUser === 'function') {
    sendToUser(userId, event, data);
  }
}

function pushWsToBoth(booking, senderId, event, data) {
  pushWs(senderId, event, data);
  const recipientId = booking.client_id === senderId ? booking.kopartner_id : booking.client_id;
  pushWs(recipientId, event, data);
}

function isWithinEditWindow(createdAt) {
  if (!createdAt) return false;
  return Date.now() - new Date(createdAt).getTime() <= CHAT_EDIT_DELETE_WINDOW_MS;
}

function deriveUserOnline(user, kpProfile) {
  if (kpProfile?.is_online) return true;
  const last = user?.last_active_at || kpProfile?.last_online;
  if (!last) return false;
  return Date.now() - new Date(last).getTime() < 5 * 60 * 1000;
}

async function resolveMediaUrl(message) {
  if (message.deleted_at) return null;
  if ((message.message_type === 'image' || message.message_type === 'file') && message.s3_key) {
    try {
      return await generatePresignedUrl(message.s3_key, 3600);
    } catch (_) {
      return message.image_url;
    }
  }
  return message.image_url;
}

async function formatMessage(raw, viewerId, { replyPreview = null } = {}) {
  const m = raw.toJSON ? raw.toJSON() : raw;
  const deleted = Boolean(m.deleted_at);
  const imageUrl = deleted ? null : await resolveMediaUrl(m);

  const formatted = {
    id: m.id,
    booking_id: m.booking_id,
    sender_id: m.sender_id,
    reply_to_id: m.reply_to_id || null,
    message_type: m.message_type,
    body: deleted ? null : m.body,
    image_url: imageUrl,
    file_name: deleted ? null : m.file_name,
    file_size: deleted ? null : m.file_size,
    mime_type: deleted ? null : m.mime_type,
    latitude: deleted ? null : (m.latitude != null ? Number(m.latitude) : null),
    longitude: deleted ? null : (m.longitude != null ? Number(m.longitude) : null),
    created_at: m.created_at,
    edited_at: m.edited_at,
    deleted_at: m.deleted_at,
    read_at: m.read_at,
    is_mine: m.sender_id === viewerId,
    is_read: Boolean(m.read_at),
    is_deleted: deleted,
    is_edited: Boolean(m.edited_at) && !deleted,
  };

  if (replyPreview) {
    formatted.reply_to = replyPreview;
  }
  return formatted;
}

function groupReactions(rows, viewerId) {
  const byEmoji = {};
  for (const row of rows) {
    const r = row.toJSON ? row.toJSON() : row;
    if (!byEmoji[r.emoji]) {
      byEmoji[r.emoji] = { emoji: r.emoji, count: 0, user_ids: [], mine: false };
    }
    byEmoji[r.emoji].count += 1;
    byEmoji[r.emoji].user_ids.push(r.user_id);
    if (r.user_id === viewerId) byEmoji[r.emoji].mine = true;
  }
  return Object.values(byEmoji);
}

class ChatService {
  async _getBookingForUser(userId, bookingId) {
    const booking = await Booking.findByPk(bookingId);
    if (!booking) throw new NotFoundError('Booking not found', 'BOOKING_NOT_FOUND');
    if (booking.client_id !== userId && booking.kopartner_id !== userId) {
      throw new ForbiddenError('Not authorized for this chat', 'CHAT_FORBIDDEN');
    }
    return booking;
  }

  _recipientId(booking, senderId) {
    return booking.client_id === senderId ? booking.kopartner_id : booking.client_id;
  }

  canSendMessages(status) {
    return CHAT_ACTIVE_STATUSES.includes(status);
  }

  canOpenChat(status) {
    return CHAT_READ_STATUSES.includes(status);
  }

  async _validateReplyTo(bookingId, replyToId) {
    if (!replyToId) return null;
    const reply = await BookingChatMessage.findByPk(replyToId);
    if (!reply || reply.booking_id !== bookingId) {
      throw new BadRequestError('Invalid reply target', 'INVALID_REPLY');
    }
    return replyToId;
  }

  async _buildReplyPreview(replyId, viewerId) {
    if (!replyId) return null;
    const reply = await BookingChatMessage.findByPk(replyId);
    if (!reply) return null;
    const fm = await formatMessage(reply, viewerId);
    return {
      id: fm.id,
      sender_id: fm.sender_id,
      message_type: fm.message_type,
      body: fm.is_deleted ? null : fm.body,
      file_name: fm.file_name,
      is_deleted: fm.is_deleted,
      is_mine: fm.is_mine,
    };
  }

  async _formatMessagesList(rows, viewerId) {
    const replyIds = [...new Set(rows.map((r) => r.reply_to_id).filter(Boolean))];
    const messageIds = rows.map((r) => r.id);
    const [replyRows, reactionRows] = await Promise.all([
      replyIds.length
        ? BookingChatMessage.findAll({ where: { id: { [Op.in]: replyIds } } })
        : [],
      messageIds.length
        ? BookingChatReaction.findAll({ where: { message_id: { [Op.in]: messageIds } } })
        : [],
    ]);
    const replyMap = Object.fromEntries(replyRows.map((r) => [r.id, r]));
    const reactionsByMsg = {};
    for (const rid of messageIds) reactionsByMsg[rid] = [];
    for (const rx of reactionRows) {
      if (!reactionsByMsg[rx.message_id]) reactionsByMsg[rx.message_id] = [];
      reactionsByMsg[rx.message_id].push(rx);
    }

    const out = [];
    for (const row of rows) {
      let replyPreview = null;
      if (row.reply_to_id && replyMap[row.reply_to_id]) {
        replyPreview = await this._buildReplyPreview(row.reply_to_id, viewerId);
      }
      const formatted = await formatMessage(row, viewerId, { replyPreview });
      formatted.reactions = groupReactions(reactionsByMsg[row.id] || [], viewerId);
      out.push(formatted);
    }
    return out;
  }

  async getChatMeta(user, bookingId) {
    const booking = await this._getBookingForUser(user.id, bookingId);
    if (!this.canOpenChat(booking.status)) {
      throw new BadRequestError('Chat is not available for this booking', 'CHAT_NOT_AVAILABLE');
    }

    const otherId = this._recipientId(booking, user.id);
    const [otherUser, otherProfile, otherKpProfile, unreadCount, lastMessage] = await Promise.all([
      User.findByPk(otherId, { attributes: ['id', 'phone', 'role', 'last_active_at'] }),
      Profile.findOne({ where: { user_id: otherId }, attributes: ['name', 'profile_photo', 'city'] }),
      KoPartnerProfile.findOne({
        where: { user_id: otherId },
        attributes: ['is_online', 'last_online'],
      }),
      BookingChatMessage.count({
        where: {
          booking_id: bookingId,
          sender_id: { [Op.ne]: user.id },
          read_at: null,
          deleted_at: null,
        },
      }),
      BookingChatMessage.findOne({
        where: { booking_id: bookingId, deleted_at: null },
        order: [['created_at', 'DESC']],
        attributes: ['id', 'body', 'message_type', 'created_at', 'sender_id'],
      }),
    ]);

    return {
      booking_id: booking.id,
      booking_status: booking.status,
      can_send: this.canSendMessages(booking.status),
      edit_delete_window_minutes: CHAT_EDIT_DELETE_WINDOW_MS / 60000,
      unread_count: unreadCount,
      other_user: {
        id: otherId,
        name: otherProfile?.name || 'KoPartner',
        profile_photo: otherProfile?.profile_photo || null,
        city: otherProfile?.city || null,
        role: otherUser?.role || null,
        is_online: deriveUserOnline(otherUser, otherKpProfile),
        last_seen_at: otherKpProfile?.last_online || otherUser?.last_active_at || null,
      },
      last_message: lastMessage ? await formatMessage(lastMessage, user.id) : null,
    };
  }

  async getUnreadSummary(userId) {
    const bookings = await Booking.findAll({
      where: {
        status: { [Op.in]: CHAT_READ_STATUSES },
        [Op.or]: [{ client_id: userId }, { kopartner_id: userId }],
      },
      attributes: ['id'],
    });
    if (!bookings.length) return {};

    const bookingIds = bookings.map((b) => b.id);
    const rows = await BookingChatMessage.findAll({
      where: {
        booking_id: { [Op.in]: bookingIds },
        sender_id: { [Op.ne]: userId },
        read_at: null,
        deleted_at: null,
      },
      attributes: ['booking_id', [sequelize.fn('COUNT', sequelize.col('id')), 'count']],
      group: ['booking_id'],
      raw: true,
    });

    const summary = {};
    for (const row of rows) {
      summary[row.booking_id] = Number(row.count || 0);
    }
    return summary;
  }

  async getMessages(user, bookingId, query = {}) {
    const booking = await this._getBookingForUser(user.id, bookingId);
    if (!this.canOpenChat(booking.status)) {
      throw new BadRequestError('Chat is not available', 'CHAT_NOT_AVAILABLE');
    }

    const limit = Math.min(Math.max(Number(query.limit || 50), 1), 100);
    const where = { booking_id: bookingId };
    if (query.before) {
      const beforeMsg = await BookingChatMessage.findByPk(query.before);
      if (beforeMsg && beforeMsg.booking_id === bookingId) {
        where.created_at = { [Op.lt]: beforeMsg.created_at };
      }
    }

    const rows = await BookingChatMessage.findAll({
      where,
      order: [['created_at', 'DESC']],
      limit,
      include: [{
        model: User,
        as: 'sender',
        attributes: ['id'],
        include: [{ model: Profile, as: 'profile', attributes: ['name'] }],
      }],
    });

    const reversed = rows.reverse();
    const messages = await this._formatMessagesList(reversed, user.id);
    const withNames = messages.map((m, i) => ({
      ...m,
      sender_name: reversed[i].sender?.profile?.name || 'User',
    }));

    return { messages: withNames, has_more: rows.length === limit };
  }

  async getMessagesSince(user, bookingId, since) {
    const booking = await this._getBookingForUser(user.id, bookingId);
    if (!this.canOpenChat(booking.status)) {
      throw new BadRequestError('Chat is not available', 'CHAT_NOT_AVAILABLE');
    }

    const where = { booking_id: bookingId };
    if (since) {
      where.created_at = { [Op.gt]: new Date(since) };
    }

    const rows = await BookingChatMessage.findAll({
      where,
      order: [['created_at', 'ASC']],
      limit: 100,
    });

    return { messages: await this._formatMessagesList(rows, user.id) };
  }

  async _notifyRecipient({ booking, sender, recipientId, message }) {
    const [senderProfile, recipient] = await Promise.all([
      Profile.findOne({ where: { user_id: sender.id }, attributes: ['name'] }),
      User.findByPk(recipientId, { attributes: ['id', 'fcm_token', 'device_type'] }),
    ]);

    const senderName = senderProfile?.name || 'Someone';
    const preview = message.message_type === 'image'
      ? '📷 Photo'
      : message.message_type === 'file'
        ? `📎 ${message.file_name || 'File'}`
        : message.message_type === 'location'
          ? '📍 Location'
          : String(message.body || '').slice(0, 120);

    await Notification.create({
      user_id: recipientId,
      type: 'chat_message',
      title: senderName,
      body: preview,
      link: `/bookings/${booking.id}/chat`,
      extra_data: {
        booking_id: booking.id,
        message_id: message.id,
        sender_id: sender.id,
      },
    });

    const formatted = await formatMessage(message, recipientId);
    const payload = {
      booking_id: booking.id,
      message: formatted,
      sender_name: senderName,
    };

    pushWs(recipientId, 'chat_message', payload);
    pushWs(recipientId, 'notification', {
      type: 'chat_message',
      title: senderName,
      body: preview,
      link: `/bookings/${booking.id}/chat`,
    });

    const token = recipient?.fcm_token;
    const device = String(recipient?.device_type || '').toLowerCase();
    const isMobile = device === 'android' || device === 'ios';

    if (isMobile && token && isFcmConfigured()) {
      try {
        await sendMulticast({
          tokens: [token],
          title: senderName,
          body: preview,
          deepLink: `kopartner://bookings/${booking.id}/chat`,
          dataPayload: {
            type: 'chat_message',
            booking_id: booking.id,
            message_id: message.id,
          },
        });
      } catch (_) {}
    }
  }

  async _broadcastMessage(booking, user, message) {
    const recipientId = this._recipientId(booking, user.id);
    const formattedSender = await formatMessage(message, user.id, {
      replyPreview: message.reply_to_id
        ? await this._buildReplyPreview(message.reply_to_id, user.id)
        : null,
    });

    pushWs(user.id, 'chat_message', {
      booking_id: booking.id,
      message: formattedSender,
    });

    await this._notifyRecipient({ booking, sender: user, recipientId, message });
    return formattedSender;
  }

  async sendTextMessage(user, bookingId, body, replyToId = null) {
    const text = String(body || '').trim();
    if (!text) throw new BadRequestError('Message cannot be empty', 'EMPTY_MESSAGE');
    if (text.length > 4000) throw new BadRequestError('Message too long', 'MESSAGE_TOO_LONG');

    const booking = await this._getBookingForUser(user.id, bookingId);
    if (!this.canSendMessages(booking.status)) {
      throw new BadRequestError('Chat closed — booking is completed or inactive', 'CHAT_CLOSED');
    }

    const reply_to_id = await this._validateReplyTo(bookingId, replyToId);

    const message = await BookingChatMessage.create({
      booking_id: bookingId,
      sender_id: user.id,
      reply_to_id,
      message_type: 'text',
      body: text,
    });

    return this._broadcastMessage(booking, user, message);
  }

  async sendImageMessage(user, bookingId, file, { caption = null, replyToId = null } = {}) {
    if (!file) throw new BadRequestError('Image file required', 'IMAGE_REQUIRED');

    const booking = await this._getBookingForUser(user.id, bookingId);
    if (!this.canSendMessages(booking.status)) {
      throw new BadRequestError('Chat closed — booking is completed or inactive', 'CHAT_CLOSED');
    }

    const reply_to_id = await this._validateReplyTo(bookingId, replyToId);
    const upload = await handleUpload(file, 'chat', user.id, null, { bookingId });
    const captionText = caption ? String(caption).trim().slice(0, 1000) : null;

    const message = await BookingChatMessage.create({
      booking_id: bookingId,
      sender_id: user.id,
      reply_to_id,
      message_type: 'image',
      body: captionText,
      image_url: upload.url || upload.file_url,
      s3_key: upload.key || upload.s3_key || null,
      file_name: file.originalname || 'image.jpg',
      file_size: file.size,
      mime_type: file.mimetype,
    });

    return this._broadcastMessage(booking, user, message);
  }

  async sendFileMessage(user, bookingId, file, { caption = null, replyToId = null } = {}) {
    if (!file) throw new BadRequestError('File required', 'FILE_REQUIRED');

    const booking = await this._getBookingForUser(user.id, bookingId);
    if (!this.canSendMessages(booking.status)) {
      throw new BadRequestError('Chat closed — booking is completed or inactive', 'CHAT_CLOSED');
    }

    const reply_to_id = await this._validateReplyTo(bookingId, replyToId);
    const upload = await handleUpload(file, 'chat', user.id, null, { bookingId });
    const isImage = CHAT_IMAGE_MIMES.includes(file.mimetype);
    const captionText = caption ? String(caption).trim().slice(0, 1000) : null;

    const message = await BookingChatMessage.create({
      booking_id: bookingId,
      sender_id: user.id,
      reply_to_id,
      message_type: isImage ? 'image' : 'file',
      body: captionText,
      image_url: upload.url || upload.file_url,
      s3_key: upload.key || upload.s3_key || null,
      file_name: file.originalname || 'file',
      file_size: file.size,
      mime_type: file.mimetype,
    });

    return this._broadcastMessage(booking, user, message);
  }

  _parseCoordinates(lat, lng) {
    const latitude = Number(lat);
    const longitude = Number(lng);
    if (!Number.isFinite(latitude) || latitude < -90 || latitude > 90) {
      throw new BadRequestError('Invalid latitude', 'INVALID_LATITUDE');
    }
    if (!Number.isFinite(longitude) || longitude < -180 || longitude > 180) {
      throw new BadRequestError('Invalid longitude', 'INVALID_LONGITUDE');
    }
    return { latitude, longitude };
  }

  async sendLocationMessage(user, bookingId, { latitude, longitude, addressLabel = null, replyToId = null } = {}) {
    const coords = this._parseCoordinates(latitude, longitude);

    const booking = await this._getBookingForUser(user.id, bookingId);
    if (!this.canSendMessages(booking.status)) {
      throw new BadRequestError('Chat closed — booking is completed or inactive', 'CHAT_CLOSED');
    }

    const reply_to_id = await this._validateReplyTo(bookingId, replyToId);
    const label = addressLabel ? String(addressLabel).trim().slice(0, 500) : null;

    const message = await BookingChatMessage.create({
      booking_id: bookingId,
      sender_id: user.id,
      reply_to_id,
      message_type: 'location',
      body: label,
      latitude: coords.latitude,
      longitude: coords.longitude,
    });

    return this._broadcastMessage(booking, user, message);
  }

  async editMessage(user, bookingId, messageId, newBody) {
    const text = String(newBody || '').trim();
    if (!text) throw new BadRequestError('Message cannot be empty', 'EMPTY_MESSAGE');

    const booking = await this._getBookingForUser(user.id, bookingId);
    if (!this.canSendMessages(booking.status)) {
      throw new BadRequestError('Chat closed', 'CHAT_CLOSED');
    }

    const message = await BookingChatMessage.findByPk(messageId);
    if (!message || message.booking_id !== bookingId) {
      throw new NotFoundError('Message not found', 'MESSAGE_NOT_FOUND');
    }
    if (message.sender_id !== user.id) {
      throw new ForbiddenError('Cannot edit this message', 'FORBIDDEN');
    }
    if (message.deleted_at) {
      throw new BadRequestError('Message was deleted', 'MESSAGE_DELETED');
    }
    if (message.message_type !== 'text') {
      throw new BadRequestError('Only text messages can be edited', 'EDIT_NOT_ALLOWED');
    }
    if (!isWithinEditWindow(message.created_at)) {
      throw new BadRequestError('Edit time expired (15 minutes)', 'EDIT_WINDOW_EXPIRED');
    }

    await message.update({ body: text, edited_at: new Date() });
    const formatted = await formatMessage(message, user.id, {
      replyPreview: message.reply_to_id
        ? await this._buildReplyPreview(message.reply_to_id, user.id)
        : null,
    });

    pushWsToBoth(booking, user.id, 'chat_updated', {
      booking_id: bookingId,
      message: formatted,
    });

    return formatted;
  }

  async deleteMessage(user, bookingId, messageId) {
    const booking = await this._getBookingForUser(user.id, bookingId);
    if (!this.canSendMessages(booking.status)) {
      throw new BadRequestError('Chat closed', 'CHAT_CLOSED');
    }

    const message = await BookingChatMessage.findByPk(messageId);
    if (!message || message.booking_id !== bookingId) {
      throw new NotFoundError('Message not found', 'MESSAGE_NOT_FOUND');
    }
    if (message.sender_id !== user.id) {
      throw new ForbiddenError('Cannot delete this message', 'FORBIDDEN');
    }
    if (message.deleted_at) {
      return { id: messageId, is_deleted: true };
    }
    if (!isWithinEditWindow(message.created_at)) {
      throw new BadRequestError('Delete time expired (15 minutes)', 'DELETE_WINDOW_EXPIRED');
    }

    await message.update({
      deleted_at: new Date(),
      body: null,
      image_url: null,
      file_name: null,
      file_size: null,
      mime_type: null,
      latitude: null,
      longitude: null,
    });

    const formatted = await formatMessage(message, user.id);
    pushWsToBoth(booking, user.id, 'chat_deleted', {
      booking_id: bookingId,
      message: formatted,
    });

    return formatted;
  }

  async toggleReaction(user, bookingId, messageId, emoji) {
    const normalized = String(emoji || '').trim();
    if (!CHAT_QUICK_REACTIONS.includes(normalized)) {
      throw new BadRequestError('Invalid reaction emoji', 'INVALID_REACTION');
    }

    const booking = await this._getBookingForUser(user.id, bookingId);
    if (!this.canOpenChat(booking.status)) {
      throw new BadRequestError('Chat is not available', 'CHAT_NOT_AVAILABLE');
    }

    const message = await BookingChatMessage.findByPk(messageId);
    if (!message || message.booking_id !== bookingId || message.deleted_at) {
      throw new NotFoundError('Message not found', 'MESSAGE_NOT_FOUND');
    }

    const existing = await BookingChatReaction.findOne({
      where: { message_id: messageId, user_id: user.id },
    });

    if (existing && existing.emoji === normalized) {
      await existing.destroy();
    } else if (existing) {
      await existing.update({ emoji: normalized });
    } else {
      await BookingChatReaction.create({
        message_id: messageId,
        user_id: user.id,
        emoji: normalized,
      });
    }

    const allReactions = await BookingChatReaction.findAll({ where: { message_id: messageId } });
    const grouped = groupReactions(allReactions, user.id);

    pushWsToBoth(booking, user.id, 'chat_reaction', {
      booking_id: bookingId,
      message_id: messageId,
      reactions: grouped,
    });

    return { message_id: messageId, reactions: grouped };
  }

  async markRead(user, bookingId, messageIds = null) {
    const booking = await this._getBookingForUser(user.id, bookingId);
    if (!this.canOpenChat(booking.status)) {
      throw new BadRequestError('Chat is not available', 'CHAT_NOT_AVAILABLE');
    }

    const where = {
      booking_id: bookingId,
      sender_id: { [Op.ne]: user.id },
      read_at: null,
    };
    if (Array.isArray(messageIds) && messageIds.length) {
      where.id = { [Op.in]: messageIds };
    }

    const now = new Date();
    const [updated] = await BookingChatMessage.update({ read_at: now }, { where });

    if (updated > 0) {
      const senderId = this._recipientId(booking, user.id);
      pushWs(senderId, 'chat_read', {
        booking_id: bookingId,
        reader_id: user.id,
        read_at: now.toISOString(),
        message_ids: messageIds || 'all',
      });
    }

    return { marked: updated };
  }

  async sendTyping(user, bookingId, isTyping = true) {
    const booking = await this._getBookingForUser(user.id, bookingId);
    if (!this.canSendMessages(booking.status)) return { ok: true };

    const recipientId = this._recipientId(booking, user.id);
    pushWs(recipientId, 'chat_typing', {
      booking_id: bookingId,
      user_id: user.id,
      is_typing: Boolean(isTyping),
    });
    return { ok: true };
  }

  async getAdminBookingChat(bookingId, query = {}) {
    const limit = Math.min(Math.max(Number(query.limit || 100), 1), 200);
    const booking = await Booking.findByPk(bookingId, {
      attributes: ['id', 'client_id', 'kopartner_id', 'status'],
    });
    if (!booking) throw new NotFoundError('Booking not found', 'BOOKING_NOT_FOUND');

    const [recentRows, totalCount, clientProfile, kpProfile] = await Promise.all([
      BookingChatMessage.findAll({
        where: { booking_id: bookingId },
        order: [['created_at', 'DESC']],
        limit,
      }),
      BookingChatMessage.count({ where: { booking_id: bookingId } }),
      Profile.findOne({ where: { user_id: booking.client_id }, attributes: ['name', 'profile_photo'] }),
      Profile.findOne({ where: { user_id: booking.kopartner_id }, attributes: ['name', 'profile_photo'] }),
    ]);

    const rows = recentRows.reverse();
    const messageIds = rows.map((m) => m.id);
    const senderIds = [...new Set(rows.map((m) => m.sender_id))];

    const [profiles, reactionRows] = await Promise.all([
      senderIds.length
        ? Profile.findAll({
            where: { user_id: { [Op.in]: senderIds } },
            attributes: ['user_id', 'name'],
          })
        : [],
      messageIds.length
        ? BookingChatReaction.findAll({ where: { message_id: { [Op.in]: messageIds } } })
        : [],
    ]);

    const nameMap = Object.fromEntries(profiles.map((p) => [p.user_id, p.name]));
    const reactionsByMsg = {};
    for (const rx of reactionRows) {
      if (!reactionsByMsg[rx.message_id]) reactionsByMsg[rx.message_id] = [];
      reactionsByMsg[rx.message_id].push(rx);
    }

    const s3Keys = [...new Set(
      rows.filter((m) => m.s3_key && !m.deleted_at).map((m) => m.s3_key),
    )];
    const urlMap = {};
    await Promise.all(
      s3Keys.map(async (key) => {
        try {
          urlMap[key] = await generatePresignedUrl(key, 3600);
        } catch (_) {}
      }),
    );

    const formatted = rows.map((m) => {
      const deleted = Boolean(m.deleted_at);
      const imageUrl = deleted
        ? null
        : (m.s3_key ? urlMap[m.s3_key] : m.image_url);
      return {
        id: m.id,
        booking_id: m.booking_id,
        sender_id: m.sender_id,
        sender_name: nameMap[m.sender_id] || 'User',
        sender_role: m.sender_id === booking.client_id ? 'client' : 'kopartner',
        message_type: m.message_type,
        body: deleted ? null : m.body,
        image_url: imageUrl,
        file_name: deleted ? null : m.file_name,
        file_size: deleted ? null : m.file_size,
        mime_type: deleted ? null : m.mime_type,
        latitude: deleted ? null : (m.latitude != null ? Number(m.latitude) : null),
        longitude: deleted ? null : (m.longitude != null ? Number(m.longitude) : null),
        reply_to_id: m.reply_to_id || null,
        created_at: m.created_at,
        edited_at: m.edited_at,
        deleted_at: m.deleted_at,
        read_at: m.read_at,
        is_deleted: deleted,
        is_edited: Boolean(m.edited_at) && !deleted,
        stored_on_s3: Boolean(m.s3_key),
        reactions: groupReactions(reactionsByMsg[m.id] || [], null),
      };
    });

    return {
      booking_id: bookingId,
      booking_status: booking.status,
      message_count: totalCount,
      has_more: totalCount > limit,
      client: {
        id: booking.client_id,
        name: clientProfile?.name || 'Client',
        profile_photo: clientProfile?.profile_photo,
      },
      kopartner: {
        id: booking.kopartner_id,
        name: kpProfile?.name || 'KoPartner',
        profile_photo: kpProfile?.profile_photo,
      },
      messages: formatted,
    };
  }

  async deleteAdminBookingChat(bookingId) {
    const booking = await Booking.findByPk(bookingId);
    if (!booking) throw new NotFoundError('Booking not found', 'BOOKING_NOT_FOUND');

    const messages = await BookingChatMessage.findAll({
      where: { booking_id: bookingId },
      attributes: ['id', 's3_key'],
    });

    for (const msg of messages) {
      if (msg.s3_key) {
        try {
          await deleteFromS3(msg.s3_key);
        } catch (_) {}
      }
    }

    const deleted = await BookingChatMessage.destroy({ where: { booking_id: bookingId } });
    return { deleted, booking_id: bookingId };
  }

  async deleteAdminChatMessage(messageId) {
    const message = await BookingChatMessage.findByPk(messageId);
    if (!message) throw new NotFoundError('Message not found', 'MESSAGE_NOT_FOUND');

    if (message.s3_key) {
      try {
        await deleteFromS3(message.s3_key);
      } catch (_) {}
    }

    await message.destroy();
    return { deleted: true, id: messageId, booking_id: message.booking_id };
  }
}

module.exports = new ChatService();
