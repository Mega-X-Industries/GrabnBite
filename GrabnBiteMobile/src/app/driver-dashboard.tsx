import { useFocusEffect, useRouter } from "expo-router";
import {useCallback, useEffect, useState, useRef} from "react";
import {
    ActivityIndicator,
    Alert,
    RefreshControl,
    ScrollView,
    StyleSheet,
    Text,
    TouchableOpacity,
    View,
} from "react-native";
import { useAuth } from "../context/authContext";
import { apiRequest } from "../services/api";
import { AppThemeColors, useThemePreference } from "../context/ThemeContext";
import { Layout, Radius, Spacing, Typography } from "../constants/designSystem";
import { useErrorFeedback } from "../context/ErrorFeedbackContext";
import { getUserFacingError, logAppError } from "../services/errorHandler";
import DeliveryRouteMap from "../components/DeliveryRouteMap";

const NAVY = "#071B2C";
const ORANGE = "#F97316";
const LIGHT = "#F8FAFC";
const GREEN = "#16A34A";
const RED = "#DC2626";
const GRAY = "#64748B";

type Delivery = {
  deliveryId: number;
  orderId: number;
  driverId?: number | null;
  status: string;
  pickedUpAt?: string | null;
  deliveredAt?: string | null;
  driverLatitude?: number | null;
  driverLongitude?: number | null;

  restaurant?: {
    restaurantId: number;
    name: string;
    address?: string;
    latitude?: number | null;
    longitude?: number | null;
  };

  totalAmount: number;
  orderDate: string;

  deliveryAddress?: {
    label?: string;
    streetAddress?: string;
    city?: string;
    province?: string;
    postalCode?: string;
    latitude?: number | null;
    longitude?: number | null;
  };

  items?: {
    orderItemId: number;
    menuItemId: number;
    menuItemName: string;
    quantity: number;
    unitPrice: number;
    subtotal: number;
  }[];
};

