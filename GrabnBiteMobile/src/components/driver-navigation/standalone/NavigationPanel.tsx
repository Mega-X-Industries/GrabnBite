import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import * as Speech from 'expo-speech';
import type { DrivingRouteResult } from './routingService';
import type { RouteProgress } from './routeProgress';

interface NavigationPanelProps {
  route: DrivingRouteResult | null;
  isNavigating: boolean;
  hasArrived: boolean;
  locationStatus: string;
  currentLocation: { latitude: number; longitude: number } | null;
  locationAccuracy: number | null;
  routeProgress: RouteProgress | null;
  activeInstructionIndex: number;
  distanceToNextInstructionMeters: number | null;
  onStart: () => void;
  onStop: () => void;
}

function formatDistance(meters: number): string {
  return meters >= 1000
    ? `${(meters / 1000).toFixed(1)} km`
    : `${Math.round(meters)} m`;
}

function formatDuration(seconds: number): string {
  const minutes = Math.max(0, Math.round(seconds / 60));
  return minutes >= 60
    ? `${Math.floor(minutes / 60)} hr ${minutes % 60} min`
    : `${minutes} min`;
}

function getDistanceMilestone(distance: number): number | null {
  if (distance <= 50) return 50;
  if (distance <= 200) return 200;
  if (distance <= 500) return 500;
  if (distance <= 1000) return 1000;
  return null;
}

function createVoiceAnnouncement(instruction: string, distance: number | null): string {
  const ordinalWords: Record<number, string> = {
    1: 'first', 2: 'second', 3: 'third', 4: 'fourth', 5: 'fifth',
    6: 'sixth', 7: 'seventh', 8: 'eighth', 9: 'ninth', 10: 'tenth',
  };
  const spokenInstruction = instruction.replace(/\btake exit (\d+)\b/i, (_match, exitNumber: string) => {
    const exit = Number(exitNumber);
    return `take the ${ordinalWords[exit] ?? `${exit}th`} exit`;
  });

  if (distance === null) return spokenInstruction;
  if (distance < 20) return `Now, ${spokenInstruction.charAt(0).toLowerCase()} ${spokenInstruction.slice(1)}`;

  const distanceText = distance >= 1000
    ? `${(distance / 1000).toFixed(1)} kilometres`
    : `${Math.round(distance / 10) * 10} metres`;
  return `In ${distanceText}, ${spokenInstruction.charAt(0).toLowerCase()} ${spokenInstruction.slice(1)}`;
}

