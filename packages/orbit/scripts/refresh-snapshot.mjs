// Rebuilds data/snapshot.json, the fallback served when CelesTrak cannot be reached.
// Usage: pnpm --filter @repo/orbit data:refresh [folder with deb.json, rb.json and satcat.csv]
// With --publish <file> it writes the copy that the refresh-data workflow puts on the data branch.
// CelesTrak asks clients not to download the same data more than once every two hours.
import { mkdir, readFile, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { parseArgs } from "node:util";

import { buildPayload } from "../src/catalog.ts";

const BASE = "https://celestrak.org";
const SOURCES = {
  "deb.json": `${BASE}/NORAD/elements/gp.php?NAME=DEB&FORMAT=json`,
  "rb.json": `${BASE}/NORAD/elements/gp.php?NAME=R/B&FORMAT=json`,
  "satcat.csv": `${BASE}/pub/satcat.csv`
};
const { values, positionals } = parseArgs({
  options: { publish: { type: "string" } },
  allowPositionals: true
});
const [localDir] = positionals;
const TIMEOUT_MS = 300_000;
/** Far fewer objects than this means a truncated answer, which must not replace good data. */
const MIN_OBJECTS = 5000;

async function load(file) {
  if (localDir) {
    return readFile(path.join(localDir, file), "utf8");
  }
  const res = await fetch(SOURCES[file], { signal: AbortSignal.timeout(TIMEOUT_MS) });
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
const payload = buildPayload(
  records,
  parseSatcat(satcat),
  values.publish ? "celestrak" : "snapshot",
  fetchedAt.toISOString()
);
if (payload.rows.length < MIN_OBJECTS) {
  throw new Error(`CelesTrak returned only ${payload.rows.length} objects`);
}
const out = values.publish ?? path.join(import.meta.dirname, "../data/snapshot.json");
await mkdir(path.dirname(out), { recursive: true });
await writeFile(out, `${JSON.stringify(payload)}\n`);
console.log(`Wrote ${payload.rows.length} objects to ${out}`);
