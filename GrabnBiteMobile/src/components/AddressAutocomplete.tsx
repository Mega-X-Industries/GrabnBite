import { useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";

type PhotonFeature = {
  geometry?: { coordinates?: [number, number] };
  properties?: {
    name?: string;
    street?: string;
    housenumber?: string;
    postcode?: string;
    suburb?: string;
    neighbourhood?: string;
    city?: string;
    district?: string;
    locality?: string;
    county?: string;
    state?: string;
    country?: string;
  };
};

type AddressSelection = {
  address: string;
  city: string;
  latitude: number;
  longitude: number;
};

type Props = {
  address: string;
  onAddressChange: (value: string) => void;
  onSelect: (selection: AddressSelection) => void;
};

const SOUTH_AFRICA_BBOX = "16.45,-35.0,32.95,-22.0";

function normalize(value: string): string {
  return value.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, " ").trim();
}

function getLocationText(feature: PhotonFeature): string {
  const p = feature.properties ?? {};
  return [
    p.suburb, p.neighbourhood, p.locality, p.district, p.city,
    p.county, p.state, p.country,
  ].filter(Boolean).join(" ");
}

function matchesLocationTerm(term: string, feature: PhotonFeature): boolean {
  const wanted = normalize(term);
  const candidate = normalize(getLocationText(feature));
  if (!wanted || candidate.includes(wanted)) return true;

  if (wanted.includes("gqeberha")) {
    return candidate.includes("port elizabeth") || candidate.includes("nelson mandela bay");
  }
  if (wanted.includes("port elizabeth") || wanted.includes("nelson mandela bay")) {
    return candidate.includes("gqeberha");
  }
  return false;
}

function matchesRequestedArea(locationTerms: string[], feature: PhotonFeature): boolean {
  const p = feature.properties ?? {};
  const knownLocationFields = [
    p.suburb, p.neighbourhood, p.locality, p.district, p.city, p.county, p.state,
  ].filter(Boolean);
  const candidate = normalize(getLocationText(feature));

  // Photon sometimes omits the suburb from a street result. Do not discard
  // an otherwise valid city match solely because that optional field is absent.
  const requestedCity = locationTerms[locationTerms.length - 1] ?? "";
  const cityKnown = Boolean(p.city || p.district || p.locality || p.county);
  const cityMatches = !requestedCity || !cityKnown ||
    matchesLocationTerm(requestedCity, feature);

  const requestedSuburbs = locationTerms.slice(0, -1);
  const knownSuburbFields = [p.suburb, p.neighbourhood].filter(Boolean);
  const suburbMatches = requestedSuburbs.every((term) => {
    const wanted = normalize(term);
    if (
      wanted.includes("gqeberha") ||
      wanted.includes("port elizabeth") ||
      wanted.includes("nelson mandela bay")
    ) {
      return matchesLocationTerm(term, feature);
    }
    if (!knownSuburbFields.length) return true;
    return knownSuburbFields.some((value) => normalize(value).includes(wanted)) ||
      candidate.includes(wanted);
  });

  // A result with explicit, conflicting city metadata is never accepted.
  // Missing optional suburb metadata is tolerated because Photon is incomplete
  // for some South African street-level records.
  return cityMatches && suburbMatches && knownLocationFields.length > 0;
}

function getAddressLabel(feature: PhotonFeature): string {
  const p = feature.properties ?? {};
  const streetLine = [p.housenumber, p.street].filter(Boolean).join(" ");
  const primary = streetLine || p.name || p.locality || p.district || p.city || "Unnamed location";
  const locality = [
    p.suburb, p.neighbourhood, p.locality, p.city || p.district, p.state, p.country,
  ].filter(Boolean).filter((part, index, all) => all.indexOf(part) === index);
  return [primary, ...locality].filter(Boolean).join(", ");
}

function getEnteredStreetNumber(address: string): string {
  const firstPart = address.split(",")[0]?.trim() ?? "";
  const match = firstPart.match(/^(\d+[A-Za-z]?(?:\s*\/\s*\d+[A-Za-z]?)?|Unit\s+[A-Za-z0-9-]+|Suite\s+[A-Za-z0-9-]+)/i);
  return match?.[0] ?? "";
}

