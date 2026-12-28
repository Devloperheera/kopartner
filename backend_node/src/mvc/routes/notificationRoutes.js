/**
 * In-app Notification Routes
 * Base: /api/v1/notifications
 */

const express = require('express');
const { requireUser } = require('../middleware/auth');
const notificationController = require('../controllers/notificationController');

const router = express.Router();

router.use(requireUser);

// Static paths BEFORE :id
router.get('/unread-count', notificationController.unreadCount);
router.post('/read-all', notificationController.markAllRead);
router.delete('/', notificationController.deleteAll);

router.get('/', notificationController.list);
router.post('/:id/read', notificationController.markRead);
router.delete('/:id', notificationController.deleteOne);

module.exports = router;