export default function NavigationPanel({
  route,
  isNavigating,
  hasArrived,
  locationStatus,
  currentLocation,
  locationAccuracy,
  routeProgress,
  activeInstructionIndex,
  distanceToNextInstructionMeters,
  onStart,
  onStop,
}: NavigationPanelProps) {
  const [voiceGuidanceEnabled, setVoiceGuidanceEnabled] = useState(false);
  const [voiceStatus, setVoiceStatus] = useState('Voice guidance is off.');
  const lastSpokenKeyRef = useRef<string | null>(null);
  const lastAnnouncedDistanceRef = useRef<number | null>(null);
  const previousRouteKeyRef = useRef<string | null>(null);
  const arrivalAnnouncementRef = useRef(false);
  const activeInstruction = route?.instructions[
    Math.min(activeInstructionIndex, Math.max(route.instructions.length - 1, 0))
  ];
  const routeKey = route
    ? `${route.coordinates[0]?.latitude},${route.coordinates[0]?.longitude}:${route.coordinates[route.coordinates.length - 1]?.latitude},${route.coordinates[route.coordinates.length - 1]?.longitude}:${route.coordinates.length}:${route.instructions.length}:${Math.round(route.distanceMeters)}`
    : 'no-route';

  const speakInstruction = (instruction: string, distance: number | null) => {
    const announcement = createVoiceAnnouncement(instruction, distance);
    try {
      Speech.stop();
      Speech.speak(announcement, {
        language: 'en-ZA',
        rate: 0.95,
        onError: () => setVoiceStatus('Voice guidance could not speak. Check your device speech settings.'),
      });
      setVoiceStatus('Voice guidance is on.');
    } catch {
      setVoiceStatus('Voice guidance is unavailable on this device or browser.');
    }
  };

  const toggleVoiceGuidance = () => {
    if (voiceGuidanceEnabled) {
      Speech.stop();
      setVoiceGuidanceEnabled(false);
      setVoiceStatus('Voice guidance is off.');
      return;
    }

    setVoiceGuidanceEnabled(true);
    if (isNavigating && activeInstruction) {
      const key = `${routeKey}:${activeInstruction.id}:${activeInstruction.instruction}`;
      lastSpokenKeyRef.current = key;
      lastAnnouncedDistanceRef.current = distanceToNextInstructionMeters;
      speakInstruction(activeInstruction.instruction, distanceToNextInstructionMeters);
    }
  };

  useEffect(() => {
    const previousRouteKey = previousRouteKeyRef.current;
    previousRouteKeyRef.current = routeKey;
    if (!previousRouteKey || previousRouteKey === routeKey || !isNavigating || !voiceGuidanceEnabled || !activeInstruction) return;

    const key = `${routeKey}:${activeInstruction.id}:${activeInstruction.instruction}`;
    lastSpokenKeyRef.current = key;
    lastAnnouncedDistanceRef.current = distanceToNextInstructionMeters;
    Speech.stop();
    Speech.speak(`Your route has been recalculated. ${createVoiceAnnouncement(activeInstruction.instruction, distanceToNextInstructionMeters)}`, {
      language: 'en-ZA',
      rate: 0.95,
      onError: () => setVoiceStatus('Voice guidance could not speak. Check your device speech settings.'),
    });
    setVoiceStatus('Voice guidance is on.');
  }, [routeKey, isNavigating, voiceGuidanceEnabled, activeInstruction?.id, activeInstruction?.instruction, distanceToNextInstructionMeters]);

  useEffect(() => {
    if (!hasArrived) {
      arrivalAnnouncementRef.current = false;
      return;
    }
    if (voiceGuidanceEnabled && !arrivalAnnouncementRef.current) {
      arrivalAnnouncementRef.current = true;
      Speech.stop();
      Speech.speak('You have arrived at your destination.', {
        language: 'en-ZA',
        rate: 0.95,
        onError: () => setVoiceStatus('Voice guidance could not speak. Check your device speech settings.'),
      });
      setVoiceStatus('You have arrived at your destination.');
    }
  }, [hasArrived, voiceGuidanceEnabled]);

  useEffect(() => {
    if (!isNavigating) {
      if (!hasArrived) {
        Speech.stop();
        lastSpokenKeyRef.current = null;
        lastAnnouncedDistanceRef.current = null;
      }
      return;
    }

    if (!voiceGuidanceEnabled || !activeInstruction) return;

    const key = `${routeKey}:${activeInstruction.id}:${activeInstruction.instruction}`;
    if (lastSpokenKeyRef.current !== key) {
      lastSpokenKeyRef.current = key;
      lastAnnouncedDistanceRef.current = distanceToNextInstructionMeters;
      speakInstruction(activeInstruction.instruction, distanceToNextInstructionMeters);
      return;
    }

    if (distanceToNextInstructionMeters === null) return;
    const lastAnnouncedDistance = lastAnnouncedDistanceRef.current;
    if (distanceToNextInstructionMeters < 20 && lastAnnouncedDistance !== null && lastAnnouncedDistance >= 20) {
      lastAnnouncedDistanceRef.current = 0;
      speakInstruction(activeInstruction.instruction, 0);
      return;
    }

    const milestone = getDistanceMilestone(distanceToNextInstructionMeters);
    if (milestone !== null && (lastAnnouncedDistance === null || milestone < lastAnnouncedDistance)) {
      lastAnnouncedDistanceRef.current = milestone;
      speakInstruction(activeInstruction.instruction, milestone);
    }
  }, [
    isNavigating,
    voiceGuidanceEnabled,
    routeKey,
    activeInstruction?.id,
    activeInstruction?.instruction,
    distanceToNextInstructionMeters,
  ]);

  const remainingDuration = route && routeProgress
    ? route.durationSeconds * (routeProgress.distanceRemainingMeters / Math.max(route.distanceMeters, 1))
    : null;
  const estimatedArrival = remainingDuration === null
    ? null
    : new Date(Date.now() + remainingDuration * 1000).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

  return (
    <View style={styles.container}>
      <Text style={styles.heading}>Live navigation</Text>
      <Text style={styles.status}>{locationStatus}</Text>
      <Pressable
        accessibilityRole="button"
        disabled={!route || (!isNavigating && locationStatus.includes('Finding your current location'))}
        onPress={isNavigating ? onStop : onStart}
        style={[styles.button, (!route || (!isNavigating && locationStatus.includes('Finding your current location'))) && styles.disabledButton]}
      >
        <Text style={styles.buttonText}>
          {isNavigating ? 'Stop navigation' : 'Start navigation'}
        </Text>
      </Pressable>
      {(isNavigating || hasArrived) && route?.instructions.length ? (
        <View style={styles.voiceContainer}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={voiceGuidanceEnabled ? 'Turn off voice guidance' : 'Turn on voice guidance'}
            onPress={toggleVoiceGuidance}
            style={[styles.voiceButton, voiceGuidanceEnabled && styles.voiceButtonEnabled]}
          >
            <Text style={styles.voiceButtonText}>
              {voiceGuidanceEnabled ? 'Mute voice guidance' : 'Enable voice guidance'}
            </Text>
          </Pressable>
          <Text style={styles.voiceStatus}>{voiceStatus}</Text>
        </View>
      ) : null}
      {isNavigating && currentLocation && (
        <>
          <Text style={styles.detail}>Current position: {currentLocation.latitude.toFixed(5)}, {currentLocation.longitude.toFixed(5)}</Text>
          {locationAccuracy !== null && (
            <Text style={styles.detail}>Location accuracy: approximately {Math.round(locationAccuracy)} m</Text>
          )}
        </>
      )}
      {isNavigating && routeProgress && route && (
        <>
          <View style={styles.stats}>
            <View style={styles.stat}>
              <Text style={styles.statLabel}>Remaining</Text>
              <Text style={styles.statValue}>{formatDistance(routeProgress.distanceRemainingMeters)}</Text>
            </View>
            <View style={styles.stat}>
              <Text style={styles.statLabel}>Time left</Text>
              <Text style={styles.statValue}>{formatDuration(remainingDuration ?? 0)}</Text>
            </View>
            <View style={styles.stat}>
              <Text style={styles.statLabel}>Approx. arrival</Text>
              <Text style={styles.statValue}>{estimatedArrival}</Text>
            </View>
          </View>
          <View style={styles.progressTrack}>
            <View style={[styles.progressFill, { width: `${Math.round(routeProgress.progressFraction * 100)}%` }]} />
          </View>
          {routeProgress.distanceFromRouteMeters > 80 && (
            <Text style={styles.warning}>You appear to be away from the planned route. Route progress may be inaccurate.</Text>
          )}
        </>
      )}
      {!route && <Text style={styles.detail}>Add at least one destination to calculate a route from your current location.</Text>}
      <Text style={styles.note}>Location updates run only while navigation is active and the app is in the foreground. Voice guidance is optional and off by default.</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { marginTop: 14, padding: 12, borderRadius: 12, backgroundColor: '#ffffff', borderWidth: 1, borderColor: '#cbdce3' },
  heading: { fontSize: 14, fontWeight: '700', color: '#244452' },
  status: { marginTop: 5, fontSize: 11, color: '#52616b' },
  button: { alignSelf: 'flex-start', marginTop: 9, paddingHorizontal: 14, paddingVertical: 9, borderRadius: 18, backgroundColor: '#176b87' },
  buttonText: { color: '#ffffff', fontSize: 12, fontWeight: '700' },
  disabledButton: { opacity: 0.45 },
  voiceContainer: { marginTop: 9, padding: 9, borderRadius: 9, backgroundColor: '#eef5f7' },
  voiceButton: { alignSelf: 'flex-start', paddingHorizontal: 12, paddingVertical: 8, borderRadius: 18, backgroundColor: '#52616b' },
  voiceButtonEnabled: { backgroundColor: '#176b87' },
  voiceButtonText: { color: '#ffffff', fontSize: 11, fontWeight: '700' },
  voiceStatus: { marginTop: 5, fontSize: 10, color: '#52616b' },
  detail: { marginTop: 7, fontSize: 10, color: '#52616b' },
  stats: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, marginTop: 12 },
  stat: { minWidth: 82, flexGrow: 1 },
  statLabel: { fontSize: 10, color: '#71818a' },
  statValue: { marginTop: 3, fontSize: 14, fontWeight: '700', color: '#172b3a' },
  progressTrack: { height: 7, marginTop: 10, overflow: 'hidden', borderRadius: 5, backgroundColor: '#dce4e8' },
  progressFill: { height: '100%', borderRadius: 5, backgroundColor: '#0878f9' },
  warning: { marginTop: 8, fontSize: 10, color: '#a15c00' },
  note: { marginTop: 9, fontSize: 9, color: '#71818a' },
});
