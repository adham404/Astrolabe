"use client";

import { formatNumber, rankSources, searchObjects } from "@repo/orbit";
import type { DebrisKind } from "@repo/orbit";
import { useViewer } from "@repo/store";
import type { Scope } from "@repo/store";
import { Input } from "@repo/ui/components/input";
import { cn } from "@repo/ui/lib/utils";
import { useDeferredValue, useMemo, useState } from "react";

const KINDS: { kind: DebrisKind; label: string; swatch: string }[] = [
  { kind: "fragment", label: "Fragments", swatch: "bg-debris" },
  { kind: "rocket-body", label: "Rocket bodies", swatch: "bg-rocket" }
];

function ListButton({
  active,
  label,
  detail,
  onClick
}: Readonly<{ active?: boolean; label: string; detail: string; onClick: () => void }>) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={cn(
        "flex w-full items-baseline justify-between gap-3 rounded-md px-3 py-1.5 text-left hover:bg-accent",
        active && "bg-accent font-semibold"
      )}
    >
      <span className="truncate">{label}</span>
      <span className="shrink-0 text-muted-foreground tabular-nums">{detail}</span>
    </button>
  );
}

export function FilterPanel({ onSelect }: Readonly<{ onSelect: (index: number) => void }>) {
  const { objects, scope, kinds, watchlist, setScope, toggleKind } = useViewer();
  const [query, setQuery] = useState("");
  const deferred = useDeferredValue(query);
  const sources = useMemo(() => rankSources(objects, 12), [objects]);
  const matches = useMemo(() => searchObjects(objects, deferred, 30), [objects, deferred]);
  const kindCounts = useMemo(() => {
    const fragments = objects.filter((o) => o.kind === "fragment").length;
    return { fragment: fragments, "rocket-body": objects.length - fragments };
  }, [objects]);

  const isActive = (s: Scope) =>
    s.type === scope.type &&
    (s.type !== "source" || (scope.type === "source" && s.source === scope.source));
  const pick = (s: Scope) => setScope(isActive(s) ? { type: "all" } : s);

  return (
    <div className="flex min-h-0 flex-col gap-4 text-sm">
      <Input
        type="search"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder="Name or catalog number"
        aria-label="Search debris"
      />
      {deferred.trim() ? (
        <div className="-mx-2 min-h-0 overflow-y-auto">
          {matches.length === 0 && (
            <p className="px-3 py-2 text-muted-foreground">
              Nothing matches “{deferred.trim()}”. Try a name such as COSMOS.
            </p>
          )}
          {matches.map((i) => (
            <ListButton
              key={objects[i].id}
              label={objects[i].name}
              detail={String(objects[i].id)}
              onClick={() => onSelect(i)}
            />
          ))}
        </div>
      ) : (
        <>
          <fieldset className="space-y-2">
            <legend className="sr-only">Object types</legend>
            {KINDS.map(({ kind, label, swatch }) => (
              <label key={kind} className="flex cursor-pointer items-center gap-3">
                <input
                  type="checkbox"
                  checked={kinds[kind]}
                  onChange={() => toggleKind(kind)}
                  className="size-4 accent-[var(--ring)]"
                />
                <span className={cn("size-2 rounded-full", swatch)} />
                <span className="grow">{label}</span>
                <span className="text-muted-foreground tabular-nums">
                  {formatNumber(kindCounts[kind])}
                </span>
              </label>
            ))}
          </fieldset>
          <div className="-mx-2 min-h-0 overflow-y-auto border-t pt-3">
            <h2 className="px-3 pb-1 font-semibold">Largest sources</h2>
            {watchlist.length > 0 && (
              <ListButton
                active={isActive({ type: "tracked" })}
                label="Tracked by you"
                detail={String(watchlist.length)}
                onClick={() => pick({ type: "tracked" })}
              />
            )}
            {sources.map(({ source, count }) => (
              <ListButton
                key={source}
                active={isActive({ type: "source", source })}
                label={source}
                detail={formatNumber(count)}
                onClick={() => pick({ type: "source", source })}
              />
            ))}
          </div>
        </>
      )}
    </div>
  );
}
