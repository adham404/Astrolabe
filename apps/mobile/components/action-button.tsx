import { Pressable, StyleSheet, Text } from "react-native";

import { colors } from "@/lib/theme";

interface Props {
  label: string;
  onPress: () => void;
  tone?: "primary" | "quiet" | "danger";
  disabled?: boolean;
}

export function ActionButton({ label, onPress, tone = "primary", disabled }: Readonly<Props>) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => [
        styles.button,
        tone === "primary" && styles.primary,
        (pressed || disabled) && styles.dim
      ]}
    >
      <Text
        style={[
          styles.label,
          tone === "primary" && { color: colors.onPrimary },
          tone === "danger" && { color: colors.danger }
        ]}
      >
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    minHeight: 48,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 18
  },
  primary: { backgroundColor: colors.text },
  dim: { opacity: 0.6 },
  label: { color: colors.text, fontSize: 16, fontWeight: "600" }
});
