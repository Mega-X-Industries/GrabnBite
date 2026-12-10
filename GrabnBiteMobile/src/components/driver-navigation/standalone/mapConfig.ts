// Fallback viewport shown before the app has a GPS position or planned route.
// Once a destination is added, the map fits the route from the device's location.
export const INITIAL_MAP_CENTER = {
  latitude: -29,
  longitude: 24,
};

export const INITIAL_MAP_REGION = {
  ...INITIAL_MAP_CENTER,
  latitudeDelta: 20,
  longitudeDelta: 20,
};

export const INITIAL_MAP_ZOOM = 5;
