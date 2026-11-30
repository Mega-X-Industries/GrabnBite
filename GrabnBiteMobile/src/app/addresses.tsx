import { router, useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";

import CustomerBottomNav from "../components/CustomerBottomNav";
import AddressAutocomplete from "../components/AddressAutocomplete";
import { useAuth } from "../context/authContext";
import { useErrorFeedback } from "../context/ErrorFeedbackContext";
import { getUserFacingError, logAppError } from "../services/errorHandler";
import { AppThemeColors, useThemePreference } from "../context/ThemeContext";
import {
  Address,
  createAddress,
  deleteAddress,
  getAddresses,
  setDefaultAddress,
} from "../services/addressService";

export default function AddressesScreen() {
  const { theme } = useThemePreference();
  const colors = AppThemeColors[theme];
  const { token, loading: authLoading } = useAuth();
  const { showError } = useErrorFeedback();

  const [addresses, setAddresses] = useState<Address[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [modalVisible, setModalVisible] = useState(false);

  const [label, setLabel] = useState("");
  const [streetAddress, setStreetAddress] = useState("");
  const [city, setCity] = useState("");
  const [province, setProvince] = useState("");
  const [postalCode, setPostalCode] = useState("");
  const [latitude, setLatitude] = useState<number | null>(null);
  const [longitude, setLongitude] = useState<number | null>(null);
  const [locationNeedsSelection, setLocationNeedsSelection] = useState(false);
  const [saveError, setSaveError] = useState("");
  const [saving, setSaving] = useState(false);

  const loadAddresses = useCallback(async () => {
    if (authLoading) {
      return;
    }

    if (!token) {
      router.replace("/login");
      setLoading(false);
      return;
    }

    try {
      setLoading(true);

      const result = await getAddresses(token);

      setAddresses(result);
    } catch (error) {
      logAppError("Loading saved delivery addresses", error);
      showError(getUserFacingError(error, {
        title: "We couldn't load your addresses",
        message: "Your saved delivery addresses are temporarily unavailable. Please try again.",
      }));
    } finally {
      setLoading(false);
    }
  }, [authLoading, token, showError]);

  useFocusEffect(
    useCallback(() => {
      void loadAddresses();
    }, [loadAddresses]),
  );

  const handleRefresh = async () => {
    try {
      setRefreshing(true);

      if (!token) {
        router.replace("/login");
        return;
      }

      const result = await getAddresses(token);

      setAddresses(result);
    } catch (error) {
      logAppError("Refreshing saved delivery addresses", error);
      showError(getUserFacingError(error, {
        title: "We couldn't refresh your addresses",
        message: "Your saved addresses have not been refreshed. Please try again.",
      }));
    } finally {
      setRefreshing(false);
    }
  };

  const resetForm = () => {
    setLabel("");
    setStreetAddress("");
    setCity("");
    setProvince("");
    setPostalCode("");
    setLatitude(null);
    setLongitude(null);
    setLocationNeedsSelection(false);
    setSaveError("");
  };

  const handleCreateAddress = async () => {
    setSaveError("");
    if (
      !streetAddress.trim() ||
      !city.trim() ||
      !province.trim() ||
      !postalCode.trim()
    ) {
      setSaveError("Please complete the required address fields. Select a suggested location and enter a postal code if one was not provided.");
      return;
    }

    if (locationNeedsSelection || latitude === null || longitude === null) {
      setSaveError("Please select a matching OpenStreetMap address suggestion before saving. This confirms the delivery location.");
      return;
    }

    try {
      setSaving(true);

      if (!token) {
        router.replace("/login");
        return;
      }

      const newAddress = await createAddress({
        label: label.trim(),
        streetAddress: streetAddress.trim(),
        city: city.trim(),
        province: province.trim(),
        postalCode: postalCode.trim(),
        latitude: latitude!,
        longitude: longitude!,
        isDefault: addresses.length === 0,
      }, token);

      setAddresses((current) => [...current, newAddress]);

      resetForm();
      setModalVisible(false);

      Alert.alert("Address saved", "Your delivery address has been saved.");
    } catch (error) {
      logAppError("Creating a delivery address", error);
      showError(getUserFacingError(error, {
        title: "We couldn't save this address",
        message: "Your delivery address has not been saved. Please check the details and try again.",
      }));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = (address: Address) => {
    Alert.alert(
      "Delete address",
      `Are you sure you want to delete ${address.label || "this address"}?`,
      [
        {
          text: "Cancel",
          style: "cancel",
        },
        {
          text: "Delete",
          style: "destructive",
          onPress: async () => {
            try {
              if (!token) {
                router.replace("/login");
                return;
              }

              await deleteAddress(address.addressId, token);

              setAddresses((current) =>
                current.filter((item) => item.addressId !== address.addressId),
              );
            } catch (error) {
              logAppError("Deleting a delivery address", error);
              showError(getUserFacingError(error, {
                title: "We couldn't delete this address",
                message: "The address has not been deleted. Please try again.",
              }));
            }
          },
        },
      ],
    );
  };

  const handleSetDefault = async (address: Address) => {
    if (address.isDefault) {
      return;
    }

    try {
      if (!token) {
        router.replace("/login");
        return;
      }

      await setDefaultAddress(address.addressId, token);

      setAddresses((current) =>
        current.map((item) => ({
          ...item,
          isDefault: item.addressId === address.addressId,
        })),
      );
    } catch (error) {
      logAppError("Changing the default delivery address", error);
      showError(getUserFacingError(error, {
        title: "We couldn't update your default address",
        message: "Your default delivery address has not been changed. Please try again.",
      }));
    }
  };

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <View style={styles.header}>
        <Pressable onPress={() => router.back()} accessibilityRole="button">
          <Text style={styles.backButton}>‹ Back</Text>
        </Pressable>
        <Text style={styles.headerTitle}>My Addresses</Text>
      </View>
      <ScrollView
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={handleRefresh} />
        }
        contentContainerStyle={styles.content}
      >
        {/* Add Address */}
        <Pressable
          style={[styles.addButton, { backgroundColor: colors.accent }]}
          onPress={() => {
            resetForm();
            setModalVisible(true);
          }}
        >
          <Text style={styles.addButtonText}>+ Add New Address</Text>
        </Pressable>

        {/* Loading */}
        {loading ? (
          <View style={styles.loadingContainer}>
            <ActivityIndicator size="large" color={colors.accent} />

            <Text style={[styles.loadingText, { color: colors.textSecondary }]}>Loading your addresses...</Text>
          </View>
        ) : addresses.length === 0 ? (
          <View style={[styles.emptyContainer, { backgroundColor: colors.background }]}>
            <Text style={styles.emptyIcon}>📍</Text>

            <Text style={[styles.emptyTitle, { color: colors.text }]}>No saved addresses</Text>

            <Text style={[styles.emptySubtitle, { color: colors.textSecondary }]}>
              Add a delivery address so you can order your favourite meals
              faster.
            </Text>

            <Pressable
              style={[styles.emptyButton, { backgroundColor: colors.accent }]}
              onPress={() => {
                resetForm();
                setModalVisible(true);
              }}
            >
              <Text style={styles.emptyButtonText}>Add Address</Text>
            </Pressable>
          </View>
        ) : (
          <View style={styles.addressList}>
            {addresses.map((address) => (
              <View
                key={address.addressId}
                style={[
                  styles.addressCard,
                  { backgroundColor: colors.surfaceElevated, borderColor: address.isDefault ? colors.accent : colors.border },
                ]}
              >
                <View style={styles.addressHeader}>
                  <View style={styles.addressTitleContainer}>
                    <Text style={[styles.addressLabel, { color: colors.text }]}>
                      {address.label || "Delivery Address"}
                    </Text>

                    {address.isDefault && (
                      <View style={[styles.defaultBadge, { backgroundColor: colors.accentSoft }]}>
                        <Text style={[styles.defaultBadgeText, { color: colors.accent }]}>Default</Text>
                      </View>
                    )}
                  </View>
                </View>

                <Text style={[styles.addressText, { color: colors.textSecondary }]}>{address.streetAddress}</Text>

                <Text style={[styles.addressText, { color: colors.textSecondary }]}>
                  {address.city}, {address.province}
                </Text>

                <Text style={[styles.addressText, { color: colors.textSecondary }]}>{address.postalCode}</Text>

                <View style={styles.actions}>
                  {!address.isDefault && (
                    <Pressable
                      style={[styles.actionButton, { borderColor: colors.accent }]}
                      onPress={() => handleSetDefault(address)}
                    >
                      <Text style={[styles.actionText, { color: colors.accent }]}>Set Default</Text>
                    </Pressable>
                  )}

                  <Pressable
                    style={[styles.deleteButton, { borderColor: colors.border }]}
                    onPress={() => handleDelete(address)}
                  >
                    <Text style={[styles.deleteText, { color: colors.textSecondary }]}>Delete</Text>
                  </Pressable>
                </View>
              </View>
            ))}
          </View>
        )}
      </ScrollView>

      <CustomerBottomNav />

      {/* Add Address Modal */}
      <Modal
        visible={modalVisible}
        animationType="slide"
        transparent
        onRequestClose={() => setModalVisible(false)}
      >
        <View style={[styles.modalOverlay, { backgroundColor: "rgba(0,0,0,0.45)" }]}>
          <View style={[styles.modalCard, { backgroundColor: colors.surface }]}>
            <ScrollView showsVerticalScrollIndicator={false}>
              <View style={styles.modalHeader}>
                <Text style={[styles.modalTitle, { color: colors.text }]}>Add Address</Text>

                <Pressable onPress={() => setModalVisible(false)}>
                  <Text style={[styles.closeButton, { color: colors.textSecondary }]}>×</Text>
                </Pressable>
              </View>

              <Text style={[styles.modalSubtitle, { color: colors.textSecondary }]}>
                Save a delivery address for your future orders.
              </Text>

              {/* Label */}
              <Text style={[styles.label, { color: colors.text }]}>Address Label</Text>

              <TextInput
                style={[styles.input, { backgroundColor: colors.background, borderColor: colors.border, color: colors.text }]}
                placeholder="e.g. Home, Work"
                placeholderTextColor="#94A3B8"
                value={label}
                onChangeText={setLabel}
              />

              {/* Delivery address search */}
              <AddressAutocomplete
                address={streetAddress}
                label="Delivery address *"
                onAddressChange={(value) => {
                  setStreetAddress(value);
                  setLocationNeedsSelection(true);
                  setLatitude(null);
                  setLongitude(null);
                  setSaveError("");
                }}
                onSelect={({ address: selectedAddress, city: selectedCity, province: selectedProvince, postalCode: selectedPostalCode, latitude: selectedLatitude, longitude: selectedLongitude }) => {
                  setStreetAddress(selectedAddress);
                  setCity(selectedCity);
                  setProvince(selectedProvince);
                  if (selectedPostalCode) setPostalCode(selectedPostalCode);
                  setLatitude(selectedLatitude);
                  setLongitude(selectedLongitude);
                  setLocationNeedsSelection(false);
                  setSaveError("");
                }}
              />

              {/* City */}
              <Text style={[styles.label, { color: colors.text }]}>City *</Text>

              <TextInput
                style={[styles.input, { backgroundColor: colors.background, borderColor: colors.border, color: colors.text }]}
                placeholder="e.g. Gqeberha"
                placeholderTextColor="#94A3B8"
                value={city}
                onChangeText={setCity}
              />

              {/* Province */}
              <Text style={[styles.label, { color: colors.text }]}>Province *</Text>

              <TextInput
                style={[styles.input, { backgroundColor: colors.background, borderColor: colors.border, color: colors.text }]}
                placeholder="e.g. Eastern Cape"
                placeholderTextColor="#94A3B8"
                value={province}
                onChangeText={setProvince}
              />

              {/* Postal Code */}
              <Text style={[styles.label, { color: colors.text }]}>Postal Code *</Text>

              <TextInput
                style={[styles.input, { backgroundColor: colors.background, borderColor: colors.border, color: colors.text }]}
                placeholder="e.g. 6001"
                placeholderTextColor="#94A3B8"
                value={postalCode}
                onChangeText={setPostalCode}
                keyboardType="number-pad"
              />
              {saveError ? <Text style={styles.formError}>{saveError}</Text> : null}
              <Pressable
                style={[styles.saveButton, { backgroundColor: colors.accent }, saving && styles.buttonDisabled]}
                onPress={() => {
                  handleCreateAddress();
                }}
                disabled={saving}
              >
                {saving ? (
                  <ActivityIndicator color="#FFFFFF" />
                ) : (
                  <Text style={styles.saveButtonText}>Save Address</Text>
                )}
              </Pressable>
            </ScrollView>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#F8FAFC" },

  content: { width: "100%", maxWidth: 760, alignSelf: "center", padding: 20, paddingTop: 12, paddingBottom: 50 },

  header: { width: "100%", maxWidth: 760, alignSelf: "center", paddingHorizontal: 20, paddingTop: 18, paddingBottom: 8 },

  backButton: { color: "#F97316", fontSize: 14, fontWeight: "700", marginBottom: 6 },



  headerTitle: { color: "#071B2C", fontSize: 22, fontWeight: "800" },



  addButton: {
    marginHorizontal: 0,
    marginTop: 0,
    backgroundColor: "#F47721",
    borderRadius: 14,
    paddingVertical: 14,
    alignItems: "center",
  },

  addButtonText: {
    color: "#FFFFFF",
    fontSize: 15,
    fontWeight: "800",
  },

  loadingContainer: {
    alignItems: "center",
    paddingTop: 70,
  },

  loadingText: {
    color: "#627487",
    marginTop: 12,
    fontSize: 14,
  },

  emptyContainer: {
    alignItems: "center",
    paddingHorizontal: 30,
    paddingTop: 70,
  },

  emptyIcon: {
    fontSize: 50,
    marginBottom: 15,
  },

  emptyTitle: {
    color: "#102A43",
    fontSize: 20,
    fontWeight: "800",
  },

  emptySubtitle: {
    color: "#64748B",
    textAlign: "center",
    lineHeight: 21,
    marginTop: 8,
  },

  emptyButton: {
    backgroundColor: "#071B2C",
    borderRadius: 11,
    paddingHorizontal: 28,
    paddingVertical: 13,
    marginTop: 22,
  },

  emptyButtonText: {
    color: "#FFFFFF",
    fontWeight: "800",
  },

  addressList: { paddingTop: 12 },

  addressCard: { borderRadius: 14, borderWidth: 1, padding: 16, marginBottom: 12 },

  addressHeader: {
    marginBottom: 12,
  },

  addressTitleContainer: {
    flexDirection: "row",
    alignItems: "center",
  },

  addressLabel: {
    color: "#172033",
    fontSize: 17,
    fontWeight: "800",
  },

  defaultBadge: {
    backgroundColor: "#FFF1E6",
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 4,
    marginLeft: 10,
  },

  defaultBadgeText: {
    color: "#F47721",
    fontSize: 11,
    fontWeight: "800",
  },

  addressText: {
    color: "#64748B",
    fontSize: 14,
    lineHeight: 21,
  },

  actions: {
    flexDirection: "row",
    marginTop: 16,
    gap: 10,
  },

  actionButton: {
    borderWidth: 1,
    borderColor: "#F97316",
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },

  actionText: {
    color: "#F97316",
    fontSize: 12,
    fontWeight: "700",
  },

  deleteButton: {
    borderWidth: 1,
    borderColor: "#E1E8EF",
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },

  deleteText: {
    color: "#64748B",
    fontSize: 12,
    fontWeight: "700",
  },

  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.45)",
    justifyContent: "flex-end",
  },

  modalCard: {
    backgroundColor: "#FFFFFF",
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    maxHeight: "90%",
    padding: 24,
  },

  modalHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },

  modalTitle: {
    color: "#172033",
    fontSize: 23,
    fontWeight: "800",
  },

  closeButton: {
    color: "#64748B",
    fontSize: 32,
    lineHeight: 32,
  },

  modalSubtitle: {
    color: "#64748B",
    fontSize: 13,
    marginTop: 5,
    marginBottom: 22,
  },

  label: {
    color: "#172033",
    fontSize: 13,
    fontWeight: "700",
    marginBottom: 7,
    marginTop: 12,
  },

  input: {
    height: 48,
    borderWidth: 1,
    borderColor: "#CBD5E1",
    borderRadius: 10,
    paddingHorizontal: 14,
    color: "#172033",
    backgroundColor: "#F8FAFC",
  },

  formError: { color: "#B91C1C", backgroundColor: "#FEF2F2", borderWidth: 1, borderColor: "#FECACA", borderRadius: 9, padding: 11, fontSize: 12, lineHeight: 18, marginTop: 12 },

  saveButton: {
    height: 50,
    backgroundColor: "#F97316",
    borderRadius: 10,
    justifyContent: "center",
    alignItems: "center",
    marginTop: 24,
    marginBottom: 15,
  },

  saveButtonText: {
    color: "#FFFFFF",
    fontSize: 15,
    fontWeight: "800",
  },

  buttonDisabled: {
    opacity: 0.6,
  },
});
