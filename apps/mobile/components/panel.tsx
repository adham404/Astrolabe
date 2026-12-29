import { StyleSheet, View } from "react-native";
import type { ViewProps } from "react-native";

import { colors } from "@/lib/theme";

export const Panel = ({ style, ...props }: ViewProps) => (
  <View style={[styles.panel, style]} {...props} />
);

const styles = StyleSheet.create({
  panel: {
    borderRadius: 18,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.panel,
    padding: 16
  }
});
