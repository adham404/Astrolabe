import Slider from "@react-native-community/slider";
import { formatOffset, MS_PER_HOUR } from "@repo/orbit";
import { useViewer } from "@repo/store";
import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { colors } from "@/lib/theme";

import { Panel } from "./panel";

/** Plus or minus 24 hours, as in the original app. */
const RANGE_HOURS = 24;

export function TimeSlider() {
  const offsetMs = useViewer((s) => s.offsetMs);
  const setOffset = useViewer((s) => s.setOffset);
  // Recomputing every orbit is too slow to do on each drag event, so only the label follows live.
  const [dragging, setDragging] = useState<number | null>(null);
  const toMs = (hours: number) => Math.round(hours * MS_PER_HOUR);
  const shown = dragging ?? offsetMs;

  return (
    <Panel>
      <View style={styles.row}>
        <Text style={styles.text}>{formatOffset(shown)}</Text>
        {offsetMs !== 0 && (
          <Pressable accessibilityRole="button" hitSlop={12} onPress={() => setOffset(0)}>
            <Text style={styles.link}>Back to live</Text>
          </Pressable>
        )}
      </View>
      <Slider
        style={styles.slider}
        minimumValue={-RANGE_HOURS}
        maximumValue={RANGE_HOURS}
        step={0.25}
        value={offsetMs / MS_PER_HOUR}
        onValueChange={(hours) => setDragging(toMs(hours))}
        onSlidingComplete={(hours) => {
          setOffset(toMs(hours));
          setDragging(null);
        }}
        minimumTrackTintColor={colors.border}
        maximumTrackTintColor={colors.border}
        thumbTintColor={colors.debris}
        accessibilityLabel="Time, up to 24 hours before or after now"
      />
    </Panel>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", justifyContent: "space-between" },
  text: { color: colors.text, fontSize: 15, fontVariant: ["tabular-nums"] },
  link: { color: colors.muted, fontSize: 15, textDecorationLine: "underline" },
  slider: { width: "100%", height: 40 }
});
