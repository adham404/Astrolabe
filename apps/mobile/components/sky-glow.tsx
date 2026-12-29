import { Platform, StyleSheet, View } from "react-native";

import { colors } from "@/lib/theme";

/** Blue light from above, matching the website's backdrop. */
export function SkyGlow() {
  return <View style={styles.glow} pointerEvents="none" />;
}

const GLOW =
  "radial-gradient(90% 55% at 50% 12%, rgba(28, 88, 214, 0.85), rgba(14, 44, 122, 0.45) 50%, rgba(4, 6, 15, 0) 100%)";

const styles = StyleSheet.create({
  glow: {
    ...StyleSheet.absoluteFill,
    backgroundColor: colors.background,
    ...Platform.select({
      web: { backgroundImage: GLOW },
      default: { experimental_backgroundImage: GLOW }
    })
  }
});
