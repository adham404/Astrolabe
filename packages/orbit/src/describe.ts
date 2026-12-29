import { orbitShape } from "./propagate";
import type { DebrisObject } from "./types";

const OWNERS: Record<string, string> = {
  AB: "Arabsat",
  ARGN: "Argentina",
  AUS: "Australia",
  BRAZ: "Brazil",
  CA: "Canada",
  CHBZ: "China / Brazil",
  CIS: "Russia / former USSR",
  ESA: "European Space Agency",
  EUME: "EUMETSAT",
  EUTE: "Eutelsat",
  FR: "France",
  GER: "Germany",
  GLOB: "Globalstar",
  IND: "India",
  INDO: "Indonesia",
  IRAN: "Iran",
  IRID: "Iridium",
  ISRA: "Israel",
  IT: "Italy",
  ITSO: "Intelsat",
  JPN: "Japan",
  NKOR: "North Korea",
  NZ: "New Zealand",
  ORB: "Orbcomm",
  PRC: "China",
  SES: "SES",
  SKOR: "South Korea",
  SPN: "Spain",
  SWED: "Sweden",
  UK: "United Kingdom",
  US: "United States"
};

const SITES: Record<string, string> = {
  AFETR: "Cape Canaveral, USA",
  AFWTR: "Vandenberg, USA",
  FRGUI: "Kourou, French Guiana",
  JSC: "Jiuquan, China",
  KSCUT: "Uchinoura, Japan",
  KYMSC: "Kapustin Yar, Russia",
  PKMTR: "Plesetsk, Russia",
  RLLB: "Mahia, New Zealand",
  SEAL: "Sea Launch platform",
  SRILR: "Sriharikota, India",
  SVOBO: "Svobodny, Russia",
  TAISC: "Taiyuan, China",
  TANSC: "Tanegashima, Japan",
  TYMSC: "Baikonur, Kazakhstan",
  VOSTO: "Vostochny, Russia",
  WALLO: "Wallops Island, USA",
  WSC: "Wenchang, China",
  XICLF: "Xichang, China"
};

/** Falls back to the raw catalog code so nothing is mislabelled. */
export const ownerName = (code: string | null) => (code ? (OWNERS[code] ?? code) : null);
export const siteName = (code: string | null) => (code ? (SITES[code] ?? code) : null);

/** Well-documented events behind the largest debris clouds, keyed by source name. */
export const SOURCE_NOTES: Record<string, string> = {
  "FENGYUN 1C": "Destroyed in a Chinese anti-satellite missile test on 11 January 2007.",
  "COSMOS 2251": "Collided with Iridium 33 on 10 February 2009.",
  "IRIDIUM 33": "Collided with Cosmos 2251 on 10 February 2009.",
  "COSMOS 1408": "Destroyed in a Russian anti-satellite missile test on 15 November 2021.",
  "CZ-6A": "Long March 6A upper stages have broken up in orbit repeatedly since 2022.",
  "NOAA 16": "Retired weather satellite that broke up in November 2015."
};

export type OrbitRegime = "LEO" | "MEO" | "GEO" | "HEO";

export function orbitRegime(perigee: number, apogee: number): OrbitRegime {
  if (apogee <= 2000) {
    return "LEO";
  }
  if (Math.abs(apogee - 35786) < 1500 && Math.abs(perigee - 35786) < 1500) {
    return "GEO";
  }
  return perigee > 2000 && apogee < 35786 ? "MEO" : "HEO";
}

export const formatNumber = (value: number, digits = 0): string => {
  const [int, frac] = Math.abs(value).toFixed(digits).split(".");
  const grouped = int.replace(/\B(?=(\d{3})+$)/g, ",");
  return `${value < 0 ? "−" : ""}${grouped}${frac ? `.${frac}` : ""}`;
};

export const formatLatitude = (deg: number) =>
  `${Math.abs(deg).toFixed(2)}° ${deg < 0 ? "S" : "N"}`;
export const formatLongitude = (deg: number) =>
  `${Math.abs(deg).toFixed(2)}° ${deg < 0 ? "W" : "E"}`;

export function formatAge(ms: number): string {
  const minutes = Math.max(0, Math.round(ms / 60_000));
  if (minutes < 60) {
    return `${minutes} min`;
  }
  const hours = Math.round(minutes / 60);
  return hours < 48 ? `${hours} h` : `${Math.round(hours / 24)} days`;
}

/** "+3 h 20 min" style label for the time slider. */
export function formatOffset(ms: number): string {
  const minutes = Math.round(Math.abs(ms) / 60_000);
  if (minutes === 0) {
    return "Live";
  }
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return `${ms < 0 ? "−" : "+"}${[h ? `${h} h` : "", m ? `${m} min` : ""].filter(Boolean).join(" ")}`;
}

export interface Fact {
  label: string;
  value: string;
}

const MONTHS =
  "January February March April May June July August September October November December".split(
    " "
  );

/** "1999-05-10" -> "10 May 1999". */
export function formatDate(iso: string): string {
  const [year, month, day] = iso.split("-").map(Number);
  return `${day} ${MONTHS[month - 1]} ${year}`;
}

export const describeKind = (o: DebrisObject): string => {
  const { perigee, apogee } = orbitShape(o);
  return `${o.kind === "fragment" ? "Debris fragment" : "Rocket body"}, ${orbitRegime(perigee, apogee)}`;
};

/** The unchanging rows of a detail card, shared by web and mobile. `nowMs` is real time. */
export function describeObject(o: DebrisObject, nowMs: number): Fact[] {
  const { period, apogee, perigee } = orbitShape(o);
  const age = nowMs - o.epochMs;
  return [
    { label: "Perigee / apogee", value: `${formatNumber(perigee)} / ${formatNumber(apogee)} km` },
    { label: "Inclination", value: `${o.inclination.toFixed(2)}°` },
    { label: "Eccentricity", value: o.eccentricity.toFixed(5) },
    { label: "Period", value: `${formatNumber(period, 1)} min` },
    { label: "Radar cross-section", value: o.rcs === null ? "Not published" : `${o.rcs} m²` },
    { label: "Owner", value: ownerName(o.owner) ?? "Unknown" },
    { label: "Parent launched", value: o.launchDate ? formatDate(o.launchDate) : "Unknown" },
    { label: "Launch site", value: siteName(o.launchSite) ?? "Unknown" },
    { label: "Catalog number", value: String(o.id) },
    { label: "Designator", value: o.designator },
    {
      label: "Elements",
      value: age >= 0 ? `${formatAge(age)} old` : `dated ${formatAge(-age)} ahead`
    }
  ];
}
