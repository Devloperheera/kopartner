/**
 * Public site content routes
 */

const express = require('express');
const { siteContentController } = require('../controllers/siteContentController');

const router = express.Router();

router.get('/:slug', siteContentController.getPublicPage);

module.exports = router;
