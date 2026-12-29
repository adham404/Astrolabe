export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export type DebrisKind = "fragment" | "rocket-body";

/** General perturbations record as published by CelesTrak (`FORMAT=json`). */
export interface GpRecord {
  OBJECT_NAME: string;
  OBJECT_ID: string;
  EPOCH: string;
  MEAN_MOTION: number;
  ECCENTRICITY: number;
  INCLINATION: number;
  RA_OF_ASC_NODE: number;
  ARG_OF_PERICENTER: number;
  MEAN_ANOMALY: number;
  NORAD_CAT_ID: number;
  BSTAR: number;
}

/** Facts from the CelesTrak SATCAT that do not change after launch. */
export interface SatcatFacts {
  owner: string | null;
  launchDate: string | null;
  launchSite: string | null;
  /** Radar cross-section in square metres. */
  rcs: number | null;
}

export interface DebrisObject extends SatcatFacts {
  id: number;
  name: string;
  /** International designator, e.g. 1999-025ABC. */
  designator: string;
  kind: DebrisKind;
  /** Name of the parent spacecraft or rocket the object came from. */
  source: string;
  /** Epoch of the orbital elements (ms since the Unix epoch). */
  epochMs: number;
  /** Revolutions per day. */
  meanMotion: number;
  eccentricity: number;
  /** Degrees. */
  inclination: number;
  raan: number;
  argPerigee: number;
  meanAnomaly: number;
  bstar: number;
}

export type CatalogOrigin = "celestrak" | "snapshot";

export type CatalogRow = [
  id: number,
  name: string,
  designator: string,
  kind: 0 | 1,
  epochMs: number,
  meanMotion: number,
  eccentricity: number,
  inclination: number,
  raan: number,
  argPerigee: number,
  meanAnomaly: number,
  bstar: number,
  owner: string | null,
  launchDate: string | null,
  launchSite: string | null,
  rcs: number | null
];

/** Compact row-based wire format; about a third of the size of keyed JSON. */
export interface CatalogPayload {
  version: 1;
  origin: CatalogOrigin;
  /** When the elements were downloaded from CelesTrak. */
  fetchedAt: string;
  rows: CatalogRow[];
}
