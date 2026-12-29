import type { Metadata } from "next";

import { PageShell } from "@/components/PageShell";

export const metadata: Metadata = { title: "Data and accuracy" };

const SECTIONS = [
  {
    title: "Where the data comes from",
    body: "Orbital elements come from CelesTrak, which republishes the US Space Force catalog. Every object catalogued as debris or a rocket body is downloaded about every four hours, and the globe shows how old its copy is. Owner, launch date, launch site and radar size come from CelesTrak's satellite catalog."
  },
  {
    title: "How positions are calculated",
    body: "Each object is propagated with SGP4, the standard model for these elements, about once a second. Between updates the globe advances it under Earth's gravity so the motion stays smooth. Latitude, longitude and altitude use the WGS-84 ellipsoid."
  },
  {
    title: "How accurate that is",
    body: "Public elements are typically good to about a kilometre when issued, and the error grows by kilometres per day. Drag makes low objects drift fastest. Each card shows the age of its elements. This is not precise enough for collision avoidance."
  },
  {
    title: "What is drawn to scale",
    body: "Earth's size, every orbit and every distance share one scale. The points do not: most debris is smaller than a car and would be invisible, so each piece is drawn much larger than life."
  },
  {
    title: "What is missing",
    body: "Only tracked objects appear, which means roughly 10 cm and larger in low orbit and about a metre near geostationary orbit. Far more small fragments are never catalogued."
  },
  {
    title: "Imagery",
    body: "Earth's surface and city lights are NASA Blue Marble and night-light images. The day-night line follows the real position of the Sun."
  }
];

export default function AboutPage() {
  return (
    <PageShell>
      <h1 className="wordmark text-4xl md:text-5xl">Data and accuracy</h1>
      <div className="mt-12 space-y-10">
        {SECTIONS.map(({ title, body }) => (
          <section key={title}>
            <h2 className="text-lg font-semibold">{title}</h2>
            <p className="mt-2 leading-relaxed text-muted-foreground">{body}</p>
          </section>
        ))}
      </div>
    </PageShell>
  );
}
