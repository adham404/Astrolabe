import { DEG } from "./constants";
import { createSatrec, lookAngles, propagateAt, siderealTime, temeToEcef } from "./propagate";
import type { Geodetic, SatRec } from "./propagate";
import type { DebrisObject, Vec3 } from "./types";

/**
 * World directions expressed in phone axes (x right, y towards the top edge, z out of the screen).
 * The back camera looks along -z.
 */
export interface DeviceBasis {
  east: Vec3;
  north: Vec3;
  up: Vec3;
}

const cross = (a: Vec3, b: Vec3): Vec3 => ({
  x: a.y * b.z - a.z * b.y,
  y: a.z * b.x - a.x * b.z,
  z: a.x * b.y - a.y * b.x
});

const normalize = (v: Vec3): Vec3 | null => {
  const l = Math.hypot(v.x, v.y, v.z);
  return l > 1e-6 ? { x: v.x / l, y: v.y / l, z: v.z / l } : null;
};

const combine = (a: Vec3, ka: number, b: Vec3, kb: number): Vec3 => ({
  x: a.x * ka + b.x * kb,
  y: a.y * ka + b.y * kb,
  z: a.z * ka + b.z * kb
});

/**
 * Orientation from the up direction and the magnetic field, both in phone axes.
 * Works at any tilt, unlike a compass heading, which is undefined when the phone is upright.
 * `declination` (degrees, east positive) turns magnetic north into true north.
 */
export function deviceBasis(up: Vec3, magnetic: Vec3, declination: number): DeviceBasis | null {
  const u = normalize(up);
  const magneticEast = u && normalize(cross(magnetic, u));
  if (!u || !magneticEast) {
    return null;
  }
  const magneticNorth = cross(u, magneticEast);
  const c = Math.cos(declination * DEG);
  const s = Math.sin(declination * DEG);
  return {
    up: u,
    north: combine(magneticNorth, c, magneticEast, -s),
    east: combine(magneticEast, c, magneticNorth, s)
  };
}

export interface Viewport {
  width: number;
  height: number;
  /** Degrees covered by the height of the view. */
  verticalFov: number;
}

export interface ScreenPosition {
  x: number;
  y: number;
}

/** Where a direction in the sky lands on the camera view, or null when it is out of frame. */
export function projectToView(
  azimuth: number,
  elevation: number,
  basis: DeviceBasis,
  view: Viewport
): ScreenPosition | null {
  const horizontal = Math.cos(elevation * DEG);
  const e = horizontal * Math.sin(azimuth * DEG);
  const n = horizontal * Math.cos(azimuth * DEG);
  const u = Math.sin(elevation * DEG);
  const { east, north, up } = basis;
  const depth = -(e * east.z + n * north.z + u * up.z);
  if (depth <= 0.01) {
    return null;
  }
  const focal = view.height / 2 / Math.tan((view.verticalFov * DEG) / 2);
  const x = view.width / 2 + (focal * (e * east.x + n * north.x + u * up.x)) / depth;
  const y = view.height / 2 - (focal * (e * east.y + n * north.y + u * up.y)) / depth;
  return x >= 0 && x <= view.width && y >= 0 && y <= view.height ? { x, y } : null;
}

/** Direction the back camera points. */
export function cameraDirection({ east, north, up }: DeviceBasis) {
  return {
    azimuth: (Math.atan2(-east.z, -north.z) / DEG + 360) % 360,
    elevation: Math.asin(Math.max(-1, Math.min(1, -up.z))) / DEG
  };
}

export interface SkyPoint extends ScreenPosition {
  index: number;
  /** Km from the observer. */
  range: number;
}

/** Look angles for the whole catalog, refreshed a slice at a time so the interface stays smooth. */
export class SkyTracker {
  private readonly satrecs: SatRec[];
  private readonly azimuth: Float32Array;
  private readonly elevation: Float32Array;
  private readonly range: Float32Array;
  private cursor = 0;

  constructor(readonly objects: readonly DebrisObject[]) {
    this.satrecs = objects.map(createSatrec);
    this.azimuth = new Float32Array(objects.length);
    this.elevation = new Float32Array(objects.length).fill(-90);
    this.range = new Float32Array(objects.length);
  }

  /** Recomputes the next `count` objects. */
  update(observer: Geodetic, timeMs: number, count: number): void {
    const gmst = siderealTime(timeMs);
    const n = this.objects.length;
    for (let k = 0; k < Math.min(count, n); k++) {
      const i = this.cursor;
      this.cursor = (i + 1) % n;
      const state = propagateAt(this.satrecs[i], this.objects[i].epochMs, timeMs);
      if (state) {
        const look = lookAngles(observer, temeToEcef(state.position, gmst));
        this.azimuth[i] = look.azimuth;
        this.elevation[i] = look.elevation;
        this.range[i] = look.range;
      } else {
        this.elevation[i] = -90;
      }
    }
  }

  countAboveHorizon(accept: (o: DebrisObject) => boolean): number {
    let count = 0;
    this.objects.forEach((o, i) => {
      if (this.elevation[i] > 0 && accept(o)) {
        count++;
      }
    });
    return count;
  }

  /** Objects above the horizon and inside the camera view, nearest first. */
  inView(
    basis: DeviceBasis,
    view: Viewport,
    accept: (o: DebrisObject) => boolean,
    limit: number
  ): SkyPoint[] {
    const points: SkyPoint[] = [];
    for (let i = 0; i < this.objects.length; i++) {
      if (this.elevation[i] <= 0 || !accept(this.objects[i])) {
        continue;
      }
      const at = projectToView(this.azimuth[i], this.elevation[i], basis, view);
      if (at) {
        points.push({ ...at, index: i, range: this.range[i] });
      }
    }
    return points.sort((a, b) => a.range - b.range).slice(0, limit);
  }
}
