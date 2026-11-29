import { useRouter, type Href } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from "react-native";

import CustomerBottomNav from "../components/CustomerBottomNav";
import CategoryList from "../components/home/CategoryList";
import HomeHeader from "../components/home/HomeHeader";
import RestaurantCard from "../components/home/RestaurantCard";
import SearchBar from "../components/home/SearchBar";
import SectionHeader from "../components/home/SectionHeader";

import { getRestaurants } from "../services/restaurantService";
import { Restaurant } from "../types/restaurant";
import { AppThemeColors, useThemePreference } from "../context/ThemeContext";
import { useAuth } from "../context/authContext";
import { Layout, Radius, Spacing, Typography } from "../constants/designSystem";
import { useErrorFeedback } from "../context/ErrorFeedbackContext";
import { getUserFacingError, logAppError } from "../services/errorHandler";

export default function HomeScreen() {
  const router = useRouter();
  const { theme } = useThemePreference();
  const { user } = useAuth();
  const { showError } = useErrorFeedback();
  const { width } = useWindowDimensions();
  const colors = AppThemeColors[theme];
  const normalizedRole = user?.role?.trim().toLowerCase();
  const isWideLayout = width >= 760;
  const contentWidth = Math.min(width, 1200) - Layout.screenHorizontal * 2;
  const gridColumns = width >= 1120 ? 3 : 2;
  const restaurantCardWidth = Math.max(
    250,
    (contentWidth - (gridColumns - 1) * 14) / gridColumns,
  );

  useEffect(() => {
    if (!normalizedRole || normalizedRole === "customer") {
      return;
    }

    if (normalizedRole === "driver") {
      router.replace("/driver-dashboard");
    } else if (normalizedRole === "restaurant") {
      router.replace("/restaurant-dashboard");
    } else if (normalizedRole === "admin") {
      router.replace("/admin-dashboard");
    }
  }, [normalizedRole, router]);

  const [search, setSearch] = useState("");
  const [restaurants, setRestaurants] = useState<Restaurant[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  const loadRestaurantsRetryRef = useRef<() => void>(() => {});

  const loadRestaurants = useCallback(async () => {
    setLoading(true);
    try {
      const data = await getRestaurants();
      setError(false);

      // Customers should only discover restaurants approved by an administrator.
      setRestaurants(data.filter((restaurant) => restaurant.isApproved));
    } catch (err) {
      logAppError("Loading restaurant list", err);
      setError(true);
      showError(
        getUserFacingError(err, {
          title: "We could not load restaurants",
          message: "Restaurants are not available right now. Please try again shortly.",
          actionLabel: "Try again",
        }),
        () => loadRestaurantsRetryRef.current(),
      );
    } finally {
      setLoading(false);
    }
  }, [showError]);

  useEffect(() => {
    loadRestaurantsRetryRef.current = () => {
      void loadRestaurants();
    };
  }, [loadRestaurants]);

  useEffect(() => {
    if (user && normalizedRole !== "customer") {
      return;
    }
    loadRestaurantsRetryRef.current();
  }, [loadRestaurants, user, normalizedRole]);

  const filteredRestaurants = useMemo(() => {
    const searchTerm = search.trim().toLowerCase();

    if (!searchTerm) {
      return restaurants;
    }

    return restaurants.filter((restaurant) => {
      return (
        restaurant.name.toLowerCase().includes(searchTerm) ||
        restaurant.description.toLowerCase().includes(searchTerm) ||
        restaurant.address.toLowerCase().includes(searchTerm) ||
        (restaurant.location ?? "").toLowerCase().includes(searchTerm)
      );
    });
  }, [restaurants, search]);

  if (user && normalizedRole !== "customer") {
    return null;
  }

  const renderRestaurantCard = (restaurant: Restaurant) => (
    <RestaurantCard
      key={restaurant.restaurantId}
      cardWidth={isWideLayout ? restaurantCardWidth : undefined}
      name={restaurant.name}
      cuisine={restaurant.description}
      location={restaurant.location?.trim() || "Location unavailable"}
      isOpen={restaurant.isOpen}
      imageUrl={restaurant.imageUrl}
      preparationTime={
        restaurant.averagePreparationTimeMinutes != null
          ? `${restaurant.averagePreparationTimeMinutes} min prep`
          : "Prep time unavailable"
      }
      onPress={() =>
        router.push({
          pathname: "/restaurant",
          params: { restaurantId: restaurant.restaurantId },
        })
      }
    />
  );

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <HomeHeader />

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
      >
        <View style={[styles.hero, { backgroundColor: colors.background }]}>
          <View style={styles.heroContent}>
            <Text style={[styles.eyebrow, { color: colors.accent }]}>
              GOOD FOOD. GREAT LOCAL RESTAURANTS.
            </Text>

            <Text style={[styles.heroTitle, { color: colors.text }]}>What are you craving today?</Text>

            <Text style={[styles.heroSubtitle, { color: colors.textSecondary }]}>
              Discover restaurants on GrubnBite and find something delicious.
            </Text>

            <SearchBar value={search} onChangeText={setSearch} />
          </View>
        </View>

        <View style={styles.section}>
          <SectionHeader
            title="Explore by category"
            subtitle="Choose what you're in the mood for"
          />
          <CategoryList onSelectCategory={setSearch} />
        </View>

        <View style={styles.section}>
          <SectionHeader
            title={search.trim() ? "Search results" : "Discover restaurants"}
            subtitle={
              search.trim()
                ? `Restaurants matching "${search.trim()}"`
                : "Browse approved restaurants available on GrubnBite"
            }
          />

          {loading && (
            <View style={styles.stateContainer}>
              <ActivityIndicator size="large" color={colors.accent} />
              <Text style={[styles.stateText, { color: colors.textSecondary }]}>
                Loading restaurants...
              </Text>
            </View>
          )}

          {!loading && error && (
            <View
              style={[
                styles.messageCard,
                { backgroundColor: colors.surface, borderColor: colors.border },
              ]}
            >
              <Text style={styles.messageIcon}>⚠️</Text>
              <Text style={[styles.messageTitle, { color: colors.text }]}>
                Restaurants couldn't be loaded
              </Text>
              <Text style={[styles.messageText, { color: colors.textSecondary }]}>
                Check your connection and try again.
              </Text>
              <Pressable
                accessibilityRole="button"
                onPress={() => loadRestaurantsRetryRef.current()}
                style={({ pressed }) => [
                  styles.retryButton,
                  { backgroundColor: colors.accent },
                  pressed && styles.buttonPressed,
                ]}
              >
                <Text style={styles.retryButtonText}>Try again</Text>
              </Pressable>
            </View>
          )}

          {!loading && !error && filteredRestaurants.length === 0 && (
            <View
              style={[
                styles.messageCard,
                { backgroundColor: colors.surface, borderColor: colors.border },
              ]}
            >
              <Text style={styles.messageIcon}>🍽️</Text>
              <Text style={[styles.messageTitle, { color: colors.text }]}>
                {search.trim() ? "No matching restaurants" : "No restaurants available yet"}
              </Text>
              <Text style={[styles.messageText, { color: colors.textSecondary }]}>
                {search.trim()
                  ? "Try another restaurant name, cuisine or location."
                  : "Approved restaurants will appear here when they become available."}
              </Text>
              {search.trim() !== "" && (
                <Pressable
                  accessibilityRole="button"
                  onPress={() => setSearch("")}
                  style={({ pressed }) => [
                    styles.clearSearchButton,
                    { borderColor: colors.accent },
                    pressed && styles.buttonPressed,
                  ]}
                >
                  <Text style={[styles.clearSearchText, { color: colors.accent }]}>
                    Clear search
                  </Text>
                </Pressable>
              )}
            </View>
          )}

          {!loading && !error && filteredRestaurants.length > 0 && (
            isWideLayout ? (
              <View style={styles.restaurantGrid}>
                {filteredRestaurants.map(renderRestaurantCard)}
              </View>
            ) : (
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.restaurantList}
              >
                {filteredRestaurants.map(renderRestaurantCard)}
              </ScrollView>
            )
          )}
        </View>
      </ScrollView>

      {user?.role?.trim().toLowerCase() === "customer" && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Open GrabnBite support chat"
          onPress={() => router.push("/chatbot" as Href)}
          style={[styles.chatButton, { backgroundColor: colors.accent }]}
        >
          <Text style={styles.chatButtonIcon}>✦</Text>
          <Text style={styles.chatButtonLabel}>Help</Text>
        </Pressable>
      )}

      <CustomerBottomNav />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },

  scrollContent: {
    paddingBottom: 112,
  },

  hero: {
    width: "100%",
    maxWidth: 1200,
    alignSelf: "center",
    marginTop: Spacing.sm,
    paddingHorizontal: Layout.screenHorizontal,
    paddingTop: Spacing.xxl,
    paddingBottom: Spacing.xxl,
    borderRadius: Radius.panel,
  },

  heroContent: {
    width: "100%",
    maxWidth: 900,
    alignSelf: "center",
  },

  eyebrow: {
    fontSize: 11,
    fontWeight: "800",
    letterSpacing: 1.4,
    marginBottom: 10,
  },

  heroTitle: {
    fontSize: Typography.display,
    fontWeight: "800",
    lineHeight: 38,
    marginBottom: 8,
  },

  heroSubtitle: {
    fontSize: 14,
    lineHeight: 21,
    marginBottom: Spacing.lg,
    maxWidth: 460,
  },

  section: {
    width: "100%",
    maxWidth: 1200,
    alignSelf: "center",
    paddingHorizontal: Layout.screenHorizontal,
    paddingTop: Spacing.xl,
  },

  stateContainer: {
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: Spacing.xxl,
  },

  stateText: {
    marginTop: 12,
    fontSize: 13,
  },

  messageCard: {
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: Spacing.xxl,
    paddingHorizontal: Spacing.lg,
    borderWidth: 1,
    borderRadius: Radius.panel,
  },

  messageIcon: {
    fontSize: 38,
    marginBottom: 10,
  },

  messageTitle: {
    fontSize: 17,
    fontWeight: "800",
    textAlign: "center",
    marginBottom: 6,
  },

  messageText: {
    fontSize: 13,
    lineHeight: 19,
    textAlign: "center",
    maxWidth: 380,
  },

  retryButton: {
    minWidth: 120,
    minHeight: 42,
    paddingHorizontal: 20,
    borderRadius: Radius.control,
    alignItems: "center",
    justifyContent: "center",
    marginTop: Spacing.lg,
  },

  retryButtonText: {
    color: "#FFFFFF",
    fontSize: 13,
    fontWeight: "800",
  },

  clearSearchButton: {
    minHeight: 40,
    paddingHorizontal: 16,
    borderWidth: 1,
    borderRadius: Radius.control,
    alignItems: "center",
    justifyContent: "center",
    marginTop: Spacing.lg,
  },

  clearSearchText: {
    fontSize: 13,
    fontWeight: "800",
  },

  restaurantList: {
    paddingBottom: 10,
    paddingRight: 20,
  },

  restaurantGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 14,
    paddingBottom: 10,
  },

  buttonPressed: {
    opacity: 0.78,
  },

  chatButton: {
    position: "absolute",
    right: 18,
    bottom: 96,
    zIndex: 5,
    minWidth: 76,
    height: 48,
    borderRadius: 24,
    paddingHorizontal: 14,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 7,
    elevation: 5,
    shadowColor: "#000000",
    shadowOpacity: 0.18,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 3 },
  },

  chatButtonIcon: {
    color: "#FFFFFF",
    fontSize: 18,
    fontWeight: "900",
  },

  chatButtonLabel: {
    color: "#FFFFFF",
    fontSize: 13,
    fontWeight: "800",
  },
});
