import type { Geodetic } from "@repo/orbit";
import * as Location from "expo-location";
import { useEffect, useState } from "react";

export interface Observer {
  position: Geodetic | null;
  /** Degrees from true north to magnetic north, east positive. */
  declination: number;
  failed: boolean;
}

const metresToKm = (m: number | null) => (m ?? 0) / 1000;

/** Where the user stands, once location access has been granted. */
export function useObserver(granted: boolean): Observer {
  const [observer, setObserver] = useState<Observer>({
    position: null,
    declination: 0,
    failed: false
  });

  useEffect(() => {
    if (!granted) {
      return;
    }
    let live = true;
    const locate = async () => {
      const place =
        (await Location.getLastKnownPositionAsync()) ??
        (await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Low }));
      const { latitude, longitude, altitude } = place.coords;
      if (live) {
        setObserver((o) => ({
          ...o,
          position: { latitude, longitude, altitude: metresToKm(altitude) }
        }));
      }
      // The gap between true and magnetic heading is the local declination.
      const heading = await Location.getHeadingAsync();
      if (live && heading.trueHeading >= 0) {
        const gap = heading.trueHeading - heading.magHeading;
        setObserver((o) => ({ ...o, declination: ((gap + 540) % 360) - 180 }));
      }
    };
    locate().catch(() => {
      if (live) {
        setObserver((o) => ({ ...o, failed: o.position === null }));
      }
    });
    return () => {
      live = false;
    };
  }, [granted]);
  return observer;
}
