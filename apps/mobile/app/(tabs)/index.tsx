import { formatNumber } from "@repo/orbit";
import { useViewer } from "@repo/store";
import { useIsFocused } from "expo-router";
import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { DetailSheet } from "@/components/detail-sheet";
import { FilterSheet } from "@/components/filter-sheet";
import { GlobeView } from "@/components/globe-view";
import { SkyGlow } from "@/components/sky-glow";
import { TimeSlider } from "@/components/time-slider";
import { CATALOG_URL } from "@/lib/config";
import { colors, WORDMARK_FONT } from "@/lib/theme";

export default function GlobeScreen() {
  const insets = useSafeAreaInsets();
  const focused = useIsFocused();
  const status = useViewer((s) => s.status);
  const count = useViewer((s) => s.objects.length);
  const selected = useViewer((s) => s.objects[s.selected]);
  const load = useViewer((s) => s.load);
  const [filtering, setFiltering] = useState(false);

  return (
    <View style={styles.screen}>
      <SkyGlow />
      <GlobeView active={focused} />
      <View pointerEvents="box-none" style={[styles.top, { paddingTop: insets.top + 12 }]}>
        <Text style={styles.wordmark} accessibilityRole="header">
          ASTROLABE
        </Text>
        <Text style={styles.status} accessibilityLiveRegion="polite">
          {status === "ready" && `${formatNumber(count)} pieces of tracked debris`}
          {status === "error" && "The debris catalog did not load."}
          {(status === "idle" || status === "loading") && "Loading the debris catalog…"}
        </Text>
        <Pressable
          accessibilityRole="button"
          style={styles.pill}
          onPress={() => (status === "error" ? void load(CATALOG_URL) : setFiltering(true))}
        >
          <Text style={styles.pillText}>
            {status === "error" ? "Try again" : "Search and filter"}
          </Text>
        </Pressable>
      </View>
      <View style={styles.bottom} pointerEvents="box-none">
        {selected ? <DetailSheet object={selected} /> : <TimeSlider />}
      </View>
      <FilterSheet visible={filtering} onClose={() => setFiltering(false)} />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  top: { position: "absolute", top: 0, left: 0, right: 0, alignItems: "center", gap: 6 },
  wordmark: { fontFamily: WORDMARK_FONT, fontSize: 38, color: colors.text },
  status: { color: colors.text, fontSize: 15 },
  pill: {
    marginTop: 8,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.35)",
    backgroundColor: "rgba(255, 255, 255, 0.1)",
    paddingHorizontal: 20,
    paddingVertical: 12
  },
  pillText: { color: colors.text, fontSize: 15 },
  bottom: { position: "absolute", left: 12, right: 12, bottom: 12 }
});
