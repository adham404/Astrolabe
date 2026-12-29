"use client";

import { formatNumber } from "@repo/orbit";
import type { DebrisObject } from "@repo/orbit";

import { useTelemetry } from "./useTelemetry";

const WIDTH = 230;

interface Props {
  object: DebrisObject;
  x: number;
  y: number;
}

export function HoverCard({ object, x, y }: Readonly<Props>) {
  const now = useTelemetry(object);
  const flip = typeof window !== "undefined" && x + WIDTH + 32 > window.innerWidth;
  return (
    <div
      role="tooltip"
      className="panel pointer-events-none absolute z-30 px-4 py-3 text-sm"
      style={{
        width: WIDTH,
        left: flip ? x - WIDTH - 18 : x + 18,
        top: Math.max(8, y - 34)
      }}
    >
      <p className="truncate font-semibold">{object.name}</p>
      {now && (
        <p className="mt-1 text-muted-foreground tabular-nums">
          {formatNumber(now.altitude)} km up, {now.speed.toFixed(2)} km/s
        </p>
      )}
    </div>
  );
}
