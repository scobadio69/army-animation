// ffmpeg/ffprobe helpers: probing, narration mix (optional music with sidechain ducking), loudness normalisation,
// and the DEMO PLACEHOLDER voice (Windows SAPI) used only for fictional fixtures — never for a real episode.
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { spawnSync } from "node:child_process";
import { CFG, IdsError, BLOCKED } from "./core.mjs";

export const run = (cmd, args, { allowFail = false, input } = {}) => {
  const r = spawnSync(cmd, args, { encoding: "utf8", maxBuffer: 64 * 1024 * 1024, input, windowsHide: true });
  if (r.error?.code === "ENOENT") throw new IdsError(`BLOCKED: '${cmd}' not found on PATH (install ffmpeg: winget install Gyan.FFmpeg)`, BLOCKED);
  if (r.status !== 0 && !allowFail) throw new IdsError(`${cmd} failed (${r.status}): ${(r.stderr || "").split("\n").slice(-8).join("\n")}`);
  return r;
};
export const has = (cmd) => { const r = spawnSync(cmd, ["-version"], { encoding: "utf8", windowsHide: true }); return !r.error && r.status === 0; };

export const probe = (file) => JSON.parse(run("ffprobe", ["-v", "error", "-show_format", "-show_streams", "-of", "json", file]).stdout);
export const durationOf = (file) => +probe(file).format.duration;

/** integrated loudness / true peak via ebur128 */
export const loudness = (file) => {
  const r = run("ffmpeg", ["-hide_banner", "-nostats", "-i", file, "-filter_complex", "ebur128=peak=true", "-f", "null", "-"], { allowFail: true });
  const s = r.stderr;
  const I = s.match(/Integrated loudness:[\s\S]*?I:\s*(-?[\d.]+|-inf)\s*LUFS/);
  const TP = s.match(/True peak:[\s\S]*?Peak:\s*(-?[\d.]+|-inf)\s*dBFS/);
  return { lufs: I ? parseFloat(I[1]) : null, truePeak: TP ? parseFloat(TP[1]) : null };
};

/**
 * narration.wav (+ optional licensed music, ducked under the voice) → mix.wav normalised to target LUFS/true peak.
 * The dry narration is kept untouched. Two-pass loudnorm for accuracy.
 */
export const mixEpisode = ({ narration, music, out, totalSec, cfg = CFG }) => {
  const a = cfg.audio;
  const inputs = ["-i", narration];
  let fc;
  if (music) {
    inputs.push("-stream_loop", "-1", "-i", music);
    fc = `[0:a]aresample=48000,apad=whole_dur=${totalSec.toFixed(3)},asplit=2[v][sc];` +
      `[1:a]aresample=48000,volume=${a.musicGainDb}dB,atrim=0:${totalSec.toFixed(3)},afade=t=out:st=${Math.max(0, totalSec - 2).toFixed(2)}:d=2[m];` +
      `[m][sc]sidechaincompress=threshold=0.03:ratio=${Math.max(2, a.duckDb / 2)}:attack=20:release=400[md];[v][md]amix=inputs=2:normalize=0[pre]`;
  } else {
    fc = `[0:a]aresample=48000,apad=whole_dur=${totalSec.toFixed(3)}[pre]`;
  }
  // pass 1: render the pre-mix and measure integrated loudness (EBU R128)
  fs.mkdirSync(path.dirname(out), { recursive: true });
  const pre = out.replace(/\.wav$/i, ".premix.wav");
  run("ffmpeg", ["-hide_banner", "-nostats", "-y", ...inputs, "-filter_complex", `${fc};[pre]atrim=0:${totalSec.toFixed(3)}[o]`, "-map", "[o]", "-ac", "2", "-c:a", "pcm_s16le", pre]);
  const L0 = loudness(pre);
  // pass 2: static gain to the target + a peak limiter with margin below the true-peak ceiling (keeps dynamics natural)
  const gain = L0.lufs !== null && isFinite(L0.lufs) ? a.targetLufs - L0.lufs : 0;
  const limit = Math.pow(10, (a.truePeakDb - 1.0) / 20).toFixed(4);
  run("ffmpeg", ["-hide_banner", "-nostats", "-y", "-i", pre, "-af", `volume=${gain.toFixed(2)}dB,alimiter=limit=${limit}:attack=5:release=60:level=false`, "-c:a", "pcm_s16le", out]);
  fs.rmSync(pre, { force: true });
  return { out, gainDb: +gain.toFixed(2), ...loudness(out) };
};

