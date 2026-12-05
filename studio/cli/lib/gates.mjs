// Stage gates: what must be true before a stage may run. Each returns a list of blocking problems ([] = pass).
import fs from "node:fs";
import path from "node:path";
import { scriptHash, statusAtLeast } from "./core.mjs";
import { validateEpisode } from "./validate.mjs";

const SAFETY_KEYS = ["noAttackTimeline", "noWeaponDetail", "noTacticalDetail", "noFabricatedQuotes", "noGraphicContent", "reconstructionLabelled", "publicFigureContextOk", "noDehumanisingLanguage", "mapsCompliant", "musicAppropriate"];

export const safetyProblems = (ep) => {
  const s = ep.safetyReview;
  if (!s) return ["safetyReview missing — complete the 10-item review (safety-and-editorial-integrity.md §8)"];
  const out = SAFETY_KEYS.filter((k) => s[k] !== true).map((k) => `safetyReview.${k} is not true`);
  if (s.scriptHash !== scriptHash(ep)) out.push(`safetyReview.scriptHash is stale (current ${scriptHash(ep)}) — re-review, then run: ids review <episode.json> --reviewer "<name>"`);
  return out;
};

export const STAGES = ["script", "assets", "voice", "render-preview", "render-final", "deliver"];

export const gate = (ep, epDir, stage, opts = {}) => {
  if (!STAGES.includes(stage)) return [`unknown stage '${stage}' (one of ${STAGES.join(", ")})`];
  const out = [];
  if (!ep.approval || ep.approval.approvedBy !== "user") out.push("no recorded user approval — run `ids approve` with the user's own words");
  if (ep.status === "cancelled") out.push("episode is cancelled");
  const vstage = stage === "script" ? "script" : stage === "voice" ? "voice" : stage.startsWith("render") || stage === "deliver" ? "render" : "assets";
  const v = validateEpisode(ep, { epDir, stage: vstage });
  out.push(...v.errors);
  if (stage === "script") {
    if (ep.research.sources.length < 2) out.push("research needs at least two sources");
    if (!ep.research.claims.some((c) => c.central)) out.push("mark the central claim(s) in the ledger");
  }
  if (["voice", "render-final", "deliver"].includes(stage)) out.push(...safetyProblems(ep));
  if (stage === "render-final" || stage === "deliver") {
    if (ep.voice?.provider !== "cartesia") out.push(`final render needs Cartesia narration (voice.provider is '${ep.voice?.provider ?? "none"}')`);
    if (ep.voice?.timingSource !== "cartesia_word_timestamps" && !opts.allowEstimatedTiming) out.push("final render needs measured timing (voice.timingSource 'cartesia_word_timestamps'); pass --allow-estimated-timing only after checking sync by eye");
    if (!ep.qa?.preview?.passed) out.push("the preview must pass QA first (ids render --profile preview, then ids qa)");
    if (ep.fixture && !opts.allowFixture) out.push("this is a FICTIONAL fixture — final renders of fixtures are refused (use --allow-fixture for engine tests only)");
  }
  if (stage === "deliver") {
    if (!ep.qa?.final?.passed) out.push("final render must pass QA before delivery");
    if (!ep.render?.final?.file || !fs.existsSync(path.resolve(epDir, ep.render.final.file))) out.push("final render file missing");
    if (ep.fixture) out.push("fixtures are never delivered");
  }
  if (stage === "render-preview" && !statusAtLeast(ep, "storyboarded")) out.push(`status is '${ep.status}'; storyboard first`);
  return out;
};
