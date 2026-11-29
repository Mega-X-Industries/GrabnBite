import * as ImagePicker from "expo-image-picker";
import { router } from "expo-router";
import { useCallback, useEffect, useState, type ReactNode } from "react";
import {
  ActivityIndicator,
  Image,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";

import { useAuth } from "../context/authContext";
import { AppThemeColors } from "../context/ThemeContext";
import { useErrorFeedback } from "../context/ErrorFeedbackContext";
import { getUserFacingError, logAppError } from "../services/errorHandler";
import {
  changeMyPassword,
  deleteMyProfilePhoto,
  getMyProfile,
  requestEmailChange,
  updateMyProfile,
  uploadMyProfilePhoto,
  verifyEmailChange,
} from "../services/userService";

export default function AccountSettingsScreen() {
  const { user, token, loading: authLoading, updateUser } = useAuth();
  const colors = AppThemeColors.light;
  const { showError: showErrorModal } = useErrorFeedback();

  const [loading, setLoading] = useState(true);
  const [savingProfile, setSavingProfile] = useState(false);
  const [savingEmail, setSavingEmail] = useState(false);
  const [savingPassword, setSavingPassword] = useState(false);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [phoneNumber, setPhoneNumber] = useState("");
  const [email, setEmail] = useState("");
  const [profileImageUrl, setProfileImageUrl] = useState<string | null>(null);
  const [emailPassword, setEmailPassword] = useState("");
  const [newEmail, setNewEmail] = useState("");
  const [verificationCode, setVerificationCode] = useState("");
  const [pendingEmail, setPendingEmail] = useState("");
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [activeSection, setActiveSection] = useState<"photo" | "details" | "email" | "password" | null>(null);

  const loadProfile = useCallback(async () => {
    if (!token) return;
    try {
      const profile = await getMyProfile(token);
      await updateUser(profile);
      setFirstName(profile.firstName ?? "");
      setLastName(profile.lastName ?? "");
      setPhoneNumber(profile.phoneNumber ?? "");
      setEmail(profile.email ?? "");
      setProfileImageUrl(profile.profileImageUrl ?? null);
      setNewEmail(profile.email ?? "");
      setError("");
    } catch (loadError: any) {
      logAppError("Loading personal account details", loadError);
      showErrorModal(getUserFacingError(loadError, {
        title: "We could not load your account",
        message: "Your personal details could not be retrieved. Please try again.",
        actionLabel: "Try again",
      }), () => { void loadProfile(); });
    } finally {
      setLoading(false);
    }
  }, [token, updateUser, showErrorModal]);

  useEffect(() => {
    if (!authLoading && !user?.userId) {
      router.replace("/login");
      return;
    }
    if (!authLoading && token) {
      void loadProfile();
    }
  }, [authLoading, token, user?.userId, loadProfile]);

  function showMessage(value: string) {
    setError("");
    setMessage(value);
  }

  function showError(value: string) {
    setMessage("");
    showErrorModal({ title: "Please check this information", message: value });
  }

  async function saveProfile() {
    if (!token || !user) return;
    if (!firstName.trim() || !lastName.trim() || !phoneNumber.trim()) {
      showError("First name, last name and phone number are required.");
      return;
    }
    try {
      setSavingProfile(true);
      const updated = await updateMyProfile(user.userId, {
        firstName: firstName.trim(),
        lastName: lastName.trim(),
        email,
        phoneNumber: phoneNumber.trim(),
      }, token);
      await updateUser(updated);
      showMessage("Your personal details have been saved.");
    } catch (saveError: any) {
      logAppError("Saving personal account details", saveError);
      showErrorModal(getUserFacingError(saveError, {
        title: "We could not save your details",
        message: "Your personal details have not been updated. Please try again.",
        actionLabel: "Try again",
      }), () => { void saveProfile(); });
    } finally {
      setSavingProfile(false);
    }
  }

  async function chooseProfilePhoto() {
    if (!token) return;
    try {
      const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permission.granted) {
        showError("Allow photo library access to choose a profile picture.");
        return;
      }

      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ["images"],
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.82,
      });
      if (result.canceled || result.assets.length === 0) return;

      const asset = result.assets[0];
      setUploadingPhoto(true);
      const uploaded = await uploadMyProfilePhoto({
        uri: asset.uri,
        name: asset.fileName ?? "grabnbite-profile.jpg",
        type: asset.mimeType ?? "image/jpeg",
      }, token);
      setProfileImageUrl(uploaded.profileImageUrl);
      await updateUser({ ...user!, profileImageUrl: uploaded.profileImageUrl });
      showMessage("Your profile picture has been updated.");
    } catch (photoError: any) {
      logAppError("Selecting or uploading profile photo", photoError);
      showErrorModal(getUserFacingError(photoError, {
        title: "We could not update your photo",
        message: "Your profile picture was not changed. Please check photo access and try again.",
        actionLabel: "Try again",
      }), () => { void chooseProfilePhoto(); });
    } finally {
      setUploadingPhoto(false);
    }
  }

  async function removeProfilePhoto() {
    if (!token || !profileImageUrl) return;
    try {
      setUploadingPhoto(true);
      await deleteMyProfilePhoto(token);
      setProfileImageUrl(null);
      await updateUser({ ...user!, profileImageUrl: null });
      showMessage("Your profile picture has been removed.");
    } catch (removeError: any) {
      logAppError("Removing profile photo", removeError);
      showErrorModal(getUserFacingError(removeError, {
        title: "We could not remove your photo",
        message: "Your current profile picture is still in place. Please try again.",
        actionLabel: "Try again",
      }), () => { void removeProfilePhoto(); });
    } finally {
      setUploadingPhoto(false);
    }
  }

  async function sendEmailVerification() {
    if (!token || !emailPassword.trim() || !newEmail.trim()) {
      showError("Enter your current password and the new email address.");
      return;
    }
    try {
      setSavingEmail(true);
      const result = await requestEmailChange(emailPassword, newEmail.trim(), token);
      setPendingEmail(result.targetEmail);
      setVerificationCode("");
      setEmailPassword("");
      showMessage(result.message);
    } catch (emailError: any) {
      logAppError("Requesting email address change", emailError);
      showErrorModal(getUserFacingError(emailError, {
        title: "We could not send the verification code",
        message: "Your email address has not been changed. Check the new address and your current password, then try again.",
        actionLabel: "Try again",
      }), () => { void sendEmailVerification(); });
    } finally {
      setSavingEmail(false);
    }
  }

  async function confirmEmailChange() {
    if (!token || !verificationCode.trim()) {
      showError("Enter the six-digit verification code.");
      return;
    }
    try {
      setSavingEmail(true);
      const result = await verifyEmailChange(verificationCode.trim(), token);
      await updateUser(result.user);
      setEmail(result.user.email);
      setNewEmail(result.user.email);
      setPendingEmail("");
      setVerificationCode("");
      showMessage(result.message);
    } catch (verifyError: any) {
      logAppError("Verifying new email address", verifyError);
      showErrorModal(getUserFacingError(verifyError, {
        title: "We could not verify your email address",
        message: "Your email address has not been changed. Check the six-digit code and try again.",
        actionLabel: "Try again",
      }), () => { void confirmEmailChange(); });
    } finally {
      setSavingEmail(false);
    }
  }

  async function savePassword() {
    if (!token || !currentPassword || !newPassword || !confirmPassword) {
      showError("Complete all password fields.");
      return;
    }
    if (newPassword !== confirmPassword) {
      showError("The new password and confirmation do not match.");
      return;
    }
    if (newPassword.length < 8) {
      showError("Your new password must contain at least 8 characters.");
      return;
    }
    try {
      setSavingPassword(true);
      const result = await changeMyPassword(currentPassword, newPassword, token);
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      showMessage(result.message);
    } catch (passwordError: any) {
      logAppError("Changing account password", passwordError);
      showErrorModal(getUserFacingError(passwordError, {
        title: "We could not change your password",
        message: "Your password has not been changed. Check your current password and try again.",
        actionLabel: "Try again",
      }), () => { void savePassword(); });
    } finally {
      setSavingPassword(false);
    }
  }

  if (authLoading || loading) {
    return (
      <View style={[styles.center, { backgroundColor: colors.background }]}>
        <ActivityIndicator size="large" color={colors.accent} />
        <Text style={{ color: colors.textSecondary, marginTop: 12 }}>Loading account...</Text>
      </View>
    );
  }
  if (!user || !token) return null;

  return (
    <View style={styles.screen}>
      <View style={[styles.header, { backgroundColor: "#F8FAFC" }]}>
        <Pressable onPress={() => router.back()}>
          <Text style={styles.back}>‹ Back</Text>
        </Pressable>
        <Text style={[styles.heading, { color: "#071B2C" }]}>Personal account</Text>
      </View>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        {(message || error) ? (
          <View style={[styles.feedback, { backgroundColor: error ? "#FEE2E2" : "#DCFCE7" }]}>
            <Text style={{ color: error ? "#991B1B" : "#166534", lineHeight: 20 }}>
              {error || message}
            </Text>
          </View>
        ) : null}

        <View style={styles.optionList}>
          <AccountOption title="Profile picture" description="View or change your profile photo" onPress={() => setActiveSection("photo")} colors={colors} />
          <AccountOption title="Personal details" description="Name • Phone number • Account type" onPress={() => setActiveSection("details")} colors={colors} />
          <AccountOption title="Email address" description="Update and verify your email address" onPress={() => setActiveSection("email")} colors={colors} />
          <AccountOption title="Change password" description="Update your account password" onPress={() => setActiveSection("password")} colors={colors} />
        </View>
      </ScrollView>

      <Modal
        visible={activeSection !== null}
        transparent
        animationType="fade"
        onRequestClose={() => setActiveSection(null)}
      >
        <View style={styles.modalOverlay}>
          <View style={[styles.modalCard, { backgroundColor: colors.surfaceElevated, borderColor: colors.border }]}>
            <View style={styles.modalHeader}>
              <Text style={[styles.modalTitle, { color: colors.text }]}>
                {activeSection === "photo" ? "Profile picture" :
                  activeSection === "details" ? "Personal details" :
                  activeSection === "email" ? "Email address" : "Change password"}
              </Text>
              <Pressable onPress={() => setActiveSection(null)} hitSlop={10}>
                <Text style={[styles.closeButton, { color: colors.textSecondary }]}>✕</Text>
              </Pressable>
            </View>
            <ScrollView
              style={styles.modalScroll}
              contentContainerStyle={styles.modalContent}
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}
            >
              {activeSection === "photo" ? (
                <Section title="Profile picture" colors={colors}>
                  <View style={styles.photoRow}>
                    {profileImageUrl ? (
                      <Image source={{ uri: profileImageUrl }} style={styles.avatar} />
                    ) : (
                      <View style={[styles.avatar, styles.avatarFallback]}>
                        <Text style={styles.avatarInitial}>{firstName.charAt(0).toUpperCase() || "U"}</Text>
                      </View>
                    )}
                    <View style={{ flex: 1 }}>
                      <Pressable style={[styles.smallButton, { backgroundColor: colors.accent }]} onPress={chooseProfilePhoto} disabled={uploadingPhoto}>
                        <Text style={styles.smallButtonText}>{uploadingPhoto ? "Please wait..." : profileImageUrl ? "Change picture" : "Upload picture"}</Text>
                      </Pressable>
                      {profileImageUrl ? (
                        <Pressable onPress={removeProfilePhoto} disabled={uploadingPhoto} style={{ paddingVertical: 9 }}>
                          <Text style={styles.removeText}>Remove picture</Text>
                        </Pressable>
                      ) : null}
                    </View>
                  </View>
                  <Text style={[styles.helper, { color: colors.textSecondary }]}>JPEG, PNG or WebP. Maximum file size: 5 MB.</Text>
                </Section>
              ) : null}

              {activeSection === "details" ? (
                <Section title="Personal details" colors={colors}>
                  <Field label="First name" value={firstName} onChangeText={setFirstName} colors={colors} />
                  <Field label="Last name" value={lastName} onChangeText={setLastName} colors={colors} />
                  <Field label="Phone number" value={phoneNumber} onChangeText={setPhoneNumber} keyboardType="phone-pad" colors={colors} />
                  <Field label="Account type" value={user.role} editable={false} colors={colors} />
                  <ActionButton title="Save personal details" onPress={saveProfile} loading={savingProfile} colors={colors} />
                </Section>
              ) : null}

              {activeSection === "email" ? (
                <Section title="Email address" colors={colors}>
                  <Field label="Current email address" value={email} editable={false} colors={colors} />
                  <Field label="New email address" value={newEmail} onChangeText={setNewEmail} keyboardType="email-address" autoCapitalize="none" colors={colors} />
                  {!pendingEmail ? (
                    <>
                      <Field label="Current password" value={emailPassword} onChangeText={setEmailPassword} secureTextEntry colors={colors} />
                      <Text style={[styles.helper, { color: colors.textSecondary }]}>
                        We will send a six-digit verification code to the new address. Your current email stays active until the new one is verified.
                      </Text>
                      <ActionButton title="Send verification code" onPress={sendEmailVerification} loading={savingEmail} colors={colors} />
                    </>
                  ) : (
                    <>
                      <Text style={[styles.pendingText, { color: colors.textSecondary }]}>
                        Verification code sent to {pendingEmail}
                      </Text>
                      <Field label="Six-digit verification code" value={verificationCode} onChangeText={setVerificationCode} keyboardType="numeric" colors={colors} />
                      <ActionButton title="Verify and update email" onPress={confirmEmailChange} loading={savingEmail} colors={colors} />
                    </>
                  )}
                </Section>
              ) : null}

              {activeSection === "password" ? (
                <Section title="Change password" colors={colors}>
                  <Field label="Current password" value={currentPassword} onChangeText={setCurrentPassword} secureTextEntry colors={colors} />
                  <Field label="New password" value={newPassword} onChangeText={setNewPassword} secureTextEntry colors={colors} />
                  <Field label="Confirm new password" value={confirmPassword} onChangeText={setConfirmPassword} secureTextEntry colors={colors} />
                  <Text style={[styles.helper, { color: colors.textSecondary }]}>Use at least 8 characters. Your current password is required to make this change.</Text>
                  <ActionButton title="Update password" onPress={savePassword} loading={savingPassword} colors={colors} />
                </Section>
              ) : null}

              {(message || error) ? (
                <View style={[styles.feedback, { backgroundColor: error ? "#FEE2E2" : "#DCFCE7" }]}>
                  <Text style={{ color: error ? "#991B1B" : "#166534", lineHeight: 20 }}>{error || message}</Text>
                </View>
              ) : null}
            </ScrollView>
            <Pressable style={[styles.modalDoneButton, { backgroundColor: colors.accent }]} onPress={() => setActiveSection(null)}>
              <Text style={styles.actionButtonText}>Close</Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    </View>
  );
}

