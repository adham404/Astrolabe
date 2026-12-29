"use client";

import {
  describeKind,
  describeObject,
  formatLatitude,
  formatLongitude,
  formatNumber,
  SOURCE_NOTES
} from "@repo/orbit";
import type { DebrisObject } from "@repo/orbit";
import { X } from "lucide-react";

import { authEnabled } from "@/lib/auth";

import { TrackButton } from "./TrackButton";
import { useTelemetry } from "./useTelemetry";

function Reading({ value, unit, label }: Readonly<{ value: string; unit: string; label: string }>) {
  return (
    <div>
      <p className="text-3xl font-semibold tabular-nums">
        {value}
        <span className="ml-1 text-base font-normal text-muted-foreground">{unit}</span>
      </p>
      <p className="text-sm text-muted-foreground">{label}</p>
    </div>
  );
}

export function DetailCard({
  object,
  onClose
}: Readonly<{ object: DebrisObject; onClose: () => void }>) {
  const now = useTelemetry(object);
  const note = SOURCE_NOTES[object.source];

  return (
    <aside
      aria-label={`Details for ${object.name}`}
      className="panel absolute inset-x-3 bottom-3 z-20 max-h-[56dvh] overflow-y-auto p-5 text-sm md:inset-x-auto md:top-24 md:right-6 md:bottom-auto md:max-h-[calc(100dvh-13rem)] md:w-[22rem]"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-xl leading-tight font-bold break-words">{object.name}</h2>
          <p className="mt-1 text-muted-foreground">{describeKind(object)}</p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close details"
          className="-m-2 rounded-full p-2 text-muted-foreground hover:bg-accent hover:text-foreground"
        >
          <X className="size-5" />
        </button>
      </div>

      {now ? (
        <>
          <div className="mt-5 grid grid-cols-2 gap-4">
            <Reading value={formatNumber(now.altitude, 1)} unit="km" label="Altitude" />
            <Reading value={now.speed.toFixed(3)} unit="km/s" label="Speed" />
          </div>
          <p className="mt-3 tabular-nums">
            Over {formatLatitude(now.latitude)}, {formatLongitude(now.longitude)}
          </p>
        </>
      ) : (
        <p className="mt-5">These elements predict re-entry before this time.</p>
      )}

      <dl className="mt-4 divide-y divide-border border-y">
        {describeObject(object, Date.now()).map(({ label, value }) => (
          <div key={label} className="flex items-baseline justify-between gap-4 py-1.5">
            <dt className="shrink-0 text-muted-foreground">{label}</dt>
            <dd className="text-right tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>

      {note && <p className="mt-4 leading-relaxed text-muted-foreground">{note}</p>}
      {authEnabled && <TrackButton id={object.id} />}
    </aside>
  );
}
