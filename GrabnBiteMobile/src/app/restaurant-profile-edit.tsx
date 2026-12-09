import * as ImagePicker from "expo-image-picker";
import { router } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Image,
  Pressable,
  Platform,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from "react-native";

import { useAuth } from "../context/authContext";
import { useErrorFeedback } from "../context/ErrorFeedbackContext";
import { getUserFacingError, logAppError } from "../services/errorHandler";
import {
  deleteRestaurantImage,
  getMyRestaurant,
  updateMyRestaurant,
  uploadRestaurantImage,
} from "../services/restaurantService";
import { Restaurant } from "../types/restaurant";
import { AppThemeColors, useThemePreference } from "../context/ThemeContext";
import AddressAutocomplete from "../components/AddressAutocomplete";

export default function RestaurantProfileEditScreen() {
  const { theme } = useThemePreference();
  const colors = AppThemeColors[theme];
  const { user, token, loading: authLoading } = useAuth();
  const { showError } = useErrorFeedback();
  const [restaurant, setRestaurant] = useState<Restaurant | null>(null);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [phoneNumber, setPhoneNumber] = useState("");
  const [email, setEmail] = useState("");
  const [address, setAddress] = useState("");
  const [imageUrl, setImageUrl] = useState("");
  const [latitude, setLatitude] = useState("");
  const [longitude, setLongitude] = useState("");
  const [locationNeedsSelection, setLocationNeedsSelection] = useState(false);
  const [isOpen, setIsOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [error, setError] = useState("");
  const [imageUploadMessage, setImageUploadMessage] = useState("");
  const [imageUploadError, setImageUploadError] = useState("");

  const loadProfile = useCallback(async () => {
    if (!token) return;
    try {
      const data = await getMyRestaurant(token);
      setRestaurant(data);
      setName(data.name ?? "");
      setDescription(data.description ?? "");
      setPhoneNumber(data.phoneNumber ?? "");
      setEmail(data.email ?? "");
      setAddress(data.address ?? "");
      setLocationNeedsSelection(!data.latitude || !data.longitude || Number(data.latitude) === 0 || Number(data.longitude) === 0);
      setImageUrl(data.imageUrl ?? "");
      setLatitude(
        data.latitude === null || data.latitude === undefined
          ? ""
          : String(data.latitude),
      );
      setLongitude(
        data.longitude === null || data.longitude === undefined
          ? ""
          : String(data.longitude),
      );
      setIsOpen(data.isOpen);
      setError("");
    } catch (err) {
      logAppError("Restaurant profile operation", err);
      showError(getUserFacingError(err, {
        title: "We couldn't load your restaurant profile",
        message: "Your restaurant details are temporarily unavailable. Please try again.",
        actionLabel: "Try again",
      }), () => { void loadProfile(); });
    } finally {
      setLoading(false);
    }
  }, [token, showError]);

  useEffect(() => {
    if (!authLoading && user?.role !== "Restaurant") {
      router.replace("/");
      return;
    }
    if (!authLoading && token && user?.role === "Restaurant") {
      void loadProfile();
    }
  }, [authLoading, token, user?.role, loadProfile]);

  async function chooseRestaurantImage() {
    if (!token || !restaurant) return;

    try {
      const permission = Platform.OS === "web"
        ? { granted: true }
        : await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permission.granted) {
        showError({
          title: "Photo access is needed",
          message: "Allow photo library access in your device settings to choose a restaurant cover image.",
        });
        return;
      }

      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ["images"],
        allowsEditing: true,
        aspect: [16, 9],
        quality: 0.8,
      });

      if (result.canceled || result.assets.length === 0) return;

      const asset = result.assets[0];
      if (asset.fileSize && asset.fileSize > 5 * 1024 * 1024) {
        setImageUploadError("The image must be 5 MB or smaller.");
        setImageUploadMessage("");
        return;
      }
      if (asset.mimeType && !["image/jpeg", "image/png", "image/webp"].includes(asset.mimeType)) {
        setImageUploadError("Please choose a JPEG, PNG or WebP image.");
        setImageUploadMessage("");
        return;
      }
      setImageUploadMessage("");
      setImageUploadError("");
      setUploadingImage(true);
      const updated = await uploadRestaurantImage(
        restaurant.restaurantId,
        {
          uri: asset.uri,
          name: asset.fileName ?? `restaurant-${restaurant.restaurantId}.jpg`,
          type: asset.mimeType ?? "image/jpeg",
        },
        token,
      );
      setRestaurant(updated);
      setImageUrl(updated.imageUrl ?? "");
      setImageUploadMessage("Restaurant cover image uploaded successfully.");
    } catch (imageError) {
      logAppError("Selecting or uploading restaurant cover image", imageError);
      setImageUploadError("We could not upload that image. Please try again.");
      setImageUploadMessage("");
      showError(getUserFacingError(imageError, {
        title: "We couldn't update your cover image",
        message: "Your current cover image has not been changed. Please check photo access and try again.",
        actionLabel: "Try again",
      }), () => { void chooseRestaurantImage(); });
    } finally {
      setUploadingImage(false);
    }
  }

  async function handleDroppedImage(event: any) {
    event.preventDefault();
    const file = event.dataTransfer?.files?.[0];
    if (!file || !token || !restaurant) return;
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      setImageUploadError("Please choose a JPEG, PNG or WebP image."); setImageUploadMessage(""); return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setImageUploadError("The image must be 5 MB or smaller."); setImageUploadMessage(""); return;
    }
    let uri = "";
    try {
      setImageUploadError(""); setImageUploadMessage(""); setUploadingImage(true);
      uri = URL.createObjectURL(file);
      const updated = await uploadRestaurantImage(restaurant.restaurantId, { uri, name: file.name, type: file.type }, token);
      setRestaurant(updated); setImageUrl(updated.imageUrl ?? "");
      setImageUploadMessage("Restaurant cover image uploaded successfully.");
    } catch (uploadError) {
      logAppError("Dropping restaurant cover image", uploadError);
      setImageUploadError("We could not upload that image. Please try again.");
    } finally {
      if (uri) URL.revokeObjectURL(uri);
      setUploadingImage(false);
    }
  }
  async function removeRestaurantImage() {
    if (!token || !restaurant || !imageUrl) return;

    Alert.alert(
      "Remove cover image",
      "Are you sure you want to remove this cover image?",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Remove",
          style: "destructive",
          onPress: async () => {
            try {
              setUploadingImage(true);
              const updated = await deleteRestaurantImage(
                restaurant.restaurantId,
                token,
              );
              setRestaurant(updated);
              setImageUrl("");
            } catch (err) {
      logAppError("Removing restaurant cover image", err);
      showError(getUserFacingError(err, {
        title: "We couldn't remove your cover image",
        message: "Your current cover image is still in place. Please try again.",
        actionLabel: "Try again",
      }), () => { void removeRestaurantImage(); });
    } finally {
              setUploadingImage(false);
            }
          },
        },
      ],
    );
  }

  async function saveProfile() {
    if (!token || !restaurant) return;

    if (
      !name.trim() ||
      !phoneNumber.trim() ||
      !email.trim() ||
      !address.trim()
    ) {
      Alert.alert(
        "Missing information",
        "Name, phone number, email and address are required.",
      );
      return;
    }

    if (locationNeedsSelection) {
      Alert.alert("Confirm restaurant location", "Please choose a matching address suggestion so the address and map location stay accurate.");
      return;
    }

    const latitudeValue = latitude.trim() ? Number(latitude) : 0;
    const longitudeValue = longitude.trim() ? Number(longitude) : 0;

    if (
      !Number.isFinite(latitudeValue) ||
      latitudeValue < -90 ||
      latitudeValue > 90
    ) {
      Alert.alert(
        "Invalid latitude",
        "Latitude must be a number between -90 and 90.",
      );
      return;
    }
    if (
      !Number.isFinite(longitudeValue) ||
      longitudeValue < -180 ||
      longitudeValue > 180
    ) {
      Alert.alert(
        "Invalid longitude",
        "Longitude must be a number between -180 and 180.",
      );
      return;
    }

    try {
      setSaving(true);
      const updated = await updateMyRestaurant(
        restaurant.restaurantId,
        {
          name: name.trim(),
          description: description.trim(),
          phoneNumber: phoneNumber.trim(),
          email: email.trim(),
          address: address.trim(),
          imageUrl: restaurant.imageUrl,
          latitude: latitudeValue,
          longitude: longitudeValue,
          isOpen,
        },
        token,
      );
      setRestaurant(updated);
      Alert.alert(
        "Profile updated",
        "Your restaurant details have been saved.",
        [{ text: "OK", onPress: () => router.replace("/restaurant-dashboard") }],
      );
    } catch (err) {
      logAppError("Saving restaurant profile", err);
      showError(getUserFacingError(err, {
        title: "We couldn't save your restaurant profile",
        message: "Your restaurant details have not been updated. Please check the information and try again.",
        actionLabel: "Try again",
      }), () => { void saveProfile(); });
    } finally {
      setSaving(false);
    }
  }

  if (authLoading || loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={colors.accent} />
        <Text style={styles.muted}>Loading profile...</Text>
      </View>
    );
  }
  if (!token || user?.role !== "Restaurant") return null;
  if (error || !restaurant) {
    return (
      <View style={styles.center}>
        <Text style={styles.error}>
          {error || "Restaurant profile not found."}
        </Text>
        <Pressable style={styles.button} onPress={loadProfile}>
          <Text style={styles.buttonText}>Try again</Text>
        </Pressable>
      </View>
    );
  }

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      <View style={[styles.header, { backgroundColor: colors.header }]}>
        <Pressable accessibilityRole="button" accessibilityLabel="Go back" onPress={() => router.back()} style={[styles.backButton, { backgroundColor: colors.accentSoft }]}>
          <Text style={[styles.backText, { color: colors.accent }]}>‹</Text>
        </Pressable>
        <Text style={[styles.heading, { color: colors.accent }]}>Edit Restaurant Profile</Text>
      </View>
      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <Field label="Restaurant name *" value={name} onChangeText={setName} />
        <Field
          label="Description"
          value={description}
          onChangeText={setDescription}
          multiline
        />
        <Field
          label="Phone number *"
          value={phoneNumber}
          onChangeText={setPhoneNumber}
          keyboardType="phone-pad"
        />
        <Field
          label="Email *"
          value={email}
          onChangeText={setEmail}
          keyboardType="email-address"
        />
        <AddressAutocomplete
          address={address}
          onAddressChange={(value) => { setAddress(value); setLocationNeedsSelection(true); }}
          onSelect={({ address: selectedAddress, latitude: selectedLatitude, longitude: selectedLongitude }) => {
            setAddress(selectedAddress);
            setLatitude(String(selectedLatitude));
            setLongitude(String(selectedLongitude));
            setLocationNeedsSelection(false);
          }}
        />
        <View style={[styles.imageSection, { backgroundColor: colors.surfaceElevated, borderColor: colors.border }]} {...(Platform.OS === "web" ? ({ onDragOver: (event: any) => event.preventDefault(), onDrop: handleDroppedImage } as any) : {})}>
          <Text style={[styles.label, { color: colors.text }]}>Restaurant cover image</Text>
          {imageUrl ? (
            <Image
              source={{ uri: imageUrl }}
              style={styles.restaurantImage}
              resizeMode="cover"
            />
          ) : (
            <View style={styles.imagePlaceholder}>
              <Text style={styles.imagePlaceholderText}>
                No cover image selected
              </Text>
            </View>
          )}
          <Pressable
            style={[styles.button, uploadingImage && styles.disabled]}
            onPress={chooseRestaurantImage}
            disabled={uploadingImage}
          >
            {uploadingImage ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : (
              <Text style={styles.buttonText}>
                {imageUrl
                  ? "Change cover image"
                  : "Choose cover image"}
              </Text>
            )}
          </Pressable>
          {imageUrl ? (
            <Pressable
              style={styles.removeImageButton}
              onPress={removeRestaurantImage}
              disabled={uploadingImage}
            >
              <Text style={styles.removeImageText}>Remove cover image</Text>
            </Pressable>
          ) : null}
          {imageUploadMessage ? (
            <Text style={styles.imageSuccess}>{imageUploadMessage}</Text>
          ) : null}
          {imageUploadError ? (
            <Text style={styles.imageError}>{imageUploadError}</Text>
          ) : null}
        </View>
        <View style={[styles.openRow, { backgroundColor: colors.surfaceElevated, borderColor: colors.border }]}>
          <View style={{ flex: 1 }}>
            <Text style={[styles.label, { color: colors.text }]}>Accepting orders (open)</Text>
          </View>
          <Switch value={isOpen} onValueChange={setIsOpen} />
        </View>
        <View style={[styles.notice, { backgroundColor: colors.accentSoft, borderColor: colors.border }]}>
          <Text style={[styles.noticeText, { color: colors.textSecondary }]}>
            {restaurant.isApproved
              ? "Your restaurant is approved."
              : "Your restaurant is awaiting administrator approval. Editing details does not approve it."}
          </Text>
        </View>
        <Pressable
          style={[styles.button, (saving || uploadingImage) && styles.disabled]}
          onPress={saveProfile}
          disabled={saving || uploadingImage}
        >
          {saving ? (
            <ActivityIndicator color="#FFFFFF" />
          ) : (
            <Text style={styles.buttonText}>Save profile changes</Text>
          )}
        </Pressable>
      </ScrollView>
    </View>
  );
}

