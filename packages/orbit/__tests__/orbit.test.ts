import { describe, expect, it } from "vitest";

import {
  buildPayload,
  createSatrec,
  decodePayload,
  ecefToGeodetic,
  formatNumber,
  formatOffset,
  geodeticToEcef,
  lookAngles,
  orbitRegime,
  orbitShape,
  parseEpoch,
  propagateAt,
  rankSources,
  searchObjects,
  siderealTime,
  sourceOf,
  sunDirection
} from "../src";
import type { DebrisObject, GpRecord } from "../src";

/** Satellite 00005 from the reference SGP4 test set (Vallado et al., "Revisiting Spacetrack Report #3"). */
const VANGUARD: DebrisObject = {
  id: 5,
  name: "VANGUARD 1",
  designator: "1958-002B",
  kind: "fragment",
  source: "VANGUARD 1",
  // Day 179.78495062 of 2000.
  epochMs: Date.UTC(2000, 0, 1) + 178.78495062 * 86_400_000,
  meanMotion: 10.82419157,
  eccentricity: 0.1859667,
  inclination: 34.2682,
  raan: 348.7242,
  argPerigee: 331.7664,
  meanAnomaly: 19.3264,
  bstar: 0.28098e-4,
  owner: null,
  launchDate: null,
  launchSite: null,
  rcs: null
};

const gp = (over: Partial<GpRecord>): GpRecord => ({
  OBJECT_NAME: "FENGYUN 1C DEB",
  OBJECT_ID: "1999-025A",
  EPOCH: "2026-12-29T01:37:02.605728",
  MEAN_MOTION: 14,
  ECCENTRICITY: 0.001,
  INCLINATION: 98,
  RA_OF_ASC_NODE: 1,
  ARG_OF_PERICENTER: 2,
  MEAN_ANOMALY: 3,
  NORAD_CAT_ID: 1,
  BSTAR: 0,
  ...over
});

describe("propagation", () => {
  it.each([
    [0, [7022.46529266, -1400.08296755, 0.03995155], [1.893841015, 6.405893759, 4.53480725]],
    [
      360,
      [-7154.03120202, -3783.17682504, -3536.19412294],
      [4.741887409, -4.151817765, -2.093935425]
    ]
  ])("matches the published SGP4 vectors at %i minutes", (minutes, position, velocity) => {
    const state = propagateAt(
      createSatrec(VANGUARD),
      VANGUARD.epochMs,
      VANGUARD.epochMs + minutes * 60_000
    );
    expect(state).not.toBeNull();
    [state!.position.x, state!.position.y, state!.position.z].forEach((v, i) =>
      expect(v).toBeCloseTo(position[i], 2)
    );
    [state!.velocity.x, state!.velocity.y, state!.velocity.z].forEach((v, i) =>
      expect(v).toBeCloseTo(velocity[i], 5)
    );
  });

  it("returns null once an object has decayed", () => {
    const low = { ...VANGUARD, meanMotion: 16.4, eccentricity: 0.0005, bstar: 0.01 };
    expect(propagateAt(createSatrec(low), low.epochMs, low.epochMs + 90 * 86_400_000)).toBeNull();
  });

  it("derives the orbit shape of a geostationary object", () => {
    const { period, apogee } = orbitShape({ meanMotion: 1.00273791, eccentricity: 0 });
    expect(period).toBeCloseTo(1436.07, 1);
    expect(apogee).toBeCloseTo(35786, -1);
  });
});

