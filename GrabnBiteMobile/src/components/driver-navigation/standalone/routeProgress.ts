export interface RouteCoordinate {
  latitude: number;
  longitude: number;
}

export interface RouteProgress {
  distanceTravelledMeters: number;
  distanceRemainingMeters: number;
  progressFraction: number;
  nearestCoordinate: RouteCoordinate;
  distanceFromRouteMeters: number;
}

const EARTH_RADIUS_METERS = 6371000;

function toRadians(degrees: number): number {
  return (degrees * Math.PI) / 180;
}

function distanceBetween(first: RouteCoordinate, second: RouteCoordinate): number {
  const firstLatitude = toRadians(first.latitude);
  const secondLatitude = toRadians(second.latitude);
  const latitudeDifference = toRadians(second.latitude - first.latitude);
  const longitudeDifference = toRadians(second.longitude - first.longitude);
  const haversine =
    Math.sin(latitudeDifference / 2) ** 2 +
    Math.cos(firstLatitude) *
      Math.cos(secondLatitude) *
      Math.sin(longitudeDifference / 2) ** 2;
  return 2 * EARTH_RADIUS_METERS * Math.atan2(Math.sqrt(haversine), Math.sqrt(1 - haversine));
}

export function calculateRouteProgress(
  currentLocation: RouteCoordinate,
  routeCoordinates: RouteCoordinate[],
): RouteProgress | null {
  if (routeCoordinates.length < 2) return null;

  const segmentLengths: number[] = [];
  const cumulativeDistances: number[] = [0];

  for (let index = 0; index < routeCoordinates.length - 1; index += 1) {
    const segmentLength = distanceBetween(routeCoordinates[index], routeCoordinates[index + 1]);
    segmentLengths.push(segmentLength);
    cumulativeDistances.push(cumulativeDistances[index] + segmentLength);
  }

  const totalDistance = cumulativeDistances[cumulativeDistances.length - 1];
  if (totalDistance <= 0) return null;

  const referenceLatitude = toRadians(currentLocation.latitude);
  const longitudeScale = Math.cos(referenceLatitude);
  const project = (coordinate: RouteCoordinate) => ({
    x: toRadians(coordinate.longitude - currentLocation.longitude) * longitudeScale * EARTH_RADIUS_METERS,
    y: toRadians(coordinate.latitude - currentLocation.latitude) * EARTH_RADIUS_METERS,
  });

  let bestDistance = Number.POSITIVE_INFINITY;
  let bestTravelledDistance = 0;
  let nearestCoordinate = routeCoordinates[0];

  for (let index = 0; index < routeCoordinates.length - 1; index += 1) {
    const start = project(routeCoordinates[index]);
    const end = project(routeCoordinates[index + 1]);
    const segmentX = end.x - start.x;
    const segmentY = end.y - start.y;
    const segmentLengthSquared = segmentX * segmentX + segmentY * segmentY;
    const projection = segmentLengthSquared === 0
      ? 0
      : Math.max(0, Math.min(1, -(start.x * segmentX + start.y * segmentY) / segmentLengthSquared));
    const projectedX = start.x + projection * segmentX;
    const projectedY = start.y + projection * segmentY;
    const distanceFromRoute = Math.hypot(projectedX, projectedY);

    if (distanceFromRoute < bestDistance) {
      bestDistance = distanceFromRoute;
      const segmentLength = segmentLengths[index];
      bestTravelledDistance = cumulativeDistances[index] + segmentLength * projection;
      nearestCoordinate = {
        latitude: routeCoordinates[index].latitude +
          (routeCoordinates[index + 1].latitude - routeCoordinates[index].latitude) * projection,
        longitude: routeCoordinates[index].longitude +
          (routeCoordinates[index + 1].longitude - routeCoordinates[index].longitude) * projection,
      };
    }
  }

  const distanceTravelledMeters = Math.min(totalDistance, Math.max(0, bestTravelledDistance));
  const distanceRemainingMeters = Math.max(0, totalDistance - distanceTravelledMeters);

  return {
    distanceTravelledMeters,
    distanceRemainingMeters,
    progressFraction: distanceTravelledMeters / totalDistance,
    nearestCoordinate,
    distanceFromRouteMeters: bestDistance,
  };
}

/**
 * Finds the distance from the route start to the closest point on the route
 * to the supplied coordinate. This lets navigation estimate distance to a
 * manoeuvre using the same route geometry as overall progress.
 */
export function calculateDistanceAlongRoute(
  target: RouteCoordinate,
  routeCoordinates: RouteCoordinate[],
): number {
  if (routeCoordinates.length < 2) return 0;

  const segmentLengths: number[] = [];
  const cumulativeDistances: number[] = [0];
  for (let index = 0; index < routeCoordinates.length - 1; index += 1) {
    const segmentLength = distanceBetween(routeCoordinates[index], routeCoordinates[index + 1]);
    segmentLengths.push(segmentLength);
    cumulativeDistances.push(cumulativeDistances[index] + segmentLength);
  }

  const referenceLatitude = toRadians(target.latitude);
  const longitudeScale = Math.cos(referenceLatitude);
  const project = (coordinate: RouteCoordinate) => ({
    x: toRadians(coordinate.longitude - target.longitude) * longitudeScale * EARTH_RADIUS_METERS,
    y: toRadians(coordinate.latitude - target.latitude) * EARTH_RADIUS_METERS,
  });

  let bestDistance = Number.POSITIVE_INFINITY;
  let bestDistanceAlongRoute = 0;

  for (let index = 0; index < routeCoordinates.length - 1; index += 1) {
    const start = project(routeCoordinates[index]);
    const end = project(routeCoordinates[index + 1]);
    const segmentX = end.x - start.x;
    const segmentY = end.y - start.y;
    const segmentLengthSquared = segmentX * segmentX + segmentY * segmentY;
    const projection = segmentLengthSquared === 0
      ? 0
      : Math.max(0, Math.min(1, -(start.x * segmentX + start.y * segmentY) / segmentLengthSquared));
    const projectedX = start.x + projection * segmentX;
    const projectedY = start.y + projection * segmentY;
    const distance = Math.hypot(projectedX, projectedY);

    if (distance < bestDistance) {
      bestDistance = distance;
      bestDistanceAlongRoute = cumulativeDistances[index] + segmentLengths[index] * projection;
    }
  }

  return bestDistanceAlongRoute;
}
