import { describe, expect, it } from "vitest";

import snapshot from "../data/snapshot.json";
import {
  cameraDirection,
  decodePayload,
  deviceBasis,
  geodeticToEcef,
  lookAngles,
  projectToView,
  propagateAt,
  siderealTime,
  SkyTracker,
  temeToEcef
} from "../src";
import type { CatalogPayload, DeviceBasis } from "../src";

const VIEW = { width: 400, height: 800, verticalFov: 67 };

/** Sensor readings for a phone whose axes point along the given east-north-up directions. */
function hold(right: number[], top: number[], out: number[], dip = 60) {
  const axes = [right, top, out];
  const field = [0, Math.cos((dip * Math.PI) / 180), -Math.sin((dip * Math.PI) / 180)];
  const read = (v: number[]) => {
    const [x, y, z] = axes.map((a) => a[0] * v[0] + a[1] * v[1] + a[2] * v[2]);
    return { x, y, z };
  };
  return { up: read([0, 0, 1]), magnetic: read(field) };
}
const E = [1, 0, 0];
const N = [0, 1, 0];
const U = [0, 0, 1];
const minus = (v: number[]) => v.map((c) => -c);
const basisOf = (s: ReturnType<typeof hold>, declination = 0) =>
  deviceBasis(s.up, s.magnetic, declination) as DeviceBasis;

describe("camera orientation", () => {
  it.each([
    ["upright facing north", hold(E, U, minus(N)), 0, 0],
    ["upright facing east", hold(minus(N), U, minus(E)), 90, 0],
    ["upright facing south", hold(minus(E), U, N), 180, 0],
    ["landscape facing north", hold(U, minus(E), minus(N)), 0, 0]
  ])("%s", (_, sensors, azimuth, elevation) => {
    const direction = cameraDirection(basisOf(sensors));
    expect(Math.cos(((direction.azimuth - azimuth) * Math.PI) / 180)).toBeCloseTo(1, 6);
    expect(direction.elevation).toBeCloseTo(elevation, 5);
  });

  it("points at the zenith when held overhead, screen down", () => {
    expect(cameraDirection(basisOf(hold(E, minus(N), minus(U)))).elevation).toBeCloseTo(90, 3);
  });

  it("applies magnetic declination", () => {
    // Magnetic north lies 10 degrees east of true north, so facing it means azimuth 10.
    expect(cameraDirection(basisOf(hold(E, U, minus(N)), 10)).azimuth).toBeCloseTo(10, 5);
  });

  it("gives up without a usable field", () => {
    expect(deviceBasis({ x: 0, y: 1, z: 0 }, { x: 0, y: 5, z: 0 }, 0)).toBeNull();
  });
});

describe("projection", () => {
  const north = basisOf(hold(E, U, minus(N)));
  it("centres what the camera points at and keeps left, right, up and down straight", () => {
    expect(projectToView(0, 0, north, VIEW)).toMatchObject({ x: 200, y: 400 });
    expect(projectToView(10, 0, north, VIEW)!.x).toBeGreaterThan(200);
    expect(projectToView(350, 0, north, VIEW)!.x).toBeLessThan(200);
    expect(projectToView(0, 10, north, VIEW)!.y).toBeLessThan(400);
  });
  it("reaches the top edge at half the field of view and drops the rest", () => {
    expect(projectToView(0, 33.5, north, VIEW)!.y).toBeCloseTo(0, 3);
    expect(projectToView(0, 40, north, VIEW)).toBeNull();
    expect(projectToView(180, 0, north, VIEW)).toBeNull();
  });
});

describe("SkyTracker", () => {
  it("shows an object dead centre when the camera is aimed at it", () => {
    const objects = decodePayload(snapshot as unknown as CatalogPayload).slice(0, 300);
    const time = Math.max(...objects.map((o) => o.epochMs));
    const observer = { latitude: 30.04, longitude: 31.24, altitude: 0.02 };
    const tracker = new SkyTracker(objects);
    tracker.update(observer, time, objects.length);
    const gmst = siderealTime(time);
    const looks = objects.map((o, i) => {
      const s = propagateAt(new SkyTracker([o])["satrecs"][0], o.epochMs, time);
      return {
        i,
        ...(s
          ? lookAngles(observer, temeToEcef(s.position, gmst))
          : { azimuth: 0, elevation: -90, range: 0 })
      };
    });
    const target = looks.find((l) => l.elevation > 15 && l.elevation < 75)!;
    expect(target).toBeDefined();
    const a = (target.azimuth * Math.PI) / 180;
    const e = (target.elevation * Math.PI) / 180;
    const forward = [Math.cos(e) * Math.sin(a), Math.cos(e) * Math.cos(a), Math.sin(e)];
    const right = [Math.cos(a), -Math.sin(a), 0];
    const top = [-Math.sin(e) * Math.sin(a), -Math.sin(e) * Math.cos(a), Math.cos(e)];
    const basis = basisOf(hold(right, top, minus(forward)));
    const seen = tracker.inView(basis, VIEW, () => true, 500).find((p) => p.index === target.i);
    expect(seen!.x).toBeCloseTo(200, 1);
    expect(seen!.y).toBeCloseTo(400, 1);
    expect(tracker.countAboveHorizon(() => true)).toBe(looks.filter((l) => l.elevation > 0).length);
    expect(geodeticToEcef(observer).z).toBeGreaterThan(0);
  });
});
