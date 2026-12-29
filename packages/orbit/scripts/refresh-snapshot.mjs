// Rebuilds data/snapshot.json, the fallback served when CelesTrak cannot be reached.
// Usage: pnpm --filter @repo/orbit data:refresh [folder with deb.json, rb.json and satcat.csv]
// CelesTrak asks clients not to download the same data more than once every two hours.
import { mkdir, readFile, stat, writeFile } from "node:fs/promises";
import path from "node:path";

import { buildPayload } from "../src/catalog.ts";

const BASE = "https://celestrak.org";
const SOURCES = {
  "deb.json": `${BASE}/NORAD/elements/gp.php?NAME=DEB&FORMAT=json`,
  "rb.json": `${BASE}/NORAD/elements/gp.php?NAME=R/B&FORMAT=json`,
  "satcat.csv": `${BASE}/pub/satcat.csv`
};
const localDir = process.argv[2];

async function load(file) {
  if (localDir) {
    return readFile(path.join(localDir, file), "utf8");
  }
  const res = await fetch(SOURCES[file]);
  if (!res.ok) {
    throw new Error(`${file}: CelesTrak answered ${res.status}`);
  }
  return res.text();
}

// Names never contain commas, so the SATCAT needs no quoted-field handling; the check below guards that.
function parseSatcat(csv) {
  const [header, ...lines] = csv.trim().split(/\r?\n/);
  const cols = header.split(",");
  const at = (name) => cols.indexOf(name);
  const facts = new Map();
  for (const line of lines) {
    const c = line.split(",");
    if (c.length !== cols.length) {
      throw new Error(`Unexpected SATCAT line: ${line}`);
    }
    facts.set(Number(c[at("NORAD_CAT_ID")]), {
      owner: c[at("OWNER")] || null,
      launchDate: c[at("LAUNCH_DATE")] || null,
      launchSite: c[at("LAUNCH_SITE")] || null,
      rcs: c[at("RCS")] ? Number(c[at("RCS")]) : null
    });
  }
  return facts;
}

const [deb, rb, satcat] = await Promise.all(Object.keys(SOURCES).map(load));
const records = [...JSON.parse(rb), ...JSON.parse(deb)];
// Some epochs lie in the future, so the download time cannot be inferred from the elements.
const fetchedAt = localDir ? (await stat(path.join(localDir, "deb.json"))).mtime : new Date();
const payload = buildPayload(records, parseSatcat(satcat), "snapshot", fetchedAt.toISOString());
const out = path.join(import.meta.dirname, "../data/snapshot.json");
await mkdir(path.dirname(out), { recursive: true });
await writeFile(out, `${JSON.stringify(payload)}\n`);
console.log(`Wrote ${payload.rows.length} objects to ${out}`);
