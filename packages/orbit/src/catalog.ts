import type {
  CatalogOrigin,
  CatalogPayload,
  CatalogRow,
  DebrisObject,
  GpRecord,
  SatcatFacts
} from "./types";

const NO_FACTS: SatcatFacts = { owner: null, launchDate: null, launchSite: null, rcs: null };

/** OMM epochs are UTC without a zone suffix and carry microseconds, which Date.parse drops. */
export function parseEpoch(epoch: string): number {
  const [seconds, fraction = ""] = epoch.replace(/Z$/, "").split(".");
  return Date.parse(`${seconds}Z`) + (fraction ? Number(`0.${fraction}`) * 1000 : 0);
}

/** "FENGYUN 1C DEB" -> "FENGYUN 1C"; "SL-16 R/B" -> "SL-16"; "THOR ABLE DEB [YO]" -> "THOR ABLE". */
export function sourceOf(name: string): string {
  const source = name
    .replace(/\s*[[(].*$/, "")
    .replace(/\s+DEB\b.*$/, "")
    .replace(/\s+(R\/B|AKM|PKM)\b.*$/, "")
    .trim();
  return source || name;
}

const isFragment = (name: string) => /\bDEB\b/.test(name);

/** Merges GP element sets (deduplicated by catalog number) with known SATCAT facts. */
export function buildPayload(
  records: readonly GpRecord[],
  facts: ReadonlyMap<number, SatcatFacts>,
  origin: CatalogOrigin,
  fetchedAt: string
): CatalogPayload {
  const rows = new Map<number, CatalogRow>();
  for (const gp of records) {
    const epochMs = parseEpoch(gp.EPOCH);
    if (!Number.isFinite(epochMs) || !(gp.MEAN_MOTION > 0)) {
      continue;
    }
    const f = facts.get(gp.NORAD_CAT_ID) ?? NO_FACTS;
    rows.set(gp.NORAD_CAT_ID, [
      gp.NORAD_CAT_ID,
      gp.OBJECT_NAME.trim(),
      gp.OBJECT_ID,
      isFragment(gp.OBJECT_NAME) ? 0 : 1,
      epochMs,
      gp.MEAN_MOTION,
      gp.ECCENTRICITY,
      gp.INCLINATION,
      gp.RA_OF_ASC_NODE,
      gp.ARG_OF_PERICENTER,
      gp.MEAN_ANOMALY,
      gp.BSTAR,
      f.owner,
      f.launchDate,
      f.launchSite,
      f.rcs
    ]);
  }
  return { version: 1, origin, fetchedAt, rows: [...rows.values()] };
}

export function factsFromPayload(payload: CatalogPayload): Map<number, SatcatFacts> {
  return new Map(
    payload.rows.map((r) => [
      r[0],
      { owner: r[12], launchDate: r[13], launchSite: r[14], rcs: r[15] }
    ])
  );
}

export function decodeRow(r: CatalogRow): DebrisObject {
  return {
    id: r[0],
    name: r[1],
    designator: r[2],
    kind: r[3] === 0 ? "fragment" : "rocket-body",
    source: sourceOf(r[1]),
    epochMs: r[4],
    meanMotion: r[5],
    eccentricity: r[6],
    inclination: r[7],
    raan: r[8],
    argPerigee: r[9],
    meanAnomaly: r[10],
    bstar: r[11],
    owner: r[12],
    launchDate: r[13],
    launchSite: r[14],
    rcs: r[15]
  };
}

export function decodePayload(payload: CatalogPayload): DebrisObject[] {
  if (payload.version !== 1 || !Array.isArray(payload.rows)) {
    throw new Error("Unsupported catalog payload");
  }
  return payload.rows.map(decodeRow);
}

export interface SourceCount {
  source: string;
  count: number;
}

/** Parents ranked by how many tracked pieces they left behind. */
export function rankSources(objects: readonly DebrisObject[], limit: number): SourceCount[] {
  const counts = new Map<string, number>();
  for (const o of objects) {
    counts.set(o.source, (counts.get(o.source) ?? 0) + 1);
  }
  return [...counts]
    .map(([source, count]) => ({ source, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, limit);
}

/** Case-insensitive match on name, designator or catalog number. */
export function searchObjects(
  objects: readonly DebrisObject[],
  query: string,
  limit: number
): number[] {
  const q = query.trim().toUpperCase();
  const found: number[] = [];
  if (!q) {
    return found;
  }
  for (let i = 0; i < objects.length && found.length < limit; i++) {
    const o = objects[i];
    if (
      o.name.toUpperCase().includes(q) ||
      o.designator.includes(q) ||
      String(o.id).startsWith(q)
    ) {
      found.push(i);
    }
  }
  return found;
}
