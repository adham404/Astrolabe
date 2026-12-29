"use client";

import { formatAge, formatNumber } from "@repo/orbit";
import { useViewer } from "@repo/store";
import { cn } from "@repo/ui/lib/utils";
import { ArrowUpRight, SlidersHorizontal, X } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";

import { authEnabled } from "@/lib/auth";

import { AccountControls } from "./AccountControls";
import { DetailCard } from "./DetailCard";
import { FilterPanel } from "./FilterPanel";
import { GlobeCanvas } from "./GlobeCanvas";
import type { Hover } from "./GlobeCanvas";
import { HoverCard } from "./HoverCard";
import { TimeBar } from "./TimeBar";
import { WatchlistSync } from "./TrackButton";

const CATALOG_URL = "/api/debris";
const SNAPSHOT_RETRY_MS = 60_000;
const REFRESH_MS = 2 * 3_600_000;

export function Viewer() {
  const { status, objects, origin, fetchedAt, selected, load, select } = useViewer();
  const [exploring, setExploring] = useState(false);
  const [hover, setHover] = useState<Hover | null>(null);
  const [panelOpen, setPanelOpen] = useState(false);
  const [unsupported, setUnsupported] = useState(false);

  useEffect(() => {
    void load(CATALOG_URL);
  }, [load]);
  // While the server is still downloading live elements it sends a stored copy; ask again soon.
  useEffect(() => {
    const timer = setInterval(
      () => void load(CATALOG_URL),
      origin === "snapshot" ? SNAPSHOT_RETRY_MS : REFRESH_MS
    );
    return () => clearInterval(timer);
  }, [load, origin]);

  const choose = useCallback(
    (index: number) => {
      select(index);
      if (index >= 0) {
        setExploring(true);
        setPanelOpen(false);
      }
    },
    [select]
  );
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        select(-1);
        setPanelOpen(false);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [select]);

  const selectedObject = objects[selected];
  const hoveredObject = hover && hover.index !== selected ? objects[hover.index] : undefined;
  const wordmark =
    "wordmark pointer-events-none absolute inset-x-0 top-[40dvh] text-center text-[10.6vw] transition-[opacity,translate] duration-700 select-none md:top-[33dvh]";

  return (
    <main className="sky h-dvh overflow-hidden">
      {authEnabled && <WatchlistSync />}

      {/* The solid title sits behind the canvas and its outline in front, so the globe cuts through it. */}
      <h1 className={cn(wordmark, exploring && "-translate-y-10 opacity-0")}>Astrolabe</h1>
      <GlobeCanvas
        exploring={exploring}
        onHover={setHover}
        onSelect={choose}
        onUnsupported={() => setUnsupported(true)}
      />
      <p
        aria-hidden
        className={cn(wordmark, "wordmark-outline", exploring && "-translate-y-10 opacity-0")}
      >
        Astrolabe
      </p>

      <header className="pointer-events-none absolute inset-x-0 top-0 z-20 flex items-center justify-between px-5 py-5 *:pointer-events-auto md:px-10">
        <button
          type="button"
          onClick={() => {
            select(-1);
            setExploring(false);
          }}
          className={cn("wordmark text-lg", !exploring && "invisible")}
        >
          Astrolabe
        </button>
        <nav className="flex items-center gap-6 text-sm">
          <Link href="/about" className="hover:underline hover:underline-offset-4">
            Data and accuracy
          </Link>
          {authEnabled && <AccountControls />}
        </nav>
      </header>

      {unsupported && (
        <div className="panel absolute inset-x-6 top-1/2 z-30 mx-auto max-w-md p-6" role="alert">
          <h2 className="font-semibold">This browser cannot draw the globe</h2>
          <p className="mt-2 text-muted-foreground">
            It needs WebGL 2. Turn on hardware acceleration or try a current version of Chrome,
            Firefox or Safari.
          </p>
        </div>
      )}

      {!exploring && !unsupported && (
        <div className="pointer-events-none absolute inset-x-0 bottom-[9dvh] z-10 flex flex-col items-center gap-5 px-6 text-center">
          <p
            className="max-w-xl text-lg text-balance [text-shadow:0_1px_14px_#04060f]"
            aria-live="polite"
          >
            {status === "ready" &&
              `${formatNumber(objects.length)} pieces of tracked debris, where they are right now.`}
            {status === "error" && "The debris catalog did not load."}
            {(status === "idle" || status === "loading") && "Loading the debris catalog…"}
          </p>
          {status === "error" ? (
            <button
              type="button"
              className="glass-pill pointer-events-auto"
              onClick={() => void load(CATALOG_URL)}
            >
              Try again
            </button>
          ) : (
            <button
              type="button"
              className="glass-pill pointer-events-auto"
              onClick={() => setExploring(true)}
            >
              Explore the debris <ArrowUpRight className="size-5" strokeWidth={1.5} />
            </button>
          )}
        </div>
      )}

      {exploring && (
        <>
          <button
            type="button"
            aria-expanded={panelOpen}
            onClick={() => setPanelOpen(!panelOpen)}
            className="panel absolute top-20 left-4 z-20 flex items-center gap-2 px-4 py-2 text-sm md:hidden"
          >
            {panelOpen ? <X className="size-4" /> : <SlidersHorizontal className="size-4" />}
            {panelOpen ? "Close" : "Search and filter"}
          </button>
          <section
            aria-label="Search and filter"
            className={cn(
              "panel absolute top-32 left-4 z-20 max-h-[calc(100dvh-17rem)] w-[calc(100vw-2rem)] max-w-72 flex-col p-4 md:top-24 md:left-6 md:flex md:max-h-[calc(100dvh-8rem)] md:w-72",
              panelOpen ? "flex" : "hidden"
            )}
          >
            <FilterPanel onSelect={choose} />
            {fetchedAt && (
              <p className="mt-4 border-t pt-3 text-xs text-muted-foreground">
                {origin === "celestrak" ? "CelesTrak data" : "Stored CelesTrak data"} from{" "}
                {formatAge(Date.now() - Date.parse(fetchedAt))} ago
              </p>
            )}
          </section>
          <div
            className={cn(
              "absolute inset-x-3 bottom-3 z-10 md:inset-x-auto md:bottom-6 md:left-1/2 md:w-[min(30rem,calc(100vw-46rem))] md:min-w-80 md:-translate-x-1/2",
              selectedObject && "max-md:hidden"
            )}
          >
            <TimeBar />
          </div>
        </>
      )}

      {hover && hoveredObject && <HoverCard object={hoveredObject} x={hover.x} y={hover.y} />}
      {exploring && selectedObject && (
        <DetailCard key={selectedObject.id} object={selectedObject} onClose={() => select(-1)} />
      )}
    </main>
  );
}
