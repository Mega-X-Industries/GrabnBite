import { router } from "expo-router";
import { Image, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";

import CustomerBottomNav from "../components/CustomerBottomNav";
import { useAuth } from "../context/authContext";
import { AppThemeColors, useThemePreference } from "../context/ThemeContext";

export default function AccountScreen() {
  const { user, logout } = useAuth();
  const { theme, isDark } = useThemePreference();
  const colors = AppThemeColors[theme];

  async function handleLogout() {
    await logout();
    router.replace("/");
  }

  if (!user) {
    return (
      <View style={[styles.container, { backgroundColor: colors.background }]}>
        <View style={styles.loggedOutContainer}>
          <Text style={styles.icon}>👤</Text>

          <Text style={[styles.title, { color: colors.accent }]}>Welcome to GrabnBite</Text>

          <Text style={[styles.subtitle, { color: colors.textSecondary }]}>
            Sign in to manage your account, orders and addresses.
          </Text>

          <View style={styles.accountActions}>
            <Pressable
              style={styles.loginButton}
              onPress={() => router.push("/login")}
            >
              <Text style={styles.loginButtonText}>Log in</Text>
            </Pressable>

            <Pressable
              style={styles.registerButton}
              onPress={() => router.push("/register")}
            >
              <Text style={styles.registerButtonText}>Create an account</Text>
            </Pressable>
          </View>
        </View>

        <CustomerBottomNav />
      </View>
    );
  }

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.content}
      >
        {/* Header */}
        <View style={[styles.header, { backgroundColor: colors.header }]}>
          <Text style={[styles.headerTitle, { color: colors.headerText }]}>My Account</Text>
        </View>

        {/* Profile */}
        <View style={[styles.profileCard, { backgroundColor: colors.surfaceElevated, borderColor: colors.border }]}>
          {user.profileImageUrl ? (
            <Image source={{ uri: user.profileImageUrl }} style={styles.avatarImage} />
          ) : (
            <View style={styles.avatar}>
              <Text style={styles.avatarText}>
                {user.firstName?.charAt(0).toUpperCase() || "U"}
              </Text>
            </View>
          )}

          <View style={styles.profileInfo}>
            <Text style={[styles.name, { color: colors.text }]}>
              {user.firstName} {user.lastName}
            </Text>

            <Text style={[styles.email, { color: colors.textSecondary }]}>{user.email}</Text>

            <Text style={[styles.role, { color: colors.accent }]}>{user.role}</Text>
          </View>
        </View>

        {/* Account options */}
        <View style={styles.section}>

          <Pressable
            style={[styles.option, { backgroundColor: colors.surfaceElevated, borderColor: colors.border }]}
            onPress={() => router.push("/account-settings")}
          >
            <View style={styles.optionIcon}>
              <Text>👤</Text>
            </View>
            <View style={styles.optionContent}>
              <Text style={[styles.optionTitle, { color: colors.text }]}>Personal Account</Text>
              <Text style={[styles.optionSubtitle, { color: colors.textSecondary }]}>Name • Email • Password • Profile Picture</Text>
            </View>
            <Text style={[styles.arrow, { color: colors.accent }]}>›</Text>
          </Pressable>

          <Pressable
            style={[styles.option, { backgroundColor: colors.surfaceElevated, borderColor: colors.border }]}
            onPress={() => router.push("/orders")}
          >
            <View style={styles.optionIcon}>
              <Text>📦</Text>
            </View>

            <View style={styles.optionContent}>
              <Text style={[styles.optionTitle, { color: colors.text }]}>My Orders</Text>
              <Text style={[styles.optionSubtitle, { color: colors.textSecondary }]}>Current Orders • Order History</Text>
            </View>

            <Text style={[styles.arrow, { color: colors.accent }]}>›</Text>
          </Pressable>

          <Pressable
            style={[styles.option, { backgroundColor: colors.surfaceElevated, borderColor: colors.border }]}
            onPress={() => router.push("/addresses")}
          >
            <View style={styles.optionIcon}>
              <Text>📍</Text>
            </View>

            <View style={styles.optionContent}>
              <Text style={[styles.optionTitle, { color: colors.text }]}>My Addresses</Text>
              <Text style={[styles.optionSubtitle, { color: colors.textSecondary }]}>Saved Addresses • Delivery Locations</Text>
            </View>

            <Text style={[styles.arrow, { color: colors.accent }]}>›</Text>
          </Pressable>
        </View>

        <View style={styles.section}>
          <Pressable
            style={[styles.option, { backgroundColor: colors.surfaceElevated, borderColor: colors.border }]}
            onPress={() => router.push("/settings")}
          >
            <View style={styles.optionIcon}><Text>{isDark ? "🌙" : "🎨"}</Text></View>
            <View style={styles.optionContent}>
              <Text style={[styles.optionTitle, { color: colors.text }]}>Settings</Text>
              <Text style={[styles.optionSubtitle, { color: colors.textSecondary }]}>Light Mode • Dark Mode</Text>
            </View>
            <Text style={styles.arrow}>›</Text>
          </Pressable>
        </View>

        {/* Logout */}
        <Pressable style={[styles.logoutButton, { backgroundColor: colors.accent }]} onPress={handleLogout}>
          <Text style={styles.logoutText}>Logout</Text>
        </Pressable>
      </ScrollView>

      <CustomerBottomNav />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#FFFFFF",
  },

  content: {
    paddingBottom: 120,
  },

  header: {
    backgroundColor: "#071B2C",
    paddingHorizontal: 20,
    paddingTop: 28,
    paddingBottom: 30,
  },

  headerTitle: {
    color: "#FFFFFF",
    fontSize: 28,
    fontWeight: "800",
  },

  profileCard: {
    marginHorizontal: 20,
    marginTop: -18,
    backgroundColor: "#FFFFFF",
    borderRadius: 16,
    padding: 18,
    flexDirection: "row",
    alignItems: "center",
    borderWidth: 1,
    borderColor: "#E2E8F0",
  },

  avatar: {
    width: 58,
    height: 58,
    borderRadius: 29,
    backgroundColor: "#F47721",
    alignItems: "center",
    justifyContent: "center",
    marginRight: 14,
  },

  avatarImage: {
    width: 58,
    height: 58,
    borderRadius: 29,
    marginRight: 14,
    backgroundColor: "#F1F5F9",
  },

  avatarText: {
    color: "#FFFFFF",
    fontSize: 24,
    fontWeight: "800",
  },

  profileInfo: {
    flex: 1,
  },

  name: {
    color: "#172033",
    fontSize: 18,
    fontWeight: "800",
  },

  email: {
    color: "#64748B",
    fontSize: 13,
    marginTop: 3,
  },

  role: {
    color: "#F47721",
    fontSize: 12,
    fontWeight: "700",
    marginTop: 5,
  },

  section: {
    marginTop: 28,
    paddingHorizontal: 20,
  },

  option: {
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E2E8F0",
    borderRadius: 14,
    padding: 16,
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 12,
  },

  optionIcon: {
    width: 42,
    height: 42,
    borderRadius: 10,
    backgroundColor: "#FFF1E6",
    alignItems: "center",
    justifyContent: "center",
    marginRight: 12,
  },

  optionContent: {
    flex: 1,
  },

  optionTitle: {
    color: "#172033",
    fontSize: 15,
    fontWeight: "800",
  },

  optionSubtitle: {
    fontSize: 12,
    marginTop: 3,
  },

  arrow: {
    color: "#94A3B8",
    fontSize: 28,
    marginLeft: 8,
  },

  logoutButton: {
    marginHorizontal: 20,
    marginTop: 18,
    backgroundColor: "#071B2C",
    borderRadius: 12,
    paddingVertical: 15,
    alignItems: "center",
  },

  logoutText: {
    color: "#FFFFFF",
    fontSize: 15,
    fontWeight: "800",
  },

  loggedOutContainer: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 30,
    paddingBottom: 90,
  },

  icon: {
    fontSize: 55,
    marginBottom: 18,
  },

  title: {
    color: "#172033",
    fontSize: 24,
    fontWeight: "800",
    textAlign: "center",
  },

  subtitle: {
    color: "#64748B",
    fontSize: 14,
    lineHeight: 21,
    textAlign: "center",
    marginTop: 8,
    marginBottom: 24,
    maxWidth: 400,
  },

  accountActions: {
    width: "100%",
    maxWidth: 340,
    gap: 12,
  },

  loginButton: {
    backgroundColor: "#F97316",
    borderRadius: 11,
    paddingHorizontal: 35,
    paddingVertical: 14,
    alignItems: "center",
  },

  loginButtonText: {
    color: "#FFFFFF",
    fontSize: 15,
    fontWeight: "800",
  },

  registerButton: {
    backgroundColor: "transparent",
    borderColor: "#F97316",
    borderWidth: 1,
    borderRadius: 11,
    paddingHorizontal: 35,
    paddingVertical: 14,
    alignItems: "center",
  },

  registerButtonText: {
    color: "#C2410C",
    fontSize: 15,
    fontWeight: "800",
  },
});
