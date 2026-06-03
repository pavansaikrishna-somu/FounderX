const express = require('express');
const router = express.Router();
const { protect } = require('../middleware/auth');
const {
  toggleSaveStartup,
  getWatchlist,
  sendInterestRequest,
  getInvestorRequests
} = require('../controllers/investorController');

router.post('/save-startup/:id', protect, toggleSaveStartup);
router.get('/watchlist', protect, getWatchlist);
router.post('/interest-request', protect, sendInterestRequest);
router.get('/requests', protect, getInvestorRequests);

module.exports = router;
