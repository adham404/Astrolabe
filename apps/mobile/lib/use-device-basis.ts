import { deviceBasis } from "@repo/orbit";
import type { DeviceBasis, Vec3 } from "@repo/orbit";
import { Accelerometer, Magnetometer } from "expo-sensors";
import { useEffect, useRef, useState } from "react";
import { Platform } from "react-native";

const INTERVAL_MS = 33;
/** Share of each new reading that is kept; lower is steadier but slower to follow. */
const SMOOTHING = 0.18;
/** At rest iOS reports the pull of gravity (down); Android reports the reaction to it (up). */
const UP_SIGN = Platform.OS === "ios" ? -1 : 1;

const blend = (from: Vec3 | null, to: Vec3): Vec3 =>
  from
    ? {
        x: from.x + (to.x - from.x) * SMOOTHING,
        y: from.y + (to.y - from.y) * SMOOTHING,
        z: from.z + (to.z - from.z) * SMOOTHING
      }
    : to;

/**
 * `read` gives the phone's current orientation, or null before the first readings.
 * `missing` is true on devices without a compass or accelerometer.
 */
export function useDeviceBasis(declination: number): {
  read: () => DeviceBasis | null;
  missing: boolean;
} {
  const up = useRef<Vec3 | null>(null);
  const field = useRef<Vec3 | null>(null);
  const [missing, setMissing] = useState(false);

  useEffect(() => {
    let live = true;
    const subscriptions: { remove: () => void }[] = [];
    const start = async () => {
      const available = await Promise.all([
        Accelerometer.isAvailableAsync(),
        Magnetometer.isAvailableAsync()
      ]);
      if (!live) {
        return;
      }
      if (available.includes(false)) {
        setMissing(true);
        return;
      }
      Accelerometer.setUpdateInterval(INTERVAL_MS);
      Magnetometer.setUpdateInterval(INTERVAL_MS);
      subscriptions.push(
        Accelerometer.addListener(({ x, y, z }) => {
          up.current = blend(up.current, { x: x * UP_SIGN, y: y * UP_SIGN, z: z * UP_SIGN });
        }),
        Magnetometer.addListener(({ x, y, z }) => {
          field.current = blend(field.current, { x, y, z });
        })
      );
    };
    start().catch(() => {
      if (live) {
        setMissing(true);
      }
    });
    return () => {
      live = false;
      for (const s of subscriptions) {
        s.remove();
      }
    };
  }, []);

  const read = () =>
    up.current && field.current ? deviceBasis(up.current, field.current, declination) : null;
  return { read, missing };
}
