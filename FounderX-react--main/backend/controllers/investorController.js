const Startup = require('../models/Startup');
const InvestmentRequest = require('../models/InvestmentRequest');
const Notification = require('../models/Notification');

// @desc    Toggle save/unsave a startup to investor's watchlist
// @route   POST /api/investor/save-startup/:id
// @access  Private
exports.toggleSaveStartup = async (req, res) => {
  try {
    const { id: startupId } = req.params;
    const investorId = req.user.id;

    const startup = await Startup.findById(startupId);
    if (!startup) {
      return res.status(404).json({ success: false, error: 'Startup not found' });
    }

    const saveIndex = startup.saves.findIndex(save => 
      save.userId.toString() === investorId.toString()
    );

    let isSaved;
    if (saveIndex > -1) {
      // Unsaving
      startup.saves.splice(saveIndex, 1);
      isSaved = false;
    } else {
      // Saving
      startup.saves.push({ userId: investorId });
      isSaved = true;
    }

    await startup.save();

    res.status(200).json({
      success: true,
      data: { isSaved }
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, error: 'Server Error' });
  }
};

// @desc    Get investor's watchlist
// @route   GET /api/investor/watchlist
// @access  Private
exports.getWatchlist = async (req, res) => {
  try {
    const investorId = req.user.id;

    const savedStartups = await Startup.find({
      'saves.userId': investorId
    }).populate('founderId', 'name email profileImage');

    res.status(200).json({
      success: true,
      data: savedStartups
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, error: 'Server Error' });
  }
};

// @desc    Send interest request to startup founder
// @route   POST /api/investor/interest-request
// @access  Private
exports.sendInterestRequest = async (req, res) => {
  try {
    const { startupId, message, investmentRange } = req.body;
    const investorId = req.user.id;

    const startup = await Startup.findById(startupId);
    if (!startup) {
      return res.status(404).json({ success: false, error: 'Startup not found' });
    }

    // Check for duplicate request
    const existingRequest = await InvestmentRequest.findOne({
      startupId,
      investorId
    });
    if (existingRequest) {
      return res.status(400).json({ success: false, error: 'Interest request already sent' });
    }

    // Create investment request
    const interestRequest = await InvestmentRequest.create({
      startupId,
      investorId,
      founderId: startup.founderId,
      message,
      investmentRange,
      status: 'pending'
    });

    // Increment investor interest count on startup
    startup.metrics.investorInterest += 1;
    await startup.save();

    // Create notification for founder
    const io = req.app.get('io');
    const notification = await Notification.create({
      recipient: startup.founderId,
      sender: investorId,
      type: 'investment_request',
      entityId: interestRequest._id,
      entityType: 'InvestmentRequest',
      content: message
    });

    // Emit real-time notification
    if (io) {
      io.to(startup.founderId.toString()).emit('new_notification', notification);
    }

    res.status(201).json({
      success: true,
      data: interestRequest
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, error: 'Server Error' });
  }
};

// @desc    Get investor's sent interest requests
// @route   GET /api/investor/requests
// @access  Private
exports.getInvestorRequests = async (req, res) => {
  try {
    const investorId = req.user.id;

    const requests = await InvestmentRequest.find({ investorId })
      .populate('startupId', 'name logo')
      .sort('-createdAt');

    res.status(200).json({
      success: true,
      data: requests
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, error: 'Server Error' });
  }
};
