import { decodePayload } from "@repo/orbit";
import type { CatalogOrigin, CatalogPayload, DebrisKind, DebrisObject } from "@repo/orbit";
import { create } from "zustand";

export type Scope = { type: "all" } | { type: "source"; source: string } | { type: "tracked" };

export interface ViewerState {
  status: "idle" | "loading" | "ready" | "error";
  objects: DebrisObject[];
  origin: CatalogOrigin | null;
  fetchedAt: string | null;
  /** Index into `objects`, or -1. */
  selected: number;
  /** Difference between simulated and real time. */
  offsetMs: number;
  scope: Scope;
  kinds: Record<DebrisKind, boolean>;
  watchlist: number[];
  load: (url: string) => Promise<void>;
  select: (index: number) => void;
  setOffset: (ms: number) => void;
  setScope: (scope: Scope) => void;
  toggleKind: (kind: DebrisKind) => void;
  setWatchlist: (ids: number[]) => void;
}

export const useViewer = create<ViewerState>((set, get) => ({
  status: "idle",
  objects: [],
  origin: null,
  fetchedAt: null,
  selected: -1,
  offsetMs: 0,
  scope: { type: "all" },
  kinds: { fragment: true, "rocket-body": true },
  watchlist: [],

  load: async (url) => {
    const { status, objects: previous } = get();
    if (status === "loading") {
      return;
    }
    // A background refresh keeps the current objects on screen.
    if (previous.length === 0) {
      set({ status: "loading" });
    }
    try {
      const response = await fetch(url);
      if (!response.ok) {
        throw new Error(`Catalog request failed with ${response.status}`);
      }
      const payload = (await response.json()) as CatalogPayload;
      const { objects: current, selected, fetchedAt } = get();
      if (current.length > 0 && payload.fetchedAt === fetchedAt) {
        return;
      }
      const objects = decodePayload(payload);
      const selectedId = current[selected]?.id;
      set({
        status: "ready",
        objects,
        origin: payload.origin,
        fetchedAt: payload.fetchedAt,
        selected: selectedId === undefined ? -1 : objects.findIndex((o) => o.id === selectedId)
      });
    } catch {
      if (get().objects.length === 0) {
        set({ status: "error" });
      }
    }
  },
  select: (selected) => set({ selected }),
  setOffset: (offsetMs) => set({ offsetMs }),
  setScope: (scope) => set({ scope }),
  toggleKind: (kind) => set(({ kinds }) => ({ kinds: { ...kinds, [kind]: !kinds[kind] } })),
  setWatchlist: (watchlist) => set({ watchlist })
}));

export type FilterState = Pick<ViewerState, "scope" | "kinds" | "watchlist">;

/** Predicate for the current filters, shared by the globe, the sky view and the counts. */
export function createFilter({ scope, kinds, watchlist }: FilterState) {
  const watched = scope.type === "tracked" ? new Set(watchlist) : null;
  return (o: DebrisObject): boolean =>
    kinds[o.kind] &&
    (scope.type === "all" ||
      (scope.type === "source" && o.source === scope.source) ||
      (watched?.has(o.id) ?? false));
}
