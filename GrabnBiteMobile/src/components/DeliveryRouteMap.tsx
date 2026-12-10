import React, { useMemo } from "react";
import { Platform, StyleSheet, View } from "react-native";
import { WebView } from "react-native-webview";

type Coordinate = {
  latitude: number;
  longitude: number;
};

type DeliveryRouteMapProps = {
  pickup: Coordinate;
  dropoff: Coordinate;
  driver?: Coordinate | null;
  height?: number;
};

function isValidCoordinate(point: Coordinate): boolean {
  return Number.isFinite(point.latitude) &&
    Number.isFinite(point.longitude) &&
    point.latitude >= -90 && point.latitude <= 90 &&
    point.longitude >= -180 && point.longitude <= 180;
}

function createDeliveryMapHtml(
  pickup: Coordinate,
  dropoff: Coordinate,
  driver?: Coordinate | null,
): string {
  const driverPoint = driver && isValidCoordinate(driver) ? driver : null;
  const points = [
    { label: "Restaurant pickup", color: "#16A34A", point: pickup },
    { label: "Delivery address", color: "#F97316", point: dropoff },
    ...(driverPoint ? [{ label: "Your location", color: "#2563EB", point: driverPoint }] : []),
  ];
  const boundsPoints = points.map(({ point }) => [point.longitude, point.latitude]);
  const markerScript = points.map(({ label, color, point }) => `
    new maplibregl.Marker({ color: "${color}" })
      .setLngLat([${point.longitude}, ${point.latitude}])
      .setPopup(new maplibregl.Popup({ offset: 24 }).setText("${label}"))
      .addTo(map);
  `).join("\n");

  const routeCoordinates = [
    [pickup.longitude, pickup.latitude],
    [dropoff.longitude, dropoff.latitude],
  ];

  return `<!doctype html>
<html>
<head>
  <meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1">
  <link href="https://unpkg.com/maplibre-gl@5.6.2/dist/maplibre-gl.css" rel="stylesheet">
  <style>
    html, body, #map { margin: 0; padding: 0; width: 100%; height: 100%; }
    #map { min-height: 260px; background: #eef2f3; }
    #legend { position: absolute; z-index: 2; top: 10px; left: 10px; right: 10px; display: flex; flex-wrap: wrap; gap: 12px; padding: 9px 11px; border-radius: 8px; background: rgba(255,255,255,.96); color: #334155; font: 12px Arial,sans-serif; box-shadow: 0 1px 5px rgba(15,23,42,.16); }
    .item { display: flex; align-items: center; gap: 5px; }
    .dot { width: 9px; height: 9px; border-radius: 50%; display: inline-block; }
    #attribution { position: absolute; z-index: 2; bottom: 5px; left: 7px; padding: 3px 6px; border-radius: 4px; background: rgba(255,255,255,.9); color: #334155; font: 10px Arial,sans-serif; }
    #attribution a { color: #334155; }
  </style>
</head>
<body>
  <div id="map"></div>
  <div id="legend">
    <span class="item"><i class="dot" style="background:#16A34A"></i>Pickup</span>
    <span class="item"><i class="dot" style="background:#F97316"></i>Drop-off</span>
    ${driverPoint ? '<span class="item"><i class="dot" style="background:#2563EB"></i>Driver</span>' : ''}
  </div>
  <div id="attribution"><a href="https://openfreemap.org" target="_blank">OpenFreeMap</a> © OpenMapTiles · <a href="https://www.openstreetmap.org/copyright" target="_blank">OpenStreetMap</a></div>
  <script src="https://unpkg.com/maplibre-gl@5.6.2/dist/maplibre-gl.js"></script>
  <script>
    const map = new maplibregl.Map({
      container: "map",
      style: "https://tiles.openfreemap.org/styles/liberty",
      center: [${pickup.longitude}, ${pickup.latitude}],
      zoom: 12
    });
    // Temporary diagnostics: expose the map instance and trace MapLibre's
    // style, source, tile, and rendering lifecycle from the parent console.
    window.__deliveryMap = map;
    console.info("[DeliveryMap] initialized", {
      center: [${pickup.longitude}, ${pickup.latitude}],
      pickup: [${pickup.longitude}, ${pickup.latitude}],
      dropoff: [${dropoff.longitude}, ${dropoff.latitude}]
    });
    map.on("style.load", () => {
      console.info("[DeliveryMap] style.load", {
        styleLoaded: map.isStyleLoaded(),
        sources: Object.keys(map.getStyle().sources || {})
      });
    });
    map.on("sourcedata", (event) => {
      if (event.sourceId === "openmaptiles" || event.sourceId === "ne2_shaded") {
        console.info("[DeliveryMap] sourcedata", {
          sourceId: event.sourceId,
          sourceDataType: event.sourceDataType,
          isSourceLoaded: event.isSourceLoaded,
          tile: event.tile ? {
            tileID: event.tile.tileID,
            state: event.tile.state
          } : null
        });
      }
    });
    map.on("idle", () => {
      console.info("[DeliveryMap] idle", {
        styleLoaded: map.isStyleLoaded(),
        tilesLoaded: map.areTilesLoaded(),
        zoom: map.getZoom(),
        center: map.getCenter().toArray(),
        sourceCacheIds: Object.keys(map.style.sourceCaches || {})
      });
    });
    map.addControl(new maplibregl.NavigationControl({ showCompass: false }), "top-right");
    map.on("error", (event) => {
      console.error("[DeliveryMap] error:", event.error || event);
    });
    map.on("load", () => {
      console.info("[DeliveryMap] load", {
        styleLoaded: map.isStyleLoaded(),
        tilesLoaded: map.areTilesLoaded()
      });
      ${markerScript}
      map.addSource("delivery-route", {
        type: "geojson",
        data: {
          type: "Feature",
          geometry: { type: "LineString", coordinates: ${JSON.stringify(routeCoordinates)} }
        }
      });
      map.addLayer({
        id: "delivery-route-line",
        type: "line",
        source: "delivery-route",
        paint: { "line-color": "#2563EB", "line-width": 4, "line-opacity": 0.8, "line-dasharray": [2, 2] }
      });
      const bounds = new maplibregl.LngLatBounds();
      ${JSON.stringify(boundsPoints)}.forEach(point => bounds.extend(point));
      map.fitBounds(bounds, { padding: { top: 65, bottom: 35, left: 35, right: 35 }, maxZoom: 15 });
    });
  </script>
</body>
</html>`;
}

export default function DeliveryRouteMap({
  pickup,
  dropoff,
  driver = null,
  height = 280,
}: DeliveryRouteMapProps) {
  const html = useMemo(() => {
    if (!isValidCoordinate(pickup) || !isValidCoordinate(dropoff)) return "";
    return createDeliveryMapHtml(pickup, dropoff, driver);
  }, [pickup.latitude, pickup.longitude, dropoff.latitude, dropoff.longitude, driver?.latitude, driver?.longitude]);

  if (!html) return null;

  return (
    <View style={[styles.container, { height }]}>
      {Platform.OS === "web" ? (
        React.createElement("iframe", {
          title: "Delivery route map",
          srcDoc: html,
          style: {
            width: "100%",
            height: "100%",
            border: 0,
            display: "block",
          },
          loading: "lazy",
        } as any)
      ) : (
        <WebView
          originWhitelist={["*"]}
          source={{ html }}
          javaScriptEnabled
          domStorageEnabled
          scrollEnabled={false}
          style={styles.webView}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    width: "100%",
    overflow: "hidden",
    borderRadius: 12,
    backgroundColor: "#EEF2F3",
  },
  webView: {
    flex: 1,
    backgroundColor: "transparent",
  },
});
