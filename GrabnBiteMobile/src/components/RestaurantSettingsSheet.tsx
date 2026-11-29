import { router } from "expo-router";
import { Modal, Pressable, ScrollView, StyleSheet, Switch, Text, View } from "react-native";
import { AppThemeColors, useThemePreference } from "../context/ThemeContext";
import { useAuth } from "../context/authContext";

type Props = {
  visible: boolean;
  onClose: () => void;
};

export default function RestaurantSettingsSheet({ visible, onClose }: Props) {
  const { theme, isDark, toggleTheme } = useThemePreference();
  const { user, logout } = useAuth();
  const colors = AppThemeColors[theme];

  const navigate = (path: string) => {
    onClose();
    requestAnimationFrame(() => router.push(path as any));
  };

  const handleLogout = async () => {
    onClose();
    await logout();
    router.replace("/login");
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <Pressable style={styles.backdrop} onPress={onClose} accessibilityRole="button" accessibilityLabel="Close settings">
        <Pressable style={[styles.sheet, { backgroundColor: colors.background }]} onPress={() => {}}>
          <View style={styles.handle} />
          <View style={styles.header}>
            <View style={styles.headerCopy}>
              <Text style={[styles.title, { color: colors.text }]}>Settings</Text>
              <Text style={[styles.subtitle, { color: colors.textSecondary }]}>Choose what you want to manage</Text>
            </View>
            <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel="Close settings" style={[styles.closeButton, { backgroundColor: colors.surface }]}>
              <Text style={[styles.closeText, { color: colors.text }]}>×</Text>
            </Pressable>
          </View>

          <ScrollView style={styles.scroll} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
            {user?.role === "Restaurant" ? (
              <>
                <Text style={[styles.sectionTitle, { color: colors.textSecondary }]}>RESTAURANT</Text>
                <SettingsOption icon="🏠" title="Edit Restaurant Profile" description="Update restaurant details and cover image" onPress={() => navigate("/restaurant-profile-edit")} colors={colors} />
                <SettingsOption icon="📋" title="Partner Applications" description="View application status or start another application" onPress={() => navigate("/restaurant-profile")} colors={colors} />
                <SettingsOption icon="👤" title="My Account" description="Update your account details" onPress={() => navigate("/account-settings")} colors={colors} />
                <SettingsOption icon="🍽️" title="Manage Menu" description="Add, edit or remove menu items and pictures" onPress={() => navigate("/restaurant-menu")} colors={colors} />
                <SettingsOption icon="📂" title="Manage Menu Categories" description="Create, rename or remove menu categories" onPress={() => navigate("/restaurant-categories")} colors={colors} />
              </>
            ) : null}

            <Text style={[styles.sectionTitle, { color: colors.textSecondary }]}>PREFERENCES</Text>
            <View style={[styles.preference, { backgroundColor: colors.surfaceElevated, borderColor: colors.border }]}>
              <Text style={styles.optionIcon}>🌙</Text>
              <View style={styles.optionCopy}>
                <Text style={[styles.optionTitle, { color: colors.text }]}>Dark navy theme</Text>
                <Text style={[styles.optionDescription, { color: colors.textSecondary }]}>{isDark ? "Dark navy backgrounds are enabled" : "White backgrounds are enabled"}</Text>
              </View>
              <Switch accessibilityRole="switch" accessibilityLabel="Toggle dark navy theme" value={isDark} onValueChange={() => void toggleTheme()} trackColor={{ false: "#CBD5E1", true: colors.accent }} thumbColor="#FFFFFF" />
            </View>

            <Text style={[styles.sectionTitle, { color: colors.textSecondary }]}>MORE</Text>
            <SettingsOption icon="📄" title="Legal and Policies" description="Read GrubnBite policy documents" onPress={() => navigate("/policies")} colors={colors} />
            <Pressable accessibilityRole="button" onPress={() => void handleLogout()} style={[styles.logout, { borderColor: "#DC2626", backgroundColor: colors.surfaceElevated }]}>
              <Text style={styles.logoutText}>Log Out</Text>
            </Pressable>
          </ScrollView>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

function SettingsOption({ icon, title, description, onPress, colors }: {
  icon: string;
  title: string;
  description: string;
  onPress: () => void;
  colors: (typeof AppThemeColors)[keyof typeof AppThemeColors];
}) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={[styles.option, { backgroundColor: colors.surfaceElevated, borderColor: colors.border }]}>
      <Text style={styles.optionIcon}>{icon}</Text>
      <View style={styles.optionCopy}>
        <Text style={[styles.optionTitle, { color: colors.text }]}>{title}</Text>
        <Text style={[styles.optionDescription, { color: colors.textSecondary }]}>{description}</Text>
      </View>
      <Text style={[styles.arrow, { color: colors.accent }]}>›</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: "rgba(3, 12, 20, 0.48)", justifyContent: "flex-end" },
  sheet: { height: "66%", minHeight: 390, borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingTop: 10, paddingHorizontal: 18, overflow: "hidden" },
  handle: { alignSelf: "center", width: 42, height: 5, borderRadius: 3, backgroundColor: "#AAB4BE", marginBottom: 14 },
  header: { flexDirection: "row", alignItems: "center", paddingBottom: 14 },
  headerCopy: { flex: 1 },
  title: { fontSize: 22, fontWeight: "900" },
  subtitle: { fontSize: 12, marginTop: 3 },
  closeButton: { width: 34, height: 34, borderRadius: 17, alignItems: "center", justifyContent: "center" },
  closeText: { fontSize: 25, lineHeight: 28, marginTop: -2 },
  scroll: { flex: 1 },
  content: { paddingBottom: 28 },
  sectionTitle: { fontSize: 10, fontWeight: "900", letterSpacing: 1, marginTop: 10, marginBottom: 9 },
  option: { minHeight: 62, borderWidth: 1, borderRadius: 13, paddingHorizontal: 12, paddingVertical: 9, flexDirection: "row", alignItems: "center", marginBottom: 8 },
  optionIcon: { fontSize: 20, width: 34 },
  optionCopy: { flex: 1, marginRight: 8 },
  optionTitle: { fontSize: 13, fontWeight: "800" },
  optionDescription: { fontSize: 11, lineHeight: 15, marginTop: 2 },
  arrow: { fontSize: 23, marginLeft: 4 },
  preference: { minHeight: 62, borderWidth: 1, borderRadius: 13, paddingHorizontal: 12, paddingVertical: 9, flexDirection: "row", alignItems: "center", marginBottom: 8 },
  logout: { minHeight: 46, borderWidth: 1, borderRadius: 12, alignItems: "center", justifyContent: "center", marginTop: 2 },
  logoutText: { color: "#DC2626", fontSize: 14, fontWeight: "800" },
});
