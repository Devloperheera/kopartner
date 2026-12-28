/**
 * Booking Chat Controller
 */

const chatService = require('../services/chatService');
const { success, created } = require('../utils/responses');

class ChatController {
  async getUnreadSummary(req, res, next) {
    try {
      const summary = await chatService.getUnreadSummary(req.user.id);
      return success(res, { unread: summary }, 'Unread chat summary');
    } catch (error) {
      next(error);
    }
  }

  async getChatMeta(req, res, next) {
    try {
      const meta = await chatService.getChatMeta(req.user, req.params.booking_id);
      return success(res, meta, 'Chat meta fetched');
    } catch (error) {
      next(error);
    }
  }

  async getMessages(req, res, next) {
    try {
      const result = await chatService.getMessages(req.user, req.params.booking_id, req.query);
      return success(res, result, 'Messages fetched');
    } catch (error) {
      next(error);
    }
  }

  async getMessagesSince(req, res, next) {
    try {
      const result = await chatService.getMessagesSince(
        req.user,
        req.params.booking_id,
        req.query.since
      );
      return success(res, result, 'New messages fetched');
    } catch (error) {
      next(error);
    }
  }

  async sendMessage(req, res, next) {
    try {
      const message = await chatService.sendTextMessage(
        req.user,
        req.params.booking_id,
        req.body.body || req.body.message,
        req.body.reply_to_id || null
      );
      return created(res, { message }, 'Message sent');
    } catch (error) {
      next(error);
    }
  }

  async sendImage(req, res, next) {
    try {
      const message = await chatService.sendImageMessage(
        req.user,
        req.params.booking_id,
        req.file,
        {
          caption: req.body.caption,
          replyToId: req.body.reply_to_id || null,
        }
      );
      return created(res, { message }, 'Image sent');
    } catch (error) {
      next(error);
    }
  }

  async sendFile(req, res, next) {
    try {
      const message = await chatService.sendFileMessage(
        req.user,
        req.params.booking_id,
        req.file,
        {
          caption: req.body.caption,
          replyToId: req.body.reply_to_id || null,
        }
      );
      return created(res, { message }, 'File sent');
    } catch (error) {
      next(error);
    }
  }

  async sendLocation(req, res, next) {
    try {
      const message = await chatService.sendLocationMessage(
        req.user,
        req.params.booking_id,
        {
          latitude: req.body.latitude,
          longitude: req.body.longitude,
          addressLabel: req.body.address_label || req.body.label || null,
          replyToId: req.body.reply_to_id || null,
        }
      );
      return created(res, { message }, 'Location shared');
    } catch (error) {
      next(error);
    }
  }

  async editMessage(req, res, next) {
    try {
      const message = await chatService.editMessage(
        req.user,
        req.params.booking_id,
        req.params.message_id,
        req.body.body
      );
      return success(res, { message }, 'Message updated');
    } catch (error) {
      next(error);
    }
  }

  async deleteMessage(req, res, next) {
    try {
      const message = await chatService.deleteMessage(
        req.user,
        req.params.booking_id,
        req.params.message_id
      );
      return success(res, { message }, 'Message deleted');
    } catch (error) {
      next(error);
    }
  }

  async toggleReaction(req, res, next) {
    try {
      const result = await chatService.toggleReaction(
        req.user,
        req.params.booking_id,
        req.params.message_id,
        req.body.emoji
      );
      return success(res, result, 'Reaction updated');
    } catch (error) {
      next(error);
    }
  }

  async markRead(req, res, next) {
    try {
      const result = await chatService.markRead(
        req.user,
        req.params.booking_id,
        req.body.message_ids
      );
      return success(res, result, 'Messages marked read');
    } catch (error) {
      next(error);
    }
  }

  async typing(req, res, next) {
    try {
      const result = await chatService.sendTyping(
        req.user,
        req.params.booking_id,
        req.body.is_typing !== false
      );
      return success(res, result, 'Typing sent');
    } catch (error) {
      next(error);
    }
  }

  async getAdminBookingChat(req, res, next) {
    try {
      const data = await chatService.getAdminBookingChat(req.params.booking_id, req.query);
      return success(res, data, 'Booking chat fetched');
    } catch (error) {
      next(error);
    }
  }

  async deleteAdminBookingChat(req, res, next) {
    try {
      const result = await chatService.deleteAdminBookingChat(req.params.booking_id);
      return success(res, result, 'Booking chat deleted');
    } catch (error) {
      next(error);
    }
  }

  async deleteAdminChatMessage(req, res, next) {
    try {
      const result = await chatService.deleteAdminChatMessage(req.params.message_id);
      return success(res, result, 'Chat message deleted');
    } catch (error) {
      next(error);
    }
  }
}

module.exports = new ChatController();
