// Technical QA of a rendered MP4: format, size, fps, duration, audio, loudness, black/frozen segments,
// reveal frame + contact sheet for the human check. Writes qa.json + QA_REPORT.md. Measured values only.
import fs from "node:fs";
import path from "node:path";
import { CFG } from "./core.mjs";
import { loudness, probe, run } from "./audio.mjs";

export const qaVideo = ({ file, plan, profileName, outDir, cfg = CFG }) => {
  fs.mkdirSync(outDir, { recursive: true });
  const checks = [];
  const add = (name, pass, value, expect, severity = "error") => checks.push({ name, pass: !!pass, value, expect, severity: pass ? "ok" : severity });
  const pr = probe(file);
  const v = pr.streams.find((s) => s.codec_type === "video"), a = pr.streams.find((s) => s.codec_type === "audio");
  const scale = cfg.render.profiles[profileName]?.scale ?? 1;
  const W = Math.round(cfg.video.width * scale), H = Math.round(cfg.video.height * scale);
  const dur = +pr.format.duration;
  add("video codec", v?.codec_name === "h264", v?.codec_name, "h264");
  add("resolution", v && v.width === W && v.height === H, v ? `${v.width}x${v.height}` : null, `${W}x${H} (${profileName}; final = 1080x1920)`);
  add("aspect 9:16", v && Math.abs(v.width / v.height - 9 / 16) < 0.002, v ? (v.width / v.height).toFixed(4) : null, "0.5625");
  add("frame rate", v?.r_frame_rate === `${cfg.video.fps}/1`, v?.r_frame_rate, `${cfg.video.fps}/1`);
  add("pixel format", v?.pix_fmt === "yuv420p", v?.pix_fmt, "yuv420p");
  add("duration in range", dur >= cfg.video.minSeconds - 0.05 && dur <= cfg.video.maxSeconds + 0.05, +dur.toFixed(2), `${cfg.video.minSeconds}-${cfg.video.maxSeconds} s`);
  add("duration matches plan", Math.abs(dur - plan.durationInFrames / plan.fps) < 0.25, +dur.toFixed(2), +(plan.durationInFrames / plan.fps).toFixed(2));
  const revealSec = (plan.reveal.to - plan.reveal.from) / plan.fps;
  add("reveal length", revealSec >= cfg.video.revealMinSeconds - 0.01 && revealSec <= cfg.video.revealMaxSeconds + 0.01, +revealSec.toFixed(2), `${cfg.video.revealMinSeconds}-${cfg.video.revealMaxSeconds} s`);
  if (plan.audio) {
    add("audio stream", !!a, a?.codec_name ?? null, "aac");
    if (a) {
      const L = loudness(file);
      const final = profileName !== "preview";
      add("integrated loudness", L.lufs !== null && Math.abs(L.lufs - cfg.audio.targetLufs) <= 2, L.lufs, `${cfg.audio.targetLufs} ±2 LUFS`, final ? "error" : "warn");
      add("true peak", L.truePeak !== null && L.truePeak <= cfg.audio.truePeakDb + 0.5, L.truePeak, `≤ ${cfg.audio.truePeakDb} dBTP (+0.5 tolerance)`, final ? "error" : "warn");
      const sd = run("ffmpeg", ["-hide_banner", "-nostats", "-i", file, "-af", "silencedetect=n=-45dB:d=2.5", "-f", "null", "-"], { allowFail: true }).stderr;
      const narrEnd = Math.max(...plan.captions.map((c) => c.to), plan.reveal.from) / plan.fps - 1.0; // last spoken word, not the reveal tail
      const gaps = [...sd.matchAll(/silence_start: ([\d.]+)[\s\S]*?silence_end: ([\d.]+)/g)].map((m) => [+m[1], +m[2]]).filter(([s]) => s < narrEnd);
      add("no long silences during narration", gaps.length === 0, gaps.map(([s, e]) => `${s.toFixed(1)}-${e.toFixed(1)}s`).join(", ") || "none", "no silence ≥ 2.5 s before the slate", "warn");
    }
  } else add("audio stream", false, "none", "narration audio (silent drafts are previews only)", profileName === "preview" ? "warn" : "error");
  const bd = run("ffmpeg", ["-hide_banner", "-nostats", "-i", file, "-vf", "blackdetect=d=0.4:pix_th=0.04", "-an", "-f", "null", "-"], { allowFail: true }).stderr;
  const blacks = [...bd.matchAll(/black_start:([\d.]+) black_end:([\d.]+)/g)].map((m) => `${(+m[1]).toFixed(1)}-${(+m[2]).toFixed(1)}s`);
  add("no black segments", blacks.length === 0, blacks.join(", ") || "none", "none ≥ 0.4 s");
  const fd = run("ffmpeg", ["-hide_banner", "-nostats", "-i", file, "-vf", "freezedetect=n=0.001:d=3.5", "-an", "-f", "null", "-"], { allowFail: true }).stderr;
  const slateStart = plan.slate.from / plan.fps;
  const frozen = [...fd.matchAll(/freeze_start: ([\d.]+)[\s\S]*?freeze_end: ([\d.]+)/g)].filter((m) => +m[1] < slateStart - 0.2).map((m) => `${(+m[1]).toFixed(1)}-${(+m[2]).toFixed(1)}s`); // the static source slate is allowed
  add("no frozen picture", frozen.length === 0, frozen.join(", ") || "none", "no freeze ≥ 3.5 s", "warn");
  // human-check artefacts
  const revealT = Math.min(dur - 0.1, (plan.reveal.from + 24) / plan.fps);
  const revealPng = path.join(outDir, "reveal.png"), sheet = path.join(outDir, "contact_sheet.png");
  run("ffmpeg", ["-hide_banner", "-loglevel", "error", "-y", "-ss", revealT.toFixed(2), "-i", file, "-frames:v", "1", revealPng]);
  run("ffmpeg", ["-hide_banner", "-loglevel", "error", "-y", "-i", file, "-vf", `fps=12/${dur.toFixed(2)},scale=270:-2,tile=4x3:padding=6:color=0x1b1420`, "-frames:v", "1", sheet]);
  const passed = checks.every((c) => c.pass || c.severity === "warn");
  const result = { file, profile: profileName, at: new Date().toISOString(), passed, checks, artefacts: { revealPng, contactSheet: sheet },
    humanChecks: ["Watch the whole video with sound", "Captions match narration and stay inside the safe area", "Reveal: a real, licensed photograph of the right person (not AI-generated), correct name, period-correct designation, credit visible", "No unsafe detail on screen (timelines, routes, weapon models, tactics, graphic content)", "Sources slate states the scenes are illustrative reconstructions; no em/en dashes in on-screen text"] };
  fs.writeFileSync(path.join(outDir, "qa.json"), JSON.stringify(result, null, 2));
  const md = [`# QA report — ${plan.title}`, "", `- File: \`${path.basename(file)}\` (${profileName})`, `- Result: **${passed ? "PASS" : "FAIL"}** (automated checks)`, `- Checked: ${result.at}`, "",
    "| Check | Result | Measured | Expected |", "|---|---|---|---|",
    ...checks.map((c) => `| ${c.name} | ${c.pass ? "✅" : c.severity === "warn" ? "⚠️" : "❌"} | ${c.value ?? "—"} | ${c.expect} |`), "",
    "## Human checks (required before publishing)", ...result.humanChecks.map((h) => `- [ ] ${h}`), "",
    `Artefacts: \`reveal.png\`, \`contact_sheet.png\` in this folder.`, ""].join("\n");
  fs.writeFileSync(path.join(outDir, "QA_REPORT.md"), md);
  return result;
};
