// Bundle + render with Remotion (Node API). Temp files go to studio/.remotion-tmp (small system drives).
// Measures wall time, render fps and memory (node RSS peak + system memory in use peak) for honest benchmarks.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { CFG, P, STUDIO } from "./core.mjs";

let bundleCache = null;
const prepTemp = () => { fs.mkdirSync(P.tmp, { recursive: true }); process.env.TEMP = P.tmp; process.env.TMP = P.tmp; process.env.TMPDIR = P.tmp; };

/** keep public/ small: Remotion copies it into every bundle */
export const stagePublic = (keepEpisodeId) => {
  if (!fs.existsSync(P.publicEp)) return;
  for (const d of fs.readdirSync(P.publicEp)) if (d !== keepEpisodeId) fs.rmSync(path.join(P.publicEp, d), { recursive: true, force: true });
};

export const getBundle = async (log = () => {}) => {
  if (bundleCache) return bundleCache;
  prepTemp();
  const { bundle } = await import("@remotion/bundler");
  const t0 = Date.now();
  bundleCache = await bundle({ entryPoint: path.join(STUDIO, "src", "index.ts"), publicDir: path.join(STUDIO, "public"), outDir: path.join(P.tmp, "bundle"), onProgress: () => {} });
  log(`  bundled in ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  return bundleCache;
};

const memSampler = () => {
  let nodePeak = 0, sysPeak = 0;
  const base = os.totalmem() - os.freemem();
  const tick = () => { nodePeak = Math.max(nodePeak, process.memoryUsage().rss); sysPeak = Math.max(sysPeak, os.totalmem() - os.freemem()); };
  tick();
  const id = setInterval(tick, 500);
  return { stop: () => { clearInterval(id); tick(); return { nodeRssPeakMB: Math.round(nodePeak / 2 ** 20), systemUsedBeforeMB: Math.round(base / 2 ** 20), systemUsedPeakMB: Math.round(sysPeak / 2 ** 20), systemDeltaPeakMB: Math.round((sysPeak - base) / 2 ** 20), totalMB: Math.round(os.totalmem() / 2 ** 20) }; } };
};

export const renderVideo = async ({ plan, profile, out, gl = CFG.render.gl, concurrency, frameRange, log = () => {} }) => {
  stagePublic(plan.episodeId);
  const serveUrl = await getBundle(log);
  const { selectComposition, renderMedia } = await import("@remotion/renderer");
  const inputProps = { plan };
  const chromiumOptions = { gl };
  const composition = await selectComposition({ serveUrl, id: "DefenceShort", inputProps, chromiumOptions });
  fs.mkdirSync(path.dirname(out), { recursive: true });
  const mem = memSampler();
  const t0 = Date.now();
  let lastPct = -1;
  await renderMedia({
    serveUrl, composition, inputProps, codec: "h264", outputLocation: out, scale: profile.scale, crf: profile.crf, x264Preset: profile.x264Preset,
    concurrency: concurrency ?? profile.concurrency, chromiumOptions, audioCodec: "aac", pixelFormat: "yuv420p", colorSpace: "bt709", frameRange: frameRange ?? null,
    imageFormat: "jpeg", jpegQuality: 90, overwrite: true,
    onProgress: ({ progress }) => { const pct = Math.floor(progress * 10); if (pct !== lastPct) { lastPct = pct; log(`  ${pct * 10}%`); } },
  });
  const seconds = (Date.now() - t0) / 1000;
  const frames = frameRange ? frameRange[1] - frameRange[0] + 1 : composition.durationInFrames;
  return { out, seconds: +seconds.toFixed(1), frames, renderFps: +(frames / seconds).toFixed(2), realtimeFactor: +((frames / plan.fps) / seconds).toFixed(3), memory: mem.stop(), gl, concurrency: concurrency ?? profile.concurrency, scale: profile.scale };
};

export const renderStills = async ({ plan, profile, frames, outDir, gl = CFG.render.gl, log = () => {} }) => {
  stagePublic(plan.episodeId);
  const serveUrl = await getBundle(log);
  const { selectComposition, renderStill } = await import("@remotion/renderer");
  const inputProps = { plan };
  const composition = await selectComposition({ serveUrl, id: "DefenceShort", inputProps, chromiumOptions: { gl } });
  fs.mkdirSync(outDir, { recursive: true });
  const files = [];
  for (const f of frames) {
    const output = path.join(outDir, `frame_${String(f).padStart(5, "0")}.png`);
    await renderStill({ serveUrl, composition, inputProps, frame: Math.min(f, composition.durationInFrames - 1), output, scale: profile.scale, chromiumOptions: { gl }, overwrite: true });
    files.push(output);
  }
  return files;
};
