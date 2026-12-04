// Report per-route first-load client JS from a Turbopack production build.
//
// Turbopack (Next 16 default) does not print the Size / First Load JS table that
// webpack did, and its chunk names are hashed. Instead we read each route's
// client-reference manifest (emitted under .next/server/app/**) to find the
// chunks a route's client components reference, add the shared runtime chunks,
// and sum their uncompressed sizes.
//
// Usage: node scripts/report-bundle.mjs
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import zlib from "node:zlib";

const nextDir = path.join(process.cwd(), ".next");

function readJson(name) {
  return JSON.parse(fs.readFileSync(path.join(nextDir, name), "utf8"));
}

const buildManifest = readJson("build-manifest.json");
const shared = [...(buildManifest.polyfillFiles ?? []), ...(buildManifest.rootMainFiles ?? [])];

const rawCache = new Map();
const gzipCache = new Map();

function fileFor(chunkPath) {
  return path.join(nextDir, chunkPath.replace(/^\/_next\//, ""));
}

/** Uncompressed bytes of a chunk path like "/_next/static/chunks/abc.js". */
function sizeOf(chunkPath) {
  if (rawCache.has(chunkPath)) return rawCache.get(chunkPath);
  let bytes = 0;
  try {
    bytes = fs.statSync(fileFor(chunkPath)).size;
  } catch {
    bytes = 0;
  }
  rawCache.set(chunkPath, bytes);
  return bytes;
}

/** Gzipped bytes (approximate over-the-wire size). */
function gzipSizeOf(chunkPath) {
  if (gzipCache.has(chunkPath)) return gzipCache.get(chunkPath);
  let bytes = 0;
  try {
    bytes = zlib.gzipSync(fs.readFileSync(fileFor(chunkPath))).length;
  } catch {
    bytes = 0;
  }
  gzipCache.set(chunkPath, bytes);
  return bytes;
}

function findManifests(dir) {
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...findManifests(p));
    else if (entry.name === "page_client-reference-manifest.js") out.push(p);
  }
  return out;
}

const appDir = path.join(nextDir, "server", "app");
if (!fs.existsSync(appDir)) {
  console.error("No .next/server/app — run `npm run build` first.");
  process.exit(1);
}

const rows = [];
for (const file of findManifests(appDir)) {
  const context = {};
  try {
    new vm.Script(fs.readFileSync(file, "utf8")).runInNewContext(context, { timeout: 2000 });
  } catch {
    continue;
  }
  const manifest = context.__RSC_MANIFEST ?? {};
  const chunks = new Set(shared);
  for (const entry of Object.values(manifest)) {
    for (const mod of Object.values(entry?.clientModules ?? {})) {
      if (mod?.async === true) continue; // lazy chunks are not part of first load
      for (const c of mod?.chunks ?? []) chunks.add(c);
    }
  }
  let bytes = 0;
  let gz = 0;
  for (const c of chunks) {
    bytes += sizeOf(c);
    gz += gzipSizeOf(c);
  }
  const routeKey = Object.keys(manifest)[0] ?? file;
  const route = routeKey.endsWith("/page") ? routeKey.slice(0, -5) : routeKey;
  rows.push({ route: route || "/", kb: bytes / 1024, gzipKb: gz / 1024 });
}

rows.sort((a, b) => b.kb - a.kb);
const allChunks = fs
  .readdirSync(path.join(nextDir, "static", "chunks"))
  .filter((f) => f.endsWith(".js"));
const totalRaw = allChunks.reduce((sum, f) => sum + sizeOf(`/_next/static/chunks/${f}`), 0);
const totalGz = allChunks.reduce((sum, f) => sum + gzipSizeOf(`/_next/static/chunks/${f}`), 0);

console.log("route".padEnd(24) + "first-load raw KB".padStart(20) + "first-load gzip KB".padStart(24));
console.log("-".repeat(68));
for (const r of rows) {
  console.log(r.route.padEnd(24) + r.kb.toFixed(1).padStart(20) + r.gzipKb.toFixed(1).padStart(24));
}
console.log("-".repeat(68));
console.log(
  "total client JS (all chunks): " + (totalRaw / 1024).toFixed(1) + " KB raw / " + (totalGz / 1024).toFixed(1) + " KB gzip"
);
