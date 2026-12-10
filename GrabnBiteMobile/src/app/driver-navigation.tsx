import { router, useLocalSearchParams } from "expo-router";
import { Pressable, StyleSheet, Text, View } from "react-native";
import MapScreen from "../components/driver-navigation/standalone/MapScreen";
import type { MapMarkerData } from "../components/driver-navigation/standalone/mapMarkers";

type NavigationParams = {
  status?: string;
  restaurantName?: string;
  restaurantAddress?: string;
  restaurantLatitude?: string;
  restaurantLongitude?: string;
  deliveryAddress?: string;
  deliveryLatitude?: string;
  deliveryLongitude?: string;
};

function parseCoordinate(value?: string): number | null {
  if (!value?.trim()) return null;
  const coordinate = Number(value);
  return Number.isFinite(coordinate) ? coordinate : null;
}

export default function DriverNavigationScreen() {
  const params = useLocalSearchParams<NavigationParams>();
  const isPickupLeg = params.status === "ASSIGNED";
  const destinationTitle = isPickupLeg
    ? params.restaurantName || "Restaurant"
    : "Customer";
  const destinationAddress = isPickupLeg
    ? params.restaurantAddress || "Restaurant pickup"
    : params.deliveryAddress || "Customer delivery address";
  const latitude = parseCoordinate(
    isPickupLeg ? params.restaurantLatitude : params.deliveryLatitude,
  );
  const longitude = parseCoordinate(
    isPickupLeg ? params.restaurantLongitude : params.deliveryLongitude,
  );

  const destination: MapMarkerData | undefined =
    latitude !== null && longitude !== null
      ? {
          id: "active-delivery-destination",
          title: destinationTitle,
          description: destinationAddress,
          coordinate: { latitude, longitude },
        }
      : undefined;

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Pressable onPress={() => router.back()} style={styles.backButton}>
          <Text style={styles.backText}>‹ Back</Text>
        </Pressable>
        <View style={styles.heading}>
          <Text style={styles.title}>Delivery navigation</Text>
          <Text style={styles.subtitle}>
            {isPickupLeg ? "Navigate to restaurant" : "Navigate to customer"}
          </Text>
        </View>
      </View>
      {destination ? (
        <MapScreen initialDestination={destination} />
      ) : (
        <View style={styles.missingContainer}>
          <Text style={styles.missingTitle}>Destination coordinates unavailable</Text>
          <Text style={styles.missingText}>
            GrubnBite needs a saved latitude and longitude for this destination before it can calculate a driving route. Check the delivery address details and try again.
          </Text>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#ffffff" },
  header: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 10,
    backgroundColor: "#071B2C",
  },
  backButton: { paddingVertical: 8, paddingRight: 14 },
  backText: { color: "#ffffff", fontSize: 15, fontWeight: "700" },
  heading: { flex: 1 },
  title: { color: "#ffffff", fontSize: 16, fontWeight: "800" },
  subtitle: { color: "#DCE4E8", fontSize: 11, marginTop: 2 },
  missingContainer: { flex: 1, justifyContent: "center", padding: 24 },
  missingTitle: { color: "#071B2C", fontSize: 18, fontWeight: "800" },
  missingText: { color: "#64748B", marginTop: 8, lineHeight: 21 },
});
