import { router, useLocalSearchParams } from "expo-router";
import * as DocumentPicker from "expo-document-picker";
import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";

import { useAuth } from "../context/authContext";
import LocationPicker from "../components/LocationPicker";
import AddressAutocomplete from "../components/AddressAutocomplete";
import { useErrorFeedback } from "../context/ErrorFeedbackContext";
import { getUserFacingError, logAppError } from "../services/errorHandler";
import {
  getRestaurantApplication,
  RestaurantApplicationDraft,
  saveRestaurantApplicationDraft,
  SaveRestaurantApplicationDraft,
  RestaurantDocumentType,
  uploadRestaurantApplicationDocument,
  getRestaurantApplicationDocumentDownloadUrl,
  deleteRestaurantApplicationDocument,
  saveRestaurantBankingDetails,
  SaveRestaurantBankingDetails,
  submitRestaurantApplication,
} from "../services/restaurantApplicationService";

type DraftForm = {
  tradingName: string;
  registeredBusinessName: string;
  cipcRegistrationNumber: string;
  restaurantCategory: string;
  physicalAddress: string;
  city: string;
  latitude: number | null;
  longitude: number | null;
  restaurantContactNumber: string;
  businessEmail: string;
  websiteOrSocialMediaUrl: string;
  representativeFullName: string;
  representativePosition: string;
  representativeMobileNumber: string;
  representativeEmail: string;
  hasAuthorityToRepresent: boolean | null;
  offersCustomerCollection: boolean;
  offersRestaurantDelivery: boolean;
  offersGrubnBiteDelivery: boolean;
  averagePreparationTimeMinutes: string;
  maximumDeliveryDistanceKm: string;
  deliveryInstructions: string;
  commissionOfferAccepted: boolean | null;
  operatingHours: {
    dayOfWeek: string;
    isOpen: boolean;
    openingTime: string | null;
    closingTime: string | null;
  }[];
};

const applicationStepTitles = [
  "Restaurant information",
  "Business contact",
  "Authorised representative",
  "Restaurant address & location",
  "Banking details",
  "Business documents",
  "Operating hours",
  "Delivery & preparation",
  "Declaration & agreement",
];

const dayOfWeekToNumber: Record<string, number> = {
  Sunday: 0,
  Monday: 1,
  Tuesday: 2,
  Wednesday: 3,
  Thursday: 4,
  Friday: 5,
  Saturday: 6,
};

const normalizeTimeOnly = (value: string | null): string | null => {
  const trimmedValue = value?.trim();
  if (!trimmedValue) return null;

  return /^\d{2}:\d{2}$/.test(trimmedValue)
    ? `${trimmedValue}:00`
    : trimmedValue;
};


function hasStreetOrBuildingNumber(address: string): boolean {
  const firstAddressLine = address.split(",")[0]?.trim() ?? "";
  return /^(?:\d+[A-Za-z]?(?:\s*\/\s*\d+[A-Za-z]?)?|Unit\s+[A-Za-z0-9-]+|Suite\s+[A-Za-z0-9-]+)/i.test(firstAddressLine);
}

function buildDraftPayload(form: DraftForm): SaveRestaurantApplicationDraft {
  const preparationTime = form.averagePreparationTimeMinutes.trim()
    ? Number(form.averagePreparationTimeMinutes)
    : null;
  const deliveryDistance = form.maximumDeliveryDistanceKm.trim()
    ? Number(form.maximumDeliveryDistanceKm)
    : null;

  return {
    tradingName: form.tradingName,
    registeredBusinessName: form.registeredBusinessName,
    cipcRegistrationNumber: form.cipcRegistrationNumber,
    restaurantCategory: form.restaurantCategory,
    physicalAddress: form.physicalAddress.trim(),
    city: form.city,
    latitude: form.latitude,
    longitude: form.longitude,
    restaurantContactNumber: form.restaurantContactNumber,
    businessEmail: form.businessEmail.trim() || null,
    websiteOrSocialMediaUrl: form.websiteOrSocialMediaUrl.trim() || null,
    representativeFullName: form.representativeFullName,
    representativePosition: form.representativePosition,
    representativeMobileNumber: form.representativeMobileNumber,
    representativeEmail: form.representativeEmail.trim() || null,
    hasAuthorityToRepresent: form.hasAuthorityToRepresent,
    offersCustomerCollection: form.offersCustomerCollection,
    offersRestaurantDelivery: form.offersRestaurantDelivery,
    offersGrubnBiteDelivery: form.offersGrubnBiteDelivery,
    averagePreparationTimeMinutes: preparationTime,
    maximumDeliveryDistanceKm: deliveryDistance,
    deliveryInstructions: form.deliveryInstructions,
    commissionOfferAccepted: form.commissionOfferAccepted,
    operatingHours: form.operatingHours.map((hour) => ({
      ...hour,
      dayOfWeek: dayOfWeekToNumber[hour.dayOfWeek],
      openingTime: normalizeTimeOnly(hour.openingTime),
      closingTime: normalizeTimeOnly(hour.closingTime),
    })),
  };
}

const emptyForm: DraftForm = {
  tradingName: "",
  registeredBusinessName: "",
  cipcRegistrationNumber: "",
  restaurantCategory: "",
  physicalAddress: "",
  city: "",
  latitude: null,
  longitude: null,
  restaurantContactNumber: "",
  businessEmail: "",
  websiteOrSocialMediaUrl: "",
  representativeFullName: "",
  representativePosition: "",
  representativeMobileNumber: "",
  representativeEmail: "",
  hasAuthorityToRepresent: null,
  offersCustomerCollection: false,
  offersRestaurantDelivery: false,
  offersGrubnBiteDelivery: false,
  averagePreparationTimeMinutes: "",
  maximumDeliveryDistanceKm: "",
  deliveryInstructions: "",
  commissionOfferAccepted: null,
  operatingHours: [
    "Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday",
  ].map((dayOfWeek) => ({
    dayOfWeek,
    isOpen: true,
    openingTime: "09:00",
    closingTime: "21:00",
  })),
};

