import { router, useFocusEffect } from "expo-router";
import {useCallback, useEffect, useState, useRef} from "react";

import {
  ActivityIndicator,
  Alert,
  Image,
  Pressable,
  RefreshControl,
  ScrollView,

  StyleSheet,
  Text,
  View,
} from "react-native";

import { useAuth } from "../context/authContext";
import { AppThemeColors, useThemePreference } from "../context/ThemeContext";
import { Layout, Radius, Spacing, Typography } from "../constants/designSystem";
import {
  getRestaurantOrders,
  acceptRestaurantOrder,
  prepareRestaurantOrder,
  readyRestaurantOrder,
  RestaurantOrder,
} from "../services/restaurantOrderService";
import { getMyRestaurant } from "../services/restaurantService";
import { useErrorFeedback } from "../context/ErrorFeedbackContext";
import { getUserFacingError, logAppError } from "../services/errorHandler";
import RestaurantSettingsSheet from "../components/RestaurantSettingsSheet";

const NAVY = "#071B2C";
const ORANGE = "#F28C28";
const BACKGROUND = "#F7F8FA";
const GREEN = "#2E7D32";
const logo = require("../../assets/images/inside-icon.png");

export default function RestaurantDashboardScreen() {
  const { user, token, loading: authLoading } = useAuth();
  const { theme } = useThemePreference();
  const colors = AppThemeColors[theme];
  const { showError } = useErrorFeedback();

  // ALL STATE HOOKS
  const [orders, setOrders] = useState<RestaurantOrder[]>([]);
  const [restaurantName, setRestaurantName] = useState("");
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [settingsVisible, setSettingsVisible] = useState(false);
  const [updatingOrderId, setUpdatingOrderId] = useState<number | null>(null);

  // EFFECTS / CALLBACK HOOKS
  useEffect(() => {
    if (!authLoading && user?.role !== "Restaurant") {
      router.replace("/");
    }
  }, [authLoading, user]);

  const loadOrdersRetryRef = useRef<() => void>(() => {});

  const loadOrders = useCallback(async () => {
    if (!token) return;

    try {

      try {
        const restaurant = await getMyRestaurant(token);
        setRestaurantName(restaurant?.name ?? "");
      } catch (profileError: any) {
        if (String(profileError?.message ?? "").includes("HTTP 404")) {
          setOrders([]);
          router.replace("/restaurant-profile");
          return;
        }

        throw profileError;
      }

      const data = await getRestaurantOrders(token);
      setOrders(data);
    } catch (err: any) {
      logAppError("Loading restaurant orders", err);
      showError(getUserFacingError(err, {
        title: "We could not load your orders",
        message: "Your restaurant orders could not be retrieved. Please try again.",
        actionLabel: "Try again",
      }), () => { setRefreshing(true); loadOrdersRetryRef.current(); });
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [token, showError]);

  useEffect(() => {
    loadOrdersRetryRef.current = () => { void loadOrders(); };
  }, [loadOrders]);

  useFocusEffect(
    useCallback(() => {
      if (!authLoading && token && user?.role === "Restaurant") {
        loadOrders();
      }
    }, [authLoading, token, user?.role, loadOrders]),
  );

  // ONLY NOW can conditional returns happen

  if (authLoading) {
    return null;
  }

  if (!token || user?.role !== "Restaurant") {
    return null;
  }

  const refreshOrders = async () => {
    setRefreshing(true);
    await loadOrders();
  };

  const updateOrderStatus = async (order: RestaurantOrder) => {
    if (!token || updatingOrderId !== null) return;

    const nextAction = {
      PENDING: {
        update: acceptRestaurantOrder,
        successMessage: "Order accepted. You can now start preparing it.",
      },
      ACCEPTED: {
        update: prepareRestaurantOrder,
        successMessage: "Order marked as preparing.",
      },
      PREPARING: {
        update: readyRestaurantOrder,
        successMessage: "Order marked as ready for pickup. Drivers can now be assigned.",
      },
    }[order.status];

    if (!nextAction) return;

    setUpdatingOrderId(order.orderId);
    try {
      await nextAction.update(order.orderId, token);
      await loadOrders();
      Alert.alert("Order updated", nextAction.successMessage);
    } catch (error) {
      logAppError(`Updating order #${order.orderId}`, error);
      showError(getUserFacingError(error, {
        title: "We couldn't update this order",
        message: "The order status could not be changed. Please refresh the orders and try again.",
        actionLabel: "Try again",
      }), () => { void updateOrderStatus(order); });
    } finally {
      setUpdatingOrderId(null);
    }
  };

  const pendingOrders = sortOrdersNewestFirst(orders.filter((order) => order.status === "PENDING"));

  const acceptedOrders = sortOrdersNewestFirst(orders.filter((order) => order.status === "ACCEPTED"));

  const preparingOrders = sortOrdersNewestFirst(orders.filter((order) => order.status === "PREPARING"));

  const readyOrders = sortOrdersNewestFirst(orders.filter((order) => order.status === "READY_FOR_PICKUP"));

  if (authLoading || loading) {
    return (
      <View style={[styles.center, { backgroundColor: colors.background }]}>
        <ActivityIndicator size="large" color={ORANGE} />

        <Text style={styles.loadingText}>Loading restaurant dashboard...</Text>
      </View>
    );
  }

  if (!token) {
    return (
      <View style={[styles.center, { backgroundColor: colors.background }]}>
        <Text style={styles.errorTitle}>Restaurant login required</Text>

        <Pressable
          style={styles.primaryButton}
          onPress={() => router.replace("/login")}
        >
          <Text style={styles.primaryButtonText}>Login</Text>
        </Pressable>
      </View>
    );
  }

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <View style={[styles.header, { backgroundColor: colors.header }]}>
        <View style={styles.brandBlock}>
          <Image source={logo} style={styles.brandLogo} resizeMode="contain" accessibilityLabel="GrubnBite logo" />
          <View style={styles.brandCopy}>
            <Text style={styles.brandName}>GrubnBite</Text>
            <Text numberOfLines={1} style={[styles.headerEmail, { color: colors.textSecondary }]}>{restaurantName || "Your restaurant"}</Text>
          </View>
        </View>
        <View style={styles.headerActions}>
          <Pressable style={[styles.headerIcon, { backgroundColor: colors.surface, borderColor: colors.border }]} accessibilityRole="button" accessibilityLabel="Open settings" onPress={() => setSettingsVisible(true)}>
            <View style={styles.menuIcon}>
              <View style={[styles.menuLine, { backgroundColor: colors.text }]} />
              <View style={[styles.menuLine, { backgroundColor: colors.text }]} />
              <View style={[styles.menuLine, { backgroundColor: colors.text }]} />
            </View>
          </Pressable>
        </View>
      </View>

      <RestaurantSettingsSheet visible={settingsVisible} onClose={() => setSettingsVisible(false)} />

      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={refreshOrders} />
        }
      >
        <View style={styles.welcomeBlock}>
          <Text style={[styles.welcomeTitle, { color: colors.text }]}>Order overview</Text>
          <Text style={[styles.welcomeSubtitle, { color: colors.textSecondary }]}>Manage incoming orders and update their preparation status.</Text>
        </View>
        <View style={styles.summaryRow}>
          <SummaryCard label="New Orders" value={pendingOrders.length} colors={colors} />
          <SummaryCard label="Accepted" value={acceptedOrders.length} colors={colors} />
          <SummaryCard label="Preparing" value={preparingOrders.length} colors={colors} />
          <SummaryCard label="Ready for Pickup" value={readyOrders.length} colors={colors} />
        </View>

        <OrderSection
          title="New Orders"
          colors={colors}
          orders={pendingOrders}
          updatingOrderId={updatingOrderId}
          onUpdateStatus={updateOrderStatus}
        />

        <OrderSection
          title="Accepted"
          colors={colors}
          orders={acceptedOrders}
          updatingOrderId={updatingOrderId}
          onUpdateStatus={updateOrderStatus}
        />

        <OrderSection
          title="Preparing"
          colors={colors}
          orders={preparingOrders}
          updatingOrderId={updatingOrderId}
          onUpdateStatus={updateOrderStatus}
        />

        <OrderSection
          title="Ready for Pickup"
          colors={colors}
          orders={readyOrders}
        />

        {orders.length === 0 ? (
          <View style={[styles.emptyBox, { backgroundColor: colors.surfaceElevated, borderColor: colors.border }]}>
            <Text style={styles.emptyIcon}>🍽️</Text>

            <Text style={[styles.emptyTitle, { color: colors.text }]}>No orders yet</Text>

            <Text style={[styles.emptyText, { color: colors.textSecondary }]}>
              New customer orders will appear here.
            </Text>
          </View>
        ) : null}
      </ScrollView>
    </View>
  );
}

