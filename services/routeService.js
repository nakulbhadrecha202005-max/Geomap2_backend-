const Route = require('../models/routeModel');
const LiveLocation = require('../models/liveLocationModel');
const LocationHistory = require('../models/locationHistoryModel');
const { isOutOfRoute, haversineDistanceMeters } = require('../utils/distanceUtils');

// Assign or update route for a family member
const assignRoute = async ({ memberId, startLatitude, startLongitude, endLatitude, endLongitude }) => {
  let route = await Route.findOne({ memberId });
  const now = new Date();

  if (route) {
    route.startLatitude = startLatitude;
    route.startLongitude = startLongitude;
    route.endLatitude = endLatitude;
    route.endLongitude = endLongitude;
    route.status = 'assigned';
    route.assignedAt = now;
    await route.save();
  } else {
    route = await Route.create({
      memberId,
      startLatitude,
      startLongitude,
      endLatitude,
      endLongitude,
      status: 'assigned',
      assignedAt: now
    });
  }

  return route;
};

// Get route for a member
const getMemberRoute = async (memberId) => {
  return await Route.findOne({ memberId });
};

// Update live location, record actual path breadcrumb, and check out-of-route status
const updateLiveLocation = async (memberId, latitude, longitude) => {
  const now = new Date();

  // Update or insert live location
  const liveLocation = await LiveLocation.findOneAndUpdate(
    { memberId },
    { latitude, longitude, updatedAt: now },
    { upsert: true, new: true }
  );

  // Check against assigned route
  const route = await Route.findOne({ memberId });
  let alertStatus = { outOfRoute: false, distanceMeters: 0 };

  // Record actual GPS path point if moved >= 3 meters or first point / new route
  const lastPoint = await LocationHistory.findOne({ memberId }).sort({ recordedAt: -1 });
  const currentRouteId = route ? route._id.toString() : null;
  const lastRouteId = lastPoint && lastPoint.routeId ? lastPoint.routeId.toString() : null;
  const movedMeters = lastPoint
    ? haversineDistanceMeters(lastPoint.latitude, lastPoint.longitude, latitude, longitude)
    : Infinity;

  if (!lastPoint || movedMeters >= 3 || currentRouteId !== lastRouteId) {
    await LocationHistory.create({
      memberId,
      routeId: route ? route._id : null,
      latitude,
      longitude,
      recordedAt: now
    });
  }

  if (route) {
    alertStatus = isOutOfRoute(
      latitude,
      longitude,
      route.startLatitude,
      route.startLongitude,
      route.endLatitude,
      route.endLongitude
    );

    if (alertStatus.outOfRoute) {
      route.status = 'off_route';
    } else {
      route.status = 'active';
    }
    await route.save();
  }

  return { liveLocation, route, alertStatus };
};

// Compute total path distance in meters from chronological points
const calculatePathDistanceMeters = (points) => {
  if (!points || points.length < 2) return 0;
  let total = 0;
  for (let i = 1; i < points.length; i++) {
    total += haversineDistanceMeters(
      points[i - 1].latitude,
      points[i - 1].longitude,
      points[i].latitude,
      points[i].longitude
    );
  }
  return total;
};

// Get chronological location history for a member with optional filters
const getMemberLocationHistory = async (memberId, { scope = 'all', from, to } = {}) => {
  const route = await Route.findOne({ memberId }).lean();
  const query = { memberId };
  const dateFilter = {};

  if (scope === 'current_route' && route && route.assignedAt) {
    dateFilter.$gte = new Date(route.assignedAt);
  }

  if (from) {
    const fromDate = new Date(from);
    if (!Number.isNaN(fromDate.getTime())) {
      if (!dateFilter.$gte || fromDate > dateFilter.$gte) {
        dateFilter.$gte = fromDate;
      }
    }
  }

  if (to) {
    const toDate = new Date(to);
    if (!Number.isNaN(toDate.getTime())) {
      // Include entire end day when YYYY-MM-DD is passed
      if (/^\d{4}-\d{2}-\d{2}$/.test(to)) {
        toDate.setHours(23, 59, 59, 999);
      }
      dateFilter.$lte = toDate;
    }
  }

  if (Object.keys(dateFilter).length > 0) {
    query.recordedAt = dateFilter;
  }

  const points = await LocationHistory.find(query)
    .sort({ recordedAt: 1 })
    .select('latitude longitude recordedAt routeId -_id')
    .lean();

  const totalMeters = calculatePathDistanceMeters(points);

  return {
    route,
    points,
    stats: {
      pointCount: points.length,
      actualDistanceKm: Number((totalMeters / 1000).toFixed(2)),
      startTime: points.length > 0 ? points[0].recordedAt : null,
      endTime: points.length > 0 ? points[points.length - 1].recordedAt : null
    }
  };
};

// Get chronological location histories for all members in a group (used by live map)
const getGroupLocationHistories = async (memberIds) => {
  if (!memberIds || memberIds.length === 0) return {};

  const routes = await Route.find({ memberId: { $in: memberIds } }).lean();
  const routeMap = new Map(routes.map(r => [r.memberId.toString(), r]));

  const allPoints = await LocationHistory.find({ memberId: { $in: memberIds } })
    .sort({ recordedAt: 1 })
    .select('memberId latitude longitude recordedAt -_id')
    .lean();

  const grouped = {};
  for (const id of memberIds) {
    grouped[id.toString()] = [];
  }

  for (const pt of allPoints) {
    const mId = pt.memberId.toString();
    if (!grouped[mId]) grouped[mId] = [];
    grouped[mId].push({
      latitude: pt.latitude,
      longitude: pt.longitude,
      recordedAt: pt.recordedAt
    });
  }

  // Prefer points since current route assignment when available; fall back to full recorded points
  for (const [mId, pts] of Object.entries(grouped)) {
    const route = routeMap.get(mId);
    if (route && route.assignedAt) {
      const assignedTime = new Date(route.assignedAt).getTime();
      const tripPts = pts.filter(p => new Date(p.recordedAt).getTime() >= assignedTime);
      if (tripPts.length > 0) {
        grouped[mId] = tripPts;
      }
    }
  }

  return grouped;
};

// Clear location history for a member
const clearMemberLocationHistory = async (memberId) => {
  await LocationHistory.deleteMany({ memberId });
};

module.exports = {
  assignRoute,
  getMemberRoute,
  updateLiveLocation,
  getMemberLocationHistory,
  getGroupLocationHistories,
  clearMemberLocationHistory
};
