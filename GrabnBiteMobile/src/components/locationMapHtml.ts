export function createLocationMapHtml(latitude: number | null, longitude: number | null): string {
  const hasSavedPoint =
    typeof latitude === "number" &&
    Number.isFinite(latitude) &&
    typeof longitude === "number" &&
    Number.isFinite(longitude);
  const initialLatitude = hasSavedPoint ? latitude : -33.9608;
  const initialLongitude = hasSavedPoint ? longitude : 25.6022;
  const initialZoom = hasSavedPoint ? 16 : 12;

  return `<!doctype html>
<html>
<head>
  <meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1">
  <link href="https://unpkg.com/maplibre-gl@5.6.2/dist/maplibre-gl.css" rel="stylesheet">
  <style>
    html, body { margin: 0; padding: 0; width: 100%; height: 100%; font-family: Arial, sans-serif; }
    #map { width: 100%; height: 100%; min-height: 300px; background: #eef2f3; }
    #message { position: absolute; z-index: 2; top: 10px; left: 10px; right: 10px; padding: 9px 11px; border-radius: 7px; background: rgba(255,255,255,.95); color: #334155; font-size: 12px; box-shadow: 0 1px 5px rgba(15,23,42,.16); }
    #attribution { position: absolute; z-index: 2; bottom: 5px; left: 7px; padding: 3px 6px; border-radius: 4px; background: rgba(255,255,255,.9); color: #334155; font-size: 10px; }
    #attribution a { color: #334155; }
    .maplibregl-ctrl-bottom-right { bottom: 20px; }
  </style>
</head>
<body>
  <div id="map"></div>
  <div id="message">Tap the map to place your restaurant pin. Drag the pin to adjust it.</div>
  <div id="attribution"><a href="https://openfreemap.org" target="_blank">OpenFreeMap</a> © <a href="https://www.openmaptiles.org/" target="_blank">OpenMapTiles</a> · Data from <a href="https://www.openstreetmap.org/copyright" target="_blank">OpenStreetMap</a></div>
  <script src="https://unpkg.com/maplibre-gl@5.6.2/dist/maplibre-gl.js"></script>
  <script>
    (function () {
      var map = new maplibregl.Map({
        container: 'map',
        style: 'https://tiles.openfreemap.org/styles/liberty',
        center: [${initialLongitude}, ${initialLatitude}],
        zoom: ${initialZoom},
        attributionControl: true
      });
      map.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'top-right');
      var marker = null;
      var message = document.getElementById('message');

      function publishPoint(point) {
        var value = {
          latitude: Number(point.lat.toFixed(7)),
          longitude: Number(point.lng.toFixed(7))
        };
        message.textContent = 'Location selected. Drag the pin or tap elsewhere to adjust.';
        if (window.ReactNativeWebView && window.ReactNativeWebView.postMessage) {
          window.ReactNativeWebView.postMessage(JSON.stringify(value));
        }
        if (window.parent && window.parent !== window) {
          window.parent.postMessage(JSON.stringify(value), '*');
        }
      }

      function setPoint(lng, lat) {
        var point = { lng: lng, lat: lat };
        if (!marker) {
          marker = new maplibregl.Marker({ draggable: true, color: '#F97316' })
            .setLngLat([lng, lat])
            .addTo(map);
          marker.on('dragend', function () {
            var selected = marker.getLngLat();
            publishPoint({ lat: selected.lat, lng: selected.lng });
          });
        } else {
          marker.setLngLat([lng, lat]);
        }
        publishPoint(point);
      }

      map.on('click', function (event) {
        setPoint(event.lngLat.lng, event.lngLat.lat);
      });

      map.on('load', function () {
        var savedLat = ${hasSavedPoint ? "initialLatitude" : "null"};
        var savedLng = ${hasSavedPoint ? "initialLongitude" : "null"};
        if (savedLat !== null && savedLng !== null) {
          marker = new maplibregl.Marker({ draggable: true, color: '#F97316' })
            .setLngLat([savedLng, savedLat])
            .addTo(map);
          marker.on('dragend', function () {
            var selected = marker.getLngLat();
            publishPoint({ lat: selected.lat, lng: selected.lng });
          });
        }
      });
    })();
  </script>
</body>
</html>`;
}