/**
 * DEMO PLACEHOLDER narration via Windows SAPI (English system voice reading romanised text — sounds wrong on purpose).
 * Only for fixtures: proves the audio→timing→render pipeline without a Cartesia key. Never publishable.
 */
export const demoPlaceholderNarration = ({ lines, epDir, sampleRate = 44100, lead = 0.3, gap = 0.35 }) => {
  if (!lines.length) throw new IdsError("the script has no lines yet");
  if (process.platform !== "win32") throw new IdsError("BLOCKED: the demo placeholder voice uses Windows SAPI; on other systems use `ids timing --estimate` and render silent", BLOCKED);
  const dir = path.join(epDir, "voice", "placeholder");
  fs.mkdirSync(dir, { recursive: true });
  const list = path.join(os.tmpdir(), `ids-sapi-${process.pid}.json`);
  fs.writeFileSync(list, JSON.stringify(lines.map((l, i) => ({ text: l.text, out: path.join(dir, `${String(i).padStart(3, "0")}.wav`) }))));
  const ps = `Add-Type -AssemblyName System.Speech; $s = New-Object System.Speech.Synthesis.SpeechSynthesizer; $s.Rate = 1;` +
    `$fmt = New-Object System.Speech.AudioFormat.SpeechAudioFormatInfo(${sampleRate}, [System.Speech.AudioFormat.AudioBitsPerSample]::Sixteen, [System.Speech.AudioFormat.AudioChannel]::Mono);` +
    `foreach ($j in (Get-Content -Raw -LiteralPath '${list.replace(/'/g, "''")}' | ConvertFrom-Json)) { $s.SetOutputToWaveFile($j.out, $fmt); $s.Speak($j.text) }; $s.SetOutputToNull()`;
  run("powershell", ["-NoProfile", "-NonInteractive", "-Command", ps]);
  fs.rmSync(list, { force: true });
  let t = lead;
  const timed = [];
  const parts = [];
  lines.forEach((l, i) => {
    const f = path.join(dir, `${String(i).padStart(3, "0")}.wav`);
    const d = durationOf(f);
    timed.push({ lineId: l.lineId, start: +t.toFixed(3), end: +(t + d).toFixed(3), words: [] });
    parts.push(f);
    t += d + (i < lines.length - 1 ? gap : 0);
  });
  // concat with silence gaps via ffmpeg
  const out = path.join(epDir, "voice", "narration.wav");
  const args = ["-hide_banner", "-nostats", "-y"];
  parts.forEach((f) => args.push("-i", f));
  const fc = parts.map((_, i) => `[${i}:a]aresample=${sampleRate},apad=pad_dur=${i < parts.length - 1 ? gap : 0}[a${i}]`).join(";") +
    `;anullsrc=r=${sampleRate}:cl=mono,atrim=0:${lead}[lead];[lead]${parts.map((_, i) => `[a${i}]`).join("")}concat=n=${parts.length + 1}:v=0:a=1[o]`;
  run("ffmpeg", [...args, "-filter_complex", fc, "-map", "[o]", "-ac", "1", "-c:a", "pcm_s16le", out]);
  const durationSec = durationOf(out);
  fs.writeFileSync(path.join(epDir, "voice", "timestamps.json"), JSON.stringify({ source: "demo_placeholder_measured_line_durations", sampleRate, durationSec, lines: timed }, null, 2));
  return { audioFile: out, durationSec, lines: timed };
};
