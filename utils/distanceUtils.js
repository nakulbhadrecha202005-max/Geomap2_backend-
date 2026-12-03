// Calculate Haversine Distance in meters between two lat/lng coordinates
const haversineDistanceMeters = (lat1, lon1, lat2, lon2) => {
  const R = 6371000; // Earth radius in meters
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);

  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c; // Distance in meters
};

// Calculate minimum distance (meters) from a point to a route line segment AB
const distanceFromRouteSegment = (pLat, pLng, sLat, sLng, eLat, eLng) => {
  const latScale = 111320;
  const avgLatRad = (((sLat + eLat) / 2) * Math.PI) / 180;
  const lngScale = 111320 * Math.cos(avgLatRad);

  const bx = (eLng - sLng) * lngScale;
  const by = (eLat - sLat) * latScale;
  const px = (pLng - sLng) * lngScale;
  const py = (pLat - sLat) * latScale;

  const abLenSq = bx * bx + by * by;
  if (abLenSq === 0) {
    return haversineDistanceMeters(pLat, pLng, sLat, sLng);
  }

  let t = (px * bx + py * by) / abLenSq;
  t = Math.max(0, Math.min(1, t));

  const closestLat = sLat + t * (eLat - sLat);
  const closestLng = sLng + t * (eLng - sLng);

  return haversineDistanceMeters(pLat, pLng, closestLat, closestLng);
};

// Check if user is out of route (threshold: 500 meters)
const isOutOfRoute = (pLat, pLng, sLat, sLng, eLat, eLng, thresholdMeters = 500) => {
  const distance = distanceFromRouteSegment(pLat, pLng, sLat, sLng, eLat, eLng);
  return {
    outOfRoute: distance > thresholdMeters,
    distanceMeters: Math.round(distance)
  };
};

module.exports = {
  haversineDistanceMeters,
  distanceFromRouteSegment,
  isOutOfRoute
};