type ThemeColors = typeof AppThemeColors[keyof typeof AppThemeColors];

function AccountOption({ title, description, onPress, colors }: {
  title: string; description: string; onPress: () => void; colors: ThemeColors;
}) {
  return (
    <Pressable style={[styles.accountOption, { backgroundColor: colors.surfaceElevated, borderColor: colors.border }]} onPress={onPress}>
      <View style={styles.accountOptionText}>
        <Text style={[styles.accountOptionTitle, { color: colors.text }]}>{title}</Text>
        <Text style={[styles.accountOptionDescription, { color: colors.textSecondary }]}>{description}</Text>
      </View>
      <Text style={{ color: colors.accent, fontSize: 25, fontWeight: "600" }}>›</Text>
    </Pressable>
  );
}

function Section({ title, colors, children }: { title: string; colors: ThemeColors; children: ReactNode }) {
  return (
    <View style={[styles.section, { backgroundColor: colors.surfaceElevated, borderColor: colors.border }]}>
      <Text style={[styles.sectionTitle, { color: colors.text }]}>{title}</Text>
      {children}
    </View>
  );
}

function Field({
  label, value, onChangeText, colors, editable = true, secureTextEntry = false,
  keyboardType = "default", autoCapitalize = "sentences",
}: {
  label: string; value: string; onChangeText?: (value: string) => void;
  colors: ThemeColors; editable?: boolean; secureTextEntry?: boolean;
  keyboardType?: "default" | "email-address" | "phone-pad" | "numeric";
  autoCapitalize?: "none" | "sentences";
}) {
  return (
    <View style={styles.field}>
      <Text style={[styles.label, { color: colors.textSecondary }]}>{label}</Text>
      <TextInput
        style={[styles.input, { color: colors.text, backgroundColor: colors.background, borderColor: colors.border }, !editable && styles.readOnly]}
        value={value}
        onChangeText={onChangeText}
        editable={editable}
        secureTextEntry={secureTextEntry}
        keyboardType={keyboardType}
        autoCapitalize={secureTextEntry ? "none" : autoCapitalize}
        autoCorrect={false}
        placeholder={label}
        placeholderTextColor={colors.textSecondary}
      />
    </View>
  );
}

