import "server-only";

import { buildPayload, factsFromPayload } from "@repo/orbit";
import type { CatalogPayload, GpRecord } from "@repo/orbit";

const GP = "https://celestrak.org/NORAD/elements/gp.php";
const QUERIES = ["NAME=R/B", "NAME=DEB"];

const HOUR = 3_600_000;
/** CelesTrak updates every two hours and blocks clients that ask more often. */
const FRESH_MS = 2 * HOUR;
const RETRY_MS = HOUR / 2;
/** A connection that never opened cost CelesTrak nothing, so it can be tried again sooner. */
const RECONNECT_MS = HOUR / 12;
/** Downloads can take a minute; visitors get the snapshot instead of waiting for that. */
const FIRST_WAIT_MS = 1500;
const DOWNLOAD_TIMEOUT_MS = 180_000;
/** Far fewer objects than this means a truncated or filtered answer. */
const MIN_OBJECTS = 5000;

export interface Catalog {
  payload: CatalogPayload;
  body: string;
}

interface State {
  live: Catalog | null;
  snapshot: Promise<Catalog> | null;
  inFlight: Promise<void> | null;
  nextAttempt: number;
}

/**
 * Next.js bundles the startup hook and the API route separately, so each would get its own copy
 * of module variables and download everything twice. The global object is shared by both.
 */
const shared = globalThis as typeof globalThis & { astrolabeCatalog?: State };
const state = (shared.astrolabeCatalog ??= {
  live: null,
  snapshot: null,
  inFlight: null,
  nextAttempt: 0
});

const toCatalog = (payload: CatalogPayload): Catalog => ({
  payload,
  body: JSON.stringify(payload)
});

async function loadSnapshot(): Promise<Catalog> {
  state.snapshot ??= import("@repo/orbit/snapshot.json").then((m) => toCatalog(m.default));
  return state.snapshot;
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
    state.live = toCatalog(payload);
    state.nextAttempt = Date.now() + FRESH_MS;
  } catch (error) {
    // fetch rejects with a TypeError when it gets no response at all.
    state.nextAttempt = Date.now() + (error instanceof TypeError ? RECONNECT_MS : RETRY_MS);
    console.error("Catalog refresh failed; serving the last good copy.", error);
  } finally {
    state.inFlight = null;
  }
}

/** Starts a download when the current copy is due for one. Safe to call on every request. */
export function warmCatalog(): Promise<void> | null {
  if (!state.inFlight && Date.now() >= state.nextAttempt) {
    state.inFlight = refresh();
  }
  return state.inFlight;
}

export async function getCatalog(): Promise<Catalog> {
  const pending = warmCatalog();
  if (!state.live && pending) {
    await Promise.race([pending, new Promise((resolve) => setTimeout(resolve, FIRST_WAIT_MS))]);
  }
  return state.live ?? loadSnapshot();
}