export default function DriverDashboard() {
  const router = useRouter();
  const { user, token, logout } = useAuth();
  const { theme, isDark } = useThemePreference();
  const colors = AppThemeColors[theme];
  const { showError } = useErrorFeedback();

  const [availableDeliveries, setAvailableDeliveries] = useState<Delivery[]>(
    [],
  );

  const [activeDelivery, setActiveDelivery] = useState<Delivery | null>(null);

  const [isOnline, setIsOnline] = useState(false);
  const [isApproved, setIsApproved] = useState(false);
  const [driverProfileMissing, setDriverProfileMissing] = useState(false);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [actionLoading, setActionLoading] = useState(false);

  const loadDriverDataRetryRef = useRef<() => void>(() => {});

  const loadDriverData = useCallback(async () => {
    if (!token) return;

    try {
      // Get driver's current profile/status
      const driver = await apiRequest("/api/Driver/me", {}, token);

      setDriverProfileMissing(false);
      setIsApproved(Boolean(driver.isApproved));
      setIsOnline(Boolean(driver.isOnline));

      // Get active delivery
      try {
        const active = await apiRequest("/api/Delivery/my-delivery", {}, token);

        setActiveDelivery(active);
      } catch (deliveryError: any) {
        setActiveDelivery(null);
        if (deliveryError?.status !== 404) {
          logAppError("Loading the active delivery", deliveryError);
          showError(getUserFacingError(deliveryError, {
            title: "We couldn't load your active delivery",
            message: "Your current delivery details are temporarily unavailable. Please refresh and try again.",
          }), () => { loadDriverDataRetryRef.current(); });
        }
      }

      // Only get available deliveries when online
      if (driver.isOnline) {
        try {
          const available = await apiRequest(
            "/api/Delivery/available",
            {},
            token,
          );

          setAvailableDeliveries(available);
        } catch (availableError: any) {
          setAvailableDeliveries([]);
          if (availableError?.status !== 404) {
            logAppError("Loading available deliveries", availableError);
            showError(getUserFacingError(availableError, {
              title: "We couldn't load delivery offers",
              message: "Available delivery offers are temporarily unavailable. Please refresh and try again.",
            }), () => { loadDriverDataRetryRef.current(); });
          }
        }
      } else {
        setAvailableDeliveries([]);
      }
    } catch (error: any) {
      const profileDoesNotExist =
        error?.message?.includes("Driver profile not found.") &&
        error?.message?.includes("(HTTP 404)");

      if (profileDoesNotExist) {
        // A newly registered driver has an application, not an operational
        // Driver profile. This 404 is an expected onboarding state.
        setDriverProfileMissing(true);
        setIsApproved(false);
        setIsOnline(false);
        setActiveDelivery(null);
        setAvailableDeliveries([]);
      } else {
        logAppError("Loading driver dashboard", error);
        showError(getUserFacingError(error, {
          title: "We could not load your deliveries",
          message: "Your driver information could not be loaded. Please try again.",
          actionLabel: "Try again",
        }), () => { loadDriverDataRetryRef.current(); });
      }
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [token, showError]);

  useEffect(() => {
    loadDriverDataRetryRef.current = () => { void loadDriverData(); };
  }, [loadDriverData]);

  useFocusEffect(
    useCallback(() => {
      if (!user) {
        router.replace("/login");
        return;
      }

      if (user.role !== "Driver") {
        router.replace("/");
        return;
      }

      loadDriverDataRetryRef.current();
    }, [user, router]),
  );

  const refresh = async () => {
    setRefreshing(true);
    await loadDriverData();
  };


  const toggleOnline = async () => {
    if (!token || actionLoading) return;

    try {
      setActionLoading(true);

      const endpoint = isOnline ? "/api/Driver/offline" : "/api/Driver/online";

      await apiRequest(
        endpoint,
        {
          method: "PUT",
        },
        token,
      );

      setIsOnline(!isOnline);

      if (!isOnline) {
        await loadDriverData();
      } else {
        setAvailableDeliveries([]);
      }
    } catch (error: any) {
      logAppError("Changing driver availability", error);
      showError(getUserFacingError(error, {
        title: "We could not confirm your availability change",
        message: "Your online status may already have changed. Refresh your driver status before trying the online or offline control again.",
        actionLabel: "Refresh status",
      }), () => { setRefreshing(true); loadDriverDataRetryRef.current(); });
    } finally {
      setActionLoading(false);
    }
  };

  const acceptDelivery = async (deliveryId: number) => {
    if (!token || actionLoading) return;

    try {
      setActionLoading(true);

      await apiRequest(
        `/api/Delivery/${deliveryId}/accept`,
        {
          method: "PUT",
        },
        token,
      );

      Alert.alert("Delivery accepted", "You have accepted this delivery.");

      await loadDriverData();
    } catch (error: any) {
      logAppError("Accepting delivery", error);
      showError(getUserFacingError(error, {
        title: "We could not accept this delivery",
        message: "This delivery has not been accepted by your account. It may have already been assigned to another driver. Refresh and try again.",
        actionLabel: "Refresh",
      }), () => { loadDriverDataRetryRef.current(); });
    } finally {
      setActionLoading(false);
    }
  };

  const pickupOrder = async () => {
    if (!activeDelivery || !token || actionLoading) return;

    try {
      setActionLoading(true);

      await apiRequest(
        `/api/Delivery/${activeDelivery.deliveryId}/pickup`,
        {
          method: "PUT",
        },
        token,
      );

      await loadDriverData();
    } catch (error: any) {
      logAppError("Confirming order pickup", error);
      showError(getUserFacingError(error, {
        title: "We could not confirm pickup",
        message: "The pickup may already have been recorded. Refresh your active delivery before trying again.",
        actionLabel: "Refresh delivery",
      }), () => { setRefreshing(true); loadDriverDataRetryRef.current(); });
    } finally {
      setActionLoading(false);
    }
  };

  const startDelivery = async () => {
    if (!activeDelivery || !token || actionLoading) return;

    try {
      setActionLoading(true);

      await apiRequest(
        `/api/Delivery/${activeDelivery.deliveryId}/start`,
        {
          method: "PUT",
        },
        token,
      );

      await loadDriverData();
    } catch (error: any) {
      logAppError("Starting delivery", error);
      showError(getUserFacingError(error, {
        title: "We could not confirm the delivery status",
        message: "The delivery may already have started. Refresh your active delivery before trying another status action.",
        actionLabel: "Refresh delivery",
      }), () => { setRefreshing(true); loadDriverDataRetryRef.current(); });
    } finally {
      setActionLoading(false);
    }
  };

  const completeDelivery = async () => {
    if (!activeDelivery || !token || actionLoading) return;

    Alert.alert(
      "Complete delivery",
      "Are you sure the order has been delivered?",
      [
        {
          text: "Cancel",
          style: "cancel",
        },
        {
          text: "Complete",
          onPress: async () => {
            try {
              setActionLoading(true);

              await apiRequest(
                `/api/Delivery/${activeDelivery.deliveryId}/complete`,
                {
                  method: "PUT",
                },
                token,
              );

              Alert.alert(
                "Delivery completed",
                "The order has been successfully delivered.",
              );

              await loadDriverData();
            } catch (error: any) {
              logAppError("Completing delivery", error);
              showError(getUserFacingError(error, {
                title: "We could not complete this delivery",
                message: "The delivery status could not be confirmed. Please check the order before trying again.",
                actionLabel: "Refresh",
              }), () => { loadDriverDataRetryRef.current(); });
            } finally {
              setActionLoading(false);
            }
          },
        },
      ],
    );
  };

  const renderActionButton = () => {
    if (!activeDelivery) return null;

    switch (activeDelivery.status) {
      case "ASSIGNED":
        return (
          <TouchableOpacity
            style={styles.primaryButton}
            onPress={pickupOrder}
            disabled={actionLoading}
          >
            {actionLoading ? (
              <ActivityIndicator color="#fff" />
            ) : (
              <Text style={styles.primaryButtonText}>PICK UP ORDER</Text>
            )}
          </TouchableOpacity>
        );

      case "PICKED_UP":
        return (
          <TouchableOpacity
            style={styles.primaryButton}
            onPress={startDelivery}
            disabled={actionLoading}
          >
            {actionLoading ? (
              <ActivityIndicator color="#fff" />
            ) : (
              <Text style={styles.primaryButtonText}>START DELIVERY</Text>
            )}
          </TouchableOpacity>
        );

      case "DELIVERING":
        return (
          <TouchableOpacity
            style={[styles.primaryButton, styles.completeButton]}
            onPress={completeDelivery}
            disabled={actionLoading}
          >
            {actionLoading ? (
              <ActivityIndicator color="#fff" />
            ) : (
              <Text style={styles.primaryButtonText}>COMPLETE DELIVERY</Text>
            )}
          </TouchableOpacity>
        );

      default:
        return null;
    }
  };

  if (loading) {
    return (
      <View style={[styles.center, { backgroundColor: colors.surface }]}>
        <ActivityIndicator size="large" color={ORANGE} />
        <Text style={styles.loadingText}>Loading driver dashboard...</Text>
      </View>
    );
  }

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={refresh} />
        }
      >
        {/* HEADER */}
        <View style={styles.header}>
          <View>
            <Text style={[styles.logo, { color: colors.text }]}>GrabnBite</Text>
            <Text style={[styles.subtitle, { color: colors.textSecondary }]}>Driver Dashboard</Text>
          </View>

          <View style={{ flexDirection: "row", alignItems: "center", gap: 16 }}>
            <TouchableOpacity onPress={() => router.push("/account-settings" as any)}>
              <Text style={{ color: colors.text, fontWeight: "700" }}>My Account</Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={() => router.push("/settings" as any)}>
              <Text style={{ color: colors.text, fontWeight: "700" }}>Settings</Text>
            </TouchableOpacity>
            <TouchableOpacity
              onPress={async () => {
                await logout();
              router.replace("/login");
              }}
            >
              <Text style={styles.logout}>Logout</Text>
            </TouchableOpacity>
          </View>
        </View>

        {driverProfileMissing ? (
          <View style={styles.emptyCard}>
            <Text style={styles.emptyTitle}>Complete your delivery partner application</Text>
            <Text style={styles.emptyText}>
              Submit your personal information, vehicle details and required supporting documents. An administrator must review and approve your application before you can go online or accept deliveries.
            </Text>
            <TouchableOpacity
              style={styles.primaryButton}
              onPress={() => router.push("/driver-application" as any)}
            >
              <Text style={styles.primaryButtonText}>OPEN DRIVER APPLICATION</Text>
            </TouchableOpacity>
          </View>
        ) : !isApproved ? (
          <View style={styles.emptyCard}>
            <Text style={styles.emptyTitle}>Awaiting administrator approval</Text>
            <Text style={styles.emptyText}>
              Your driver profile is awaiting review. You will be able to go online and accept deliveries once it has been approved.
            </Text>
            <TouchableOpacity
              style={styles.secondaryButton}
              onPress={refresh}
              disabled={refreshing}
            >
              <Text style={styles.secondaryButtonText}>CHECK APPROVAL STATUS</Text>
            </TouchableOpacity>
          </View>
        ) : (
          <>
        {/* ONLINE STATUS */}
        <View style={[styles.statusCard, { backgroundColor: isDark ? colors.surfaceElevated : NAVY }]}>
          <View>
            <Text style={styles.statusTitle}>Driver Status</Text>

            <View style={styles.statusRow}>
              <View
                style={[
                  styles.statusDot,
                  {
                    backgroundColor: isOnline ? GREEN : RED,
                  },
                ]}
              />

              <Text style={styles.statusText}>
                {isOnline ? "You are Online" : "You are Offline"}
              </Text>
            </View>
          </View>

          <TouchableOpacity
            style={[styles.toggleButton, isOnline && styles.offlineButton]}
            onPress={toggleOnline}
            disabled={actionLoading}
          >
            <Text style={styles.toggleText}>
              {isOnline ? "GO OFFLINE" : "GO ONLINE"}
            </Text>
          </TouchableOpacity>
        </View>

        {/* ACTIVE DELIVERY */}
        <Text style={[styles.sectionTitle, { color: colors.text }]}>ACTIVE DELIVERY</Text>

        {activeDelivery ? (
          <View style={styles.card}>
            <View style={styles.cardHeader}>
              <View>
                <Text style={styles.restaurantName}>
                  {activeDelivery.restaurant?.name || "Restaurant"}
                </Text>

                <Text style={styles.orderNumber}>
                  Order #{activeDelivery.orderId}
                </Text>
              </View>

              <View style={styles.activeBadge}>
                <Text style={styles.activeBadgeText}>
                  {activeDelivery.status}
                </Text>
              </View>
            </View>

            <View style={styles.divider} />

            <View style={styles.locationBlock}>
              <Text style={styles.locationLabel}>PICKUP FROM</Text>
              <Text style={styles.locationName}>{activeDelivery.restaurant?.name || "Restaurant"}</Text>
              <Text style={styles.locationAddress}>
                {activeDelivery.restaurant?.address || "Restaurant address unavailable"}
              </Text>
            </View>

            <View style={styles.locationBlock}>
              <Text style={styles.locationLabel}>DELIVER TO</Text>
              <Text style={styles.locationAddress}>
                {[
                  activeDelivery.deliveryAddress?.label,
                  activeDelivery.deliveryAddress?.streetAddress,
                  activeDelivery.deliveryAddress?.city,
                  activeDelivery.deliveryAddress?.province,
                  activeDelivery.deliveryAddress?.postalCode,
                ].filter(Boolean).join(", ") || "Delivery address unavailable"}
              </Text>
            </View>

            {typeof activeDelivery.restaurant?.latitude === "number" &&
             typeof activeDelivery.restaurant?.longitude === "number" &&
             typeof activeDelivery.deliveryAddress?.latitude === "number" &&
             typeof activeDelivery.deliveryAddress?.longitude === "number" ? (
              <View style={styles.locationBlock}>
                <Text style={styles.locationLabel}>DELIVERY ROUTE</Text>
                <DeliveryRouteMap
                  pickup={{
                    latitude: activeDelivery.restaurant.latitude,
                    longitude: activeDelivery.restaurant.longitude,
                  }}
                  dropoff={{
                    latitude: activeDelivery.deliveryAddress.latitude,
                    longitude: activeDelivery.deliveryAddress.longitude,
                  }}
                  driver={
                    typeof activeDelivery.driverLatitude === "number" &&
                    typeof activeDelivery.driverLongitude === "number"
                      ? {
                          latitude: activeDelivery.driverLatitude,
                          longitude: activeDelivery.driverLongitude,
                        }
                      : null
                  }
                />
              </View>
            ) : (
              <View style={styles.locationBlock}>
                <Text style={styles.locationLabel}>DELIVERY ROUTE</Text>
                <Text style={styles.locationAddress}>Map unavailable because pickup or delivery coordinates are missing.</Text>
              </View>
            )}

            <View style={styles.divider} />

            {activeDelivery.items?.map((item) => (
              <View key={item.orderItemId} style={styles.itemRow}>
                <Text style={styles.itemName}>
                  {item.quantity} × {item.menuItemName}
                </Text>

                <Text style={styles.itemPrice}>
                  R{Number(item.subtotal).toFixed(2)}
                </Text>
              </View>
            ))}

            <View style={styles.totalRow}>
              <Text style={styles.totalLabel}>Order Total</Text>

              <Text style={styles.totalAmount}>
                R{Number(activeDelivery.totalAmount).toFixed(2)}
              </Text>
            </View>

            {renderActionButton()}
          </View>
        ) : (
          <View style={styles.emptyCard}>
            <Text style={styles.emptyTitle}>No active delivery</Text>

            <Text style={styles.emptyText}>
              Accept a delivery offer to start delivering.
            </Text>
          </View>
        )}

        {/* AVAILABLE DELIVERIES */}
        {!activeDelivery && (
          <>
            <Text style={styles.sectionTitle}>AVAILABLE DELIVERIES</Text>

            {!isOnline ? (
              <View style={styles.emptyCard}>
                <Text style={styles.emptyTitle}>You are offline</Text>

                <Text style={styles.emptyText}>
                  Go online to receive delivery offers.
                </Text>
              </View>
            ) : availableDeliveries.length === 0 ? (
              <View style={styles.emptyCard}>
                <Text style={styles.emptyTitle}>No deliveries available</Text>

                <Text style={styles.emptyText}>
                  New delivery offers will appear here.
                </Text>
              </View>
            ) : (
              availableDeliveries.map((delivery) => (
                <View key={delivery.deliveryId} style={styles.card}>
                  <View style={styles.cardHeader}>
                    <View>
                      <Text style={styles.restaurantName}>
                        {delivery.restaurant?.name || "Restaurant"}
                      </Text>

                      <Text style={styles.orderNumber}>
                        Order #{delivery.orderId}
                      </Text>
                    </View>

                    <View>
                      <Text style={styles.amountLabel}>Order total</Text>
                      <Text style={styles.offerAmount}>
                        R{Number(delivery.totalAmount).toFixed(2)}
                      </Text>
                    </View>
                  </View>

                  <View style={styles.divider} />

                  <View style={styles.locationBlock}>
                    <Text style={styles.locationLabel}>PICKUP FROM</Text>
                    <Text style={styles.locationAddress}>
                      {delivery.restaurant?.address || "Restaurant address unavailable"}
                    </Text>
                  </View>

                  <View style={styles.locationBlock}>
                    <Text style={styles.locationLabel}>DELIVER TO</Text>
                    <Text style={styles.locationAddress}>
                      {[
                        delivery.deliveryAddress?.label,
                        delivery.deliveryAddress?.streetAddress,
                        delivery.deliveryAddress?.city,
                        delivery.deliveryAddress?.province,
                        delivery.deliveryAddress?.postalCode,
                      ].filter(Boolean).join(", ") || "Delivery address unavailable"}
                    </Text>
                  </View>

                  <View style={styles.divider} />

                  {delivery.items?.map((item) => (
                    <View key={item.orderItemId} style={styles.itemRow}>
                      <Text style={styles.itemName}>
                        {item.quantity} × {item.menuItemName}
                      </Text>

                      <Text style={styles.itemPrice}>
                        R{Number(item.subtotal).toFixed(2)}
                      </Text>
                    </View>
                  ))}

                  <TouchableOpacity
                    style={styles.primaryButton}
                    onPress={() => acceptDelivery(delivery.deliveryId)}
                    disabled={actionLoading}
                  >
                    {actionLoading ? (
                      <ActivityIndicator color="#fff" />
                    ) : (
                      <Text style={styles.primaryButtonText}>
                        ACCEPT DELIVERY
                      </Text>
                    )}
                  </TouchableOpacity>
                </View>
              ))
            )}
          </>
        )}
          </>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: LIGHT,
  },

  content: {
    padding: Layout.cardPadding,
    paddingBottom: Spacing.xl,
  },

  center: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: LIGHT,
  },

  loadingText: {
    marginTop: 12,
    color: GRAY,
  },

  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: Spacing.lg,
  },

  logo: {
    fontSize: Typography.title,
    fontWeight: "800",
    color: NAVY,
  },

  subtitle: {
    color: GRAY,
    marginTop: 3,
  },

  logout: {
    color: RED,
    fontWeight: "700",
  },

  statusCard: {
    backgroundColor: NAVY,
    borderRadius: Radius.panel,
    padding: Layout.cardPadding,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: Spacing.lg,
  },

  statusTitle: {
    color: "#CBD5E1",
    fontSize: 13,
    marginBottom: 8,
  },

  statusRow: {
    flexDirection: "row",
    alignItems: "center",
  },

  statusDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    marginRight: 8,
  },

  statusText: {
    color: "#FFFFFF",
    fontWeight: "700",
  },

  toggleButton: {
    backgroundColor: ORANGE,
    paddingVertical: 11,
    paddingHorizontal: 14,
    borderRadius: 10,
  },

  offlineButton: {
    backgroundColor: RED,
  },

  toggleText: {
    color: "#FFFFFF",
    fontWeight: "800",
    fontSize: 12,
  },

  sectionTitle: {
    fontSize: 14,
    fontWeight: "800",
    color: NAVY,
    marginBottom: 12,
    marginTop: 4,
  },

  card: {
    backgroundColor: "#FFFFFF",
    borderRadius: Radius.panel,
    padding: Layout.cardPadding,
    marginBottom: Spacing.md,
    borderWidth: 1,
    borderColor: "#E2E8F0",
  },

  cardHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
  },

  restaurantName: {
    fontSize: Typography.subheading,
    fontWeight: "800",
    color: NAVY,
  },

  orderNumber: {
    color: GRAY,
    marginTop: 4,
  },

  locationBlock: {
    marginBottom: 14,
  },

  locationLabel: {
    color: ORANGE,
    fontSize: 11,
    fontWeight: "800",
    marginBottom: 5,
  },

  locationName: {
    color: NAVY,
    fontSize: 14,
    fontWeight: "700",
    marginBottom: 3,
  },

  locationAddress: {
    color: GRAY,
    fontSize: 13,
    lineHeight: 19,
  },

  activeBadge: {
    backgroundColor: "#FFF7ED",
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
  },

  activeBadgeText: {
    color: ORANGE,
    fontWeight: "800",
    fontSize: 11,
  },

  amountLabel: {
    color: GRAY,
    fontSize: 10,
    textAlign: "right",
    marginBottom: 2,
  },

  offerAmount: {
    color: GREEN,
    fontWeight: "800",
    fontSize: Typography.subheading,
  },

  divider: {
    height: 1,
    backgroundColor: "#E2E8F0",
    marginVertical: 16,
  },

  itemRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: 10,
  },

  itemName: {
    color: NAVY,
    flex: 1,
  },

  itemPrice: {
    color: GRAY,
    marginLeft: 10,
  },

  totalRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    borderTopWidth: 1,
    borderTopColor: "#E2E8F0",
    paddingTop: 14,
    marginTop: 6,
    marginBottom: 16,
  },

  totalLabel: {
    fontWeight: "700",
    color: NAVY,
  },

  totalAmount: {
    fontWeight: "800",
    color: NAVY,
    fontSize: 17,
  },

  profileLabel: {
    color: NAVY,
    fontSize: 13,
    fontWeight: "700",
    marginTop: 16,
    marginBottom: 7,
  },

  profileInput: {
    minHeight: 48,
    borderWidth: 1,
    borderColor: "#CBD5E1",
    borderRadius: 10,
    paddingHorizontal: 13,
    color: NAVY,
    backgroundColor: "#FFFFFF",
  },

  secondaryButton: {
    borderWidth: 1,
    borderColor: ORANGE,
    borderRadius: 10,
    paddingVertical: 12,
    paddingHorizontal: 16,
    marginTop: 16,
  },

  secondaryButtonText: {
    color: ORANGE,
    fontSize: 12,
    fontWeight: "800",
    textAlign: "center",
  },

  primaryButton: {
    backgroundColor: ORANGE,
    paddingVertical: 14,
    borderRadius: 12,
    alignItems: "center",
    marginTop: 8,
  },

  completeButton: {
    backgroundColor: GREEN,
  },

  primaryButtonText: {
    color: "#FFFFFF",
    fontWeight: "800",
    fontSize: 14,
  },

  emptyCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: Radius.panel,
    padding: Spacing.xl,
    alignItems: "center",
    marginBottom: Spacing.lg,
    borderWidth: 1,
    borderColor: "#E2E8F0",
  },

  emptyTitle: {
    fontSize: 17,
    fontWeight: "800",
    color: NAVY,
    marginBottom: 6,
  },

  emptyText: {
    color: GRAY,
    textAlign: "center",
    lineHeight: 20,
  },
});
