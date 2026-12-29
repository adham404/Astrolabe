"use client";

import { createSatrec, telemetryAt } from "@repo/orbit";
import type { DebrisObject, Telemetry } from "@repo/orbit";
import { useViewer } from "@repo/store";
import { useEffect, useMemo, useState } from "react";

/** SGP4 position and speed of one object at the simulated time, four times a second. */
export function useTelemetry(object: DebrisObject): Telemetry | null {
  const satrec = useMemo(() => createSatrec(object), [object]);
  const read = () =>
    telemetryAt(satrec, object.epochMs, Date.now() + useViewer.getState().offsetMs);
  const [, tick] = useState(0);
  useEffect(() => {
    const timer = setInterval(() => tick((n) => n + 1), 250);
    return () => clearInterval(timer);
  }, []);
  return read();
}
