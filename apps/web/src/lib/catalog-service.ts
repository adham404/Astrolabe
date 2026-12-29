import "server-only";

import { buildPayload, factsFromPayload } from "@repo/orbit";
import type { CatalogPayload, GpRecord } from "@repo/orbit";

const GP = "https://celestrak.org/NORAD/elements/gp.php";
const QUERIES = ["NAME=R/B", "NAME=DEB"];

/** Published every few hours by .github/workflows/refresh-data.yml; CelesTrak blocks Render. */
const MIRROR =
  process.env.CATALOG_MIRROR_URL ??
  "https://raw.githubusercontent.com/adham404/Astrolabe/data/catalog.json";

const HOUR = 3_600_000;
/** An older mirror means its schedule has stopped, so CelesTrak is worth trying directly. */
const MIRROR_FRESH_MS = 12 * HOUR;
/** How often to look for a newer mirror. */
const MIRROR_CHECK_MS = HOUR / 4;
const MIRROR_TIMEOUT_MS = 30_000;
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

async function downloadMirror(): Promise<CatalogPayload> {
  const response = await fetch(MIRROR, {
    cache: "no-store",
    signal: AbortSignal.timeout(MIRROR_TIMEOUT_MS)
  });
  if (!response.ok) {
    throw new Error(`The data branch answered ${response.status}`);
  }
  const payload = (await response.json()) as CatalogPayload;
  if (payload.version !== 1 || payload.rows.length < MIN_OBJECTS) {
    throw new Error("The data branch holds an incomplete catalog");
  }
  return payload;
}

async function downloadDirect(known: CatalogPayload): Promise<CatalogPayload> {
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
  return payload;
}

const fetchedMs = (payload: CatalogPayload) => Date.parse(payload.fetchedAt);

/** Keeps whichever copy was downloaded from CelesTrak most recently. */
async function keepNewest(payload: CatalogPayload): Promise<CatalogPayload> {
  const current = state.live?.payload ?? (await loadSnapshot()).payload;
  if (fetchedMs(payload) > fetchedMs(current)) {
    state.live = toCatalog(payload);
    return payload;
  }
  return current;
}

async function refresh(): Promise<void> {
  try {
    try {
      const best = await keepNewest(await downloadMirror());
      if (Date.now() - fetchedMs(best) < MIRROR_FRESH_MS) {
        state.nextAttempt = Date.now() + MIRROR_CHECK_MS;
        return;
      }
    } catch (error) {
      console.error("The data branch could not be read; trying CelesTrak.", error);
    }
    await keepNewest(await downloadDirect((await loadSnapshot()).payload));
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