function Field({
  label,
  value,
  onChangeText,
  multiline = false,
  keyboardType = "default",
  autoCapitalize = "sentences",
  placeholder,
}: {
  label: string;
  value: string;
  onChangeText: (value: string) => void;
  multiline?: boolean;
  keyboardType?: "default" | "email-address" | "phone-pad" | "numeric";
  autoCapitalize?: "none" | "sentences";
  placeholder?: string;
}) {
  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      <TextInput
        style={[styles.input, multiline && styles.multiline]}
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder ?? label.replace(" *", "")}
        placeholderTextColor="#94A3B8"
        multiline={multiline}
        textAlignVertical={multiline ? "top" : "center"}
        keyboardType={keyboardType}
        autoCapitalize={autoCapitalize}
        autoCorrect={false}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  header: { paddingTop: 24, paddingBottom: 24, paddingHorizontal: 20, flexDirection: "row", alignItems: "center" },
  backButton: { width: 42, height: 42, borderRadius: 12, alignItems: "center", justifyContent: "center", marginRight: 12 },
  backText: { fontSize: 34, lineHeight: 38, marginTop: -4, fontWeight: "600" },
  heading: { flex: 1, fontSize: 25, fontWeight: "800" },
  content: {
    width: "100%",
    maxWidth: 760,
    alignSelf: "center",
    paddingHorizontal: 20,
    paddingTop: 0,
    paddingBottom: 50,
  },
  field: { marginBottom: 15 },
  label: { color: "#102A43", fontSize: 14, fontWeight: "700", marginBottom: 7 },
  input: {
    minHeight: 48,
    borderWidth: 1,
    borderColor: "#CBD5E1",
    borderRadius: 10,
    backgroundColor: "#FFFFFF",
    paddingHorizontal: 14,
    color: "#102A43",
    fontSize: 15,
  },
  multiline: { minHeight: 86, paddingTop: 12 },
  helper: {
    color: "#64748B",
    fontSize: 12,
    lineHeight: 18,
    marginTop: 4,
    marginBottom: 12,
  },
  imageSection: {
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E1E8EF",
    borderRadius: 14,
    padding: 15,
    marginBottom: 16,
  },
  restaurantImage: {
    width: "100%",
    aspectRatio: 16 / 9,
    borderRadius: 10,
    backgroundColor: "#E2E8F0",
  },
  imagePlaceholder: {
    width: "100%",
    aspectRatio: 16 / 9,
    borderRadius: 10,
    backgroundColor: "#F1F5F9",
    alignItems: "center",
    justifyContent: "center",
  },
  imagePlaceholderText: { color: "#64748B", fontSize: 13 },
  removeImageButton: { alignItems: "center", paddingVertical: 12 },
  removeImageText: { color: "#B91C1C", fontWeight: "700" },
  imageSuccess: { color: "#166534", fontSize: 13, marginTop: 8 },
  imageError: { color: "#B91C1C", fontSize: 13, lineHeight: 18, marginTop: 8 },
  openRow: {
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E1E8EF",
    borderRadius: 14,
    padding: 15,
    flexDirection: "row",
    alignItems: "center",
    marginVertical: 8,
  },
  notice: {
    backgroundColor: "#FFF7ED",
    borderColor: "#FED7AA",
    borderWidth: 1,
    borderRadius: 10,
    padding: 14,
    marginVertical: 14,
  },
  noticeText: { color: "#9A3412", fontSize: 13, lineHeight: 19 },
  button: {
    backgroundColor: "#F97316",
    minHeight: 50,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
    padding: 12,
    marginTop: 8,
  },
  buttonText: { color: "#FFFFFF", fontSize: 15, fontWeight: "800" },
  disabled: { opacity: 0.6 },
  center: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: 24,
    backgroundColor: "#F8FAFC",
  },
  muted: { color: "#64748B", marginTop: 12 },
  error: { color: "#B91C1C", textAlign: "center", marginBottom: 16 },
});
