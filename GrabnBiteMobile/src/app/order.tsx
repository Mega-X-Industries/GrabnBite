import { router, useLocalSearchParams } from "expo-router";
import {useCallback, useEffect, useState, useRef} from "react";
import {
    ActivityIndicator,
    Pressable,
    ScrollView,
    StyleSheet,
    Text,
    View,
} from "react-native";

import { useAuth } from "../context/authContext";
import { useErrorFeedback } from "../context/ErrorFeedbackContext";
import { getUserFacingError, logAppError } from "../services/errorHandler";
import { apiRequest } from "../services/api";
import { AppThemeColors, useThemePreference } from "../context/ThemeContext";
import DeliveryRouteMap from "../components/DeliveryRouteMap";

interface OrderItem {
  orderItemId: number;
  menuItemId: number;
  menuItemName: string;
  quantity: number;
  unitPrice: number;
  subtotal: number;
}

interface Order {
  orderId: number;
  orderDate: string;
  status: string;
  totalAmount: number;
  userId: number;
  restaurantId: number;
  deliveryAddressId: number;
  deliveryId?: number | null;
  restaurantLatitude?: number;
  restaurantLongitude?: number;
  deliveryLatitude?: number;
  deliveryLongitude?: number;
  paymentStatus?: string | null;
  paymentMethod?: string | null;
  orderItems: OrderItem[];
}

