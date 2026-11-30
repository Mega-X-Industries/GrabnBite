import { useCallback, useEffect, useState } from "react";
import { router, useLocalSearchParams } from "expo-router";
import { ActivityIndicator, Linking, Platform, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { WebView } from "react-native-webview";
import { useAuth } from "../context/authContext";
import { apiRequest } from "../services/api";
import { AppThemeColors, useThemePreference } from "../context/ThemeContext";

type TrackingData = {
  deliveryId: number;
  orderId: number;
  status: string;
  driverLocationAvailable: boolean;
  driverLatitude: number | null;
  driverLongitude: number | null;
  restaurant: { name: string; address: string; latitude: number; longitude: number };
  destination: { address: string; city: string; latitude: number; longitude: number };
  isActive: boolean;
};

function createMapHtml(data: TrackingData): string {
  const driverLat = data.driverLatitude ?? data.destination.latitude;
  const driverLng = data.driverLongitude ?? data.destination.longitude;
  const restaurantLat = data.restaurant.latitude;
  const restaurantLng = data.restaurant.longitude;
  const destinationLat = data.destination.latitude;
  const destinationLng = data.destination.longitude;
  const hasDriver = data.driverLocationAvailable ? "true" : "false";
  const restaurantName = JSON.stringify(data.restaurant.name || "Restaurant");
  return `<!DOCTYPE html><html><head>
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css">
    <style>html,body,#map{height:100%;width:100%;margin:0}</style>
    </head><body><div id="map"></div>
    <script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script>
    <script>
      const map=L.map('map');
      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19,attribution:'&copy; OpenStreetMap'}).addTo(map);
      const points=[];
      const driver=[${driverLat},${driverLng}];
      const restaurant=[${restaurantLat},${restaurantLng}];
      const destination=[${destinationLat},${destinationLng}];
      if(${hasDriver}){L.marker(driver).addTo(map).bindPopup('Driver location').openPopup();points.push(driver);}
      if(Number.isFinite(restaurant[0]) && Number.isFinite(restaurant[1])){L.marker(restaurant).addTo(map).bindPopup(${restaurantName});points.push(restaurant);}
      if(Number.isFinite(destination[0]) && Number.isFinite(destination[1])){L.marker(destination).addTo(map).bindPopup('Delivery destination');points.push(destination);}
      if(points.length){map.fitBounds(points,{padding:[35,35],maxZoom:15});}else{map.setView([-30.5595,22.9375],5);}
      L.control.scale().addTo(map);
    </script></body></html>`;
}

export default function DriverTrackingScreen() {
  const { theme } = useThemePreference();
  const colors = AppThemeColors[theme];
  const { token, loading: authLoading } = useAuth();
  const params = useLocalSearchParams<{ orderId?: string }>();
  const orderId = Number(params.orderId);
  const [tracking, setTracking] = useState<TrackingData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadTracking = useCallback(async () => {
    if (!token || !Number.isInteger(orderId) || orderId <= 0) return;
    try {
      const result = await apiRequest(`/api/Delivery/order/${orderId}/tracking`, {}, token);
      setTracking(result);
      setError("");
    } catch (requestError: any) {
      if (requestError?.status === 404) {
        setTracking(null);
        setError("Driver tracking is not available for this order yet.");
      } else {
        setError("We couldn't refresh the driver's location. Please try again.");
      }
    } finally {
      setLoading(false);
    }
  }, [token, orderId]);

  useEffect(() => {
    if (authLoading) return;
    if (!token) { router.replace("/login"); return; }
    void loadTracking();
  }, [authLoading, token, loadTracking]);

  useEffect(() => {
    if (!token || !orderId || tracking?.isActive === false) return;
    const interval = setInterval(() => { void loadTracking(); }, 5000);
    return () => clearInterval(interval);
  }, [token, orderId, tracking?.isActive, loadTracking]);

  const openExternalMap = () => {
    if (!tracking?.driverLocationAvailable || tracking.driverLatitude == null || tracking.driverLongitude == null) return;
    const url = `https://www.openstreetmap.org/?mlat=${tracking.driverLatitude}&mlon=${tracking.driverLongitude}#map=16/${tracking.driverLatitude}/${tracking.driverLongitude}`;
    void Linking.openURL(url);
  };

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <View style={styles.header}>
        <Pressable onPress={() => router.back()} style={styles.backButton}><Text style={styles.backIcon}>‹</Text></Pressable>
        <View><Text style={[styles.title, { color: colors.text }]}>Track your driver</Text><Text style={[styles.subtitle, { color: colors.textSecondary }]}>Order #{orderId}</Text></View>
      </View>
      <ScrollView contentContainerStyle={styles.content}>
        {loading ? (
          <View style={styles.stateCard}><ActivityIndicator size="large" color="#F97316" /><Text style={styles.stateText}>Loading driver location...</Text></View>
        ) : error && !tracking ? (
          <View style={styles.stateCard}><Text style={styles.stateTitle}>Tracking unavailable</Text><Text style={styles.stateText}>{error}</Text><Pressable style={styles.actionButton} onPress={() => void loadTracking()}><Text style={styles.actionButtonText}>Try again</Text></Pressable></View>
        ) : tracking ? (
          <>
            <View style={styles.statusCard}>
              <Text style={styles.statusTitle}>{tracking.status === "ASSIGNED" ? "Driver assigned" : tracking.status === "PICKED_UP" ? "Order picked up" : tracking.status === "DELIVERING" ? "Driver is on the way" : "Delivery update"}</Text>
              <Text style={styles.statusText}>{tracking.driverLocationAvailable ? "The map shows the latest location shared by your driver." : "Waiting for your driver to share their location. This page will update automatically."}</Text>
            </View>
            {tracking.driverLocationAvailable ? (
              Platform.OS === "web" ? (
                <Pressable style={styles.mapFallback} onPress={openExternalMap}>
                  <Text style={styles.mapFallbackTitle}>Driver location available</Text>
                  <Text style={styles.mapFallbackText}>Open the driver's latest position on OpenStreetMap.</Text>
                  <Text style={styles.linkText}>Open driver location map ↗</Text>
                </Pressable>
              ) : (
                <View style={styles.mapContainer}><WebView key={String(tracking.driverLatitude) + String(tracking.driverLongitude)} originWhitelist={["*"]} source={{ html: createMapHtml(tracking) }} javaScriptEnabled domStorageEnabled style={styles.map} /></View>
              )
            ) : (
              <View style={styles.waitingCard}><ActivityIndicator color="#F97316" /><Text style={styles.stateTitle}>Waiting for driver location</Text><Text style={styles.stateText}>Location tracking will appear here once the driver shares their GPS position.</Text></View>
            )}
            <View style={styles.detailsCard}>
              <Text style={styles.detailHeading}>Pickup</Text><Text style={styles.detailText}>{tracking.restaurant.name}</Text><Text style={styles.detailSubtext}>{tracking.restaurant.address}</Text>
              <View style={styles.divider} />
              <Text style={styles.detailHeading}>Delivery destination</Text><Text style={styles.detailText}>{tracking.destination.address}</Text><Text style={styles.detailSubtext}>{tracking.destination.city}</Text>
            </View>
            <Text style={styles.refreshNote}>Location refreshes automatically every 5 seconds.</Text>
          </>
        ) : null}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: { flexDirection: "row", alignItems: "center", paddingHorizontal: 20, paddingTop: 16, paddingBottom: 14, gap: 12 },
  backButton: { width: 42, height: 42, borderRadius: 21, backgroundColor: "#FFFFFF", alignItems: "center", justifyContent: "center" },
  backIcon: { fontSize: 32, color: "#071B2C", lineHeight: 34 },
  title: { fontSize: 22, fontWeight: "800" },
  subtitle: { fontSize: 13, marginTop: 3 },
  content: { padding: 18, paddingBottom: 36, gap: 16 },
  statusCard: { backgroundColor: "#071B2C", padding: 20, borderRadius: 16 },
  statusTitle: { color: "#FFFFFF", fontSize: 19, fontWeight: "800" },
  statusText: { color: "#D8E0E6", fontSize: 14, lineHeight: 20, marginTop: 7 },
  mapContainer: { height: 360, borderRadius: 16, overflow: "hidden", backgroundColor: "#E2E8F0" },
  map: { flex: 1 },
  mapFallback: { padding: 22, backgroundColor: "#FFFFFF", borderRadius: 16, gap: 8 },
  mapFallbackTitle: { fontSize: 17, fontWeight: "800", color: "#071B2C" },
  mapFallbackText: { color: "#64748B", lineHeight: 20 },
  linkText: { color: "#F97316", fontWeight: "800", marginTop: 4 },
  waitingCard: { backgroundColor: "#FFFFFF", padding: 26, borderRadius: 16, alignItems: "center", gap: 10 },
  stateCard: { backgroundColor: "#FFFFFF", padding: 28, borderRadius: 16, alignItems: "center", gap: 12 },
  stateTitle: { color: "#071B2C", fontSize: 17, fontWeight: "800", textAlign: "center" },
  stateText: { color: "#64748B", fontSize: 14, lineHeight: 20, textAlign: "center" },
  actionButton: { backgroundColor: "#F97316", paddingHorizontal: 24, paddingVertical: 12, borderRadius: 10 },
  actionButtonText: { color: "#FFFFFF", fontWeight: "800" },
  detailsCard: { backgroundColor: "#FFFFFF", padding: 20, borderRadius: 16 },
  detailHeading: { color: "#64748B", fontSize: 12, fontWeight: "800", textTransform: "uppercase" },
  detailText: { color: "#071B2C", fontSize: 15, fontWeight: "700", marginTop: 6 },
  detailSubtext: { color: "#64748B", fontSize: 13, marginTop: 3, lineHeight: 19 },
  divider: { height: 1, backgroundColor: "#E2E8F0", marginVertical: 16 },
  refreshNote: { color: "#64748B", textAlign: "center", fontSize: 12 },
});
