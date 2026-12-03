const Group = require('../models/groupModel');
const User = require('../models/userModel');
const Route = require('../models/routeModel');
const LiveLocation = require('../models/liveLocationModel');

// GET /dashboard - Main Dashboard Controller
const renderDashboard = async (req, res) => {
  try {
    const user = req.user;
    let group = null;
    let groups = [];
    let members = [];
    let activeRoutes = 0;
    let activeAlerts = 0;

    if (user.role === 'admin') {
      // Find admin's group
      group = await Group.findOne({ adminId: user._id }).populate('members', 'name email role');
      if (group) {
        groups = [group];
        members = group.members || [];
        const memberIds = members.map(m => m._id);
        
        // Count active routes & alerts
        activeRoutes = await Route.countDocuments({ memberId: { $in: memberIds }, status: { $in: ['assigned', 'active'] } });
        activeAlerts = await Route.countDocuments({ memberId: { $in: memberIds }, status: 'off_route' });
      }
    } else {
      // Find all groups this member belongs to (supports multi-group membership)
      const groupQuery = [{ members: user._id }];
      if (Array.isArray(user.groupIds) && user.groupIds.length > 0) {
        groupQuery.push({ _id: { $in: user.groupIds } });
      }
      if (user.groupId) {
        groupQuery.push({ _id: user.groupId });
      }
      groups = await Group.find({ $or: groupQuery }).populate('adminId', 'name email');
      group = groups[0] || null;
    }

    res.render('dashboard', {
      title: 'Dashboard - Family Guardian',
      user,
      group,
      groups,
      members,
      activeRoutes,
      activeAlerts
    });
  } catch (error) {
    res.status(500).render('error', {
      title: 'Dashboard Error',
      message: error.message
    });
  }
};

module.exports = {
  renderDashboard
};
