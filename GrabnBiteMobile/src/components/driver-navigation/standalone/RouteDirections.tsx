import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { RouteInstruction } from './routingService';

interface RouteDirectionsProps {
  instructions: RouteInstruction[];
  onSelectInstruction: (instruction: RouteInstruction) => void;
  activeInstructionIndex?: number;
  distanceToNextInstructionMeters?: number | null;
  isNavigating?: boolean;
}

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

function getManeuverSymbol(instruction: RouteInstruction): string {
  if (instruction.maneuverType === 'arrive') return '●';
  if (instruction.maneuverType === 'depart') return '↑';
  if (instruction.maneuverType === 'roundabout' || instruction.maneuverType === 'rotary') return '⟳';

  const modifier = instruction.maneuverModifier || '';
  if (modifier.includes('left')) return '↰';
  if (modifier.includes('right')) return '↱';
  if (modifier === 'uturn') return '↶';
  return '↑';
}

export default function RouteDirections({
  instructions,
  onSelectInstruction,
  activeInstructionIndex = 0,
  distanceToNextInstructionMeters = null,
  isNavigating = false,
}: RouteDirectionsProps) {
  if (!instructions.length) {
    return (
      <View style={styles.empty}>
        <Text style={styles.sectionTitle}>Turn-by-turn directions</Text>
        <Text style={styles.muted}>No detailed directions are available for this route.</Text>
      </View>
    );
  }

  const nextInstruction = instructions[Math.min(activeInstructionIndex, instructions.length - 1)];

  return (
    <View style={styles.container}>
      <Text style={styles.sectionTitle}>{isNavigating ? 'Upcoming manoeuvre' : 'Next instruction'}</Text>
      <View style={styles.nextCard}>
        <View style={styles.nextSymbol}>
          <Text style={styles.nextSymbolText}>{getManeuverSymbol(nextInstruction)}</Text>
        </View>
        <View style={styles.nextDetails}>
          <Text style={styles.nextInstruction}>{nextInstruction.instruction}</Text>
          <Text style={styles.nextMeta}>
            {isNavigating && distanceToNextInstructionMeters !== null
              ? `In ${formatDistance(distanceToNextInstructionMeters)}`
              : `In ${formatDistance(nextInstruction.distanceMeters)}`} · {formatDuration(nextInstruction.durationSeconds)}
          </Text>
        </View>
      </View>

      <Text style={styles.sectionTitle}>Turn-by-turn directions ({instructions.length})</Text>
      {instructions.map((instruction, index) => (
        <Pressable
          key={instruction.id}
          onPress={() => onSelectInstruction(instruction)}
          style={[styles.instructionRow, isNavigating && index === activeInstructionIndex && styles.activeInstructionRow]}
          accessibilityRole="button"
          accessibilityLabel={`Show on map: ${instruction.instruction}`}
        >
          <View style={styles.stepNumber}>
            <Text style={styles.stepNumberText}>{index + 1}</Text>
          </View>
          <View style={styles.instructionDetails}>
            <Text style={styles.instructionText}>{instruction.instruction}</Text>
            {!!instruction.roadName && (
              <Text style={styles.roadName}>{instruction.roadName}</Text>
            )}
          </View>
          <View style={styles.instructionMetrics}>
            <Text style={styles.metricText}>{formatDistance(instruction.distanceMeters)}</Text>
            <Text style={styles.metricSubtext}>{formatDuration(instruction.durationSeconds)}</Text>
          </View>
        </Pressable>
      ))}
      <Text style={styles.hint}>Select an instruction to locate that manoeuvre on the map.</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { marginTop: 4 },
  empty: { marginTop: 4 },
  sectionTitle: { marginTop: 13, marginBottom: 7, fontSize: 13, fontWeight: '700', color: '#244452' },
  muted: { fontSize: 11, color: '#71818a' },
  nextCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 12,
    borderRadius: 11,
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#b8cbd3',
  },
  nextSymbol: {
    width: 42,
    height: 42,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#176b87',
  },
  nextSymbolText: { color: '#ffffff', fontSize: 25, fontWeight: '700' },
  nextDetails: { flex: 1, minWidth: 0 },
  nextInstruction: { fontSize: 14, fontWeight: '700', color: '#172b3a' },
  nextMeta: { marginTop: 4, fontSize: 11, color: '#52616b' },
  activeInstructionRow: { backgroundColor: '#e4f2f8', borderRadius: 8, paddingHorizontal: 7 },
  instructionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    paddingVertical: 9,
    borderBottomWidth: 1,
    borderBottomColor: '#d4e1e6',
  },
  stepNumber: {
    width: 23,
    height: 23,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#dce8ed',
  },
  stepNumberText: { fontSize: 10, fontWeight: '700', color: '#244452' },
  instructionDetails: { flex: 1, minWidth: 0 },
  instructionText: { fontSize: 11, fontWeight: '600', color: '#244452' },
  roadName: { marginTop: 2, fontSize: 10, color: '#71818a' },
  instructionMetrics: { alignItems: 'flex-end' },
  metricText: { fontSize: 10, fontWeight: '700', color: '#244452' },
  metricSubtext: { marginTop: 2, fontSize: 9, color: '#71818a' },
  hint: { marginTop: 7, fontSize: 9, color: '#71818a' },
});
