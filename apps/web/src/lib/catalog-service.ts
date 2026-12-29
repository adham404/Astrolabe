import "server-only";

import { buildPayload, factsFromPayload } from "@repo/orbit";
import type { CatalogPayload, GpRecord } from "@repo/orbit";

const GP = "https://celestrak.org/NORAD/elements/gp.php";
const QUERIES = ["NAME=R/B", "NAME=DEB"];

const HOUR = 3_600_000;
/** CelesTrak updates every two hours and blocks clients that ask more often. */
const FRESH_MS = 2 * HOUR;
const RETRY_MS = HOUR / 2;
/** Downloads can take a minute; visitors get the snapshot instead of waiting for that. */
const FIRST_WAIT_MS = 1500;
const DOWNLOAD_TIMEOUT_MS = 180_000;
/** Far fewer objects than this means a truncated or filtered answer. */
const MIN_OBJECTS = 5000;

export interface Catalog {
  payload: CatalogPayload;
  body: string;
}

let live: Catalog | null = null;
let snapshot: Promise<Catalog> | null = null;
let inFlight: Promise<void> | null = null;
let nextAttempt = 0;

const toCatalog = (payload: CatalogPayload): Catalog => ({
  payload,
  body: JSON.stringify(payload)
});

async function loadSnapshot(): Promise<Catalog> {
  snapshot ??= import("@repo/orbit/snapshot.json").then((m) => toCatalog(m.default));
  return snapshot;
}

async function download(query: string): Promise<GpRecord[]> {
  const response = await fetch(`${GP}?${query}&FORMAT=json`, {
    cache: "no-store",
    signal: AbortSignal.timeout(DOWNLOAD_TIMEOUT_MS)
  });
  if (!response.ok) {
    throw new Error(`CelesTrak answered ${response.status} for ${query}`);
  }
  return (await response.json()) as GpRecord[];
}

async function refresh(): Promise<void> {
  try {
    const { payload: known } = await loadSnapshot();
    const records = (await Promise.all(QUERIES.map(download))).flat();
    const payload = buildPayload(
      records,
      factsFromPayload(known),
      "celestrak",
      new Date().toISOString()
    );
    if (payload.rows.length < MIN_OBJECTS) {
      throw new Error(`CelesTrak returned only ${payload.rows.length} objects`);
    }
    live = toCatalog(payload);
    nextAttempt = Date.now() + FRESH_MS;
  } catch (error) {
    nextAttempt = Date.now() + RETRY_MS;
    console.error("Catalog refresh failed; serving the last good copy.", error);
  } finally {
    inFlight = null;
  }
}

/** Starts a download when the current copy is due for one. Safe to call on every request. */
export function warmCatalog(): Promise<void> | null {
  if (!inFlight && Date.now() >= nextAttempt) {
    inFlight = refresh();
  }
  return inFlight;
}

export async function getCatalog(): Promise<Catalog> {
  const pending = warmCatalog();
  if (!live && pending) {
    await Promise.race([pending, new Promise((resolve) => setTimeout(resolve, FIRST_WAIT_MS))]);
  }
  return live ?? loadSnapshot();
}
