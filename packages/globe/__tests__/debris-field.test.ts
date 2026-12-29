import {
  decodePayload,
  EARTH_RADIUS_KM,
  geodeticToEcef,
  propagateAt,
  sampleOrbit
} from "@repo/orbit";
import snapshot from "@repo/orbit/snapshot.json";
import { Matrix4, Vector3 } from "three";
import { describe, expect, it } from "vitest";

import { DebrisField, distanceForRadius, OrbitCamera, toScene } from "../src";
import { occluded } from "../src/debris-field";
import { createEarthGeometry } from "../src/frame";

const objects = decodePayload(snapshot).slice(0, 400);
const start = Math.max(...objects.map((o) => o.epochMs));

const errorKm = (field: DebrisField, i: number, timeMs: number) => {
  const state = propagateAt(field.satrecs[i], field.objects[i].epochMs, timeMs);
  if (!state) {
    return 0;
  }
  const expected = [0, 0, 0];
  const actual = [0, 0, 0];
  toScene(state.position, expected);
  field.positionOf(i, actual);
  return Math.hypot(...expected.map((v, a) => v - actual[a])) * EARTH_RADIUS_KM;
};

describe("DebrisField", () => {
  it("stays within 100 m of SGP4 between refreshes", () => {
    const field = new DebrisField(objects, start, 1, true);
    // No CPU budget: only the shader's Taylor step moves the objects.
    field.update(start + 2000, -1);
    const worst = Math.max(...objects.map((_, i) => errorKm(field, i, start + 2000)));
    expect(worst).toBeLessThan(0.1);
  });

  it("recomputes everything after a time jump", () => {
    const field = new DebrisField(objects, start, 1, true);
    const later = start + 5 * 3_600_000;
    field.update(later, 0);
    expect(Math.max(...objects.map((_, i) => errorKm(field, i, later)))).toBeLessThan(0.01);
  });

  it("filters what can be seen and picked", () => {
    const field = new DebrisField(objects, start, 1, true);
    const camera = new OrbitCamera();
    camera.resize(1000, 800);
    camera.update(0);
    const vp = new Matrix4().multiplyMatrices(
      camera.camera.projectionMatrix,
      camera.camera.matrixWorldInverse
    );
    const at = [0, 0, 0];
    const target = objects.findIndex((_, i) => {
      field.positionOf(i, at);
      return !occluded(camera.camera.position, at);
    });
    field.positionOf(target, at);
    const ndc = new Vector3(...at).applyMatrix4(vp);
    const pick = () => field.pick(ndc.x, ndc.y, vp, camera.camera.position, 1000, 800, 6);

    expect(pick()).toBe(target);
    field.setFilter((o) => o.id !== objects[target].id);
    expect(pick()).not.toBe(target);
    expect(field.visibleCount).toBeLessThan(objects.length);
  });
});

describe("scene geometry", () => {
  it("hides objects behind the Earth only", () => {
    const camera = { x: 4, y: 0, z: 0 };
    expect(occluded(camera, [-1.1, 0, 0])).toBe(true);
    expect(occluded(camera, [1.1, 0, 0])).toBe(false);
    expect(occluded(camera, [-1.1, 1.6, 0])).toBe(false);
  });

  it("places geodetic coordinates where equirectangular imagery expects them", () => {
    const geometry = createEarthGeometry(8, 4);
    const position = geometry.getAttribute("position");
    const uv = geometry.getAttribute("uv");
    for (let i = 0; i < position.count; i++) {
      const latitude = (uv.getY(i) - 0.5) * 180;
      if (Math.abs(latitude) > 89) {
        continue; // Longitude is undefined at the poles.
      }
      const expected = [0, 0, 0];
      toScene(
        geodeticToEcef({ latitude, longitude: (uv.getX(i) - 0.5) * 360, altitude: 0 }),
        expected
      );
      expect(position.getX(i)).toBeCloseTo(expected[0], 5);
      expect(position.getY(i)).toBeCloseTo(expected[1], 5);
      expect(position.getZ(i)).toBeCloseTo(expected[2], 5);
    }
  });

  it("frames the globe at the requested size", () => {
    const d = distanceForRadius(0.25, 32);
    const angular = Math.asin(1 / d);
    expect(Math.tan(angular) / (2 * Math.tan((16 * Math.PI) / 180))).toBeCloseTo(0.25, 6);
  });

  it("draws a selected orbit that passes through the object", () => {
    const field = new DebrisField(objects, start, 1, true);
    const [first] = sampleOrbit(objects[0], field.satrecs[0], start, 64);
    const expected = [0, 0, 0];
    const actual = [0, 0, 0];
    toScene(first, expected);
    field.positionOf(0, actual);
    expected.forEach((v, a) => expect(actual[a]).toBeCloseTo(v, 5));
  });
});