function ActionButton({ title, onPress, loading, colors }: {
  title: string; onPress: () => void; loading: boolean; colors: ThemeColors;
}) {
  return (
    <Pressable style={[styles.actionButton, { backgroundColor: colors.accent }, loading && styles.disabled]} onPress={onPress} disabled={loading}>
      {loading ? <ActivityIndicator color="#FFFFFF" /> : <Text style={styles.actionButtonText}>{title}</Text>}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: "#F8FAFC" },
  header: { width: "100%", maxWidth: 760, alignSelf: "center", backgroundColor: "#F8FAFC", paddingHorizontal: 20, paddingTop: 18, paddingBottom: 8 },
  back: { color: "#F97316", fontWeight: "700", marginBottom: 6 },
  heading: { fontSize: 22, fontWeight: "800", color: "#071B2C" },
  content: { width: "100%", maxWidth: 760, alignSelf: "center", padding: 20, paddingBottom: 50 },
  feedback: { borderRadius: 10, padding: 13, marginBottom: 14 },
  optionList: { gap: 12 },
  accountOption: { minHeight: 76, borderWidth: 1, borderRadius: 14, paddingHorizontal: 16, paddingVertical: 15, flexDirection: "row", alignItems: "center" },
  accountOptionText: { flex: 1 },
  accountOptionTitle: { fontSize: 15, fontWeight: "800" },
  accountOptionDescription: { fontSize: 12, marginTop: 4 },
  modalOverlay: { flex: 1, backgroundColor: "rgba(15, 23, 42, 0.48)", justifyContent: "center", alignItems: "center", padding: 16 },
  modalCard: { width: "100%", maxWidth: 560, maxHeight: "88%", borderWidth: 1, borderRadius: 18, padding: 18 },
  modalHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 14 },
  modalTitle: { fontSize: 19, fontWeight: "800" },
  closeButton: { fontSize: 20, padding: 4 },
  modalScroll: { flexGrow: 0 },
  modalContent: { paddingBottom: 8 },
  modalDoneButton: { minHeight: 44, borderRadius: 9, alignItems: "center", justifyContent: "center", padding: 10, marginTop: 10 },
  section: { borderWidth: 1, borderRadius: 15, padding: 16, marginBottom: 16 },
  sectionTitle: { fontSize: 17, fontWeight: "800", marginBottom: 14 },
  photoRow: { flexDirection: "row", alignItems: "center", gap: 15 },
  avatar: { width: 88, height: 88, borderRadius: 44, backgroundColor: "#F1F5F9" },
  avatarFallback: { alignItems: "center", justifyContent: "center", backgroundColor: "#F97316" },
  avatarInitial: { color: "#FFFFFF", fontSize: 34, fontWeight: "800" },
  cardDescription: { fontSize: 13, lineHeight: 19, marginBottom: 9 },
  smallButton: { alignSelf: "flex-start", borderRadius: 8, paddingHorizontal: 13, paddingVertical: 9 },
  smallButtonText: { color: "#FFFFFF", fontWeight: "800", fontSize: 12 },
  removeText: { color: "#B91C1C", fontWeight: "700", fontSize: 12 },
  helper: { fontSize: 12, lineHeight: 18, marginTop: 2, marginBottom: 10 },
  field: { marginBottom: 13 },
  label: { fontSize: 12, fontWeight: "700", marginBottom: 6 },
  input: { minHeight: 46, borderWidth: 1, borderRadius: 9, paddingHorizontal: 12, fontSize: 14 },
  readOnly: { opacity: 0.72 },
  actionButton: { minHeight: 46, borderRadius: 9, alignItems: "center", justifyContent: "center", paddingHorizontal: 14, paddingVertical: 11, marginTop: 3 },
  actionButtonText: { color: "#FFFFFF", fontWeight: "800", fontSize: 14 },
  pendingText: { fontSize: 13, marginBottom: 12 },
  disabled: { opacity: 0.65 },
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
});
