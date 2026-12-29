import Ionicons from "@expo/vector-icons/Ionicons";
import { cameraDirection, formatNumber, SkyTracker } from "@repo/orbit";
import type { SkyPoint } from "@repo/orbit";
import { createFilter, useViewer } from "@repo/store";
import { CameraView, useCameraPermissions } from "expo-camera";
import { useForegroundPermissions } from "expo-location";
import { useIsFocused } from "expo-router";
import * as Sharing from "expo-sharing";
import { useEffect, useMemo, useRef, useState } from "react";
import { Alert, Linking, Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { captureRef } from "react-native-view-shot";

import { ActionButton } from "@/components/action-button";
import { DetailSheet } from "@/components/detail-sheet";
import { TimeSlider } from "@/components/time-slider";
import { simNow } from "@/lib/sim-time";
import { colors } from "@/lib/theme";
import { useDeviceBasis } from "@/lib/use-device-basis";
import { useObserver } from "@/lib/use-observer";

/** Typical main phone camera held upright; exact values differ by a few degrees per model. */
const VERTICAL_FOV = 67;
const FRAME_MS = 50;
/** Objects recomputed per frame; the whole catalog comes round about every two seconds. */
const SLICE = 320;
const MAX_POINTS = 90;
const MAX_LABELS = 5;
const COMPASS = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"];

interface Frame {
  points: SkyPoint[];
  above: number;
  azimuth: number;
  elevation: number;
}

export default function SkyScreen() {
  const focused = useIsFocused();
  const [camera, askCamera] = useCameraPermissions();
  const [location, askLocation] = useForegroundPermissions();

  if (!camera || !location) {
    return <View style={styles.screen} />;
  }
  if (!camera.granted || !location.granted) {
    const blocked =
      (!camera.granted && !camera.canAskAgain) || (!location.granted && !location.canAskAgain);
    const ask = async () => {
      if (blocked) {
        await Linking.openSettings();
        return;
      }
      if (!camera.granted) {
        await askCamera();
      }
      if (!location.granted) {
        await askLocation();
      }
    };
    return (
      <View style={[styles.screen, styles.centred]}>
        <Text style={styles.title}>See debris overhead</Text>
        <Text style={styles.body}>
          Point your phone at the sky to find what is passing over you. This needs the camera for
          the view and your location to work out directions. Both stay on your phone.
        </Text>
        <ActionButton label={blocked ? "Open Settings" : "Continue"} onPress={() => void ask()} />
      </View>
    );
  }
  // Unmounting on blur releases the camera and the sensors.
  return focused ? <LiveSky /> : <View style={styles.screen} />;
}

function LiveSky() {
  const insets = useSafeAreaInsets();
  const objects = useViewer((s) => s.objects);
  const selected = useViewer((s) => s.objects[s.selected]);
  const offsetMs = useViewer((s) => s.offsetMs);
  const { position, declination, failed } = useObserver(true);
  const { read: readBasis, missing } = useDeviceBasis(declination);
  const readBasisRef = useRef(readBasis);
  useEffect(() => {
    readBasisRef.current = readBasis;
  });

  const shot = useRef<View>(null);
  const size = useRef({ width: 1, height: 1 });
  const tracker = useMemo(() => new SkyTracker(objects), [objects]);
  const [frame, setFrame] = useState<Frame | null>(null);
  const [showTime, setShowTime] = useState(false);

  useEffect(() => {
    if (!position || objects.length === 0) {
      return;
    }
    // Fill in everything at once at the start and after a time jump, then refresh gradually.
    tracker.update(position, simNow(), objects.length);
    const timer = setInterval(() => {
      tracker.update(position, simNow(), SLICE);
      const basis = readBasisRef.current();
      if (!basis) {
        return;
      }
      const accept = createFilter(useViewer.getState());
      setFrame({
        points: tracker.inView(
          basis,
          { ...size.current, verticalFov: VERTICAL_FOV },
          accept,
          MAX_POINTS
        ),
        above: tracker.countAboveHorizon(accept),
        ...cameraDirection(basis)
      });
    }, FRAME_MS);
    return () => clearInterval(timer);
  }, [tracker, position, objects, offsetMs]);

  const share = async () => {
    try {
      const uri = await captureRef(shot, { format: "jpg", quality: 0.9 });
      if (!(await Sharing.isAvailableAsync())) {
        throw new Error("Sharing is unavailable");
      }
      await Sharing.shareAsync(uri, { mimeType: "image/jpeg" });
    } catch {
      Alert.alert("The picture could not be shared", "Try again in a moment.");
    }
  };

  const status = () => {
    if (missing) {
      return "This device has no compass, so the sky view cannot tell where it points. The globe still works.";
    }
    if (failed) {
      return "Your location is unavailable. Turn on location services and reopen this tab.";
    }
    if (objects.length === 0) {
      return "Loading the debris catalog…";
    }
    if (!position) {
      return "Finding your location…";
    }
    if (!frame) {
      return "Reading the compass…";
    }
    const heading = COMPASS[Math.round(frame.azimuth / 45) % 8];
    return `Facing ${heading}, ${Math.round(frame.elevation)}° up. ${formatNumber(frame.above)} objects above the horizon.`;
  };

  return (
    <View style={styles.screen}>
      <View
        ref={shot}
        collapsable={false}
        style={StyleSheet.absoluteFill}
        onLayout={(e) => {
          size.current = e.nativeEvent.layout;
        }}
      >
        <CameraView style={StyleSheet.absoluteFill} facing="back" />
        {frame?.points.map((p, rank) => {
          const o = objects[p.index];
          if (!o) {
            return null;
          }
          const color = o.kind === "fragment" ? colors.debris : colors.rocket;
          return (
            <Pressable
              key={o.id}
              accessibilityRole="button"
              accessibilityLabel={`${o.name}, ${formatNumber(p.range)} kilometres away`}
              hitSlop={14}
              onPress={() => useViewer.getState().select(p.index)}
              style={[
                styles.point,
                { top: p.y - 8 },
                // Labels on the right half run leftwards so they stay on screen.
                p.x < size.current.width / 2
                  ? { left: p.x - 8 }
                  : { right: size.current.width - p.x - 8, flexDirection: "row-reverse" }
              ]}
            >
              <View
                style={[
                  styles.dot,
                  { backgroundColor: color },
                  o.id === selected?.id && styles.selected
                ]}
              />
              {rank < MAX_LABELS && (
                <Text style={styles.label} numberOfLines={1}>
                  {o.name} {formatNumber(p.range)} km
                </Text>
              )}
            </Pressable>
          );
        })}
      </View>

      <View style={[styles.status, { top: insets.top + 10 }]} pointerEvents="none">
        <Text style={styles.statusText}>{status()}</Text>
      </View>

      <View style={styles.bottom} pointerEvents="box-none">
        <View style={styles.tools}>
          <RoundButton
            icon="time-outline"
            label={showTime ? "Hide time slider" : "Show time slider"}
            onPress={() => setShowTime(!showTime)}
          />
          <RoundButton icon="share-outline" label="Share a picture" onPress={() => void share()} />
        </View>
        {selected ? <DetailSheet object={selected} /> : showTime && <TimeSlider />}
      </View>
    </View>
  );
}

interface RoundButtonProps {
  icon: "time-outline" | "share-outline";
  label: string;
  onPress: () => void;
}

const RoundButton = ({ icon, label, onPress }: RoundButtonProps) => (
  <Pressable
    accessibilityRole="button"
    accessibilityLabel={label}
    onPress={onPress}
    style={styles.round}
  >
    <Ionicons name={icon} size={24} color={colors.text} />
  </Pressable>
);

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  centred: { justifyContent: "center", paddingHorizontal: 28, gap: 18 },
  title: { color: colors.text, fontSize: 28, fontWeight: "700" },
  body: { color: colors.muted, fontSize: 17, lineHeight: 25 },
  point: { position: "absolute", flexDirection: "row", alignItems: "center", height: 16, gap: 6 },
  dot: { width: 8, height: 8, borderRadius: 4, margin: 4 },
  selected: {
    borderWidth: 2,
    borderColor: "#fff",
    width: 14,
    height: 14,
    borderRadius: 7,
    margin: 1
  },
  label: {
    color: colors.text,
    fontSize: 12,
    textShadowColor: "#000",
    textShadowRadius: 5,
    maxWidth: 190
  },
  status: {
    position: "absolute",
    alignSelf: "center",
    marginHorizontal: 16,
    borderRadius: 14,
    backgroundColor: colors.panel,
    paddingHorizontal: 16,
    paddingVertical: 10
  },
  statusText: { color: colors.text, fontSize: 14, textAlign: "center" },
  bottom: { position: "absolute", left: 12, right: 12, bottom: 12, gap: 12 },
  tools: { flexDirection: "row", justifyContent: "center", gap: 16 },
  round: {
    width: 52,
    height: 52,
    borderRadius: 26,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.panel,
    borderWidth: 1,
    borderColor: colors.border
  }
});