type ThemeColors = (typeof AppThemeColors)[keyof typeof AppThemeColors];

function SummaryCard({ label, value, colors }: { label: string; value: number; colors: ThemeColors }) {
  return (
    <View style={[styles.summaryCard, { backgroundColor: colors.surfaceElevated, borderColor: colors.border }]}>
      <Text style={[styles.summaryValue, { color: colors.text }]}>{value}</Text>
      <Text style={[styles.summaryLabel, { color: colors.textSecondary }]}>{label}</Text>
    </View>
  );
}

function OrderSection({
  title,
  orders,
  colors,
  updatingOrderId,
  onUpdateStatus,
}: {
  title: string;
  orders: RestaurantOrder[];
  colors: ThemeColors;
  updatingOrderId: number | null;
  onUpdateStatus: (order: RestaurantOrder) => void;
}) {
  return (
    <View style={styles.section}>
      <View style={styles.sectionHeader}>
        <Text style={[styles.sectionTitle, { color: colors.text }]}>{title}</Text>

        <Text style={[styles.sectionCount, { backgroundColor: colors.surface, color: colors.text }]}>{orders.length}</Text>
      </View>

      {orders.length === 0 ? (
        <Text style={[styles.noOrders, { color: colors.textSecondary }]}>No orders in this section.</Text>
      ) : (
        orders.map((order) => (
          <View key={order.orderId} style={[styles.orderCard, { backgroundColor: colors.surfaceElevated, borderColor: colors.border }]}>
            <View style={styles.orderHeader}>
              <View>
                <Text style={[styles.orderNumber, { color: colors.text }]}>Order #{order.orderId}</Text>

                <Text style={[styles.orderDate, { color: colors.textSecondary }]}>
                  {formatDate(order.orderDate)}
                </Text>
                <Text style={[styles.orderMeta, { color: colors.textSecondary }]}>
                  {order.items.reduce((count, item) => count + item.quantity, 0)} items
                </Text>
              </View>

              <View style={[styles.statusBadge, { backgroundColor: getStatusColor(order.status) + "18" }]}>
                <Text style={[styles.statusText, { color: getStatusColor(order.status) }]}>
                  {formatStatus(order.status)}
                </Text>
              </View>
            </View>

            <View style={[styles.divider, { backgroundColor: colors.border }]} />

            <View style={styles.paymentRow}>
              <Text style={[styles.paymentLabel, { color: colors.textSecondary }]}>PAYMENT</Text>
              <View style={[styles.paymentBadge, { backgroundColor: order.paymentStatus?.toUpperCase() === "PAID" ? "#E8F5E9" : colors.surface }]}>
                <Text style={[styles.paymentText, { color: order.paymentStatus?.toUpperCase() === "PAID" ? GREEN : colors.text }]}>
                  {formatPayment(order.paymentMethod, order.paymentStatus)}
                </Text>
              </View>
            </View>

            {order.items.map((item) => (
              <View key={item.orderItemId} style={styles.itemRow}>
                <Text style={styles.quantity}>{item.quantity}×</Text>

                <Text style={[styles.itemName, { color: colors.text }]} numberOfLines={1}>
                  {item.menuItemName}
                </Text>

                <Text style={[styles.itemPrice, { color: colors.text }]}>
                  R{item.subtotal.toFixed(2)}
                </Text>
              </View>
            ))}

            <View style={styles.totalRow}>
              <Text style={[styles.totalLabel, { color: colors.textSecondary }]}>Total</Text>

              <Text style={[styles.totalAmount, { color: colors.text }]}>
                R{order.totalAmount.toFixed(2)}
              </Text>
            </View>

            {order.status === "PENDING" || order.status === "ACCEPTED" || order.status === "PREPARING" ? (
              <Pressable
                accessibilityRole="button"
                disabled={updatingOrderId !== null}
                onPress={() => onUpdateStatus(order)}
                style={[
                  styles.orderActionButton,
                  updatingOrderId !== null && updatingOrderId !== order.orderId && styles.orderActionButtonDisabled,
                ]}
              >
                {updatingOrderId === order.orderId ? (
                  <ActivityIndicator color="#FFFFFF" />
                ) : (
                  <Text style={styles.orderActionButtonText}>
                    {order.status === "PENDING"
                      ? "Accept Order"
                      : order.status === "ACCEPTED"
                        ? "Start Preparing"
                        : "Mark Ready for Pickup"}
                  </Text>
                )}
              </Pressable>
            ) : null}

            {order.status === "READY_FOR_PICKUP" ? (
              <View style={styles.readyMessage}>
                <Text style={styles.readyMessageText}>Waiting for driver pickup</Text>
              </View>
            ) : null}
          </View>
        ))
      )}
    </View>
  );
}