export default function RestaurantApplicationEditScreen() {
  const { applicationId } = useLocalSearchParams<{ applicationId: string }>();
  const { token, user, loading: authLoading, logout } = useAuth();
  const { showError } = useErrorFeedback();
  const parsedApplicationId = Number(applicationId);
  const hasValidApplicationId = Number.isInteger(parsedApplicationId) && parsedApplicationId > 0;
  const [application, setApplication] = useState<RestaurantApplicationDraft | null>(null);
  const [form, setForm] = useState<DraftForm>(emptyForm);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [selectedDocumentType, setSelectedDocumentType] =
    useState<RestaurantDocumentType>("CipcCertificate");
  const [savingBanking, setSavingBanking] = useState(false);
  const [bankingForm, setBankingForm] = useState<SaveRestaurantBankingDetails>({
    accountHolderName: "",
    bankName: "",
    accountType: "",
    accountNumber: "",
    branchCode: "",
    payoutContactEmail: "",
  });
  const [error, setError] = useState("");
  const [currentStep, setCurrentStep] = useState(0);
  const [showLocationMap, setShowLocationMap] = useState(false);

  const handleCancel = async () => {
    try {
      await logout();
      router.replace("/login");
    } catch (requestError) {
      logAppError("Logging out from restaurant application", requestError);
      showError({
        title: "Unable to log out",
        message: "Please try again.",
      });
    }
  };
  useEffect(() => {
    if (authLoading) return;
    if (!token || user?.role !== "Restaurant") {
      router.replace("/login");
      return;
    }

    if (!hasValidApplicationId) return;

    let active = true;
    getRestaurantApplication(parsedApplicationId, token)
      .then((result) => {
        if (!active) return;
        setApplication(result);
        setForm({
          tradingName: result.tradingName ?? "",
          registeredBusinessName: result.registeredBusinessName ?? "",
          cipcRegistrationNumber: result.cipcRegistrationNumber ?? "",
          restaurantCategory: result.restaurantCategory ?? "",
          physicalAddress: result.physicalAddress?.includes(",")
            ? result.physicalAddress
            : [result.physicalAddress, result.city].filter(Boolean).join(", "),
          city: result.city ?? "",
          latitude: result.latitude ?? null,
          longitude: result.longitude ?? null,
          restaurantContactNumber: result.restaurantContactNumber ?? "",
          businessEmail: result.businessEmail ?? "",
          websiteOrSocialMediaUrl: result.websiteOrSocialMediaUrl ?? "",
          // Use the restaurant owner's account details as defaults, but never
          // overwrite representative details already saved in the application.
          representativeFullName:
            result.representativeFullName?.trim() ||
            [user?.firstName, user?.lastName].filter(Boolean).join(" ").trim(),
          representativePosition: result.representativePosition ?? "",
          representativeMobileNumber:
            result.representativeMobileNumber?.trim() || user?.phoneNumber?.trim() || "",
          representativeEmail:
            result.representativeEmail?.trim() || user?.email?.trim() || "",
          hasAuthorityToRepresent: result.hasAuthorityToRepresent,
          offersCustomerCollection: result.offersCustomerCollection ?? false,
          offersRestaurantDelivery: result.offersRestaurantDelivery ?? false,
          offersGrubnBiteDelivery: result.offersGrubnBiteDelivery ?? false,
          averagePreparationTimeMinutes: result.averagePreparationTimeMinutes?.toString() ?? "",
          maximumDeliveryDistanceKm: result.maximumDeliveryDistanceKm?.toString() ?? "",
          deliveryInstructions: result.deliveryInstructions ?? "",
          commissionOfferAccepted: result.commissionOfferAccepted,
          operatingHours: [
            "Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday",
          ].map((dayOfWeek) => {
            const saved = result.operatingHours.find((hour) => hour.dayOfWeek === dayOfWeek);
            return {
              dayOfWeek,
              // Apply the standard 09:00–21:00 schedule to days with no saved
              // hours, while preserving any hours the restaurant owner changed.
              isOpen: saved?.isOpen ?? true,
              openingTime: saved
                ? saved.openingTime?.slice(0, 5) ?? null
                : "09:00",
              closingTime: saved
                ? saved.closingTime?.slice(0, 5) ?? null
                : "21:00",
            };
          }),
        });
      })
      .catch((requestError: any) => {
        if (active) {
          logAppError("Loading restaurant application draft", requestError);
          showError(getUserFacingError(requestError, {
            title: "We couldn't load your application",
            message: "Your restaurant application details are temporarily unavailable. Please try again.",
          }));
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [applicationId, parsedApplicationId, hasValidApplicationId, authLoading, token, user?.role, showError]);

  const update = <K extends keyof DraftForm,>(key: K, value: DraftForm[K]) => {
    setForm((current) => ({ ...current, [key]: value }));
  };

  const handleContinue = async () => {
    if (!token || !application || saving || submitting) return;
    if (currentStep === 3 && !hasStreetOrBuildingNumber(form.physicalAddress)) {
      setError("Enter a street or building number in the full address before continuing.");
      return;
    }

    try {
      setSaving(true);
      setError("");
      await saveRestaurantApplicationDraft(
        application.restaurantApplicationId,
        buildDraftPayload(form),
        token,
      );
      setCurrentStep((step) => Math.min(8, step + 1));
    } catch (requestError: any) {
      logAppError("Auto-saving restaurant application before continuing", requestError);
      showError(getUserFacingError(requestError, {
        title: "We couldn't save this section",
        message: "Your changes have not been saved, so we kept you on this section. Please try again.",
        actionLabel: "Try again",
      }));
    } finally {
      setSaving(false);
    }
  };

  const handleSave = async () => {
    if (!token || !application) return;
    if (!hasStreetOrBuildingNumber(form.physicalAddress)) {
      setError("Enter a street or building number in the full address before saving your application.");
      setCurrentStep(3);
      return;
    }

    const preparationTime = form.averagePreparationTimeMinutes.trim()
      ? Number(form.averagePreparationTimeMinutes)
      : null;
    const deliveryDistance = form.maximumDeliveryDistanceKm.trim()
      ? Number(form.maximumDeliveryDistanceKm)
      : null;

    if (preparationTime !== null && (!Number.isInteger(preparationTime) || preparationTime < 1 || preparationTime > 600)) {
      setError("Preparation time must be between 1 and 600 minutes.");
      return;
    }

    if (deliveryDistance !== null && (!Number.isFinite(deliveryDistance) || deliveryDistance < 0 || deliveryDistance > 500)) {
      setError("Maximum delivery distance must be between 0 and 500 km.");
      return;
    }

    const payload = buildDraftPayload(form);

    try {
      setSaving(true);
      setError("");
      await saveRestaurantApplicationDraft(application.restaurantApplicationId, payload, token);
      Alert.alert("Draft saved", "Your restaurant application details have been saved.");
      router.replace("/restaurant-profile");
    } catch (requestError: any) {
      logAppError("Saving restaurant application draft", requestError);
      showError(getUserFacingError(requestError, {
        title: "We couldn't save your application",
        message: "Your application changes have not been saved. Please try again.",
      }));
    } finally {
      setSaving(false);
    }
  };

  const handleSubmit = async () => {
    if (!token || !application) return;
    if (!hasStreetOrBuildingNumber(form.physicalAddress)) {
      setError("Enter a street or building number in the full address before submitting your application.");
      setCurrentStep(3);
      return;
    }

    const preparationTime = form.averagePreparationTimeMinutes.trim()
      ? Number(form.averagePreparationTimeMinutes)
      : null;
    const deliveryDistance = form.maximumDeliveryDistanceKm.trim()
      ? Number(form.maximumDeliveryDistanceKm)
      : null;

    const payload = buildDraftPayload(form);

    try {
      setSubmitting(true);
      setError("");
      await saveRestaurantApplicationDraft(application.restaurantApplicationId, payload, token);
      const result = await submitRestaurantApplication(application.restaurantApplicationId, token);
      setApplication((current) => current ? { ...current, status: result.status, submittedAt: new Date().toISOString() } : current);
      router.replace("/restaurant-profile");
    } catch (requestError: any) {
      logAppError("Submitting restaurant application", requestError);
      let missingItemsMessage: string | null = null;
      try {
        const responseBody = String(requestError?.message ?? "").match(/\{[\s\S]*\}/)?.[0];
        if (responseBody) {
          const parsedResponse = JSON.parse(responseBody);
          if (Array.isArray(parsedResponse.missingItems)) {
            missingItemsMessage = `Complete these items before submitting: ${parsedResponse.missingItems.join(", ")}.`;
          }
        }
      } catch {
        // Ignore an unstructured server response and show a safe message.
      }
      showError(getUserFacingError(requestError, {
        title: "We couldn't confirm your submission",
        message: missingItemsMessage ?? "Your draft or submission may already have been saved. Refresh the application status before trying to submit again.",
        actionLabel: "Refresh application",
      }), () => {
        void getRestaurantApplication(application.restaurantApplicationId, token)
          .then(setApplication)
          .catch((refreshError: any) => {
            logAppError("Refreshing restaurant application status", refreshError);
            showError(getUserFacingError(refreshError, {
              title: "We couldn't refresh your application",
              message: "Your application status is still unavailable. Please return to your applications and check again.",
            }));
          });
      });
    } finally {
      setSubmitting(false);
    }
  };

  if (authLoading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color="#F97316" />
        <Text style={styles.muted}>Loading application...</Text>
      </View>
    );
  }

  if (!token || user?.role !== "Restaurant") return null;

  if (!hasValidApplicationId) {
    return (
      <View style={styles.center}>
        <Text style={styles.error}>A valid application was not selected.</Text>
        <Pressable onPress={() => router.replace("/restaurant-profile")}>
          <Text style={styles.backText}>‹  Back to applications</Text>
        </Pressable>
      </View>
    );
  }

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color="#F97316" />
        <Text style={styles.muted}>Loading application...</Text>
      </View>
    );
  }

  return (
    <View style={styles.screen}>
      <ScrollView key={currentStep} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <View style={styles.pageHeader}>
          <View style={styles.headerTopRow}>
            <Pressable onPress={() => router.replace("/restaurant-profile")}>
              <Text style={styles.backText}>‹  Applications</Text>
            </Pressable>
            {(application?.status === "Draft" || application?.status === "DocumentsRequired") ? (
              <Pressable onPress={() => void handleCancel()} accessibilityRole="button">
                <Text style={styles.cancelText}>Cancel</Text>
              </Pressable>
            ) : (
              <Pressable
                style={styles.headerLoginButton}
                onPress={() => void handleCancel()}
                accessibilityRole="button"
                accessibilityLabel="Log out and return to login"
              >
                <Text style={styles.headerLoginButtonText}>Back to login</Text>
              </Pressable>
            )}
          </View>
          <Text style={styles.title}>Restaurant application</Text>
          <Text style={styles.status}>Status: {application?.status ?? "Unknown"}</Text>
          <Text style={styles.stepProgress}>Step {currentStep + 1} of 9 · {applicationStepTitles[currentStep]}</Text>
          <View style={styles.progressTrack}><View style={[styles.progressFill, { width: `${((currentStep + 1) / 9) * 100}%` }]} /></View>
          <Text style={styles.helper}>
            Complete what you can. All fields and documents are optional.
          </Text>
        </View>
        {error ? <Text style={styles.error}>{error}</Text> : null}
        {application?.documentsRequestedMessage ? (
          <Text style={styles.notice}>Administrator request: {application.documentsRequestedMessage}</Text>
        ) : null}
        {application?.adminComments ? (
          <Text style={styles.notice}>Review feedback: {application.adminComments}</Text>
        ) : null}

                        {currentStep === 0 && (
          <View>
            <Text style={styles.sectionTitle}>Restaurant information</Text>
                    <Field label="Trading name" value={form.tradingName} onChangeText={(value) => update("tradingName", value)} />
                    <Field label="Registered business name" value={form.registeredBusinessName} onChangeText={(value) => update("registeredBusinessName", value)} />
                    <Field label="CIPC registration number" value={form.cipcRegistrationNumber} onChangeText={(value) => update("cipcRegistrationNumber", value)} />
                    <Field label="Restaurant category" value={form.restaurantCategory} onChangeText={(value) => update("restaurantCategory", value)} placeholder="e.g. Fast food, Café, Bakery" />
                    <Field label="Website or social media URL" value={form.websiteOrSocialMediaUrl} onChangeText={(value) => update("websiteOrSocialMediaUrl", value)} autoCapitalize="none" />
                    
                    
          </View>
        )}

        {currentStep === 1 && (
          <View>
            <Text style={styles.sectionTitle}>Business contact</Text>
            <Text style={styles.helper}>
              These are the main contact details customers and GrubnBite can use to reach the restaurant.
            </Text>
            <Field label="Business telephone number" value={form.restaurantContactNumber} onChangeText={(value) => update("restaurantContactNumber", value)} keyboardType="phone-pad" />
            <Field label="Business email" value={form.businessEmail} onChangeText={(value) => update("businessEmail", value)} keyboardType="email-address" />
          </View>
        )}

        {currentStep === 2 && (
          <View>
            <Text style={styles.sectionTitle}>Authorised representative</Text>
            <Text style={styles.helper}>
              Your name, mobile number and email are pre-filled from your restaurant account where available. You can edit them here. These are the authorised representative's details, separate from the restaurant's business contact information.
            </Text>
            <Field label="Full name" value={form.representativeFullName} onChangeText={(value) => update("representativeFullName", value)} />
            <Field label="Position in business" value={form.representativePosition} onChangeText={(value) => update("representativePosition", value)} />
            <Field label="Mobile number" value={form.representativeMobileNumber} onChangeText={(value) => update("representativeMobileNumber", value)} keyboardType="phone-pad" />
            <Field label="Email address" value={form.representativeEmail} onChangeText={(value) => update("representativeEmail", value)} keyboardType="email-address" />
            <Choice label="I am authorised to represent this business" value={form.hasAuthorityToRepresent} onChange={(value) => update("hasAuthorityToRepresent", value)} />
          </View>
        )}

        {currentStep === 3 && (
          <View>
            <Text style={styles.sectionTitle}>Restaurant address & location</Text>
            <AddressAutocomplete
              address={form.physicalAddress}
              onAddressChange={(physicalAddress) => {
                const parts = physicalAddress.split(",").map((part) => part.trim()).filter(Boolean);
                const locationParts = parts.slice(1).filter((part) => part.toLowerCase() !== "south africa");
                const city = locationParts.length >= 2
                  ? locationParts[locationParts.length - 1]
                  : locationParts[0] ?? "";
                setForm((current) => ({ ...current, physicalAddress, city, latitude: null, longitude: null }));
              }}
              onSelect={({ address, city, latitude, longitude }) => {
                setForm((current) => ({
                  ...current,
                  physicalAddress: address,
                  city,
                  latitude,
                  longitude,
                }));
                // Reveal the map automatically so the selected location is visible.
                setShowLocationMap(true);
              }}
            />
            <Pressable
              onPress={() => setShowLocationMap((visible) => !visible)}
              accessibilityRole="button"
              style={styles.mapToggle}
            >
              <Text style={styles.mapToggleText}>
                {showLocationMap ? "Hide map" : "Verify location on map (optional)"}
              </Text>
            </Pressable>
            {showLocationMap ? (
              <>
                <Text style={styles.mapHelper}>
                  Your selected address is shown on the map. You can adjust the pin if needed.
                </Text>
                <LocationPicker
                  latitude={form.latitude}
                  longitude={form.longitude}
                  onLocationChange={(latitude, longitude) =>
                    setForm((current) => ({ ...current, latitude, longitude }))
                  }
                />
              </>
            ) : null}
            <Text style={styles.coordinateText}>
              {form.latitude !== null && form.longitude !== null
                ? `Selected location: ${form.latitude.toFixed(6)}, ${form.longitude.toFixed(6)}`
                : "No map location selected. You can leave this blank."}
            </Text>
            {form.latitude !== null && form.longitude !== null ? (
              <Pressable
                onPress={() => setForm((current) => ({ ...current, latitude: null, longitude: null }))}
                accessibilityRole="button"
              >
                <Text style={styles.clearLocationText}>Clear selected location</Text>
              </Pressable>
            ) : null}
          </View>
        )}

        {currentStep === 4 && (
          <View>
            <Text style={styles.sectionTitle}>Banking details</Text>
                    <Text style={styles.helper}>
                      Your account number is encrypted by the backend before it is stored. The full number is never returned to the app. If you are updating existing details, enter the account number again.
                    </Text>
                    {application?.bankingDetailsProvided ? (
                      <Text style={styles.notice}>Banking details have been saved. Updating them requires re-entering the account number and will restart verification.</Text>
                    ) : null}
                    <Field
                      label="Account holder name"
                      value={bankingForm.accountHolderName}
                      onChangeText={(value) => setBankingForm((current) => ({ ...current, accountHolderName: value }))}
                    />
                    <Field
                      label="Bank name"
                      value={bankingForm.bankName}
                      onChangeText={(value) => setBankingForm((current) => ({ ...current, bankName: value }))}
                    />
                    <Field
                      label="Account type"
                      value={bankingForm.accountType}
                      onChangeText={(value) => setBankingForm((current) => ({ ...current, accountType: value }))}
                      placeholder="e.g. Cheque, Savings, Transmission"
                    />
                    <Field
                      label="Account number (6–20 digits)"
                      value={bankingForm.accountNumber}
                      onChangeText={(value) => setBankingForm((current) => ({ ...current, accountNumber: value.replace(/[^0-9]/g, "") }))}
                      keyboardType="numeric"
                      autoCapitalize="none"
                    />
                    <Field
                      label="Branch code (6 digits)"
                      value={bankingForm.branchCode}
                      onChangeText={(value) => setBankingForm((current) => ({ ...current, branchCode: value.replace(/[^0-9]/g, "") }))}
                      keyboardType="numeric"
                      autoCapitalize="none"
                    />
                    <Field
                      label="Payout contact email"
                      value={bankingForm.payoutContactEmail}
                      onChangeText={(value) => setBankingForm((current) => ({ ...current, payoutContactEmail: value }))}
                      keyboardType="email-address"
                      autoCapitalize="none"
                    />
                    <Pressable
                      style={[styles.uploadButton, savingBanking && styles.disabled]}
                      disabled={savingBanking || !application || (application.status !== "Draft" && application.status !== "DocumentsRequired")}
                      onPress={async () => {
                        if (!token || !application) return;
                        if (
                          !bankingForm.accountHolderName.trim() ||
                          !bankingForm.bankName.trim() ||
                          !bankingForm.accountType.trim() ||
                          !/^[0-9]{6,20}$/.test(bankingForm.accountNumber) ||
                          !/^[0-9]{6}$/.test(bankingForm.branchCode) ||
                          !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(bankingForm.payoutContactEmail)
                        ) {
                          setError("Complete all banking fields. Account number must be 6–20 digits and branch code must be 6 digits.");
                          return;
                        }
                        try {
                          setSavingBanking(true);
                          setError("");
                          await saveRestaurantBankingDetails(
                            application.restaurantApplicationId,
                            bankingForm,
                            token,
                          );
                          const refreshed = await getRestaurantApplication(application.restaurantApplicationId, token);
                          setApplication(refreshed);
                          setBankingForm((current) => ({ ...current, accountNumber: "" }));
                          Alert.alert("Banking details saved", "Your banking details were encrypted and saved. They will require verification.");
                        } catch (bankingError: any) {
                          logAppError("Saving restaurant banking details", bankingError);
                          showError(getUserFacingError(bankingError, {
                            title: "We couldn't save your banking details",
                            message: "Your banking details have not been updated. Please check the information and try again.",
                          }));
                        } finally {
                          setSavingBanking(false);
                        }
                      }}
                    >
                      {savingBanking ? <ActivityIndicator color="#FFFFFF" /> : <Text style={styles.saveText}>Save banking details</Text>}
                    </Pressable>
                    
                    
          </View>
        )}

        {currentStep === 5 && (
          <View>
            <Text style={styles.sectionTitle}>Business documents</Text>
                    <Text style={styles.helper}>
                      Supporting documents are optional at submission. You can upload any documents you already have; our team may request specific documents during review.
                    </Text>
                    <Text style={styles.helper}>
                      Upload clear PDF or image copies. Files are stored privately and can only be accessed through an authenticated, short-lived download link.
                    </Text>
                    <View style={styles.documentTypes}>
                      {([
                        ["CipcCertificate", "CIPC certificate"],
                        ["FoodPremisesCertificate", "Food premises certificate"],
                        ["IdentityOrAuthority", "Identity / authority"],
                        ["BankConfirmation", "Bank confirmation"],
                        ["Other", "Other"],
                      ] as [RestaurantDocumentType, string][]).map(([value, label]) => (
                        <Pressable
                          key={value}
                          style={[styles.documentTypeButton, selectedDocumentType === value && styles.documentTypeSelected]}
                          onPress={() => setSelectedDocumentType(value)}
                        >
                          <Text style={[styles.documentTypeText, selectedDocumentType === value && styles.documentTypeTextSelected]}>
                            {label}
                          </Text>
                        </Pressable>
                      ))}
                    </View>
                    <Pressable
                      style={[styles.uploadButton, uploading && styles.disabled]}
                      disabled={uploading || !application || (application.status !== "Draft" && application.status !== "DocumentsRequired")}
                      onPress={async () => {
                        if (!token || !application) return;
                        try {
                          const result = await DocumentPicker.getDocumentAsync({
                            type: ["application/pdf", "image/jpeg", "image/png", "image/webp"],
                            copyToCacheDirectory: true,
                            multiple: false,
                          });
                          if (result.canceled || !result.assets?.[0]) return;
                          const asset = result.assets[0];
                          const mimeType = asset.mimeType || "application/octet-stream";
                          if (!["application/pdf", "image/jpeg", "image/png", "image/webp"].includes(mimeType)) {
                            setError("Choose a PDF, JPEG, PNG or WebP file.");
                            return;
                          }
                          setUploading(true);
                          setError("");
                          await uploadRestaurantApplicationDocument(
                            application.restaurantApplicationId,
                            selectedDocumentType,
                            { uri: asset.uri, name: asset.name, mimeType },
                            token,
                          );
                          const refreshed = await getRestaurantApplication(application.restaurantApplicationId, token);
                          setApplication(refreshed);
                          Alert.alert("Document uploaded", "Your supporting document has been uploaded.");
                        } catch (uploadError: any) {
                          logAppError("Uploading restaurant application document", uploadError);
                          showError(getUserFacingError(uploadError, {
                            title: "We couldn't upload this document",
                            message: "The document has not been uploaded. Please check the file and try again.",
                          }));
                        } finally {
                          setUploading(false);
                        }
                      }}
                    >
                      {uploading ? <ActivityIndicator color="#FFFFFF" /> : <Text style={styles.saveText}>Choose and upload document</Text>}
                    </Pressable>
                    {application?.documents.length ? (
                      application.documents.map((document) => (
                        <View key={document.restaurantDocumentId} style={styles.documentCard}>
                          <Text style={styles.documentName}>{document.originalFileName}</Text>
                          <Text style={styles.documentMeta}>
                            {document.documentType.replace(/([a-z])([A-Z])/g, "$1 $2")} · {document.verificationStatus}
                          </Text>
                          {document.adminComment ? <Text style={styles.notice}>{document.adminComment}</Text> : null}
                          <View style={styles.documentActions}>
                            <Pressable
                              onPress={async () => {
                                try {
                                  const result = await getRestaurantApplicationDocumentDownloadUrl(
                                    application.restaurantApplicationId,
                                    document.restaurantDocumentId,
                                    token!,
                                  );
                                  await Linking.openURL(result.signedUrl);
                                } catch (downloadError: any) {
                                  logAppError("Opening restaurant application document", downloadError);
                                  showError(getUserFacingError(downloadError, {
                                    title: "We couldn't open this document",
                                    message: "The document could not be opened. Please try again.",
                                  }));
                                }
                              }}
                            >
                              <Text style={styles.documentActionText}>View</Text>
                            </Pressable>
                            {(application.status === "Draft" || application.status === "DocumentsRequired") &&
                              document.verificationStatus === "Pending" ? (
                                <Pressable
                                  onPress={() => Alert.alert(
                                    "Remove document?",
                                    "This will permanently remove the uploaded file.",
                                    [
                                      { text: "Cancel", style: "cancel" },
                                      {
                                        text: "Remove",
                                        style: "destructive",
                                        onPress: async () => {
                                          try {
                                            await deleteRestaurantApplicationDocument(
                                              application.restaurantApplicationId,
                                              document.restaurantDocumentId,
                                              token!,
                                            );
                                            const refreshed = await getRestaurantApplication(application.restaurantApplicationId, token!);
                                            setApplication(refreshed);
                                          } catch (deleteError: any) {
                                            logAppError("Removing restaurant application document", deleteError);
                                            showError(getUserFacingError(deleteError, {
                                              title: "We couldn't remove this document",
                                              message: "The document has not been removed. Please try again.",
                                            }));
                                          }
                                        },
                                      },
                                    ],
                                  )}
                                >
                                  <Text style={styles.documentDeleteText}>Remove</Text>
                                </Pressable>
                              ) : null}
                          </View>
                        </View>
                      ))
                    ) : (
                      <Text style={styles.emptyDocuments}>No supporting documents uploaded yet.</Text>
                    )}
                    
                    
          </View>
        )}

        {currentStep === 6 && (
          <View>
            <Text style={styles.sectionTitle}>Operating hours</Text>
                    <Text style={styles.helper}>
                      Set the days and times when customers can order from your restaurant.
                    </Text>
                    {form.operatingHours.map((hour, index) => (
                      <View key={hour.dayOfWeek} style={styles.hoursRow}>
                        <Toggle
                          label={hour.dayOfWeek}
                          value={hour.isOpen}
                          onChange={(value) =>
                            setForm((current) => ({
                              ...current,
                              operatingHours: current.operatingHours.map((item, itemIndex) =>
                                itemIndex === index ? { ...item, isOpen: value } : item,
                              ),
                            }))
                          }
                        />
                        {hour.isOpen ? (
                          <View style={styles.timeFields}>
                            <TextInput
                              value={hour.openingTime ?? ""}
                              onChangeText={(value) =>
                                setForm((current) => ({
                                  ...current,
                                  operatingHours: current.operatingHours.map((item, itemIndex) =>
                                    itemIndex === index ? { ...item, openingTime: value } : item,
                                  ),
                                }))
                              }
                              placeholder="09:00"
                              keyboardType="numbers-and-punctuation"
                              style={styles.timeInput}
                              maxLength={5}
                            />
                            <Text style={styles.timeSeparator}>to</Text>
                            <TextInput
                              value={hour.closingTime ?? ""}
                              onChangeText={(value) =>
                                setForm((current) => ({
                                  ...current,
                                  operatingHours: current.operatingHours.map((item, itemIndex) =>
                                    itemIndex === index ? { ...item, closingTime: value } : item,
                                  ),
                                }))
                              }
                              placeholder="17:00"
                              keyboardType="numbers-and-punctuation"
                              style={styles.timeInput}
                              maxLength={5}
                            />
                          </View>
                        ) : null}
                      </View>
                    ))}
                    
                    
          </View>
        )}

        {currentStep === 7 && (
          <View>
            <Text style={styles.sectionTitle}>Delivery & preparation</Text>
                    <Toggle label="Customer collection" value={form.offersCustomerCollection} onChange={(value) => update("offersCustomerCollection", value)} />
                    <Toggle label="Restaurant-managed delivery" value={form.offersRestaurantDelivery} onChange={(value) => update("offersRestaurantDelivery", value)} />
                    <Toggle label="GrubnBite-arranged delivery" value={form.offersGrubnBiteDelivery} onChange={(value) => update("offersGrubnBiteDelivery", value)} />
                    <Field label="Average preparation time (minutes)" value={form.averagePreparationTimeMinutes} onChangeText={(value) => update("averagePreparationTimeMinutes", value)} keyboardType="numeric" />
                    <Field label="Maximum delivery distance (km)" value={form.maximumDeliveryDistanceKm} onChangeText={(value) => update("maximumDeliveryDistanceKm", value)} keyboardType="decimal-pad" />
                    <Field label="Delivery instructions" value={form.deliveryInstructions} onChangeText={(value) => update("deliveryInstructions", value)} multiline />
                    
                    
          </View>
        )}

        {currentStep === 8 && (
          <View>
            <Text style={styles.sectionTitle}>Declaration & agreement</Text>
                    <View style={styles.commissionCard}>
                      <Text style={styles.commissionIntro}>
                        The promotional period starts on the date your restaurant is officially activated.
                      </Text>
                      <Text style={styles.commissionRate}>0% commission for the first 3 calendar months</Text>
                      <Text style={styles.commissionIntro}>
                        After the promotional period, the following standard restaurant commissions apply:
                      </Text>
                      <View style={styles.commissionRow}>
                        <Text style={styles.commissionLabel}>Customer collection</Text>
                        <Text style={styles.commissionValue}>8%</Text>
                      </View>
                      <View style={styles.commissionRow}>
                        <Text style={styles.commissionLabel}>Restaurant-managed delivery</Text>
                        <Text style={styles.commissionValue}>10%</Text>
                      </View>
                      <View style={styles.commissionRow}>
                        <Text style={styles.commissionLabel}>GrubnBite-arranged delivery</Text>
                        <Text style={styles.commissionValue}>15%</Text>
                      </View>
                      <Text style={styles.commissionFootnote}>
                        These are restaurant commission rates. Any customer-facing delivery service fee is separate and is not included in these percentages.
                      </Text>
                    </View>
                    <Choice
                      label="I acknowledge and accept these restaurant commission terms"
                      value={form.commissionOfferAccepted}
                      onChange={(value) => update("commissionOfferAccepted", value)}
                    />
                    
          </View>
        )}

{(application?.status === "Draft" || application?.status === "DocumentsRequired") ? (
          <>
            <View style={styles.stepNavigation}>
              <Pressable
                style={[styles.secondaryStepButton, currentStep === 0 && styles.disabled]}
                disabled={currentStep === 0 || saving || submitting}
                onPress={() => setCurrentStep((step) => Math.max(0, step - 1))}
              >
                <Text style={styles.secondaryStepText}>Previous</Text>
              </Pressable>
              {currentStep < 8 ? (
                <Pressable
                  style={[styles.nextStepButton, saving && styles.disabled]}
                  disabled={saving || submitting}
                  onPress={() => void handleContinue()}
                >
                  {saving
                    ? <ActivityIndicator color="#FFFFFF" />
                    : <Text style={styles.saveText}>Save & continue</Text>}
                </Pressable>
              ) : (
                <View style={styles.finalStepActions}>
                  <Pressable style={[styles.saveButton, saving && styles.disabled]} onPress={handleSave} disabled={saving || submitting}>
                    {saving ? <ActivityIndicator color="#FFFFFF" /> : <Text style={styles.saveText}>Save draft</Text>}
                  </Pressable>
                  <Pressable
                    style={[styles.submitButton, submitting && styles.disabled]}
                    onPress={handleSubmit}
                    disabled={submitting || saving || uploading || savingBanking}
                  >
                    {submitting
                      ? <ActivityIndicator color="#FFFFFF" />
                      : <Text style={styles.saveText}>Submit for review</Text>}
                  </Pressable>
                </View>
              )}
            </View>
            <Text style={styles.helper}>Your changes are saved automatically when you continue to the next section. You can leave and return to this draft later.</Text>
          </>
        ) : (
          <View style={styles.readOnlyActions}>
            <Text style={styles.helper}>
              Your application has been submitted and is awaiting review. You can leave this page at any time. Your submission will remain saved, and leaving will not cancel your application.
            </Text>
            <Pressable
              style={styles.nextStepButton}
              onPress={() => void handleCancel()}
              accessibilityRole="button"
              accessibilityLabel="Log out and return to login"
            >
              <Text style={styles.saveText}>Back to login</Text>
            </Pressable>
          </View>
        )}
      </ScrollView>
    </View>
  );
}

function Field({
  label,
  value,
  onChangeText,
  keyboardType,
  multiline,
  autoCapitalize,
  placeholder,
}: {
  label: string;
  value: string;
  onChangeText: (value: string) => void;
  keyboardType?: "default" | "email-address" | "phone-pad" | "numeric" | "decimal-pad";
  multiline?: boolean;
  autoCapitalize?: "none" | "sentences" | "words" | "characters";
  placeholder?: string;
}) {
  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      <TextInput
        value={value}
        onChangeText={onChangeText}
        keyboardType={keyboardType ?? "default"}
        multiline={multiline}
        autoCapitalize={autoCapitalize ?? "sentences"}
        placeholder={placeholder ?? label}
        placeholderTextColor="#94A3B8"
        style={[styles.input, multiline && styles.multiline]}
      />
    </View>
  );
}

