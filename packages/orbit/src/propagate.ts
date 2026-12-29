import { gstime, json2satrec, sgp4 } from "satellite.js";
import type { SatRec } from "satellite.js";

import { DEG, EARTH_E2, EARTH_RADIUS_KM, MU_KM3_S2 } from "./constants";
import type { DebrisObject, Vec3 } from "./types";

export type { SatRec };

export interface StateVector {
  /** TEME (inertial) position in km. */
  position: Vec3;
  /** TEME velocity in km/s. */
  velocity: Vec3;
}

export interface Geodetic {
  /** Degrees, positive north. */
  latitude: number;
  /** Degrees in [-180, 180), positive east. */
  longitude: number;
  /** Height above the WGS-84 ellipsoid (km). */
  altitude: number;
}

export function createSatrec(o: DebrisObject): SatRec {
  return json2satrec({
    OBJECT_NAME: o.name,
    OBJECT_ID: o.designator,
    EPOCH: new Date(o.epochMs).toISOString().replace("Z", ""),
    MEAN_MOTION: o.meanMotion,
    ECCENTRICITY: o.eccentricity,
    INCLINATION: o.inclination,
    RA_OF_ASC_NODE: o.raan,
    ARG_OF_PERICENTER: o.argPerigee,
    MEAN_ANOMALY: o.meanAnomaly,
    EPHEMERIS_TYPE: 0,
    CLASSIFICATION_TYPE: "U",
    NORAD_CAT_ID: o.id,
    ELEMENT_SET_NO: 999,
    REV_AT_EPOCH: 0,
    BSTAR: o.bstar,
    MEAN_MOTION_DOT: 0,
    MEAN_MOTION_DDOT: 0
  });
}

/** SGP4 state at `timeMs`, or null when the object has decayed or its elements are invalid. */
export function propagateAt(satrec: SatRec, epochMs: number, timeMs: number): StateVector | null {
  const state = sgp4(satrec, (timeMs - epochMs) / 60_000);
  if (!state || typeof state.position !== "object" || typeof state.velocity !== "object") {
    return null;
  }
  const { position, velocity } = state as StateVector;
  return Number.isFinite(position.x) && Number.isFinite(velocity.x) ? { position, velocity } : null;
}

/** Greenwich mean sidereal time in radians. */
export const siderealTime = (timeMs: number): number => gstime(new Date(timeMs));

export function temeToEcef(p: Vec3, gmst: number): Vec3 {
  const c = Math.cos(gmst);
  const s = Math.sin(gmst);
  return { x: p.x * c + p.y * s, y: -p.x * s + p.y * c, z: p.z };
}

export function geodeticToEcef({ latitude, longitude, altitude }: Geodetic): Vec3 {
  const lat = latitude * DEG;
  const lon = longitude * DEG;
  const n = EARTH_RADIUS_KM / Math.sqrt(1 - EARTH_E2 * Math.sin(lat) ** 2);
  return {
    x: (n + altitude) * Math.cos(lat) * Math.cos(lon),
    y: (n + altitude) * Math.cos(lat) * Math.sin(lon),
    z: (n * (1 - EARTH_E2) + altitude) * Math.sin(lat)
  };
}

export function ecefToGeodetic(p: Vec3): Geodetic {
  const rho = Math.hypot(p.x, p.y);
  let lat = Math.atan2(p.z, rho * (1 - EARTH_E2));
  let n = EARTH_RADIUS_KM;
  for (let i = 0; i < 6; i++) {
    const s = Math.sin(lat);
    n = EARTH_RADIUS_KM / Math.sqrt(1 - EARTH_E2 * s * s);
    lat = Math.atan2(p.z + EARTH_E2 * n * s, rho);
  }
  // rho/cos(lat) is singular at the poles; this form is stable everywhere.
  const s = Math.sin(lat);
  const altitude =
    rho * Math.cos(lat) + p.z * s - EARTH_RADIUS_KM * Math.sqrt(1 - EARTH_E2 * s * s);
  return { latitude: lat / DEG, longitude: Math.atan2(p.y, p.x) / DEG, altitude };
}

export interface Telemetry extends Geodetic {
  /** Inertial speed (km/s). */
  speed: number;
}

export function telemetryAt(satrec: SatRec, epochMs: number, timeMs: number): Telemetry | null {
  const state = propagateAt(satrec, epochMs, timeMs);
  if (!state) {
    return null;
  }
  const { velocity: v, position } = state;
  return {
    ...ecefToGeodetic(temeToEcef(position, siderealTime(timeMs))),
    speed: Math.hypot(v.x, v.y, v.z)
  };
}

export interface OrbitShape {
  /** Minutes. */
  period: number;
  /** Km above the equatorial radius. */
  apogee: number;
  perigee: number;
}

export function orbitShape(o: Pick<DebrisObject, "meanMotion" | "eccentricity">): OrbitShape {
  const n = (o.meanMotion * 2 * Math.PI) / 86_400;
  const a = Math.cbrt(MU_KM3_S2 / (n * n));
  return {
    period: 1440 / o.meanMotion,
    apogee: a * (1 + o.eccentricity) - EARTH_RADIUS_KM,
    perigee: a * (1 - o.eccentricity) - EARTH_RADIUS_KM
  };
}

/** Inertial positions over one revolution starting at `timeMs`. */
export function sampleOrbit(
  o: DebrisObject,
  satrec: SatRec,
  timeMs: number,
  steps: number
): Vec3[] {
  const stepMs = (orbitShape(o).period * 60_000) / steps;
  const points: Vec3[] = [];
  for (let i = 0; i <= steps; i++) {
    const state = propagateAt(satrec, o.epochMs, timeMs + i * stepMs);
    if (state) {
      points.push(state.position);
    }
  }
  return points;
}

/** Unit vector to the Sun in the inertial frame (low-precision almanac, about 0.01 degrees). */
export function sunDirection(timeMs: number): Vec3 {
  const d = timeMs / 86_400_000 + 2440587.5 - 2451545;
  const g = (357.529 + 0.98560028 * d) * DEG;
  const l = (280.459 + 0.98564736 * d + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * DEG;
  const e = (23.439 - 0.00000036 * d) * DEG;
  return { x: Math.cos(l), y: Math.cos(e) * Math.sin(l), z: Math.sin(e) * Math.sin(l) };
}

export interface LookAngles {
  /** Degrees clockwise from true north. */
  azimuth: number;
  /** Degrees above the horizon. */
  elevation: number;
  /** Km from observer to object. */
  range: number;
}

/** Where an object appears in the sky for an observer on the ground. */
export function lookAngles(observer: Geodetic, target: Vec3): LookAngles {
  const o = geodeticToEcef(observer);
  const lat = observer.latitude * DEG;
  const lon = observer.longitude * DEG;
  const dx = target.x - o.x;
  const dy = target.y - o.y;
  const dz = target.z - o.z;
  const east = -Math.sin(lon) * dx + Math.cos(lon) * dy;
  const north =
    -Math.sin(lat) * Math.cos(lon) * dx - Math.sin(lat) * Math.sin(lon) * dy + Math.cos(lat) * dz;
  const up =
    Math.cos(lat) * Math.cos(lon) * dx + Math.cos(lat) * Math.sin(lon) * dy + Math.sin(lat) * dz;
  const range = Math.hypot(dx, dy, dz);
  return {
    azimuth: (Math.atan2(east, north) / DEG + 360) % 360,
    // Rounding can push the ratio just past 1 for an object straight overhead.
    elevation: Math.asin(Math.min(1, Math.max(-1, up / range))) / DEG,
    range
  };
}
