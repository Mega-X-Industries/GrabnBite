import { MapRouteData } from './mapRoutes';

export interface RouteInstruction {
  id: string;
  instruction: string;
  roadName: string;
  distanceMeters: number;
  durationSeconds: number;
  coordinate: {
    latitude: number;
    longitude: number;
  };
  maneuverType: string;
  maneuverModifier?: string;
}

export interface DrivingRouteResult {
  coordinates: {
    latitude: number;
    longitude: number;
  }[];
  distanceMeters: number;
  durationSeconds: number;
  instructions: RouteInstruction[];
}

interface OsrmManeuver {
  type: string;
  modifier?: string;
  location: [number, number];
  exit?: number;
}

interface OsrmStep {
  distance: number;
  duration: number;
  name?: string;
  maneuver: OsrmManeuver;
}

interface OsrmRouteResponse {
  code: string;
  message?: string;
  routes?: {
    distance: number;
    duration: number;
    geometry: {
      coordinates: [number, number][];
    };
    legs: {
      steps: OsrmStep[];
    }[];
  }[];
}

function describeManeuver(maneuver: OsrmManeuver, roadName: string): string {
  const direction = maneuver.modifier?.replace(/_/g, ' ');
  const road = roadName ? ` onto ${roadName}` : '';

  switch (maneuver.type) {
    case 'depart':
      return roadName ? `Head out on ${roadName}` : 'Head out';
    case 'arrive':
      return 'You have arrived at your destination';
    case 'turn':
      return `Turn ${direction || 'ahead'}${road}`;
    case 'new name':
      return roadName ? `Continue onto ${roadName}` : 'Continue';
    case 'continue':
      return roadName ? `Continue on ${roadName}` : 'Continue straight';
    case 'merge':
      return `Merge ${direction || ''}${road}`.trim();
    case 'fork':
      return `Keep ${direction || 'straight'} at the fork${road}`;
    case 'end of road':
      return `At the end of the road, turn ${direction || 'ahead'}${road}`;
    case 'roundabout':
    case 'rotary':
      return maneuver.exit
        ? `At the roundabout, take exit ${maneuver.exit}${road}`
        : `Enter the roundabout${road}`;
    case 'on ramp':
      return `Take the ramp ${direction || ''}${road}`.trim();
    case 'off ramp':
      return `Take the exit ${direction || ''}${road}`.trim();
    case 'notification':
      return roadName ? `Continue towards ${roadName}` : 'Continue';
    default:
      return roadName ? `Continue on ${roadName}` : 'Continue along the route';
  }
}

export async function getDrivingRoute(
  route: MapRouteData,
  signal?: AbortSignal,
): Promise<DrivingRouteResult> {
  if (route.coordinates.length < 2) {
    throw new Error('A route requires at least two waypoints.');
  }

  const coordinates = route.coordinates
    .map((coordinate) => `${coordinate.longitude},${coordinate.latitude}`)
    .join(';');

  const url =
    `https://router.project-osrm.org/route/v1/driving/${coordinates}` +
    '?overview=full&geometries=geojson&steps=true';

  const response = await fetch(url, { signal });

  if (!response.ok) {
    throw new Error(`Routing service returned HTTP ${response.status}.`);
  }

  const data = (await response.json()) as OsrmRouteResponse;

  if (data.code !== 'Ok' || !data.routes?.length) {
    throw new Error(data.message || 'No driving route was found.');
  }

  const bestRoute = data.routes[0];
  const instructions = (bestRoute.legs || []).flatMap((leg, legIndex) =>
    leg.steps.map((step, stepIndex) => {
      const roadName = step.name?.trim() || '';
      return {
        id: `leg-${legIndex}-step-${stepIndex}`,
        instruction: describeManeuver(step.maneuver, roadName),
        roadName,
        distanceMeters: step.distance,
        durationSeconds: step.duration,
        coordinate: {
          latitude: step.maneuver.location[1],
          longitude: step.maneuver.location[0],
        },
        maneuverType: step.maneuver.type,
        maneuverModifier: step.maneuver.modifier,
      };
    }),
  );

  return {
    coordinates: bestRoute.geometry.coordinates.map(([longitude, latitude]) => ({
      latitude,
      longitude,
    })),
    distanceMeters: bestRoute.distance,
    durationSeconds: bestRoute.duration,
    instructions,
  };
}