function Toggle({ label, value, onChange }: { label: string; value: boolean; onChange: (value: boolean) => void }) {
  return (
    <Pressable style={styles.choiceRow} onPress={() => onChange(!value)}>
      <View style={[styles.checkbox, value && styles.checkboxSelected]}>
        {value ? <Text style={styles.checkmark}>✓</Text> : null}
      </View>
      <Text style={styles.choiceText}>{label}</Text>
    </Pressable>
  );
}

function Choice({ label, value, onChange }: { label: string; value: boolean | null; onChange: (value: boolean) => void }) {
  return (
    <View style={styles.choiceGroup}>
      <Text style={styles.label}>{label}</Text>
      <View style={styles.choiceButtons}>
        <Pressable style={[styles.choiceButton, value === true && styles.choiceButtonSelected]} onPress={() => onChange(true)}>
          <Text style={[styles.choiceButtonText, value === true && styles.choiceButtonTextSelected]}>Yes</Text>
        </Pressable>
        <Pressable style={[styles.choiceButton, value === false && styles.choiceButtonSelected]} onPress={() => onChange(false)}>
          <Text style={[styles.choiceButtonText, value === false && styles.choiceButtonTextSelected]}>No</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: "#FFFFFF" },
  content: { width: "100%", maxWidth: 760, alignSelf: "center", paddingHorizontal: 20, paddingTop: 24, paddingBottom: 50 },
  pageHeader: { backgroundColor: "#FFFFFF", paddingBottom: 18 },
  headerTopRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 12 },
  headerLoginButton: { minHeight: 42, paddingHorizontal: 16, backgroundColor: "#0F766E", borderRadius: 10, alignItems: "center", justifyContent: "center" },
  headerLoginButtonText: { color: "#FFFFFF", fontSize: 14, fontWeight: "800" },
  backText: { color: "#C2410C", fontSize: 14, fontWeight: "700" },
  cancelText: { color: "#B91C1C", fontSize: 14, fontWeight: "700", paddingVertical: 8, paddingHorizontal: 4 },
  title: { color: "#071B2C", fontSize: 25, fontWeight: "800" },
  status: { color: "#C2410C", fontSize: 12, fontWeight: "700", marginTop: 6 },
  stepProgress: { color: "#334155", fontSize: 13, fontWeight: "800", marginTop: 14 },
  progressTrack: { height: 5, backgroundColor: "#E2E8F0", borderRadius: 5, overflow: "hidden", marginTop: 8 },
  progressFill: { height: 5, backgroundColor: "#F97316", borderRadius: 5 },
  stepNavigation: { marginTop: 20, gap: 10 },
  readOnlyActions: { marginTop: 16, gap: 10 },
  secondaryStepButton: { minHeight: 48, borderWidth: 1, borderColor: "#CBD5E1", backgroundColor: "#FFFFFF", borderRadius: 10, alignItems: "center", justifyContent: "center" },
  secondaryStepText: { color: "#334155", fontSize: 15, fontWeight: "800" },
  nextStepButton: { minHeight: 50, backgroundColor: "#0F766E", borderRadius: 10, alignItems: "center", justifyContent: "center" },
  finalStepActions: { gap: 10 },
  sectionTitle: { color: "#071B2C", fontSize: 19, fontWeight: "800", marginTop: 22, marginBottom: 12 },
  field: { marginBottom: 13 },
  label: { color: "#334155", fontSize: 13, fontWeight: "700", marginBottom: 6 },
  input: { minHeight: 46, borderWidth: 1, borderColor: "#CBD5E1", borderRadius: 9, backgroundColor: "#FFFFFF", paddingHorizontal: 12, paddingVertical: 10, color: "#0F172A", fontSize: 14 },
  multiline: { minHeight: 88, textAlignVertical: "top" },
  choiceGroup: { marginBottom: 14 },
  commissionCard: { backgroundColor: "#FFFFFF", borderWidth: 1, borderColor: "#E2E8F0", borderRadius: 12, padding: 14, marginBottom: 14 },
  commissionIntro: { color: "#475569", fontSize: 13, lineHeight: 19 },
  commissionRate: { color: "#C2410C", fontSize: 17, fontWeight: "900", marginVertical: 12 },
  commissionRow: { flexDirection: "row", justifyContent: "space-between", borderTopWidth: 1, borderTopColor: "#E2E8F0", paddingVertical: 10 },
  commissionLabel: { color: "#334155", fontSize: 13 },
  commissionValue: { color: "#071B2C", fontSize: 14, fontWeight: "900" },
  commissionFootnote: { color: "#64748B", fontSize: 11, lineHeight: 17, marginTop: 8 },
  documentTypes: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 10 },
  documentTypeButton: { borderWidth: 1, borderColor: "#CBD5E1", borderRadius: 18, paddingHorizontal: 12, paddingVertical: 8, backgroundColor: "#FFFFFF" },
  documentTypeSelected: { borderColor: "#F97316", backgroundColor: "#FFF7ED" },
  documentTypeText: { color: "#475569", fontSize: 12, fontWeight: "700" },
  documentTypeTextSelected: { color: "#9A3412" },
  uploadButton: { minHeight: 46, borderRadius: 9, backgroundColor: "#F97316", alignItems: "center", justifyContent: "center", marginTop: 14 },
  documentCard: { borderWidth: 1, borderColor: "#E2E8F0", borderRadius: 9, padding: 12, marginTop: 10, backgroundColor: "#FFFFFF" },
  documentName: { color: "#0F172A", fontWeight: "700", fontSize: 13 },
  documentMeta: { color: "#64748B", fontSize: 11, marginTop: 5 },
  documentActions: { flexDirection: "row", gap: 18, marginTop: 12 },
  documentActionText: { color: "#C2410C", fontSize: 13, fontWeight: "800" },
  documentDeleteText: { color: "#B91C1C", fontSize: 13, fontWeight: "800" },
  emptyDocuments: { color: "#64748B", fontSize: 13, marginTop: 12 },
  hoursRow: { borderBottomWidth: 1, borderBottomColor: "#E2E8F0", paddingVertical: 7 },
  timeFields: { flexDirection: "row", alignItems: "center", gap: 8, marginLeft: 32, marginBottom: 8 },
  timeInput: { width: 86, minHeight: 38, borderWidth: 1, borderColor: "#CBD5E1", borderRadius: 8, backgroundColor: "#FFFFFF", paddingHorizontal: 8, color: "#0F172A", textAlign: "center" },
  timeSeparator: { color: "#64748B", fontSize: 12 },
  choiceButtons: { flexDirection: "row", gap: 10 },
  choiceButton: { minWidth: 86, borderWidth: 1, borderColor: "#CBD5E1", borderRadius: 9, paddingVertical: 10, alignItems: "center", backgroundColor: "#FFFFFF" },
  choiceButtonSelected: { backgroundColor: "#FFF7ED", borderColor: "#F97316" },
  choiceButtonText: { color: "#475569", fontWeight: "700" },
  choiceButtonTextSelected: { color: "#9A3412" },
  choiceRow: { flexDirection: "row", alignItems: "center", paddingVertical: 9, gap: 10 },
  checkbox: { width: 22, height: 22, borderWidth: 1, borderColor: "#94A3B8", borderRadius: 5, alignItems: "center", justifyContent: "center", backgroundColor: "#FFFFFF" },
  checkboxSelected: { backgroundColor: "#F97316", borderColor: "#F97316" },
  checkmark: { color: "#FFFFFF", fontWeight: "900" },
  choiceText: { color: "#334155", fontSize: 14, flex: 1 },
  notice: { color: "#9A3412", backgroundColor: "#FFF7ED", borderRadius: 9, padding: 12, marginBottom: 12, lineHeight: 19 },
  error: { color: "#B91C1C", backgroundColor: "#FEE2E2", borderRadius: 9, padding: 12, marginBottom: 14 },
  helper: { color: "#64748B", fontSize: 12, lineHeight: 18, marginTop: 18 },
  mapHelper: { color: "#64748B", fontSize: 12, lineHeight: 18, marginBottom: 10 },
  mapToggle: { minHeight: 44, borderWidth: 1, borderColor: "#CBD5E1", borderRadius: 9, alignItems: "center", justifyContent: "center", marginTop: 4, marginBottom: 10, paddingHorizontal: 12 },
  mapToggleText: { color: "#C2410C", fontSize: 13, fontWeight: "700" },
  coordinateText: { color: "#64748B", fontSize: 11, marginTop: 8 },
  clearLocationText: { color: "#C2410C", fontSize: 12, fontWeight: "700", marginTop: 8, marginBottom: 6 },
  saveButton: { minHeight: 50, backgroundColor: "#F97316", borderRadius: 10, alignItems: "center", justifyContent: "center", marginTop: 18 },
  submitButton: { minHeight: 50, backgroundColor: "#0F766E", borderRadius: 10, alignItems: "center", justifyContent: "center", marginTop: 12 },
  saveText: { color: "#FFFFFF", fontSize: 15, fontWeight: "800" },
  disabled: { opacity: 0.6 },
  center: { flex: 1, backgroundColor: "#F8FAFC", justifyContent: "center", alignItems: "center", padding: 24 },
  muted: { color: "#64748B", marginTop: 12 },
});
