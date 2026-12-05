import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

export const STUDIO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
export const REPO = path.resolve(STUDIO, "..");
export const SKILL = path.join(REPO, ".agents", "skills", "india-defence-stories");
export const FIX = path.join(SKILL, "examples", "fictional-demo");
export const read = (f) => JSON.parse(fs.readFileSync(f, "utf8"));
export const clone = (o) => JSON.parse(JSON.stringify(o));
export const fixtureBatch = () => read(path.join(FIX, "pitch-batch.json"));
export const fixtureEpisode = () => read(path.join(FIX, "episode", "episode.json"));
export const FIX_EP_DIR = path.join(FIX, "episode");
export const tmpDir = (name) => fs.mkdtempSync(path.join(os.tmpdir(), `ids-${name}-`));

/** run the CLI with a controlled environment (no real Cartesia key unless given) */
export const ids = (args, { env = {}, productions } = {}) => {
  const e = { ...process.env, ...env };
  if (!("CARTESIA_API_KEY" in env)) delete e.CARTESIA_API_KEY;
  if (!("CARTESIA_VOICE_ID" in env)) delete e.CARTESIA_VOICE_ID;
  if (productions) e.IDS_PRODUCTIONS = productions;
  const r = spawnSync(process.execPath, [path.join(STUDIO, "cli", "ids.mjs"), ...args], { encoding: "utf8", env: e, cwd: REPO, windowsHide: true });
  return { code: r.status, out: (r.stdout || "") + (r.stderr || "") };
};
