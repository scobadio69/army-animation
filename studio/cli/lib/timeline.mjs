// Episode timeline: narration [0, D] → shots (each starts with its first line) → reveal card (from the reveal line
// to max(D + tail, revealStart + hold)) → source slate. Pure function of episode.json (+ optional word timings).
import { CFG, words } from "./core.mjs";

export const DEFAULT_WPS = { hinglish: 2.5, hindi: 2.4, english: 2.6 };

/** returns per-line {start,end}; uses stored times if every line has them, else estimates from word counts */
export const lineTimes = (ep) => {
  const lines = ep.script.lines;
  const timed = lines.length > 0 && lines.every((l) => typeof l.start === "number" && typeof l.end === "number");
  if (timed) return { timed, estimated: ep.voice?.timingSource === "estimated", times: lines.map((l) => ({ lineId: l.lineId, start: l.start, end: l.end })) };
  const wps = ep.script.wordsPerSecond ?? DEFAULT_WPS[ep.language] ?? 2.5;
  let t = 0.3;
  const times = lines.map((l) => { const d = Math.max(0.8, words(l.text).length / wps); const r = { lineId: l.lineId, start: t, end: t + d }; t += d + 0.35; return r; });
  return { timed: false, estimated: true, times };
};

export const computeTimeline = (ep, cfg = CFG) => {
  const v = cfg.video;
  const { timed, estimated, times } = lineTimes(ep);
  const byId = Object.fromEntries(times.map((t) => [t.lineId, t]));
  const lastEnd = times.length ? Math.max(...times.map((t) => t.end)) : 0;
  const D = Math.max(ep.voice?.durationSec ?? 0, lastEnd);
  const revealLine = byId[ep.reveal?.lineId];
  const revealStart = revealLine ? revealLine.start : D;
  const hold = ep.reveal?.holdSeconds ?? 7;
  const revealEnd = Math.max(D + v.tailSeconds, revealStart + hold);
  const slateSeconds = ep.credits?.slateSeconds ?? 2.5;
  const total = revealEnd + slateSeconds;
  const shots = [];
  const errors = [];
  ep.storyboard.shots.forEach((s, i) => {
    const starts = s.lineIds.map((id) => byId[id]?.start).filter((x) => typeof x === "number");
    if (!starts.length) { errors.push(`shot ${s.shotId}: none of its lineIds exist`); return; }
    shots.push({ shotId: s.shotId, start: i === 0 ? 0 : Math.min(...starts), index: i });
  });
  for (let i = 0; i < shots.length; i++) {
    shots[i].end = i + 1 < shots.length ? shots[i + 1].start : revealStart;
    if (shots[i].end <= shots[i].start) errors.push(`shot ${shots[i].shotId}: starts at ${shots[i].start.toFixed(2)} s but the next shot/reveal starts at ${shots[i].end.toFixed(2)} s (order shots by their first line)`);
  }
  return { timed, estimated, lines: times, narrationEnd: D, revealStart, revealEnd, revealSeconds: revealEnd - revealStart, slateStart: revealEnd, total, shots, errors };
};
