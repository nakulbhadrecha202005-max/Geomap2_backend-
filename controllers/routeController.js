const Group = require('../models/groupModel');
const Route = require('../models/routeModel');
const LiveLocation = require('../models/liveLocationModel');
const User = require('../models/userModel');
const routeService = require('../services/routeService');

// Helper: verify member belongs to admin's group
const isMemberInAdminGroup = async (adminId, memberId) => {
  const group = await Group.findOne({ adminId });
  if (!group) return false;
  return group.members.some(id => id.toString() === memberId.toString());
};

// GET /routes - Admin Route Assignment Page
const renderRoutesPage = async (req, res) => {
  try {
    const group = await Group.findOne({ adminId: req.user._id }).populate('members', 'name email');
    const members = group ? group.members : [];
    
    const selectedMemberId = req.query.memberId || (members.length > 0 ? members[0]._id : null);
    let assignedRoute = null;

    if (selectedMemberId) {
      assignedRoute = await Route.findOne({ memberId: selectedMemberId });
    }

    res.render('routes', {
      title: 'Assign Route - Guardian System',
      members,
      selectedMemberId,
      assignedRoute,
      error: null,
      success: null
    });
  } catch (error) {
    res.status(500).render('error', { title: 'Route Error', message: error.message });
  }
};

// POST /routes/assign - Save Assigned Route
const handleAssignRoute = async (req, res) => {
  try {
    const { memberId, startLatitude, startLongitude, endLatitude, endLongitude } = req.body;

    if (!memberId || !startLatitude || !startLongitude || !endLatitude || !endLongitude) {
      throw new Error('Please provide member selection and all start/end coordinates.');
    }

    const authorized = await isMemberInAdminGroup(req.user._id, memberId);
    if (!authorized) {
      throw new Error('Selected member does not belong to your family group.');
    }

    const assignedRoute = await routeService.assignRoute({
      memberId,
      startLatitude: parseFloat(startLatitude),
      startLongitude: parseFloat(startLongitude),
      endLatitude: parseFloat(endLatitude),
      endLongitude: parseFloat(endLongitude)
    });

    const group = await Group.findOne({ adminId: req.user._id }).populate('members');

    res.render('routes', {
      title: 'Assign Route - Guardian System',
      members: group ? group.members : [],
      selectedMemberId: memberId,
      assignedRoute,
      error: null,
      success: 'Route assigned successfully!'
    });
  } catch (error) {
    const group = await Group.findOne({ adminId: req.user._id }).populate('members');
    res.render('routes', {
      title: 'Assign Route - Guardian System',
      members: group ? group.members : [],
      selectedMemberId: req.body.memberId,
      assignedRoute: null,
      error: error.message,
      success: null
    });
  }
};

// GET /my-route - Member View Assigned Route
const renderMemberRoutePage = async (req, res) => {
  try {
    const assignedRoute = await Route.findOne({ memberId: req.user._id });
    const liveLocation = await LiveLocation.findOne({ memberId: req.user._id });

    res.render('my-route', {
      title: 'My Assigned Route - Guardian System',
      assignedRoute,
      liveLocation
    });
  } catch (error) {
    res.status(500).render('error', { title: 'Route Error', message: error.message });
  }
};

// GET /share-location - Member Share Location Page
const renderShareLocationPage = async (req, res) => {
  try {
    const assignedRoute = await Route.findOne({ memberId: req.user._id });
    const liveLocation = await LiveLocation.findOne({ memberId: req.user._id });

    res.render('share-location', {
      title: 'Share Location - Guardian System',
      assignedRoute,
      liveLocation
    });
  } catch (error) {
    res.status(500).render('error', { title: 'Location Error', message: error.message });
  }
};

// GET /tracking - Admin Live Tracking Map
const renderLiveTrackingPage = async (req, res) => {
  try {
    const group = await Group.findOne({ adminId: req.user._id }).populate('members', 'name email');
    res.render('tracking', {
      title: 'Live Tracking Map - Guardian System',
      group,
      members: group ? group.members : []
    });
  } catch (error) {
    res.status(500).render('error', { title: 'Tracking Error', message: error.message });
  }
};

// GET /history - Admin Member Route History Page
const renderHistoryPage = async (req, res) => {
  try {
    const group = await Group.findOne({ adminId: req.user._id }).populate('members', 'name email');
    const members = group ? group.members : [];
    const selectedMemberId = req.query.memberId || (members.length > 0 ? members[0]._id : null);

    res.render('history', {
      title: 'Member Map History - Guardian System',
      group,
      members,
      selectedMemberId
    });
  } catch (error) {
    res.status(500).render('error', { title: 'History Error', message: error.message });
  }
};

// POST /api/location/update - JSON API endpoint for Live GPS updates
const apiUpdateLocation = async (req, res) => {
  try {
    const lat = parseFloat(req.body.latitude);
    const lng = parseFloat(req.body.longitude);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
      return res.status(400).json({ success: false, message: 'Valid Latitude and Longitude are required.' });
    }

    const result = await routeService.updateLiveLocation(req.user._id, lat, lng);

    return res.json({
      success: true,
      data: result.liveLocation,
      routeStatus: result.route ? result.route.status : 'no_route',
      alert: result.alertStatus
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

// GET /api/location/group-locations - JSON API endpoint for Admin live map polling
const apiGetGroupLocations = async (req, res) => {
  try {
    const group = await Group.findOne({ adminId: req.user._id });
    if (!group) {
      return res.json({ success: true, locations: [], routes: [], histories: {} });
    }

    const memberIds = group.members;
    const [locations, routes, histories] = await Promise.all([
      LiveLocation.find({ memberId: { $in: memberIds } }).populate('memberId', 'name email'),
      Route.find({ memberId: { $in: memberIds } }),
      routeService.getGroupLocationHistories(memberIds)
    ]);

    return res.json({
      success: true,
      locations,
      routes,
      histories
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

// GET /api/location/history/:memberId - JSON API endpoint for Member actual path history
const apiGetMemberHistory = async (req, res) => {
  try {
    const { memberId } = req.params;
    const isSelf = req.user._id.toString() === memberId.toString();
    const isAdminAuthorized = req.user.role === 'admin' && await isMemberInAdminGroup(req.user._id, memberId);

    if (!isSelf && !isAdminAuthorized) {
      return res.status(403).json({ success: false, message: 'Access denied for this member history.' });
    }

    const { scope, from, to } = req.query;
    const [historyData, liveLocation, member] = await Promise.all([
      routeService.getMemberLocationHistory(memberId, { scope, from, to }),
      LiveLocation.findOne({ memberId }).lean(),
      User.findById(memberId).select('name email').lean()
    ]);

    return res.json({
      success: true,
      member,
      route: historyData.route,
      liveLocation,
      points: historyData.points,
      stats: historyData.stats
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

// DELETE /api/location/history/:memberId - Clear recorded path history for a member
const apiClearMemberHistory = async (req, res) => {
  try {
    const { memberId } = req.params;
    const authorized = await isMemberInAdminGroup(req.user._id, memberId);
    if (!authorized) {
      return res.status(403).json({ success: false, message: 'Access denied for this member.' });
    }

    await routeService.clearMemberLocationHistory(memberId);
    return res.json({ success: true, message: 'Location history cleared.' });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

module.exports = {
  renderRoutesPage,
  handleAssignRoute,
  renderMemberRoutePage,
  renderShareLocationPage,
  renderLiveTrackingPage,
  renderHistoryPage,
  apiUpdateLocation,
  apiGetGroupLocations,
  apiGetMemberHistory,
  apiClearMemberHistory
};
