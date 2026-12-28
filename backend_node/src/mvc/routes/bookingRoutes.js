/**
 * Booking Routes
 */

const express = require('express');
const { requireUser, requireAdmin, can } = require('../middleware/auth');
const { validate } = require('../middleware/validation');
const bookingController = require('../controllers/bookingController');
const chatController = require('../controllers/chatController');
const { bookingValidators } = require('../validators');
const { upload, uploadChatImage, uploadChatFile, handleMulterError } = require('../middleware/upload');

const router = express.Router();

// All booking routes require authentication
router.use(requireUser);

// ---------- MY BOOKINGS ----------
router.get('/my', bookingController.getMyBookings);

// ---------- CHAT (before :booking_id to avoid conflicts) ----------
router.get('/chat/unread', chatController.getUnreadSummary);
router.get('/:booking_id/chat', chatController.getChatMeta);
router.get('/:booking_id/chat/messages/since', chatController.getMessagesSince);
router.get('/:booking_id/chat/messages', chatController.getMessages);
router.post('/:booking_id/chat/messages', chatController.sendMessage);
router.put('/:booking_id/chat/messages/:message_id', chatController.editMessage);
router.delete('/:booking_id/chat/messages/:message_id', chatController.deleteMessage);
router.post('/:booking_id/chat/messages/:message_id/reactions', chatController.toggleReaction);
router.post(
  '/:booking_id/chat/image',
  uploadChatImage.single('image'),
  handleMulterError,
  chatController.sendImage
);
router.post(
  '/:booking_id/chat/file',
  uploadChatFile.single('file'),
  handleMulterError,
  chatController.sendFile
);
router.post('/:booking_id/chat/location', chatController.sendLocation);
router.post('/:booking_id/chat/read', chatController.markRead);
router.post('/:booking_id/chat/typing', chatController.typing);

// ---------- BOOKING BY ID ----------
router.get('/:booking_id', bookingController.getBookingById);

// ---------- BOOKING ACTIONS ----------
router.post(
  '/:booking_id/accept',
  bookingController.acceptBooking
);

router.post(
  '/:booking_id/reject',
  validate(bookingValidators.rejectBooking),
  bookingController.rejectBooking
);

router.post(
  '/:booking_id/complete',
  validate(bookingValidators.completeBooking),
  bookingController.completeBooking
);

router.post(
  '/:booking_id/review-client',
  validate(bookingValidators.completeBooking),
  bookingController.reviewClient
);

router.post(
  '/:booking_id/cancel',
  bookingController.cancelBooking
);

// ✅ NEW: OTP ROUTES
// Send OTP to Client
router.post(
  '/:booking_id/send-otp',
  bookingController.sendOtp
);

// Verify OTP and Start Service
router.post(
  '/:booking_id/verify-otp',
  bookingController.verifyOtp
);

// ---------- BOOKING STATS ----------
router.get('/stats/kopartner', bookingController.getKoPartnerStats);
router.get('/stats/client', bookingController.getClientStats);

// ---------- ASSIGN BOOKING (uses payment credit) ----------
router.post(
  '/assign',
  validate(bookingValidators.assignBooking),
  bookingController.assignBooking
);

// ---------- ADMIN ROUTES ----------
// Check expired bookings (can be called by cron or admin)
router.post(
  '/check-expired',
  requireAdmin,
  can('bookings.complete'),
  bookingController.checkExpiredBookings
);

module.exports = router;