function formatStatus(status: string) {
  switch (status) {
    case "PENDING":
      return "NEW";

    case "ACCEPTED":
      return "ACCEPTED";

    case "PREPARING":
      return "PREPARING";

    case "READY_FOR_PICKUP":
      return "READY FOR PICKUP";

    case "ASSIGNED":
      return "DRIVER ASSIGNED";

    case "PICKED_UP":
      return "PICKED UP";

    case "DELIVERING":
      return "OUT FOR DELIVERY";

    case "DELIVERED":
      return "DELIVERED";

    case "CANCELLED":
      return "CANCELLED";

    default:
      return status;
  }
}

function sortOrdersNewestFirst(orderList: RestaurantOrder[]) {
  return [...orderList].sort((first, second) => {
    const firstDate = new Date(first.orderDate).getTime();
    const secondDate = new Date(second.orderDate).getTime();
    return (Number.isNaN(secondDate) ? 0 : secondDate) - (Number.isNaN(firstDate) ? 0 : firstDate);
  });
}

function formatDate(date: string) {
  const parsedDate = new Date(date);
  return Number.isNaN(parsedDate.getTime()) ? date : parsedDate.toLocaleString();
}

function getStatusColor(status: string) {
  switch (status) {
    case "PENDING": return "#C66A12";
    case "ACCEPTED": return "#2563EB";
    case "PREPARING": return "#6D4BC3";
    case "READY_FOR_PICKUP": return "#21834A";
    case "ASSIGNED":
    case "PICKED_UP":
    case "DELIVERING": return "#2563EB";
    case "DELIVERED": return "#21834A";
    case "CANCELLED": return "#B42318";
    default: return "#475569";
  }
}

