export interface LocationSearchResult {
  id: string;
  title: string;
  displayName: string;
  coordinate: {
    latitude: number;
    longitude: number;
  };
}

interface PhotonFeature {
  properties: {
    osm_type?: string;
    osm_id?: number;
    name?: string;
    housenumber?: string;
    street?: string;
    postcode?: string;
    district?: string;
    city?: string;
    county?: string;
    state?: string;
    country?: string;
  };
  geometry: {
    coordinates: [number, number];
  };
}

interface PhotonSearchResponse {
  features: PhotonFeature[];
}

const searchCache = new Map<string, LocationSearchResult[]>();

function formatPlaceName(properties: PhotonFeature['properties']): string {
  const streetAddress = [properties.housenumber, properties.street]
    .filter(Boolean)
    .join(' ');
  const parts = [
    properties.name,
    streetAddress,
    properties.district,
    properties.city,
    properties.county,
    properties.state,
    properties.country,
  ].filter((part): part is string => Boolean(part));

  return [...new Set(parts)].join(', ');
}

export async function searchLocations(
  query: string,
  signal?: AbortSignal,
): Promise<LocationSearchResult[]> {
  const trimmedQuery = query.trim();
  if (trimmedQuery.length < 3) {
    throw new Error('Enter at least 3 characters to search.');
  }

  const cacheKey = trimmedQuery.toLocaleLowerCase();
  const cachedResults = searchCache.get(cacheKey);
  if (cachedResults) return cachedResults;

  const parameters = new URLSearchParams({
    q: trimmedQuery,
    limit: '6',
    lang: 'en',
  });

  const response = await fetch(
    `https://photon.komoot.io/api/?${parameters.toString()}`,
    {
      signal,
      headers: {
        Accept: 'application/json',
        // Identify the app to the public Photon service instead of using
        // the generic native networking client User-Agent.
        'User-Agent': 'StandaloneMap/1.0 (https://github.com/Ntlahla5408/StandaloneMap)',
      },
    },
  );

  if (!response.ok) {
    if (response.status === 403) {
      throw new Error(
        'Photon refused this request (HTTP 403). The public geocoding service may have restricted this app or network; try again later.',
      );
    }
    if (response.status === 429) {
      throw new Error(
        'Location search is temporarily rate-limited. Please wait a moment and try again.',
      );
    }
    throw new Error(`Location search returned HTTP ${response.status}.`);
  }

  const data = (await response.json()) as PhotonSearchResponse;
  const results = data.features.map((feature, index) => {
    const [longitude, latitude] = feature.geometry.coordinates;
    const title = feature.properties.name || formatPlaceName(feature.properties) || 'Unnamed place';
    const displayName = formatPlaceName(feature.properties) || title;
    const id = feature.properties.osm_type && feature.properties.osm_id
      ? `${feature.properties.osm_type}-${feature.properties.osm_id}`
      : `${title}-${latitude}-${longitude}-${index}`;

    return {
      id,
      title,
      displayName,
      coordinate: { latitude, longitude },
    };
  }).filter((result) =>
    Number.isFinite(result.coordinate.latitude) &&
    Number.isFinite(result.coordinate.longitude),
  );

  searchCache.set(cacheKey, results);
  return results;
}