export default function OrderScreen() {
  const { theme } = useThemePreference();
  const colors = AppThemeColors[theme];
  const { token, loading: authLoading } = useAuth();
  const { showError } = useErrorFeedback();

  const params = useLocalSearchParams<{
    orderId?: string;
  }>();

  const orderId = Number(params.orderId);

  const [order, setOrder] = useState<Order | null>(null);
  const [loading, setLoading] = useState(Number.isInteger(orderId) && orderId > 0);
  const [error, setError] = useState(Number.isInteger(orderId) && orderId > 0 ? "" : "Invalid order.");

  const loadOrderRetryRef = useRef<() => void>(() => {});

  const loadOrder = useCallback(async () => {
    if (!token || !orderId) return;

    try {
      const result = await apiRequest(`/api/Orders/${orderId}`, {}, token);
      setError("");

      setOrder(result);
    } catch (error) {
      logAppError("Loading customer order details", error);
      showError(getUserFacingError(error, {
        title: "We couldn't load this order",
        message: "The details for this order are temporarily unavailable. Your order has not been cancelled. Please try again.",
        actionLabel: "Try again",
      }), () => { loadOrderRetryRef.current(); });
    } finally {
      setLoading(false);
    }
  }, [token, orderId, showError]);

  useEffect(() => {
    loadOrderRetryRef.current = () => { void loadOrder(); };
  }, [loadOrder]);

  useEffect(() => {
    if (authLoading) {
      return;
    }

    if (!token) {
      router.replace("/login");
      return;
    }

    if (Number.isInteger(orderId) && orderId > 0) {
      loadOrderRetryRef.current();
    }
  }, [authLoading, token, orderId, loadOrder]);

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" />

        <Text style={styles.loadingText}>Loading your order...</Text>
      </View>
    );
  }

  if (error || !order) {
    return (
      <View style={styles.center}>
        <Text style={styles.errorTitle}>Order unavailable</Text>

        <Text style={styles.errorText}>
          {error || "We could not find this order."}
        </Text>

        <Pressable style={styles.button} onPress={loadOrder}>
          <Text style={styles.buttonText}>Try Again</Text>
        </Pressable>

        <Pressable
          style={styles.homeButton}
          onPress={() => router.replace("/")}
        >
          <Text style={styles.homeText}>Back to Home</Text>
        </Pressable>
      </View>
    );
  }

  const status = order.status.toUpperCase();
  const isYocoOrder = order.paymentMethod?.toUpperCase() === "YOCO";
  const paymentFailed = isYocoOrder && order.paymentStatus?.toUpperCase() === "FAILED";
  const paymentPending =
    isYocoOrder &&
    order.paymentStatus?.toUpperCase() !== "PAID" &&
    !paymentFailed;
  const paymentNotCompleted = paymentPending || paymentFailed;

  const statusSteps = paymentNotCompleted
    ? [
        {
          key: paymentFailed ? "PAYMENT_FAILED" : "PAYMENT_PENDING",
          title: paymentFailed ? "Payment not completed" : "Payment pending",
          description: paymentFailed
            ? "Yoco confirmed that this checkout was not completed."
            : "The restaurant will receive your order after Yoco confirms payment.",
        },
      ]
    : [
    {
      key: "PENDING",
      title: "Order placed",
      description: "Your order has been received.",
    },
    {
      key: "ACCEPTED",
      title: "Restaurant accepted",
      description: "The restaurant has accepted your order.",
    },
    {
      key: "PREPARING",
      title: "Preparing your order",
      description: "Your food is being prepared.",
    },
    {
      key: "READY_FOR_PICKUP",
      title: "Ready for pickup",
      description: "Your order is ready for collection.",
    },
    {
      key: "ASSIGNED",
      title: "Driver assigned",
      description: "A driver has accepted your delivery.",
    },
    {
      key: "PICKED_UP",
      title: "Picked up",
      description: "The driver has collected your order.",
    },
    {
      key: "DELIVERING",
      title: "On the way",
      description: "Your order is on its way to you.",
    },
    {
      key: "DELIVERED",
      title: "Delivered",
      description: "Your order has been delivered.",
    },
  ];

  const statusOrder = [
    "PENDING",
    "ACCEPTED",
    "PREPARING",
    "READY_FOR_PICKUP",
    "ASSIGNED",
    "PICKED_UP",
    "DELIVERING",
    "DELIVERED",
  ];

  const currentIndex = paymentNotCompleted ? 0 : statusOrder.indexOf(status);

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <ScrollView contentContainerStyle={styles.scrollContent}>
        <View style={styles.header}>
          <Pressable onPress={() => router.back()} style={styles.backButton}>
            <Text style={styles.backIcon}>‹</Text>
          </Pressable>

          <View>
            <Text style={styles.headerTitle}>Order #{order.orderId}</Text>

            <Text style={styles.headerSubtitle}>Track your order</Text>
          </View>
        </View>

        <View style={styles.statusCard}>
          <Text style={styles.statusIcon}>
            {paymentNotCompleted ? "!" : status === "DELIVERED" ? "✓" : "🍔"}
          </Text>

          <Text style={styles.statusTitle}>
            {paymentFailed
              ? "Payment Not Completed"
              : paymentPending
                ? "Payment Not Yet Verified"
                : status === "PENDING"
              ? "Order Confirmed"
              : status === "ACCEPTED"
                ? "Restaurant Accepted"
                : status === "PREPARING"
                  ? "Preparing Your Order"
                  : status === "READY_FOR_PICKUP"
                    ? "Ready for Pickup"
                    : status === "ASSIGNED"
                      ? "Driver Assigned"
                      : status === "PICKED_UP"
                        ? "Picked Up"
                        : status === "DELIVERING"
                          ? "On the Way"
                          : status === "DELIVERED"
                        ? "Order Delivered"
                        : "Order Received"}
          </Text>

          <Text style={styles.statusDescription}>
            {paymentFailed
              ? "Yoco confirmed that this checkout was not completed. Your cart has been kept safe, and the restaurant has not received this order. You can safely try payment again."
              : paymentPending
                ? "Your cart has been kept safe. The restaurant has not received this order yet. Check payment status before trying another payment."
                : status === "PENDING"
                ? order.paymentMethod?.toUpperCase() === "CASH"
                  ? "Your order has been placed and is waiting for the restaurant. Payment is due on delivery."
                  : "Your order has been received and is waiting for the restaurant."
                : status === "DELIVERED"
                  ? "Enjoy your meal!"
                  : "We'll keep you updated as your order progresses."}
          </Text>
        </View>

        <View style={styles.card}>
          <Text style={styles.sectionTitle}>Order Status</Text>

          {statusSteps.map((step, index) => {
            const isCompleted = !paymentNotCompleted && currentIndex >= index;

            const isCurrent = currentIndex === index;

            return (
              <View key={step.key} style={styles.statusRow}>
                <View style={styles.timeline}>
                  <View
                    style={[
                      styles.statusCircle,
                      isCompleted && styles.statusCircleActive,
                    ]}
                  >
                    <Text
                      style={[
                        styles.statusCircleText,
                        isCompleted && styles.statusCircleTextActive,
                      ]}
                    >
                      {isCompleted ? "✓" : ""}
                    </Text>
                  </View>

                  {index < statusSteps.length - 1 && (
                    <View
                      style={[
                        styles.line,
                        currentIndex > index && styles.lineActive,
                      ]}
                    />
                  )}
                </View>

                <View style={styles.statusContent}>
                  <Text
                    style={[
                      styles.stepTitle,
                      isCurrent && styles.stepTitleCurrent,
                    ]}
                  >
                    {step.title}
                  </Text>

                  <Text style={styles.stepDescription}>{step.description}</Text>
                </View>
              </View>
            );
          })}
        </View>

        <View style={styles.card}>
          <Text style={styles.sectionTitle}>Your Order</Text>

          {order.orderItems.map((item) => (
            <View key={item.orderItemId} style={styles.itemRow}>
              <View style={styles.itemInfo}>
                <Text style={styles.quantity}>{item.quantity}×</Text>

                <View>
                  <Text style={styles.itemName}>{item.menuItemName}</Text>

                  <Text style={styles.unitPrice}>
                    R{item.unitPrice.toFixed(2)} each
                  </Text>
                </View>
              </View>

              <Text style={styles.itemPrice}>R{item.subtotal.toFixed(2)}</Text>
            </View>
          ))}

          <View style={styles.divider} />

          <View style={styles.totalRow}>
            <Text style={styles.totalLabel}>Total</Text>

            <Text style={styles.totalAmount}>
              R{order.totalAmount.toFixed(2)}
            </Text>
          </View>
        </View>

        <View style={styles.card}>
          <Text style={styles.sectionTitle}>Delivery</Text>

          <Text style={styles.deliveryText}>
            Delivery address #{order.deliveryAddressId}
          </Text>

          <Text style={styles.deliverySubtext}>
            Your selected delivery address
          </Text>

          {typeof order.restaurantLatitude === "number" &&
           typeof order.restaurantLongitude === "number" &&
           typeof order.deliveryLatitude === "number" &&
           typeof order.deliveryLongitude === "number" ? (
            <View style={{ marginTop: 16 }}>
              <Text style={[styles.sectionTitle, { marginBottom: 12 }]}>Pickup and Drop-off Map</Text>
              <DeliveryRouteMap
                pickup={{
                  latitude: order.restaurantLatitude,
                  longitude: order.restaurantLongitude,
                }}
                dropoff={{
                  latitude: order.deliveryLatitude,
                  longitude: order.deliveryLongitude,
                }}
              />
            </View>
          ) : null}
        </View>

        {paymentFailed ? (
          <Pressable
            style={styles.homeButtonLarge}
            onPress={() => router.push({ pathname: "/payment", params: { orderId: String(order.orderId) } })}
          >
            <Text style={styles.homeButtonText}>Try Payment Again</Text>
          </Pressable>
        ) : null}

        <Pressable
          style={styles.homeButtonLarge}
          onPress={() => router.replace("/")}
        >
          <Text style={styles.homeButtonText}>Back to Home</Text>
        </Pressable>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#F7F8FA",
  },

  scrollContent: {
    padding: 20,
    paddingBottom: 40,
  },

  center: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    padding: 25,
    backgroundColor: "#F7F8FA",
  },

  loadingText: {
    marginTop: 12,
    color: "#666",
  },

  errorTitle: {
    fontSize: 24,
    fontWeight: "800",
    color: "#071B2C",
    marginBottom: 10,
  },

  errorText: {
    color: "#D32F2F",
    textAlign: "center",
    marginBottom: 20,
  },

  header: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 20,
  },

  backButton: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
    marginRight: 12,
  },

  backIcon: {
    fontSize: 32,
    color: "#071B2C",
    lineHeight: 34,
  },

  headerTitle: {
    fontSize: 24,
    fontWeight: "800",
    color: "#071B2C",
  },

  headerSubtitle: {
    marginTop: 3,
    color: "#777",
    fontSize: 14,
  },

  statusCard: {
    backgroundColor: "#071B2C",
    borderRadius: 20,
    padding: 25,
    alignItems: "center",
    marginBottom: 18,
  },

  statusIcon: {
    fontSize: 42,
    marginBottom: 12,
  },

  statusTitle: {
    color: "#FFFFFF",
    fontSize: 23,
    fontWeight: "800",
    textAlign: "center",
  },

  statusDescription: {
    color: "#D8E0E6",
    fontSize: 14,
    textAlign: "center",
    lineHeight: 21,
    marginTop: 8,
  },

  card: {
    backgroundColor: "#FFFFFF",
    borderRadius: 18,
    padding: 20,
    marginBottom: 18,
  },

  sectionTitle: {
    fontSize: 18,
    fontWeight: "800",
    color: "#071B2C",
    marginBottom: 20,
  },

  statusRow: {
    flexDirection: "row",
    minHeight: 70,
  },

  timeline: {
    width: 35,
    alignItems: "center",
  },

  statusCircle: {
    width: 26,
    height: 26,
    borderRadius: 13,
    borderWidth: 2,
    borderColor: "#D5D9DD",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#FFFFFF",
  },

  statusCircleActive: {
    backgroundColor: "#F28C28",
    borderColor: "#F28C28",
  },

  statusCircleText: {
    color: "#FFFFFF",
    fontSize: 14,
    fontWeight: "800",
  },

  statusCircleTextActive: {
    color: "#FFFFFF",
  },

  line: {
    flex: 1,
    width: 2,
    backgroundColor: "#E0E3E6",
    marginVertical: 3,
  },

  lineActive: {
    backgroundColor: "#F28C28",
  },

  statusContent: {
    flex: 1,
    paddingLeft: 10,
    paddingBottom: 18,
  },

  stepTitle: {
    fontSize: 15,
    fontWeight: "700",
    color: "#777",
  },

  stepTitleCurrent: {
    color: "#071B2C",
  },

  stepDescription: {
    color: "#999",
    fontSize: 13,
    lineHeight: 18,
    marginTop: 3,
  },

  itemRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 18,
  },

  itemInfo: {
    flexDirection: "row",
    alignItems: "center",
    flex: 1,
  },

  quantity: {
    color: "#F28C28",
    fontWeight: "800",
    width: 35,
  },

  itemName: {
    color: "#071B2C",
    fontSize: 15,
    fontWeight: "700",
  },

  unitPrice: {
    color: "#888",
    fontSize: 12,
    marginTop: 2,
  },

  itemPrice: {
    color: "#071B2C",
    fontSize: 15,
    fontWeight: "700",
  },

  divider: {
    height: 1,
    backgroundColor: "#EEEEEE",
    marginVertical: 5,
  },

  totalRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginTop: 15,
  },

  totalLabel: {
    fontSize: 16,
    fontWeight: "700",
    color: "#071B2C",
  },

  totalAmount: {
    fontSize: 19,
    fontWeight: "800",
    color: "#F28C28",
  },

  deliveryText: {
    color: "#071B2C",
    fontSize: 15,
    fontWeight: "700",
  },

  deliverySubtext: {
    color: "#888",
    fontSize: 13,
    marginTop: 5,
  },

  button: {
    backgroundColor: "#F28C28",
    paddingHorizontal: 30,
    paddingVertical: 13,
    borderRadius: 10,
  },

  buttonText: {
    color: "#FFFFFF",
    fontWeight: "700",
  },

  homeButton: {
    marginTop: 15,
    padding: 10,
  },

  homeText: {
    color: "#1A4B6B",
    fontWeight: "600",
  },

  homeButtonLarge: {
    backgroundColor: "#F28C28",
    borderRadius: 12,
    paddingVertical: 16,
    alignItems: "center",
    marginTop: 5,
  },

  homeButtonText: {
    color: "#FFFFFF",
    fontSize: 16,
    fontWeight: "800",
  },
});