describe("geometry", () => {
  it.each([
    [0, 0, 0],
    [51.4779, -0.0015, 420],
    [-89.99, 120, 800],
    [36.96, -122.03, 35786]
  ])("round-trips %f, %f at %f km", (latitude, longitude, altitude) => {
    const back = ecefToGeodetic(geodeticToEcef({ latitude, longitude, altitude }));
    expect(back.latitude).toBeCloseTo(latitude, 7);
    expect(back.longitude).toBeCloseTo(longitude, 7);
    expect(back.altitude).toBeCloseTo(altitude, 5);
  });

  it("puts an object straight above at 90 degrees elevation", () => {
    const observer = { latitude: 48, longitude: 11, altitude: 0.5 };
    const { elevation, range } = lookAngles(
      observer,
      geodeticToEcef({ ...observer, altitude: 700.5 })
    );
    expect(elevation).toBeCloseTo(90, 4);
    expect(range).toBeCloseTo(700, 5);
  });

  it("measures azimuth clockwise from north", () => {
    const observer = { latitude: 0, longitude: 0, altitude: 0 };
    const at = (latitude: number, longitude: number) =>
      lookAngles(observer, geodeticToEcef({ latitude, longitude, altitude: 500 })).azimuth;
    expect(at(0, 5)).toBeCloseTo(90, 5);
    expect(at(5, 0)).toBeCloseTo(0, 5);
    expect(at(0, -5)).toBeCloseTo(270, 5);
  });

  it("agrees with the almanac on sidereal time and the Sun", () => {
    // GMST at 2000-01-01 12:00 UT is 280.4606 degrees.
    const noon = Date.UTC(2000, 0, 1, 12);
    expect((siderealTime(noon) * 180) / Math.PI).toBeCloseTo(280.4606, 3);
    // June solstice 2026: the Sun stands at its northern limit.
    const sun = sunDirection(Date.UTC(2026, 5, 21, 8, 25));
    expect((Math.asin(sun.z) * 180) / Math.PI).toBeCloseTo(23.436, 1);
    expect(Math.abs(sun.x)).toBeLessThan(0.001);
  });
});

describe("catalog", () => {
  it("keeps sub-millisecond epochs", () => {
    expect(parseEpoch("2026-12-29T01:37:02.605728")).toBeCloseTo(
      Date.UTC(2026, 11, 29, 1, 37, 2) + 605.728,
      3
    );
  });

  it.each([
    ["FENGYUN 1C DEB", "FENGYUN 1C"],
    ["THOR ABLE DEB [YO]", "THOR ABLE"],
    ["SL-12 R/B(AUX MOTOR)", "SL-12"],
    ["SL-16 R/B DEB", "SL-16"],
    ["ECHO 1 DEB [METAL OBJ]", "ECHO 1"]
  ])("names the source of %s", (name, source) => {
    expect(sourceOf(name)).toBe(source);
  });

  it("merges duplicates, joins facts and survives a round trip", () => {
    const payload = buildPayload(
      [
        gp({}),
        gp({}),
        gp({ NORAD_CAT_ID: 2, OBJECT_NAME: "SL-16 R/B" }),
        gp({ NORAD_CAT_ID: 3, EPOCH: "bad" })
      ],
      new Map([[1, { owner: "PRC", launchDate: "1999-05-10", launchSite: "TAISC", rcs: 0.02 }]]),
      "celestrak",
      "2026-12-29T00:00:00Z"
    );
    const objects = decodePayload(JSON.parse(JSON.stringify(payload)));
    expect(objects).toHaveLength(2);
    expect(objects[0]).toMatchObject({ kind: "fragment", owner: "PRC", rcs: 0.02 });
    expect(objects[1]).toMatchObject({ kind: "rocket-body", source: "SL-16", owner: null });
    expect(rankSources(objects, 5)[0].count).toBe(1);
    expect(searchObjects(objects, "sl-16", 5)).toEqual([1]);
    expect(searchObjects(objects, " ", 5)).toEqual([]);
  });
});

describe("labels", () => {
  it("formats numbers and offsets", () => {
    expect(formatNumber(1234567.891, 2)).toBe("1,234,567.89");
    expect(formatNumber(-35786)).toBe("−35,786");
    expect(formatOffset(0)).toBe("Live");
    expect(formatOffset(-5_400_000)).toBe("−1 h 30 min");
  });

  it("classifies orbits", () => {
    expect(orbitRegime(780, 860)).toBe("LEO");
    expect(orbitRegime(35700, 35900)).toBe("GEO");
    expect(orbitRegime(300, 35800)).toBe("HEO");
    expect(orbitRegime(19000, 20200)).toBe("MEO");
  });
});
