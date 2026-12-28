/**
 * Search Routes
 */

const express = require('express');
const { requireUser } = require('../middleware/auth');
const { validate } = require('../middleware/validation');
const searchController = require('../controllers/searchController');
const { searchValidators } = require('../validators');

const router = express.Router();

// All search routes require authentication
router.use(requireUser);

// ---------- MAIN SEARCH ----------
router.get(
  '/kopartners',
  validate(searchValidators.searchKoPartners),
  searchController.searchKoPartners
);

// ---------- SUGGESTIONS ----------
router.get(
  '/kopartners/suggest',
  searchController.suggestKoPartners
);

// ---------- POPULAR KOPARTNERS ----------
router.get(
  '/kopartners/popular',
  searchController.getPopularKoPartners
);

// ---------- NEARBY KOPARTNERS ----------
router.get(
  '/kopartners/nearby',
  searchController.getNearbyKoPartners
);

// ---------- SERVICES ----------
router.get('/services', searchController.getAvailableServices);
router.get(
  '/services/:service_key/kopartners',
  validate(searchValidators.searchByService),
  searchController.searchByService
);

// ---------- KOPARTNER DETAILS ----------
router.get(
  '/kopartners/:user_id',
  validate(searchValidators.getKoPartnerDetail),
  searchController.getKoPartnerDetails
);

router.get(
  '/kopartners/:user_id/availability',
  validate(searchValidators.getKoPartnerDetail),
  searchController.getKoPartnerAvailability
);

router.get(
  '/kopartners/:user_id/reviews',
  validate(searchValidators.getKoPartnerDetail),
  searchController.getKoPartnerReviews
);

router.get(
  '/kopartners/:user_id/stats',
  validate(searchValidators.getKoPartnerDetail),
  searchController.getKoPartnerStats
);

router.get(
  '/kopartners/:user_id/check-availability',
  validate(searchValidators.checkAvailability),
  searchController.checkAvailability
);

module.exports = router;