function formatPayment(method?: string, status?: string) {
  const paymentMethod = method?.toUpperCase();
  const paymentStatus = status?.toUpperCase();
  const methodLabel = paymentMethod === "CASH" ? "Cash" : paymentMethod === "YOCO" ? "Yoco" : method || "Payment";
  if (paymentStatus === "PAID") return methodLabel + " · Paid";
  if (paymentMethod === "CASH") return "Cash on delivery";
  return methodLabel + " · Payment pending";
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: BACKGROUND,
  },

  header: {
    backgroundColor: NAVY,
    paddingHorizontal: Layout.screenHorizontal,
    paddingTop: Spacing.xxl,
    paddingBottom: 22,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },

  brandBlock: { flexDirection: "row", alignItems: "center", flex: 1, minWidth: 0 },
  brandLogo: { width: 58, height: 58, marginRight: 14 },
  brandCopy: { flex: 1, minWidth: 0 },
  brandName: { color: ORANGE, fontSize: 27, lineHeight: 32, fontWeight: "900", letterSpacing: 0.3 },
  headerActions: { flexDirection: "row", alignItems: "center", gap: 12 },
  welcomeBlock: { marginBottom: Spacing.md },
  welcomeTitle: { fontSize: 22, fontWeight: "800" },
  welcomeSubtitle: { fontSize: 13, lineHeight: 19, marginTop: 4 },

  headerEmail: {
    color: "#D7E0E7",
    fontSize: 13,
    marginTop: 4,
  },

  headerIcon: { width: 42, height: 42, borderRadius: 21, borderWidth: 1, alignItems: "center", justifyContent: "center" },

  menuIcon: { width: 21, height: 16, justifyContent: "space-between" },
  menuLine: { height: 2, width: 21, borderRadius: 2 },

  content: {
    padding: Layout.cardPadding,
    paddingBottom: Spacing.xl,
  },

  summaryRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 10,
    marginBottom: Spacing.lg,
  },

  summaryCard: {
    flexBasis: "47%",
    flexGrow: 1,
    backgroundColor: "#FFFFFF",
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#E1E8EF",
    paddingVertical: 16,
    alignItems: "center",
    elevation: 2,
  },

  summaryValue: {
    fontSize: Typography.heading,
    fontWeight: "800",
    color: NAVY,
  },

  summaryLabel: {
    fontSize: 12,
    color: "#66727D",
    marginTop: 3,
  },

  section: {
    marginBottom: Spacing.lg,
  },

  sectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 10,
  },

  sectionTitle: {
    fontSize: Typography.subheading,
    fontWeight: "800",
    color: "#111827",
  },

  sectionCount: {
    marginLeft: 8,
    backgroundColor: "#E6EBEF",
    color: NAVY,
    minWidth: 26,
    textAlign: "center",
    paddingVertical: 3,
    paddingHorizontal: 7,
    borderRadius: 12,
    fontSize: 12,
    fontWeight: "700",
  },

  noOrders: {
    color: "#7A858E",
    fontSize: 14,
    paddingVertical: 8,
  },

  orderCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: Radius.card,
    borderWidth: 1,
    borderColor: "#E1E8EF",
    padding: Layout.cardPadding,
    marginBottom: 14,
    elevation: 2,
    shadowColor: "#000000",
    shadowOpacity: 0.04,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 3 },
  },

  orderHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
  },

  orderNumber: {
    fontSize: 17,
    fontWeight: "800",
    color: NAVY,
  },

  orderDate: {
    color: "#7A858E",
    fontSize: 12,
    marginTop: 4,
  },
  orderMeta: { fontSize: 11, marginTop: 3, fontWeight: "600" },
  paymentRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 12 },
  paymentLabel: { fontSize: 11, fontWeight: "800", letterSpacing: 0.5 },
  paymentBadge: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 8 },
  paymentText: { fontSize: 11, fontWeight: "800" },

  statusBadge: {
    backgroundColor: "#EEF2F5",
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 10,
  },

  statusText: {
    color: NAVY,
    fontSize: 10,
    fontWeight: "800",
  },

  divider: {
    height: 1,
    backgroundColor: "#E7EAED",
    marginVertical: 14,
  },

  itemRow: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 9,
  },

  quantity: {
    width: 30,
    fontWeight: "800",
    color: "#475569",
  },

  itemName: {
    flex: 1,
    color: "#27333D",
    fontSize: 14,
  },

  itemPrice: {
    color: NAVY,
    fontWeight: "600",
    fontSize: 14,
  },

  totalRow: {
    borderTopWidth: 1,
    borderTopColor: "#E7EAED",
    marginTop: 7,
    paddingTop: 12,
    flexDirection: "row",
    justifyContent: "space-between",
  },

  totalLabel: {
    color: "#65717B",
    fontSize: 14,
  },

  totalAmount: {
    color: NAVY,
    fontSize: 17,
    fontWeight: "800",
  },

  orderActionButton: {
    marginTop: 16,
    minHeight: 46,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: 10,
    backgroundColor: ORANGE,
    alignItems: "center",
    justifyContent: "center",
  },
  orderActionButtonDisabled: {
    opacity: 0.55,
  },
  orderActionButtonText: {
    color: "#FFFFFF",
    fontSize: 14,
    fontWeight: "800",
  },

  readyMessage: {
    marginTop: 16,
    paddingVertical: 12,
    backgroundColor: "#EEF7EF",
    borderRadius: 10,
    alignItems: "center",
  },

  readyMessageText: {
    color: GREEN,
    fontWeight: "700",
    fontSize: 13,
  },

  emptyBox: {
    backgroundColor: "#FFFFFF",
    borderRadius: Radius.card,
    borderWidth: 1,
    borderColor: "#E1E8EF",
    padding: Spacing.xl,
    alignItems: "center",
    marginTop: 20,
  },

  emptyIcon: {
    fontSize: Typography.title,
    marginBottom: 12,
  },

  emptyTitle: {
    fontSize: 19,
    fontWeight: "800",
    color: NAVY,
  },

  emptyText: {
    color: "#71808B",
    marginTop: 6,
    textAlign: "center",
  },

  errorBox: {
    backgroundColor: "#FDECEC",
    borderRadius: 10,
    padding: 12,
    marginBottom: 15,
  },

  errorText: {
    color: "#B42318",
    fontSize: 13,
  },

  center: {
    flex: 1,
    backgroundColor: BACKGROUND,
    justifyContent: "center",
    alignItems: "center",
    padding: Layout.cardPadding,
  },

  loadingText: {
    marginTop: 12,
    color: "#66727D",
  },

  errorTitle: {
    fontSize: Typography.subheading,
    fontWeight: "700",
    color: NAVY,
    marginBottom: 18,
  },

  primaryButton: {
    backgroundColor: ORANGE,
    paddingHorizontal: Layout.screenHorizontal,
    paddingVertical: 13,
    borderRadius: 10,
  },

  primaryButtonText: {
    color: "#FFFFFF",
    fontWeight: "800",
  },
  menuManagementButton: {
    backgroundColor: "#071B2C",
    borderRadius: 14,
    padding: 16,
    marginBottom: Spacing.lg,
    flexDirection: "row",
    alignItems: "center",
  },

  menuManagementIcon: {
    width: 46,
    height: 46,
    borderRadius: 12,
    backgroundColor: "#F47C20",
    alignItems: "center",
    justifyContent: "center",
    marginRight: 14,
  },

  menuManagementIconText: {
    color: "#fff",
    fontSize: 22,
    fontWeight: "800",
  },

  menuManagementContent: {
    flex: 1,
  },

  menuManagementTitle: {
    color: "#fff",
    fontSize: 17,
    fontWeight: "800",
  },

  menuManagementSubtitle: {
    color: "#CBD5E1",
    fontSize: 13,
    marginTop: 3,
  },

  menuManagementArrow: {
    color: "#fff",
    fontSize: 24,
    marginLeft: 10,
  },
});
