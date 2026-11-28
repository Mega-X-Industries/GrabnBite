import { createElement, useEffect, useMemo } from "react";
import { Platform, StyleSheet, View } from "react-native";
import { WebView } from "react-native-webview";
import { createLocationMapHtml } from "./locationMapHtml";

type Props = {
  latitude: number | null;
  longitude: number | null;
  onLocationChange: (latitude: number, longitude: number) => void;
};

function readMapPoint(value: unknown): { latitude: number; longitude: number } | null {
  if (typeof value !== "string") return null;

  try {
    const point = JSON.parse(value);
    const latitude = Number(point.latitude);
    const longitude = Number(point.longitude);

    if (
      Number.isFinite(latitude) &&
      Number.isFinite(longitude) &&
      latitude >= -90 &&
      latitude <= 90 &&
      longitude >= -180 &&
      longitude <= 180
    ) {
      return { latitude, longitude };
    }
  } catch {
    // Ignore messages that are not map coordinates.
  }

  return null;
}

export default function LocationPicker({ latitude, longitude, onLocationChange }: Props) {
  const html = useMemo(
    () => createLocationMapHtml(latitude, longitude),
    [latitude, longitude],
  );

  useEffect(() => {
    if (Platform.OS !== "web") return;

    const handleMessage = (event: MessageEvent) => {
      const point = readMapPoint(event.data);
      if (point) onLocationChange(point.latitude, point.longitude);
    };

    window.addEventListener("message", handleMessage);
    return () => window.removeEventListener("message", handleMessage);
  }, [onLocationChange]);

  return (
    <View style={styles.container}>
      {Platform.OS === "web" ? (
        createElement("iframe", {
          title: "Restaurant location map",
          srcDoc: html,
          allow: "fullscreen",
          style: {
            display: "block",
            width: "100%",
            height: "100%",
            border: 0,
            backgroundColor: "#F1F5F9",
          },
        })
      ) : (
        <WebView
          originWhitelist={["*"]}
          source={{ html }}
          style={styles.map}
          javaScriptEnabled
          domStorageEnabled
          onMessage={(event) => {
            const point = readMapPoint(event.nativeEvent.data);
            if (point) onLocationChange(point.latitude, point.longitude);
          }}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    height: 320,
    overflow: "hidden",
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#CBD5E1",
    backgroundColor: "#F1F5F9",
  },
  map: { flex: 1, backgroundColor: "#F1F5F9" },
});
