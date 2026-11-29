import { StyleSheet, Text, TextInput, View } from "react-native";
import { AppThemeColors, useThemePreference } from "../../context/ThemeContext";

interface SearchBarProps {
  value: string;
  onChangeText: (text: string) => void;
}

export default function SearchBar({ value, onChangeText }: SearchBarProps) {
  const { theme } = useThemePreference();
  const colors = AppThemeColors[theme];

  return (
    <View
      style={[
        styles.container,
        { backgroundColor: colors.surfaceElevated, borderColor: colors.border },
      ]}
    >
      <Text style={[styles.icon, { color: colors.accent }]}>⌕</Text>
      <TextInput
        style={[styles.input, { color: colors.text }]}
        placeholder="Search restaurants, cuisine or location..."
        placeholderTextColor={colors.textSecondary}
        value={value}
        onChangeText={onChangeText}
        returnKeyType="search"
        accessibilityLabel="Search restaurants by name, cuisine or location"
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    height: 54,
    width: "100%",
    maxWidth: 700,
    borderRadius: 14,
    borderWidth: 1,
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
  },

  icon: {
    fontSize: 26,
    marginRight: 10,
  },

  input: {
    flex: 1,
    fontSize: 15,
  },
});
