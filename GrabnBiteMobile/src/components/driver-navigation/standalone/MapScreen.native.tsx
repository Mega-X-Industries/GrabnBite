import { useEffect, useRef, useState } from 'react';
import MapView, { Marker, Polyline, Region } from 'react-native-maps';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { INITIAL_MAP_REGION } from './mapConfig';
import { MapMarkerData } from './mapMarkers';
import RouteDirections from './RouteDirections';
import NavigationPanel from './NavigationPanel';
import { useNavigationTracking } from './useNavigationTracking';
import type { RouteInstruction } from './routingService';
import { useRoutePlanner } from './useRoutePlanner';

const initialRegion: Region = INITIAL_MAP_REGION;

function formatDistance(meters: number): string {
  return meters >= 1000
    ? `${(meters / 1000).toFixed(1)} km`
    : `${Math.round(meters)} m`;
}

function formatDuration(seconds: number): string {
  const minutes = Math.max(1, Math.round(seconds / 60));
  return minutes >= 60
    ? `${Math.floor(minutes / 60)} hr ${minutes % 60} min`
    : `${minutes} min`;
}

export default function MapScreen({ initialDestination }: { initialDestination?: MapMarkerData }) {
  const mapRef = useRef<MapView | null>(null);
  const [mapReady, setMapReady] = useState(false);
  const [selectedMarkerId, setSelectedMarkerId] = useState<string | null>(null);
  const {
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
  } = useRoutePlanner(initialDestination);

  const navigation = useNavigationTracking(roadRoute, rerouteFromCurrentLocation);
  const selectedMarker = stops.find((stop) => stop.id === selectedMarkerId);

  useEffect(() => {
    if (navigation.isNavigating && navigation.currentLocation && mapRef.current) {
      mapRef.current.animateToRegion(
        { ...navigation.currentLocation, latitudeDelta: 0.012, longitudeDelta: 0.012 },
        500,
      );
    }
  }, [navigation.isNavigating, navigation.currentLocation]);

  useEffect(() => {
    if (!mapReady || !roadRoute || !mapRef.current) return;
    mapRef.current.fitToCoordinates(roadRoute.coordinates, {
      edgePadding: { top: 56, right: 48, bottom: 56, left: 48 },
      animated: true,
    });
  }, [mapReady, roadRoute]);

  const focusMarker = (marker: MapMarkerData) => {
    setSelectedMarkerId(marker.id);
    mapRef.current?.animateToRegion(
      {
        ...marker.coordinate,
        latitudeDelta: 0.012,
        longitudeDelta: 0.012,
      },
      600,
    );
  };

  const showFullRoute = () => {
    if (!roadRoute || !mapRef.current) return;
    setSelectedMarkerId(null);
    mapRef.current.fitToCoordinates(roadRoute.coordinates, {
      edgePadding: { top: 56, right: 48, bottom: 56, left: 48 },
      animated: true,
    });
  };

  const focusInstruction = (instruction: RouteInstruction) => {
    setSelectedMarkerId(null);
    mapRef.current?.animateToRegion(
      {
        ...instruction.coordinate,
        latitudeDelta: 0.008,
        longitudeDelta: 0.008,
      },
      600,
    );
  };

  const selectSearchResult = (result: (typeof searchResults)[number]) => {
    addStop(result);
    setSelectedMarkerId(null);
  };

  return (
    <View style={styles.container}>
      <ScrollView
        style={styles.header}
        contentContainerStyle={styles.headerContent}
        keyboardShouldPersistTaps="handled"
      >
        <Text style={styles.title}>{initialDestination ? 'Delivery navigation' : 'StandaloneMap'}</Text>
        <Text style={styles.status}>
          {selectedMarker
            ? `${selectedMarker.title} selected`
            : isRouting
              ? 'Updating route…'
              : roadRoute
                ? `${routeStatus} · ${formatDistance(roadRoute.distanceMeters)} · ${formatDuration(roadRoute.durationSeconds)}`
                : routeStatus}
        </Text>
        <Text style={styles.routeLabel}>Route planner · driving</Text>

        <View style={styles.legend}>
          <View style={styles.legendItem}>
            <View style={[styles.legendDot, styles.startDot]} />
            <Text style={styles.legendText}>Your location</Text>
          </View>
          <View style={styles.legendItem}>
            <View style={[styles.legendDot, styles.waypointDot]} />
            <Text style={styles.legendText}>Waypoint</Text>
          </View>
          <View style={styles.legendItem}>
            <View style={[styles.legendDot, styles.destinationDot]} />
            <Text style={styles.legendText}>Destination</Text>
          </View>
          <View style={styles.legendItem}>
            <View style={styles.routeSwatch} />
            <Text style={styles.legendText}>Driving route</Text>
          </View>
        </View>

        {!initialDestination && (
          <>
<Text style={styles.sectionTitle}>Find a place to add</Text>
        <View style={styles.searchRow}>
          <TextInput
            value={searchQuery}
            onChangeText={setSearchQuery}
            onSubmitEditing={searchForLocations}
            placeholder="Search an address or place"
            placeholderTextColor="#71818a"
            returnKeyType="search"
            style={styles.searchInput}
            accessibilityLabel="Search for a place"
          />
          <Pressable
            accessibilityRole="button"
            disabled={isSearching || searchQuery.trim().length < 3}
            onPress={searchForLocations}
            style={[
              styles.searchButton,
              (isSearching || searchQuery.trim().length < 3) && styles.disabledButton,
            ]}
          >
            <Text style={styles.searchButtonText}>
              {isSearching ? 'Searching…' : 'Search'}
            </Text>
          </Pressable>
        </View>
        {!!searchStatus && <Text style={styles.searchStatus}>{searchStatus}</Text>}
        {searchResults.map((result) => (
          <Pressable
            key={result.id}
            onPress={() => selectSearchResult(result)}
            style={styles.searchResult}
          >
            <Text style={styles.searchResultTitle}>{result.title}</Text>
            <Text style={styles.searchResultDescription} numberOfLines={2}>
              {result.displayName}
            </Text>
            <Text style={styles.addLabel}>+ Add stop</Text>
          </Pressable>
        ))}
        <Text style={styles.attribution}>Place search: Photon · © OpenStreetMap contributors · Routing: OSRM.</Text>

                  </>
        )}

        {!initialDestination && (
          <>
<View style={styles.stopsHeading}>
          <Text style={styles.sectionTitle}>Your destinations ({stops.length})</Text>
          <Text style={styles.stopsHint}>Added in travel order</Text>
        </View>
        {stops.map((stop, index) => (
          <View key={stop.id} style={styles.stopRow}>
            <View style={[
              styles.stopNumber,
              index === 0 ? styles.destinationNumber : styles.waypointNumber,
            ]}>
              <Text style={styles.stopNumberText}>{index + 1}</Text>
            </View>
            <Pressable style={styles.stopDetails} onPress={() => focusMarker(stop)}>
              <Text style={styles.stopTitle} numberOfLines={1}>{stop.title}</Text>
              <Text style={styles.stopDescription} numberOfLines={1}>{stop.description}</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Remove ${stop.title}`}
              onPress={() => {
                removeStop(stop.id);
                setSelectedMarkerId(null);
              }}
              style={styles.removeButton}
            >
              <Text style={styles.removeButtonText}>Remove</Text>
            </Pressable>
          </View>
        ))}

        <Pressable
          accessibilityRole="button"
          disabled={!roadRoute || isRouting}
          onPress={showFullRoute}
          style={[styles.fullRouteButton, (!roadRoute || isRouting) && styles.disabledButton]}
        >
          <Text style={styles.fullRouteButtonText}>Show full route</Text>
        </Pressable>
                  </>
        )}
        <RouteDirections
          instructions={roadRoute?.instructions || []}
          onSelectInstruction={focusInstruction}
          activeInstructionIndex={navigation.activeInstructionIndex}
          distanceToNextInstructionMeters={navigation.distanceToNextInstructionMeters}
          isNavigating={navigation.isNavigating}
        />
        <NavigationPanel
          route={roadRoute}
          isNavigating={navigation.isNavigating}
          hasArrived={navigation.hasArrived}
          locationStatus={navigation.locationStatus}
          currentLocation={navigation.currentLocation}
          locationAccuracy={navigation.locationAccuracy}
          routeProgress={navigation.routeProgress}
          activeInstructionIndex={navigation.activeInstructionIndex}
          distanceToNextInstructionMeters={navigation.distanceToNextInstructionMeters}
          onStart={navigation.startNavigation}
          onStop={navigation.stopNavigation}
        />

      </ScrollView>

      <View style={styles.mapContainer}>
        <MapView
          ref={mapRef}
          style={styles.map}
          initialRegion={initialRegion}
          showsCompass
          showsScale
          onMapReady={() => setMapReady(true)}
        >
          {roadRoute && (
            <>
              <Polyline
                coordinates={roadRoute.coordinates}
                strokeColor="#ffffff"
                strokeWidth={10}
                lineCap="round"
                lineJoin="round"
              />
              <Polyline
                coordinates={roadRoute.coordinates}
                strokeColor="#0878f9"
                strokeWidth={6}
                lineCap="round"
                lineJoin="round"
              />
            </>
          )}
          {navigation.currentLocation && navigation.isNavigating && (
            <Marker
              coordinate={navigation.currentLocation}
              title="Your current location"
              description="Live device location"
              pinColor="#0878f9"
            />
          )}
          {routeOrigin && !navigation.isNavigating && (
            <Marker coordinate={routeOrigin} title="Your current location" description="Route starting point" pinColor="#16a34a" />
          )}
          {stops.map((stop, index) => (
            <Marker
              key={stop.id}
              coordinate={stop.coordinate}
              title={stop.title}
              description={stop.description}
              pinColor={index === 0 ? '#dc2626' : '#176b87'}
              onPress={() => setSelectedMarkerId(stop.id)}
            />
          ))}
        </MapView>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#ffffff' },
  header: {
    maxHeight: '56%',
    flexGrow: 0,
    paddingHorizontal: 18,
    backgroundColor: '#e8f2f6',
  },
  headerContent: { paddingTop: 48, paddingBottom: 14 },
  title: { fontSize: 22, fontWeight: '700', color: '#172b3a' },
  status: { marginTop: 4, fontSize: 13, color: '#52616b' },
  routeLabel: { marginTop: 5, fontSize: 12, color: '#176b87', fontWeight: '600' },
  legend: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    columnGap: 14,
    rowGap: 7,
    marginTop: 9,
  },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  legendDot: { width: 9, height: 9, borderRadius: 5 },
  startDot: { backgroundColor: '#16a34a' },
  waypointDot: { backgroundColor: '#176b87' },
  destinationDot: { backgroundColor: '#dc2626' },
  routeSwatch: { width: 18, height: 4, borderRadius: 2, backgroundColor: '#0878f9' },
  legendText: { fontSize: 11, color: '#52616b' },
  sectionTitle: { marginTop: 13, fontSize: 13, fontWeight: '700', color: '#244452' },
  searchRow: { flexDirection: 'row', gap: 8, marginTop: 7 },
  searchInput: {
    flex: 1,
    minWidth: 0,
    borderWidth: 1,
    borderColor: '#b8cbd3',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    backgroundColor: '#ffffff',
    color: '#172b3a',
    fontSize: 13,
  },
  searchButton: {
    justifyContent: 'center',
    paddingHorizontal: 14,
    borderRadius: 10,
    backgroundColor: '#176b87',
  },
  searchButtonText: { color: '#ffffff', fontWeight: '700', fontSize: 12 },
  disabledButton: { opacity: 0.45 },
  searchStatus: { marginTop: 6, fontSize: 11, color: '#52616b' },
  searchResult: {
    marginTop: 7,
    padding: 10,
    borderRadius: 9,
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#d4e1e6',
  },
  searchResultTitle: { fontSize: 12, fontWeight: '700', color: '#172b3a' },
  searchResultDescription: { marginTop: 2, fontSize: 10, color: '#52616b' },
  addLabel: { marginTop: 4, fontSize: 11, fontWeight: '700', color: '#176b87' },
  attribution: { marginTop: 5, fontSize: 9, color: '#71818a' },
  stopsHeading: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' },
  stopsHint: { marginTop: 13, fontSize: 10, color: '#71818a' },
  stopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    marginTop: 8,
    padding: 8,
    borderRadius: 9,
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#d4e1e6',
  },
  stopNumber: { width: 23, height: 23, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  startNumber: { backgroundColor: '#16a34a' },
  waypointNumber: { backgroundColor: '#176b87' },
  destinationNumber: { backgroundColor: '#dc2626' },
  stopNumberText: { color: '#ffffff', fontSize: 11, fontWeight: '700' },
  stopDetails: { flex: 1, minWidth: 0 },
  stopTitle: { color: '#244452', fontSize: 12, fontWeight: '700' },
  stopDescription: { marginTop: 2, color: '#71818a', fontSize: 10 },
  removeButton: { paddingHorizontal: 8, paddingVertical: 6 },
  removeButtonText: { color: '#b42318', fontSize: 10, fontWeight: '700' },
  fullRouteButton: {
    alignSelf: 'flex-start',
    marginTop: 10,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 18,
    backgroundColor: '#176b87',
  },
  fullRouteButtonText: { color: '#ffffff', fontSize: 12, fontWeight: '700' },
  mapContainer: { flex: 1, minHeight: 180, backgroundColor: '#dce8ed' },
  map: { width: '100%', height: '100%' },
});
