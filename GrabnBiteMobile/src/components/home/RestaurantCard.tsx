import { Image, Pressable, StyleSheet, Text, View } from "react-native";
import { AppThemeColors, useThemePreference } from "../../context/ThemeContext";

interface RestaurantCardProps {
  name: string;
  cuisine: string;
  isOpen: boolean;
  imageUrl: string | null;
  preparationTime: string;
  location: string;
  cardWidth?: number;
  onPress?: () => void;
}

export default function RestaurantCard({
  name,
  cuisine,
  isOpen,
  imageUrl,
  preparationTime,
  location,
  cardWidth,
  onPress,
}: RestaurantCardProps) {
  const { theme } = useThemePreference();
  const colors = AppThemeColors[theme];

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`View ${name} menu and details`}
      style={({ pressed }) => [
        styles.card,
        {
          width: cardWidth ?? 290,
          marginRight: cardWidth ? 0 : 14,
          backgroundColor: colors.surface,
          borderColor: colors.border,
        },
        pressed && styles.cardPressed,
      ]}
      onPress={onPress}
    >
      {imageUrl ? (
        <Image source={{ uri: imageUrl }} style={styles.image} resizeMode="cover" />
      ) : (
        <View style={[styles.imagePlaceholder, { backgroundColor: colors.surfaceElevated }]}>
          <Text style={styles.placeholderIcon}>🍽️</Text>
          <Text style={[styles.placeholderText, { color: colors.textSecondary }]}>
            No image available
          </Text>
        </View>
      )}

      <View style={styles.content}>
        <Text style={[styles.name, { color: colors.text }]} numberOfLines={1}>
          {name}
        </Text>

        <Text style={[styles.cuisine, { color: colors.textSecondary }]} numberOfLines={2}>
          {cuisine}
        </Text>

        <View style={styles.locationContainer}>
          <Text style={styles.locationIcon}>📍</Text>
          <Text style={[styles.locationText, { color: colors.textSecondary }]} numberOfLines={1}>
            {location}
          </Text>
        </View>

        <View style={styles.details}>
          <View style={styles.statusContainer}>
            <View
              style={[
                styles.statusDot,
                { backgroundColor: isOpen ? "#16A34A" : "#94A3B8" },
              ]}
            />
            <Text
              style={[
                styles.statusText,
                { color: isOpen ? "#16A34A" : colors.textSecondary },
              ]}
            >
              {isOpen ? "Open now" : "Closed"}
            </Text>
          </View>

          {isOpen && preparationTime !== "Prep time unavailable" && (
            <>
              <Text style={styles.separator}>•</Text>
              <Text style={[styles.time, { color: colors.textSecondary }]}>
                {preparationTime}
              </Text>
            </>
          )}
        </View>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: "#FFFFFF",
    borderRadius: 16,
    borderWidth: 1,
    overflow: "hidden",
    marginRight: 14,
    shadowColor: "#000000",
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.09,
    shadowRadius: 8,
    elevation: 2,
  },

  cardPressed: {
    opacity: 0.88,
    transform: [{ scale: 0.99 }],
  },

  image: {
    width: "100%",
    height: 170,
    backgroundColor: "#EEF2F6",
  },

  imagePlaceholder: {
    width: "100%",
    height: 170,
    justifyContent: "center",
    alignItems: "center",
  },

  placeholderIcon: {
    fontSize: 42,
    marginBottom: 6,
  },

  placeholderText: {
    fontSize: 12,
  },

  content: {
    padding: 15,
  },

  name: {
    fontSize: 17,
    fontWeight: "800",
  },

  cuisine: {
    marginTop: 5,
    fontSize: 13,
    lineHeight: 18,
    minHeight: 36,
  },

  locationContainer: {
    flexDirection: "row",
    alignItems: "center",
    marginTop: 9,
  },

  locationIcon: {
    fontSize: 12,
    marginRight: 5,
  },

  locationText: {
    flex: 1,
    fontSize: 12,
  },

  details: {
    flexDirection: "row",
    alignItems: "center",
    marginTop: 13,
  },

  statusContainer: {
    flexDirection: "row",
    alignItems: "center",
  },

  statusDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    marginRight: 6,
  },

  statusText: {
    fontSize: 12,
    fontWeight: "700",
  },

  separator: {
    marginHorizontal: 7,
    color: "#94A3B8",
    fontSize: 12,
  },

  time: {
    fontSize: 12,
  },
});