export default function AddressAutocomplete({ address, onAddressChange, onSelect }: Props) {
  const [results, setResults] = useState<PhotonFeature[]>([]);
  const [loading, setLoading] = useState(false);
  const [searchError, setSearchError] = useState("");
  const [focused, setFocused] = useState(false);

  const addressParts = useMemo(
    () => address.split(",").map((part) => part.trim()).filter(Boolean),
    [address],
  );
  const query = useMemo(() => {
    const parts = [...addressParts];
    if (parts.length) {
      parts[0] = parts[0].replace(/^(?:\d+[A-Za-z]?(?:\s*\/\s*\d+[A-Za-z]?)?|Unit\s+[A-Za-z0-9-]+|Suite\s+[A-Za-z0-9-]+)\s+/i, "");
    }
    return parts.join(", ");
  }, [addressParts]);

  useEffect(() => {
    if (!focused || address.trim().length === 0) {
      setResults([]);
      setLoading(false);
      setSearchError("");
      return;
    }

    const controller = new AbortController();
    const timeout = setTimeout(async () => {
      setLoading(true);
      setSearchError("");
      try {
        const url = `https://photon.komoot.io/api/?q=${encodeURIComponent(query)}&limit=10&lang=en&bbox=${SOUTH_AFRICA_BBOX}`;
        const response = await fetch(url, {
          signal: controller.signal,
          headers: { Accept: "application/json" },
        });
        if (!response.ok) throw new Error("Address search is temporarily unavailable.");
        const data = await response.json();
        const features = Array.isArray(data?.features) ? data.features : [];
        const locationTerms = addressParts.slice(1);
        setResults(features.filter((feature: PhotonFeature) => {
          const coordinates = feature.geometry?.coordinates;
          const validCoordinates = Array.isArray(coordinates) &&
            Number.isFinite(coordinates[0]) &&
            Number.isFinite(coordinates[1]);
          const country = normalize(feature.properties?.country ?? "");
          const inSouthAfrica = !country || country === "south africa";
          const matchesEnteredArea = matchesRequestedArea(locationTerms, feature);
          return validCoordinates && inSouthAfrica && matchesEnteredArea;
        }));
      } catch {
        if (!controller.signal.aborted) {
          setResults([]);
          setSearchError("We couldn't load address suggestions. Check your connection or enter the address manually.");
        }
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }, 400);

    return () => {
      clearTimeout(timeout);
      controller.abort();
    };
  }, [query, address, addressParts, focused]);

  const handleSelect = (feature: PhotonFeature) => {
    const coordinates = feature.geometry?.coordinates;
    if (!coordinates) return;

    const p = feature.properties ?? {};
    const enteredNumber = getEnteredStreetNumber(address);
    const street = p.street || p.name || "";
    const firstLine = [enteredNumber || p.housenumber, street]
      .filter(Boolean)
      .join(" ") || addressParts[0];

    // Complete the address with the location details returned by Photon.
    // Keep user-entered locality terms as fallbacks when Photon omits them.
    const localityParts = [
      p.suburb,
      p.neighbourhood,
      ...addressParts.slice(1),
      p.locality,
      p.city || p.district,
      p.state,
    ].filter((part): part is string => Boolean(part?.trim()));

    const uniqueLocalityParts: string[] = [];
    const seenLocalityParts = new Set<string>();
    for (const part of localityParts) {
      const normalizedPart = normalize(part);
      if (normalizedPart && !seenLocalityParts.has(normalizedPart)) {
        uniqueLocalityParts.push(part.trim());
        seenLocalityParts.add(normalizedPart);
      }
    }

    const selectedAddress = [firstLine, ...uniqueLocalityParts]
      .filter(Boolean)
      .join(", ");
    const selectedCity =
      p.city || p.locality || p.district ||
      addressParts[addressParts.length - 1] || "";

    onSelect({
      address: selectedAddress,
      city: selectedCity,
      longitude: coordinates[0],
      latitude: coordinates[1],
    });
    setResults([]);
    setFocused(false);
  };

  return (
    <View style={styles.container}>
      <Text style={styles.label}>Full restaurant address *</Text>
      <TextInput
        value={address}
        onChangeText={(value) => {
          onAddressChange(value);
          setFocused(true);
        }}
        onFocus={() => setFocused(true)}
        placeholder="e.g. 6 Marine Drive, Summerstrand, Gqeberha"
        placeholderTextColor="#94A3B8"
        autoCorrect={false}
        autoCapitalize="words"
        style={styles.input}
        accessibilityLabel="Full restaurant address including street number, suburb and city"
      />

      {loading ? (
        <View style={styles.statusRow}>
          <ActivityIndicator size="small" color="#F97316" />
          <Text style={styles.helper}>Finding locations in South Africa...</Text>
        </View>
      ) : null}

      {searchError ? <Text style={styles.helper}>{searchError}</Text> : null}

      {focused && address.trim().length > 0 && !loading && results.length === 0 && !searchError ? (
        <Text style={styles.helper}>
          No matching location found in the suburb and city you entered. Check the spelling or adjust the address.
        </Text>
      ) : null}

      {focused && results.length > 0 ? (
        <View style={styles.suggestions}>
          <Text style={styles.suggestionsHeading}>Matching locations</Text>
          {results.map((feature, index) => (
            <Pressable
              key={`${feature.geometry?.coordinates?.join(",") ?? "place"}-${index}`}
              style={styles.suggestion}
              onPress={() => handleSelect(feature)}
              accessibilityRole="button"
              accessibilityLabel={`Select ${getAddressLabel(feature)}`}
            >
              <Text style={styles.suggestionTitle}>{getAddressLabel(feature)}</Text>
              <Text style={styles.suggestionHint}>Use this location</Text>
            </Pressable>
          ))}
          <Pressable onPress={() => setFocused(false)} style={styles.dismiss}>
            <Text style={styles.dismissText}>Close suggestions</Text>
          </Pressable>
        </View>
      ) : null}

      <Text style={styles.helper}>
        Suggestions start as soon as you type. Continue entering the street, suburb and city to narrow the results. Include the building number in the address you save.
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { marginBottom: 12 },
  label: { color: "#334155", fontSize: 13, fontWeight: "700", marginBottom: 6, marginTop: 3 },
  input: {
    minHeight: 46,
    borderWidth: 1,
    borderColor: "#CBD5E1",
    borderRadius: 9,
    backgroundColor: "#FFFFFF",
    paddingHorizontal: 12,
    paddingVertical: 10,
    color: "#0F172A",
    fontSize: 14,
    marginBottom: 12,
  },
  statusRow: { flexDirection: "row", alignItems: "center", gap: 8, paddingVertical: 8 },
  helper: { color: "#64748B", fontSize: 12, lineHeight: 18, marginTop: 5 },
  suggestions: {
    borderWidth: 1,
    borderColor: "#E2E8F0",
    borderRadius: 10,
    backgroundColor: "#FFFFFF",
    overflow: "hidden",
    marginTop: -5,
    marginBottom: 10,
  },
  suggestionsHeading: {
    color: "#64748B",
    fontSize: 11,
    fontWeight: "800",
    textTransform: "uppercase",
    paddingHorizontal: 12,
    paddingVertical: 10,
    backgroundColor: "#F8FAFC",
  },
  suggestion: { paddingHorizontal: 12, paddingVertical: 11, borderTopWidth: 1, borderTopColor: "#F1F5F9" },
  suggestionTitle: { color: "#0F172A", fontSize: 13, fontWeight: "700", lineHeight: 19 },
  suggestionHint: { color: "#64748B", fontSize: 11, marginTop: 3 },
  dismiss: { padding: 10, alignItems: "center", borderTopWidth: 1, borderTopColor: "#E2E8F0" },
  dismissText: { color: "#C2410C", fontSize: 12, fontWeight: "700" },
});
