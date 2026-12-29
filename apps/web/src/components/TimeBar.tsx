"use client";

import { formatOffset, MS_PER_HOUR } from "@repo/orbit";
import { useViewer } from "@repo/store";
import { useEffect, useState } from "react";

const RANGE_HOURS = 24;
const stamp = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  timeZone: "UTC"
});

export function TimeBar() {
  const offsetMs = useViewer((s) => s.offsetMs);
  const setOffset = useViewer((s) => s.setOffset);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  return (
    <div className="panel px-5 py-3 text-sm">
      <div className="flex items-baseline justify-between gap-4">
        <p className="tabular-nums" suppressHydrationWarning>
          {stamp.format(now + offsetMs)} UTC
        </p>
        <button
          type="button"
          onClick={() => setOffset(0)}
          disabled={offsetMs === 0}
          className="text-muted-foreground tabular-nums enabled:underline enabled:underline-offset-4 enabled:hover:text-foreground"
        >
          {offsetMs === 0 ? "Live" : `${formatOffset(offsetMs)}, back to live`}
        </button>
      </div>
      <input
        type="range"
        className="time-slider mt-1"
        min={-RANGE_HOURS}
        max={RANGE_HOURS}
        step={0.05}
        value={offsetMs / MS_PER_HOUR}
        onChange={(e) => setOffset(Math.round(Number(e.target.value) * MS_PER_HOUR))}
        aria-label="Time, up to 24 hours before or after now"
        aria-valuetext={formatOffset(offsetMs)}
      />
    </div>
  );
}
