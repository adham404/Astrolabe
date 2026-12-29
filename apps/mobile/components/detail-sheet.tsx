import Ionicons from "@expo/vector-icons/Ionicons";
import {
  createSatrec,
  describeKind,
  describeObject,
  formatLatitude,
  formatLongitude,
  formatNumber,
  SOURCE_NOTES,
  telemetryAt
} from "@repo/orbit";
import type { DebrisObject } from "@repo/orbit";
import { useViewer } from "@repo/store";
import { useEffect, useMemo, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from "react-native";

import { authEnabled } from "@/lib/config";
import { simNow } from "@/lib/sim-time";
import { colors } from "@/lib/theme";

import { Panel } from "./panel";
import { TrackButton } from "./track-button";

export function DetailSheet({ object }: Readonly<{ object: DebrisObject }>) {
  const { height } = useWindowDimensions();
  const select = useViewer((s) => s.select);
  const satrec = useMemo(() => createSatrec(object), [object]);
  const [, tick] = useState(0);
  useEffect(() => {
    const timer = setInterval(() => tick((n) => n + 1), 500);
    return () => clearInterval(timer);
  }, []);
  const now = telemetryAt(satrec, object.epochMs, simNow());
  const note = SOURCE_NOTES[object.source];

  return (
    <Panel style={{ maxHeight: height * 0.42 }}>
      <View style={styles.header}>
        <View style={styles.grow}>
          <Text style={styles.title}>{object.name}</Text>
          <Text style={styles.muted}>{describeKind(object)}</Text>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Close details"
          hitSlop={12}
          onPress={() => select(-1)}
        >
          <Ionicons name="close" size={24} color={colors.muted} />
        </Pressable>
      </View>
      <ScrollView>
        {now ? (
          <>
            <View style={styles.readings}>
              <Reading value={formatNumber(now.altitude, 1)} unit="km" label="Altitude" />
              <Reading value={now.speed.toFixed(3)} unit="km/s" label="Speed" />
            </View>
            <Text style={styles.text}>
              Over {formatLatitude(now.latitude)}, {formatLongitude(now.longitude)}
            </Text>
          </>
        ) : (
          <Text style={styles.text}>These elements predict re-entry before this time.</Text>
        )}
        <View style={styles.rows}>
          {describeObject(object, Date.now()).map(({ label, value }) => (
            <View key={label} style={styles.row}>
              <Text style={styles.muted}>{label}</Text>
              <Text style={[styles.text, styles.value]}>{value}</Text>
            </View>
          ))}
        </View>
        {note && <Text style={[styles.muted, styles.note]}>{note}</Text>}
        {authEnabled && <TrackButton id={object.id} />}
      </ScrollView>
    </Panel>
  );
}

const Reading = ({ value, unit, label }: { value: string; unit: string; label: string }) => (
  <View style={styles.grow}>
    <Text style={styles.big}>
      {value} <Text style={styles.muted}>{unit}</Text>
    </Text>
    <Text style={styles.muted}>{label}</Text>
  </View>
);

const styles = StyleSheet.create({
  grow: { flex: 1 },
  header: { flexDirection: "row", gap: 12, marginBottom: 12 },
  title: { color: colors.text, fontSize: 20, fontWeight: "700" },
  text: { color: colors.text, fontSize: 15, fontVariant: ["tabular-nums"] },
  muted: { color: colors.muted, fontSize: 15, fontWeight: "400" },
  big: { color: colors.text, fontSize: 28, fontWeight: "600", fontVariant: ["tabular-nums"] },
  readings: { flexDirection: "row", marginBottom: 8 },
  rows: { marginTop: 12, borderTopWidth: 1, borderColor: colors.border },
  row: {
    flexDirection: "row",
    justifyContent: "space-between",
    gap: 16,
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderColor: colors.border
  },
  value: { flexShrink: 1, textAlign: "right" },
  note: { marginTop: 12, lineHeight: 22 }
});
