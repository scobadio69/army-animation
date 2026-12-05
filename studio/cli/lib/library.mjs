// Asset library: one JSON record per asset under studio/library/assets/<type>/<assetId>.json
import fs from "node:fs";
import path from "node:path";
import { P, readJson } from "./core.mjs";

const walk = (d) => fs.existsSync(d) ? fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => e.isDirectory() ? walk(path.join(d, e.name)) : e.name.endsWith(".json") ? [path.join(d, e.name)] : []) : [];

/** all library assets plus episode-local assets (productions/episodes/<id>/assets/*.json) when epDir is given */
export const loadLibrary = (epDir) => {
  const files = [...walk(P.library), ...(epDir ? walk(path.join(epDir, "assets")) : [])];
  const map = new Map();
  for (const f of files) {
    let a;
    try { a = readJson(f); } catch { continue; }
    if (a?.kind !== "asset") continue;
    if (map.has(a.assetId) && map.get(a.assetId).file.startsWith(P.library) && !f.startsWith(P.library)) {
      // episode-local version overrides the library copy only if newer
      if ((a.version ?? 1) <= (map.get(a.assetId).asset.version ?? 1)) continue;
    }
    map.set(a.assetId, { asset: a, file: f });
  }
  return map;
};

export const findAssets = (q, epDir) => {
  const terms = q.toLowerCase().split(/\s+/).filter(Boolean);
  return [...loadLibrary(epDir).values()].map(({ asset, file }) => {
    const hay = [asset.assetId, asset.displayName, asset.role, asset.service, asset.era, ...(asset.tags ?? [])].join(" ").toLowerCase();
    return { asset, file, score: terms.filter((t) => hay.includes(t)).length };
  }).filter((r) => r.score > 0).sort((a, b) => b.score - a.score);
};
