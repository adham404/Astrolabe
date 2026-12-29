import type { GpRecord } from "@repo/orbit";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const record = (id: number): GpRecord => ({
  OBJECT_NAME: "TEST DEB",
  OBJECT_ID: "1999-025A",
  EPOCH: "2026-12-29T00:00:00.000000",
  MEAN_MOTION: 14.5,
  ECCENTRICITY: 0.001,
  INCLINATION: 98,
  RA_OF_ASC_NODE: 10,
  ARG_OF_PERICENTER: 20,
  MEAN_ANOMALY: 30,
  NORAD_CAT_ID: id,
  BSTAR: 0.0001
});

const HOUR = 3_600_000;
const isMirror = (url: unknown) => String(url).includes("githubusercontent");

/** Answers as CelesTrak, with no data branch published. */
const answerWith = (perQuery: number) =>
  vi.fn(async (url: string) => {
    if (isMirror(url)) {
      return new Response("missing", { status: 404 });
    }
    const base = url.includes("NAME=DEB") ? 100_000 : 200_000;
    return Response.json(Array.from({ length: perQuery }, (_, i) => record(base + i)));
  });

const directCalls = (mock: { mock: { calls: unknown[][] } }) =>
  mock.mock.calls.filter(([url]) => !isMirror(url)).length;

/** Answers as the data branch, with a copy of the given age; CelesTrak refuses connections. */
const mirrorAged = (ageMs: number) =>
  vi.fn(async (url: string) => {
    if (!isMirror(url)) {
      throw new TypeError("fetch failed");
    }
    const rows = Array.from({ length: 6000 }, (_, i) => [i]);
    const fetchedAt = new Date(Date.now() - ageMs).toISOString();
    return Response.json({ version: 1, origin: "celestrak", fetchedAt, rows });
  });

describe("catalog service", () => {
  beforeEach(() => {
    vi.resetModules();
    Reflect.deleteProperty(globalThis, "astrolabeCatalog");
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.spyOn(console, "error").mockImplementation(() => undefined);
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("serves live CelesTrak data and does not download again within two hours", async () => {
    const fetchMock = answerWith(3000);
    vi.stubGlobal("fetch", fetchMock);
    const { getCatalog, warmCatalog } = await import("@/lib/catalog-service");
    await warmCatalog();
    const { payload } = await getCatalog();
    expect(payload.origin).toBe("celestrak");
    expect(payload.rows).toHaveLength(6000);

    vi.advanceTimersByTime(119 * 60_000);
    await getCatalog();
    expect(directCalls(fetchMock)).toBe(2);
    vi.advanceTimersByTime(2 * 60_000);
    await warmCatalog();
    expect(directCalls(fetchMock)).toBe(4);
  });

  it("falls back to the snapshot when CelesTrak fails, and waits before retrying", async () => {
    const fetchMock = vi.fn(async () => new Response("blocked", { status: 403 }));
    vi.stubGlobal("fetch", fetchMock);
    const { getCatalog, warmCatalog } = await import("@/lib/catalog-service");
    await warmCatalog();
    expect((await getCatalog()).payload.origin).toBe("snapshot");
    expect(directCalls(fetchMock)).toBe(2);
  });

  it("shares one download between separately bundled copies of the module", async () => {
    const fetchMock = answerWith(3000);
    vi.stubGlobal("fetch", fetchMock);
    await (await import("@/lib/catalog-service")).warmCatalog();
    vi.resetModules();
    const copy = await import("@/lib/catalog-service");
    expect((await copy.getCatalog()).payload.origin).toBe("celestrak");
    expect(directCalls(fetchMock)).toBe(2);
  });

  it("retries after five minutes when no connection could be made", async () => {
    const fetchMock = vi.fn().mockRejectedValue(new TypeError("fetch failed"));
    vi.stubGlobal("fetch", fetchMock);
    const { warmCatalog } = await import("@/lib/catalog-service");
    await warmCatalog();
    vi.advanceTimersByTime(4 * 60_000);
    expect(warmCatalog()).toBeNull();
    vi.advanceTimersByTime(2 * 60_000);
    await warmCatalog();
    expect(directCalls(fetchMock)).toBe(4);
  });

  it("uses a recent data branch without contacting CelesTrak", async () => {
    vi.setSystemTime(Date.now() + 24 * HOUR);
    const fetchMock = mirrorAged(3 * HOUR);
    vi.stubGlobal("fetch", fetchMock);
    const { getCatalog, warmCatalog } = await import("@/lib/catalog-service");
    await warmCatalog();
    expect((await getCatalog()).payload.rows).toHaveLength(6000);
    expect(directCalls(fetchMock)).toBe(0);
  });

  it("tries CelesTrak when the data branch is stale, but still serves the newest copy", async () => {
    vi.setSystemTime(Date.now() + 48 * HOUR);
    const fetchMock = mirrorAged(20 * HOUR);
    vi.stubGlobal("fetch", fetchMock);
    const { getCatalog, warmCatalog } = await import("@/lib/catalog-service");
    await warmCatalog();
    expect(directCalls(fetchMock)).toBe(2);
    expect((await getCatalog()).payload.origin).toBe("celestrak");
  });

  it("rejects a truncated answer", async () => {
    vi.stubGlobal("fetch", answerWith(10));
    const { getCatalog, warmCatalog } = await import("@/lib/catalog-service");
    await warmCatalog();
    expect((await getCatalog()).payload.rows.length).toBeGreaterThan(5000);
  });
});
