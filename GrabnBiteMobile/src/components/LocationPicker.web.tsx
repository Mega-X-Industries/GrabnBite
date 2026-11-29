import React, { useEffect, useMemo, useRef } from "react";
import { StyleSheet, View } from "react-native";
import { createLocationMapHtml } from "./locationMapHtml";

type Props = {
  latitude: number | null;
  longitude: number | null;
  onLocationChange: (latitude: number, longitude: number) => void;
};

export default function LocationPicker({ latitude, longitude, onLocationChange }: Props) {
  const frameRef = useRef<HTMLIFrameElement | null>(null);
  const html = useMemo(
    () => createLocationMapHtml(latitude, longitude),
    [latitude, longitude],
  );

  useEffect(() => {
    const receivePoint = (event: MessageEvent) => {
      if (event.source !== frameRef.current?.contentWindow) return;
      try {
        const point = typeof event.data === "string" ? JSON.parse(event.data) : event.data;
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
        // Ignore messages that are not map coordinates.
      }
    };
    window.addEventListener("message", receivePoint);
    return () => window.removeEventListener("message", receivePoint);
  }, [onLocationChange]);

  return (
    <View style={styles.container}>
      {React.createElement("iframe" as any, {
        ref: frameRef,
        title: "Select restaurant location",
        srcDoc: html,
        sandbox: "allow-scripts allow-same-origin",
        style: { width: "100%", height: "100%", border: 0, display: "block" },
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { height: 320, overflow: "hidden", borderRadius: 12, borderWidth: 1, borderColor: "#CBD5E1", backgroundColor: "#F1F5F9" },
});
