import type { CatalogPayload } from "@repo/orbit";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { createFilter, readWatchlist, toggleWatched, useViewer, WATCHLIST_LIMIT } from "../src";

const row = (id: number, name: string, kind: 0 | 1): CatalogPayload["rows"][number] => [
  id,
  name,
  "1999-025A",
  kind,
  0,
  14,
  0.001,
  98,
  0,
  0,
  0,
  0,
  null,
  null,
  null,
  null
];
const payload = (fetchedAt: string, rows: CatalogPayload["rows"]): CatalogPayload => ({
  version: 1,
  origin: "snapshot",
  fetchedAt,
  rows
});
const respond = (body: unknown, ok = true) =>
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => ({ ok, status: ok ? 200 : 500, json: async () => body }))
  );

const initial = useViewer.getState();
beforeEach(() => useViewer.setState(initial, true));

describe("viewer store", () => {
  it("keeps the same object selected when the catalog is refreshed", async () => {
    respond(payload("a", [row(1, "A DEB", 0), row(2, "B DEB", 0)]));
    await useViewer.getState().load("/x");
    useViewer.getState().select(1);
    respond(payload("b", [row(2, "B DEB", 0), row(1, "A DEB", 0)]));
    await useViewer.getState().load("/x");
    expect(useViewer.getState()).toMatchObject({ status: "ready", fetchedAt: "b", selected: 0 });
  });

  it("reports an error only when there is nothing to show", async () => {
    respond(null, false);
    await useViewer.getState().load("/x");
    expect(useViewer.getState().status).toBe("error");
    respond(payload("a", [row(1, "A DEB", 0)]));
    await useViewer.getState().load("/x");
    respond(null, false);
    await useViewer.getState().load("/x");
    expect(useViewer.getState()).toMatchObject({ status: "ready" });
    expect(useViewer.getState().objects).toHaveLength(1);
  });

  it("combines scope, kind and watchlist filters", async () => {
    respond(payload("a", [row(1, "A DEB", 0), row(2, "B R/B", 1)]));
    await useViewer.getState().load("/x");
    const seen = () => {
      const s = useViewer.getState();
      return s.objects.filter(createFilter(s)).map((o) => o.id);
    };
    expect(seen()).toEqual([1, 2]);
    useViewer.getState().toggleKind("rocket-body");
    expect(seen()).toEqual([1]);
    useViewer.getState().toggleKind("rocket-body");
    useViewer.getState().setScope({ type: "source", source: "B" });
    expect(seen()).toEqual([2]);
    useViewer.getState().setWatchlist([1]);
    useViewer.getState().setScope({ type: "tracked" });
    expect(seen()).toEqual([1]);
  });
});

describe("watchlist", () => {
  it("ignores malformed metadata", () => {
    expect(readWatchlist({ watchlist: [1, "2", null, 3.5, 4] })).toEqual([1, 4]);
    expect(readWatchlist({ watchlist: "no" })).toEqual([]);
    expect(readWatchlist(undefined)).toEqual([]);
  });

  it("toggles and stays within the limit", () => {
    expect(toggleWatched([1, 2], 1)).toEqual([2]);
    const full = Array.from({ length: WATCHLIST_LIMIT }, (_, i) => i);
    expect(toggleWatched(full, 999)).toHaveLength(WATCHLIST_LIMIT);
    expect(toggleWatched(full, 999)).toContain(999);
  });
});
