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
  <link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css">
  <style>
    html, body { margin: 0; padding: 0; width: 100%; height: 100%; font-family: Arial, sans-serif; }
    #map { width: 100%; height: 100%; min-height: 300px; background: #eef2f3; }
    .search { position: absolute; z-index: 1000; top: 10px; left: 10px; right: 10px; display: flex; gap: 6px; }
    .search input { flex: 1; min-width: 0; padding: 11px; border: 1px solid #cbd5e1; border-radius: 8px; font-size: 14px; background: white; }
    .search button { padding: 0 13px; border: 0; border-radius: 8px; background: #0f766e; color: white; font-weight: 700; }
    #message { position: absolute; z-index: 1000; bottom: 10px; left: 10px; right: 10px; padding: 7px 10px; border-radius: 7px; background: rgba(255,255,255,.94); color: #334155; font-size: 11px; }
    .leaflet-top { top: 54px; }
  </style>
</head>
<body>
  <div id="map"></div>
  <div class="search">
    <input id="address" type="search" placeholder="Search an address or place in South Africa">
    <button id="searchButton" type="button">Search</button>
  </div>
  <div id="message">Tap the map to place your restaurant pin.</div>
  <script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script>
  <script>
    (function () {
      var map = L.map('map', { zoomControl: true }).setView([${initialLatitude}, ${initialLongitude}], ${initialZoom});
      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 19,
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
      }).addTo(map);
      var marker = null;
      var message = document.getElementById('message');

      function publishPoint(point) {
        var value = { latitude: Number(point.lat.toFixed(7)), longitude: Number(point.lng.toFixed(7)) };
        message.textContent = 'Location selected. Drag the pin or tap elsewhere to adjust.';
        if (window.ReactNativeWebView && window.ReactNativeWebView.postMessage) {
          window.ReactNativeWebView.postMessage(JSON.stringify(value));
        }
        if (window.parent && window.parent !== window) {
          window.parent.postMessage(JSON.stringify(value), '*');
        }
      }

      function setPoint(lat, lng) {
        var point = L.latLng(lat, lng);
        if (!marker) {
          marker = L.marker(point, { draggable: true }).addTo(map);
          marker.on('dragend', function (event) { publishPoint(event.target.getLatLng()); });
        } else {
          marker.setLatLng(point);
        }
        publishPoint(point);
      }

      map.on('click', function (event) { setPoint(event.latlng.lat, event.latlng.lng); });

      var savedLat = ${hasSavedPoint ? "initialLatitude" : "null"};
      var savedLng = ${hasSavedPoint ? "initialLongitude" : "null"};
      if (savedLat !== null && savedLng !== null) {
        marker = L.marker([savedLat, savedLng], { draggable: true }).addTo(map);
        marker.on('dragend', function (event) { publishPoint(event.target.getLatLng()); });
      }

      var lastSearchAt = 0;
      async function searchAddress() {
        if (Date.now() - lastSearchAt < 1000) { message.textContent = 'Please wait a moment before searching again.'; return; }
        lastSearchAt = Date.now();
        var query = document.getElementById('address').value.trim();
        if (!query) { message.textContent = 'Enter an address to search.'; return; }
        message.textContent = 'Searching for the address…';
        try {
          var url = 'https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&countrycodes=za&q=' + encodeURIComponent(query);
          var response = await fetch(url, { headers: { 'Accept-Language': 'en' } });
          if (!response.ok) throw new Error('Search service unavailable');
          var results = await response.json();
          if (!results.length) { message.textContent = 'No matching address found. Tap the map to place the pin manually.'; return; }
          var result = results[0];
          map.setView([Number(result.lat), Number(result.lon)], 17);
          setPoint(Number(result.lat), Number(result.lon));
          message.textContent = result.display_name || 'Address found. Adjust the pin if needed.';
        } catch (error) {
          message.textContent = 'Address search is unavailable. You can still tap the map to select a location.';
        }
      }
      document.getElementById('searchButton').addEventListener('click', searchAddress);
      document.getElementById('address').addEventListener('keydown', function (event) {
        if (event.key === 'Enter') searchAddress();
      });
      setTimeout(function () { map.invalidateSize(); }, 250);
    })();
  </script>
</body>
</html>`;
}
