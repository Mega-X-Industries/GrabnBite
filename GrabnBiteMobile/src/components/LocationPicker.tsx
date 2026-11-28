import { useMemo } from "react";
import { StyleSheet, View } from "react-native";
import { WebView } from "react-native-webview";
import { createLocationMapHtml } from "./locationMapHtml";

type Props = {
  latitude: number | null;
  longitude: number | null;
  onLocationChange: (latitude: number, longitude: number) => void;
};

export default function LocationPicker({ latitude, longitude, onLocationChange }: Props) {
  const html = useMemo(
    () => createLocationMapHtml(latitude, longitude),
    [latitude, longitude],
  );

  return (
    <View style={styles.container}>
      <WebView
        originWhitelist={["*"]}
        source={{ html }}
        style={styles.map}
        javaScriptEnabled
        domStorageEnabled
        onMessage={(event) => {
          try {
            const point = JSON.parse(event.nativeEvent.data);
            const nextLatitude = Number(point.latitude);
            const nextLongitude = Number(point.longitude);
            if (
              Number.isFinite(nextLatitude) &&
              Number.isFinite(nextLongitude) &&
              nextLatitude >= -90 &&
              nextLatitude <= 90 &&
              nextLongitude >= -180 &&
              nextLongitude <= 180
            ) {
              onLocationChange(nextLatitude, nextLongitude);
            }
          } catch {
            // Ignore non-coordinate messages from the embedded map.
          }
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { height: 320, overflow: "hidden", borderRadius: 12, borderWidth: 1, borderColor: "#CBD5E1", backgroundColor: "#F1F5F9" },
  map: { flex: 1, backgroundColor: "#F1F5F9" },
});
