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
  city: string;
  onAddressChange: (value: string) => void;
  onCityChange: (value: string) => void;
  onSelect: (selection: AddressSelection) => void;
};

function getAddressLabel(feature: PhotonFeature): string {
  const p = feature.properties ?? {};
  const streetLine = [p.housenumber, p.street].filter(Boolean).join(" ");
  const primary = streetLine || p.name || p.locality || p.district || p.city || "Unnamed location";
  const locality = [p.city || p.locality || p.district, p.state, p.country]
    .filter(Boolean)
    .filter((part, index, all) => all.indexOf(part) === index)
    .join(", ");
  return [primary, locality].filter(Boolean).join(", ");
}

export default function AddressAutocomplete({
  address,
  city,
  onAddressChange,
  onCityChange,
  onSelect,
}: Props) {
  const [results, setResults] = useState<PhotonFeature[]>([]);
  const [loading, setLoading] = useState(false);
  const [searchError, setSearchError] = useState("");
  const [focused, setFocused] = useState(false);

  const query = useMemo(
    () => [address.trim(), city.trim(), "South Africa"].filter(Boolean).join(" "),
    [address, city],
  );

  useEffect(() => {
    if (!focused || address.trim().length < 3) {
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
        const url = `https://photon.komoot.io/api/?q=${encodeURIComponent(query)}&limit=6&lang=en`;
        const response = await fetch(url, {
          signal: controller.signal,
          headers: { Accept: "application/json" },
        });
        if (!response.ok) throw new Error("Address search is temporarily unavailable.");
        const data = await response.json();
        const features = Array.isArray(data?.features) ? data.features : [];
        setResults(features.filter((feature: PhotonFeature) => {
          const coordinates = feature.geometry?.coordinates;
          return Array.isArray(coordinates) &&
            Number.isFinite(coordinates[0]) &&
            Number.isFinite(coordinates[1]);
        }));
      } catch (error) {
        if (!controller.signal.aborted) {
          setResults([]);
          setSearchError("We couldn't load address suggestions. You can still enter the address manually.");
        }
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }, 350);

    return () => {
      clearTimeout(timeout);
      controller.abort();
    };
  }, [query, address, focused]);

  const handleSelect = (feature: PhotonFeature) => {
    const coordinates = feature.geometry?.coordinates;
    if (!coordinates) return;
    const p = feature.properties ?? {};
    const selectedAddress = [p.housenumber, p.street].filter(Boolean).join(" ") ||
      p.name || p.locality || p.district || p.city || address.trim();
    const selectedCity = p.city || p.locality || p.district || city.trim();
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
      <Text style={styles.label}>Physical address</Text>
      <TextInput
        value={address}
        onChangeText={(value) => {
          onAddressChange(value);
          setFocused(true);
        }}
        onFocus={() => setFocused(true)}
        placeholder="Start typing the street address or place name"
        placeholderTextColor="#94A3B8"
        autoCorrect={false}
        style={styles.input}
        accessibilityLabel="Restaurant physical address"
      />
      <Text style={styles.label}>City or suburb</Text>
      <TextInput
        value={city}
        onChangeText={(value) => {
          onCityChange(value);
          setFocused(true);
        }}
        onFocus={() => setFocused(true)}
        placeholder="City or suburb"
        placeholderTextColor="#94A3B8"
        style={styles.input}
        accessibilityLabel="Restaurant city or suburb"
      />

      {loading ? (
        <View style={styles.statusRow}>
          <ActivityIndicator size="small" color="#F97316" />
          <Text style={styles.helper}>Finding matching locations...</Text>
        </View>
      ) : null}

      {searchError ? <Text style={styles.helper}>{searchError}</Text> : null}

      {focused && results.length > 0 ? (
        <View style={styles.suggestions}>
          <Text style={styles.suggestionsHeading}>Suggested locations</Text>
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
        Choose a suggested location to save its map coordinates. You can also enter an address manually.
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
