import { useEffect, useRef, useState } from 'react';
import * as Location from 'expo-location';
import type { LocationSearchResult } from './locationSearchService';
import { searchLocations } from './locationSearchService';
import type { MapMarkerData } from './mapMarkers';
import type { MapRouteData } from './mapRoutes';
import { getDrivingRoute } from './routingService';
import type { DrivingRouteResult } from './routingService';

interface RouteCoordinate {
  latitude: number;
  longitude: number;
}

export function useRoutePlanner(initialDestination?: MapMarkerData) {
  const [stops, setStops] = useState<MapMarkerData[]>(() => initialDestination ? [initialDestination] : []);
  const [routeOrigin, setRouteOrigin] = useState<RouteCoordinate | null>(null);
  const [roadRoute, setRoadRoute] = useState<DrivingRouteResult | null>(null);
  const [routeStatus, setRouteStatus] = useState('Search for a destination to plan your route.');
  const [isRouting, setIsRouting] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<LocationSearchResult[]>([]);
  const [searchStatus, setSearchStatus] = useState('');
  const [isSearching, setIsSearching] = useState(false);
  const searchControllerRef = useRef<AbortController | null>(null);
  const routeControllerRef = useRef<AbortController | null>(null);
  const lastSearchStartedAtRef = useRef(0);

  useEffect(() => {
    if (stops.length === 0) {
      routeControllerRef.current?.abort();
      setRouteOrigin(null);
      setRoadRoute(null);
      setRouteStatus('Search for a destination to plan your route.');
      setIsRouting(false);
      return;
    }

    const controller = new AbortController();
    routeControllerRef.current?.abort();
    routeControllerRef.current = controller;
    setIsRouting(true);
    setRoadRoute(null);
    setRouteOrigin(null);
    setRouteStatus('Getting your current location…');

    const debounce = setTimeout(async () => {
      try {
        const permission = await Location.requestForegroundPermissionsAsync();
        if (controller.signal.aborted) return;
        if (permission.status !== 'granted') {
          setRouteStatus('Location permission is required to plan a route from your current location.');
          setIsRouting(false);
          return;
        }

        const position = await Location.getCurrentPositionAsync({
          accuracy: Location.Accuracy.Balanced,
        });
        if (controller.signal.aborted) return;

        const origin = {
          latitude: position.coords.latitude,
          longitude: position.coords.longitude,
        };
        setRouteOrigin(origin);

        const route: MapRouteData = {
          id: 'planned-route',
          title: 'Planned route',
          description: 'A driving route from your current location through your selected destinations.',
          coordinates: [origin, ...stops.map((stop) => stop.coordinate)],
        };

        setRouteStatus('Calculating driving route…');
        const result = await getDrivingRoute(route, controller.signal);
        if (controller.signal.aborted) return;
        setRoadRoute(result);
        setRouteStatus('Route calculated from your current location');
      } catch (error) {
        if (controller.signal.aborted) return;
        const message = error instanceof Error ? error.message : 'Unknown routing error';
        setRoadRoute(null);
        setRouteStatus(`Route unavailable · ${message}`);
        console.error('StandaloneMap: routing error', error);
      } finally {
        if (!controller.signal.aborted) setIsRouting(false);
      }
    }, 500);

    return () => {
      clearTimeout(debounce);
      controller.abort();
      if (routeControllerRef.current === controller) routeControllerRef.current = null;
    };
  }, [stops]);

  useEffect(() => () => searchControllerRef.current?.abort(), []);

  const searchForLocations = async () => {
    searchControllerRef.current?.abort();
    const controller = new AbortController();
    searchControllerRef.current = controller;
    setIsSearching(true);
    setSearchResults([]);
    setSearchStatus('Searching OpenStreetMap…');

    try {
      const waitMilliseconds = Math.max(
        0,
        1100 - (Date.now() - lastSearchStartedAtRef.current),
      );
      if (waitMilliseconds > 0) {
        await new Promise((resolve) => setTimeout(resolve, waitMilliseconds));
      }
      if (controller.signal.aborted) return;
      lastSearchStartedAtRef.current = Date.now();

      const results = await searchLocations(searchQuery, controller.signal);
      if (controller.signal.aborted) return;
      setSearchResults(results);
      setSearchStatus(results.length ? `${results.length} places found` : 'No matching places found.');
    } catch (error) {
      if (controller.signal.aborted) return;
      const message = error instanceof Error ? error.message : 'Location search failed.';
      setSearchStatus(message);
    } finally {
      if (!controller.signal.aborted) setIsSearching(false);
    }
  };

  const rerouteFromCurrentLocation = async (currentLocation: RouteCoordinate) => {
    if (stops.length === 0) {
      throw new Error('Add a destination before recalculating the route.');
    }

    routeControllerRef.current?.abort();
    const controller = new AbortController();
    routeControllerRef.current = controller;
    const reroute: MapRouteData = {
      id: 'automatic-reroute',
      title: 'Updated route',
      description: 'A driving route recalculated from your current location through the remaining destinations.',
      coordinates: [currentLocation, ...stops.map((stop) => stop.coordinate)],
    };

    setIsRouting(true);
    setRouteOrigin(currentLocation);
    setRouteStatus('Recalculating route from your current location…');
    try {
      const result = await getDrivingRoute(reroute, controller.signal);
      if (controller.signal.aborted) return;
      setRoadRoute(result);
      setRouteStatus('Route automatically updated');
    } catch (error) {
      if (controller.signal.aborted) return;
      const message = error instanceof Error ? error.message : 'Unknown routing error';
      setRouteStatus(`Automatic reroute failed · ${message}`);
      throw error;
    } finally {
      if (!controller.signal.aborted) setIsRouting(false);
    }
  };

  const addStop = (result: LocationSearchResult) => {
    setStops((currentStops) => {
      if (currentStops.some((stop) => stop.id === result.id)) return currentStops;
      return [
        ...currentStops,
        {
          id: result.id,
          title: result.title,
          description: result.displayName,
          coordinate: result.coordinate,
        },
      ];
    });
    setSearchQuery('');
    setSearchResults([]);
    setSearchStatus(`Added ${result.title} to your route.`);
  };

  const removeStop = (stopId: string) => {
    setStops((currentStops) => currentStops.filter((stop) => stop.id !== stopId));
  };

  return {
    stops,
    routeOrigin,
    roadRoute,
    routeStatus,
    isRouting,
    searchQuery,
    setSearchQuery,
    searchResults,
    searchStatus,
    isSearching,
    searchForLocations,
    addStop,
    removeStop,
    rerouteFromCurrentLocation,
  };
}
