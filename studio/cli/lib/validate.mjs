// JSON Schema validation (Ajv, draft 2020-12) plus the semantic rules the schemas cannot express:
// exactly-three distinct pitches, claim/source integrity, script→claim mapping, reveal rules, duration, timeline.
import fs from "node:fs";
import path from "node:path";
import Ajv2020 from "ajv/dist/2020.js";
import addFormats from "ajv-formats";
import { CFG, P, readJson, scriptHash, words } from "./core.mjs";
import { computeTimeline } from "./timeline.mjs";
import { lintEpisode } from "./lint.mjs";
import { loadLibrary } from "./library.mjs";
import { FOLLOW_MOVES, INTERIOR_KINDS } from "./plan.mjs";

/** hero-tent doorways (mirrors DOORWAY in src/scene/environments.ts): outside threshold and inside threshold */
const TENT_OUTSIDE = new Set(["tent_camp", "tent_camp_snow"]);
const DOOR_OUT = [0, -2.5], DOOR_IN = [0, 3.5];
const near = (p, q, r = 1.3) => Math.hypot(p[0] - q[0], p[1] - q[1]) <= r;

/** camera + continuity rules: follow moves track a real walker, inside<->outside cuts are motivated and match the
 *  doorway, screen direction is kept between follow shots, and big crane/aerial moves are not used inside a tent. */
export const checkContinuity = (ep, lib, E, W) => {
  const shots = ep.storyboard.shots;
  const kindOf = (s) => lib.get(s.environment)?.asset?.renderer?.params?.kind ?? null;
  const walker = (s) => {
    const a = typeof s.camera.focus === "number" ? s.actors[s.camera.focus] : s.actors.find((x) => x.walkTo);
    return a?.walkTo && Math.hypot(a.walkTo[0] - (a.x ?? 0), a.walkTo[1] - (a.z ?? 0)) > 0.05 ? a : null;
  };
  shots.forEach((s, i) => {
    const kind = kindOf(s), prev = shots[i - 1];
    if (FOLLOW_MOVES.has(s.camera.move)) {
      const a = typeof s.camera.focus === "number" ? s.actors[s.camera.focus] : null;
      if (!a) E.push(`shot ${s.shotId}: camera '${s.camera.move}' needs camera.focus = the index of the walking actor`);
      else if (!a.walkTo || Math.hypot(a.walkTo[0] - (a.x ?? 0), a.walkTo[1] - (a.z ?? 0)) < 0.05) E.push(`shot ${s.shotId}: camera '${s.camera.move}' follows actor ${s.camera.focus}, who has no walkTo (nothing to follow)`);
    }
    if (kind === "tent_interior" && ["aerial", "establish_glide", "crane_up"].includes(s.camera.move))
      W.push(`shot ${s.shotId}: '${s.camera.move}' inside a tent is squashed by the roof (the camera is held inside) — prefer static_creep, push_in, close_up or a follow move`);
    if (s.transition === "doorway" && !walker(s) && !(prev && walker(prev)))
      W.push(`shot ${s.shotId}: a doorway transition with nobody walking through looks unmotivated — give the character a walkTo to/from the door`);
    if (!prev) return;
    const pk = kindOf(prev);
    const inOut = (pk && kind) && INTERIOR_KINDS.has(pk) !== INTERIOR_KINDS.has(kind);
    const sameTent = (TENT_OUTSIDE.has(pk) && kind === "tent_interior") || (pk === "tent_interior" && TENT_OUTSIDE.has(kind));
    if (sameTent && s.transition !== "doorway")
      W.push(`shots ${prev.shotId} -> ${s.shotId}: inside <-> outside the same tent — set transition "doorway" on ${s.shotId} and walk the character through the door`);
    if (sameTent) {
      const goingIn = kind === "tent_interior", pw = walker(prev), sw = walker(s);
      const [outEnd, inStart] = goingIn ? [DOOR_OUT, DOOR_IN] : [DOOR_IN, DOOR_OUT];
      if (pw && !near(pw.walkTo, outEnd)) W.push(`shot ${prev.shotId}: the walker should end at the doorway [${outEnd}] before cutting ${goingIn ? "inside" : "outside"} (ends at [${pw.walkTo}])`);
      if (sw && !near([sw.x ?? 0, sw.z ?? 0], inStart)) W.push(`shot ${s.shotId}: the walker should start at the doorway [${inStart}] after the cut (starts at [${sw.x ?? 0},${sw.z ?? 0}])`);
    } else if (inOut && s.transition !== "doorway" && s.transition !== "dip" && s.transition !== undefined)
      W.push(`shots ${prev.shotId} -> ${s.shotId}: a hard cut between an interior and an exterior reads as a jump — use "dip" (new place) or "doorway" (walking through)`);
    if (FOLLOW_MOVES.has(s.camera.move) && prev.camera.move === "follow" && s.camera.move === "follow"
      && s.camera.side !== undefined && prev.camera.side !== undefined && s.camera.side !== prev.camera.side) {
      const a = walker(s), b = walker(prev);
      if (a && b && a.assetId === b.assetId) W.push(`shots ${prev.shotId} -> ${s.shotId}: the same walker flips screen direction (camera.side ${prev.camera.side} -> ${s.camera.side}) — keep the side to avoid crossing the line`);
    }
  });
};

let ajv;
const getAjv = () => {
  if (ajv) return ajv;
  ajv = new Ajv2020({ allErrors: true, strict: false });
  addFormats(ajv);
  for (const f of ["common", "pitch-batch", "episode", "asset"]) ajv.addSchema(readJson(path.join(P.schemas, `${f}.schema.json`)));
  return ajv;
};
const SCHEMA_ID = { "pitch-batch": "pitch-batch.schema.json", episode: "episode.schema.json", asset: "asset.schema.json" };
const schemaErrors = (kind, obj) => {
  const v = getAjv().getSchema(`https://india-defence-stories.local/schemas/${SCHEMA_ID[kind]}`);
  if (v(obj)) return [];
  return v.errors.map((e) => `schema: ${e.instancePath || "(root)"} ${e.message}${e.params?.allowedValues ? ` (${e.params.allowedValues.join(", ")})` : ""}${e.params?.additionalProperty ? ` '${e.params.additionalProperty}'` : ""}`);
};

const STRONG_SINGLE = new Set(["primary_official", "primary_record", "court_or_parliament"]);
const WEAK_CLASSES = new Set(["social_media", "secondary_aggregator", "reference_work"]);
const WEAK_STATUS = new Set(["attributed", "disputed", "single_source", "oral_history", "popular_anecdote"]);
const dupes = (arr) => arr.filter((x, i) => arr.indexOf(x) !== i);

/** claim/source integrity shared by pitches and episodes */
const checkClaims = (claims, sources, where, E, W) => {
  const src = Object.fromEntries(sources.map((s) => [s.sourceId, s]));
  for (const d of dupes(sources.map((s) => s.sourceId))) E.push(`${where}: duplicate sourceId ${d}`);
  for (const d of dupes(claims.map((c) => c.claimId))) E.push(`${where}: duplicate claimId ${d}`);
  for (const s of sources) {
    if (s.publishedDate === "unknown" && !s.dateNote) W.push(`${where} ${s.sourceId}: publishedDate unknown — add dateNote explaining why`);
    for (const d of s.derivedFrom ?? []) if (!src[d]) E.push(`${where} ${s.sourceId}: derivedFrom unknown source ${d}`);
  }
  for (const c of claims) {
    const cs = c.sourceIds.map((id) => src[id]);
    c.sourceIds.forEach((id, i) => { if (!cs[i]) E.push(`${where} ${c.claimId}: cites unknown source ${id}`); });
    const ok = cs.filter(Boolean);
    if (c.status === "excluded" || c.status === "unverified") continue;
    if (!ok.length) { E.push(`${where} ${c.claimId}: status '${c.status}' but no sources`); continue; }
    if (!ok.some((s) => s.fullyRead)) E.push(`${where} ${c.claimId}: rests only on sources not fully read (snippets don't count)`);
    if (ok.every((s) => WEAK_CLASSES.has(s.sourceClass)) && !["popular_anecdote", "attributed"].includes(c.status)) E.push(`${where} ${c.claimId}: supported only by ${[...new Set(ok.map((s) => s.sourceClass))].join("/")} — leads, not evidence`);
    if (c.status === "confirmed") {
      const independent = ok.filter((s) => !(s.derivedFrom ?? []).some((d) => c.sourceIds.includes(d)) && !WEAK_CLASSES.has(s.sourceClass));
      if (independent.length < 2 && !ok.some((s) => STRONG_SINGLE.has(s.sourceClass) && s.fullyRead)) E.push(`${where} ${c.claimId}: 'confirmed' needs two independent sources or one fully-read primary/official/court source — downgrade to well_supported/single_source or add a source`);
    }
    if (c.status === "single_source" && ok.length > 1) W.push(`${where} ${c.claimId}: marked single_source but cites ${ok.length} sources`);
  }
};

const sentences = (s) => s.split(/(?<=[.!?…])\s+(?=[\p{Lu}"“(])/u).filter((x) => x.trim().length > 3).length;

export const validatePitchBatch = (b, { contentLog } = {}) => {
  const E = schemaErrors("pitch-batch", b), W = [];
  if (E.length) return { errors: E, warnings: W };
  const ps = b.pitches;
  for (const d of dupes(ps.map((p) => p.pitchId))) E.push(`duplicate pitchId ${d}`);
  for (const d of dupes(ps.map((p) => p.rank))) E.push(`duplicate rank ${d}`);
  for (const d of dupes(ps.map((p) => p.mainSubject.name.trim().toLowerCase()))) E.push(`two pitches share the main subject '${d}' — the three must be distinct stories`);
  for (const d of dupes(ps.map((p) => p.workingTitle.trim().toLowerCase()))) E.push(`duplicate working title '${d}'`);
  if (new Set(ps.map((p) => p.storyType)).size === 1) W.push(`all three pitches are '${ps[0].storyType}' — aim for person / event / lesser-known variety (or explain in diversityNote)`);
  const score = (p) => Object.values(p.rankScores).reduce((a, x) => a + x, 0);
  const byRank = [...ps].sort((a, b) => a.rank - b.rank);
  for (let i = 1; i < 3; i++) if (score(byRank[i]) > score(byRank[i - 1])) W.push(`rank ${byRank[i].rank} scores higher (${score(byRank[i])}) than rank ${byRank[i - 1].rank} (${score(byRank[i - 1])}) — re-rank or adjust rankScores`);
  for (const p of ps) {
    const where = `pitch ${p.pitchId}`;
    if (!p.pitchId.startsWith(`P${b.batchId.slice(0, 10)}`)) E.push(`${where}: pitchId must start with P${b.batchId.slice(0, 10)}`);
    checkClaims(p.claims, p.sources, where, E, W);
    const credible = p.sources.filter((s) => !WEAK_CLASSES.has(s.sourceClass));
    if (credible.length < 2) E.push(`${where}: needs at least two credible sources (has ${credible.length}); research more or replace the pitch`);
    if (!p.claims.some((c) => c.central)) W.push(`${where}: mark the central claim(s) with central:true`);
    for (const c of p.claims.filter((c) => c.central)) if (WEAK_STATUS.has(c.status) && p.confidence === "high") W.push(`${where}: central claim ${c.claimId} is '${c.status}' but confidence is 'high'`);
    const n = sentences(p.synopsis);
    if (n < 4 || n > 6) W.push(`${where}: synopsis has ~${n} sentences (want 4-6)`);
    if (p.mainSubject.kind === "person" && p.reveal.type !== "person") W.push(`${where}: person-led story without a person reveal — explain in reveal.note`);
    if (p.slot === "substitute" && !p.substitutionNote) E.push(`${where}: slot 'substitute' requires substitutionNote`);
    if (contentLog) {
      const hit = contentLog.entries?.find((e) => e.subject?.toLowerCase() === p.mainSubject.name.toLowerCase());
      if (hit) W.push(`${where}: '${p.mainSubject.name}' already ${hit.state} on ${hit.date} — only re-pitch with a genuinely new sourced angle`);
    }
  }
  if (b.fixture) W.push("FIXTURE: this batch is fictional test data — never present it as real history");
  if (b.status === "selected" && !b.selection) E.push("status 'selected' requires selection {pitchId, userSaid, at}");
  return { errors: E, warnings: W };
};

export const validateEpisode = (ep, { epDir, stage } = {}) => {
  const E = schemaErrors("episode", ep), W = [];
  if (E.length) return { errors: E, warnings: W };
  const { sources, claims } = ep.research;
  checkClaims(claims, sources, "research", E, W);
  const claimBy = Object.fromEntries(claims.map((c) => [c.claimId, c]));
  const srcBy = Object.fromEntries(sources.map((s) => [s.sourceId, s]));
  const lines = ep.script.lines;
  for (const d of dupes(lines.map((l) => l.lineId))) E.push(`duplicate lineId ${d}`);
  for (const d of dupes(ep.storyboard.shots.map((s) => s.shotId))) E.push(`duplicate shotId ${d}`);
  const allText = lines.map((l) => l.text).join(" ");
  if (ep.language === "hinglish" && /[ऀ-ॿ]/.test(allText)) E.push("hinglish script contains Devanagari — Cartesia does not support mixing Devanagari with romanised Hindi; write Roman script only");
  // on-screen / spoken text style: no em or en dashes (they are also stripped at render time)
  const dashy = [...lines.map((l) => [`script ${l.lineId}`, l.text]), ...ep.storyboard.shots.filter((s) => s.onScreenText).map((s) => [`shot ${s.shotId} onScreenText`, s.onScreenText.text]),
    ["reveal.name", ep.reveal.name], ["reveal.idLine", ep.reveal.idLine], ["reveal.designationAtTime", ep.reveal.designationAtTime ?? ""], ...(ep.credits?.slateLines ?? []).map((t, i) => [`credits.slateLines[${i}]`, t])];
  for (const [where, t] of dashy) if (/[—–]/.test(t ?? "")) W.push(`${where}: uses an em/en dash; write a comma or a full stop instead`);
  for (const l of lines) {
    const where = `script ${l.lineId}`;
    for (const id of l.claimIds) if (!claimBy[id]) E.push(`${where}: unknown claim ${id}`);
    const used = l.claimIds.map((id) => claimBy[id]).filter(Boolean);
    if (l.kind !== "reveal" && !l.nonFactual && !used.length) E.push(`${where}: factual line with no claimIds (map it to the ledger, or set nonFactual:true if it states no fact)`);
    for (const c of used) {
      if (c.status === "excluded" || c.status === "unverified") E.push(`${where}: uses ${c.claimId} which is '${c.status}' — not allowed in narration`);
      if (WEAK_STATUS.has(c.status) && !l.framing) E.push(`${where}: uses ${c.claimId} ('${c.status}') without framing — set framing and make the attribution audible`);
    }
    if (l.kind === "quote") {
      const s = srcBy[l.quoteSourceId];
      if (!s) E.push(`${where}: quote needs quoteSourceId of a source containing the exact words`);
      else if (!s.fullyRead) E.push(`${where}: quote source ${s.sourceId} not fully read`);
    }
  }
  // reveal
  const r = ep.reveal, rl = lines.find((l) => l.lineId === r.lineId);
  if (!rl) E.push(`reveal.lineId ${r.lineId} is not a script line`);
  else if (lines.indexOf(rl) < lines.length - 2) W.push(`reveal line ${r.lineId} is not among the last two lines — the reveal should be the payoff`);
  if (ep.focus === "person") {
    if (r.mode !== "person") E.push("focus 'person' requires reveal.mode 'person' (mandatory identity reveal)");
    if (!r.designationAtTime) E.push("person reveal requires designationAtTime (rank/role at the time of the story)");
    if (!r.image) E.push("person reveal requires an image (licensed photograph or a disclosed illustration)");
  } else if (r.mode === "person") W.push("event/group story with a single-person reveal — only if the story genuinely centres on that person");
  if (r.image) {
    if (/unknown|unclear|tbd/i.test(r.image.licence)) E.push(`reveal image licence is '${r.image.licence}' — resolve it or use a disclosed illustration`);
    if (r.image.aiGenerated) E.push("AI-generated reveal images are not used: the reveal shows a real, licensed photograph (or, only when none exists, a hand-made illustration credited as such)");
    if (r.mode === "person" && r.image.kind !== "photograph" && !ep.fixture) W.push("person reveal uses an illustration: find a real, licensed photograph of the person (official release, archive, Wikimedia Commons with a clear licence) and use that");
    if (epDir && !fs.existsSync(path.resolve(epDir, r.image.file))) (stage && stage !== "script" ? E : W).push(`reveal image file not found: ${r.image.file}`);
  }
  // storyboard coverage
  const covered = new Set(ep.storyboard.shots.flatMap((s) => s.lineIds));
  for (const s of ep.storyboard.shots) for (const id of s.lineIds) if (!lines.some((l) => l.lineId === id)) E.push(`shot ${s.shotId}: unknown line ${id}`);
  if (ep.storyboard.shots.length) for (const l of lines) if (l.lineId !== r.lineId && !covered.has(l.lineId) && lines.indexOf(l) < lines.indexOf(rl ?? l)) W.push(`line ${l.lineId} is not listed in any shot (it plays over the previous shot)`);
  // library references
  const lib = loadLibrary(epDir);
  const refs = ep.storyboard.shots.flatMap((s) => [s.environment, ...s.actors.map((a) => a.assetId), ...(s.vehicles ?? []).map((v) => v.assetId), ...(s.props ?? []).map((p) => p.assetId), ...(s.crowd?.pool ?? [])]);
  if (r.backdropEnvironment) refs.push(r.backdropEnvironment);
  for (const id of new Set(refs)) {
    const a = lib.get(id)?.asset;
    if (!a) E.push(`asset ${id} not found in the library or episode assets/ (create a brief + asset record)`);
    else if (a.status !== "approved") (stage === "assets" || stage?.startsWith("render") ? E : W).push(`asset ${id} is '${a.status}' (must be approved before rendering)`);
  }
  for (const s of ep.storyboard.shots) for (const [i, a] of s.actors.entries()) {
    const as = lib.get(a.assetId)?.asset;
    if (as?.realness === "real_person" && as.realPerson?.likenessConfidence === "low") W.push(`shot ${s.shotId} actor ${i}: low-confidence real-person likeness — consider a non-identifying figure`);
  }
  // crowds: civilian crowd scenes carry no armed figures; distant-unrest scenes stay wide, labelled and community-neutral
  for (const s of ep.storyboard.shots) {
    const cr = s.crowd;
    if (!cr) continue;
    const pool = cr.pool.map((id) => lib.get(id)?.asset).filter(Boolean);
    const civilian = cr.context !== "parade" && cr.context !== "audience";
    if (civilian && pool.some((a) => a.renderer?.params?.outfit?.rifle)) E.push(`shot ${s.shotId}: armed figures are not allowed in a '${cr.context}' crowd`);
    if (cr.context === "unrest_distant") {
      if (pool.some((a) => (a.tags ?? []).includes("religious-dress"))) E.push(`shot ${s.shotId}: unrest crowds must not use religious-dress characters (never tie unrest to a community)`);
      if (s.camera.framing !== "wide" || !["establish_glide", "aerial", "static_creep", "crane_up"].includes(s.camera.move)) E.push(`shot ${s.shotId}: unrest is shown only wide and distant (framing 'wide'; establish_glide/aerial/static_creep/crane_up)`);
      if (!s.reconstruction) E.push(`shot ${s.shotId}: unrest crowd scenes must be labelled as reconstruction`);
    }
    const [x0, z0, x1, z1] = cr.area;
    if (x1 <= x0 || z1 <= z0) E.push(`shot ${s.shotId}: crowd.area must be [x0, z0, x1, z1] with x1 > x0 and z1 > z0`);
  }
  checkContinuity(ep, lib, E, W);
  // timeline + duration
  const tl = computeTimeline(ep);
  E.push(...tl.errors);
  const v = CFG.video;
  const durMsg = `total runtime ${tl.total.toFixed(1)} s (${tl.estimated ? "ESTIMATED from word count" : "from narration timing"}); must be ${v.minSeconds}-${v.maxSeconds} s`;
  if (tl.total < v.minSeconds || tl.total > v.maxSeconds) (tl.estimated ? W : E).push(durMsg);
  if (tl.revealSeconds < v.revealMinSeconds || tl.revealSeconds > v.revealMaxSeconds + 0.01) (tl.estimated ? W : E).push(`reveal lasts ${tl.revealSeconds.toFixed(1)} s; must be ${v.revealMinSeconds}-${v.revealMaxSeconds} s (adjust reveal.holdSeconds or the reveal line)`);
  // safety
  for (const h of lintEpisode(ep)) W.push(`lint ${h.where}: [${h.rule}] "${h.match}" — ${h.why}`);
  if (ep.safetyReview) {
    if (ep.safetyReview.scriptHash && ep.safetyReview.scriptHash !== scriptHash(ep)) W.push("safetyReview is stale (script/on-screen text changed since sign-off) — review again");
    const failed = Object.entries(ep.safetyReview).filter(([, x]) => x === false).map(([k]) => k);
    if (failed.length) W.push(`safetyReview has unresolved items: ${failed.join(", ")}`);
  }
  if (ep.fixture) W.push("FIXTURE: fictional test episode — never publish or present as history");
  return { errors: E, warnings: W, timeline: tl, info: { words: words(allText).length } };
};

export const validateAsset = (a) => {
  const E = schemaErrors("asset", a), W = [];
  if (E.length) return { errors: E, warnings: W };
  const prefix = { character: "chr_", environment: "env_", vehicle: "veh_", prop: "prp_", image: "img_", audio: "aud_" }[a.assetType];
  if (!a.assetId.startsWith(prefix)) E.push(`assetType ${a.assetType} requires id prefix ${prefix}`);
  if (a.assetType === "character" && !a.realness) E.push("character assets need realness (real_person / fictional / anonymous_composite / generic)");
  if (a.realness === "real_person" && !(a.realPerson?.referenceUrls?.length || a.realPerson?.referenceSourceIds?.length)) E.push("real_person character needs realPerson reference sources");
  if (a.provenance.origin === "ai_generated" && !(a.provenance.provider && a.provenance.prompt)) E.push("ai_generated asset must record provenance.provider and provenance.prompt");
  if (a.status === "approved" && /unknown|unclear/i.test(a.provenance.licence)) E.push("approved asset with unknown licence");
  if (a.status === "rejected" && !a.rejectionReason) W.push("rejected asset should record rejectionReason");
  return { errors: E, warnings: W };
};

export const validateFile = (file, opts = {}) => {
  const obj = readJson(file);
  const kind = obj.kind;
  if (kind === "pitch-batch") return { kind, ...validatePitchBatch(obj, opts) };
  if (kind === "episode") return { kind, ...validateEpisode(obj, { epDir: path.dirname(path.resolve(file)), ...opts }) };
  if (kind === "asset") return { kind, ...validateAsset(obj) };
  return { kind: kind ?? "unknown", errors: [`unknown document kind '${kind}' (expected pitch-batch, episode or asset)`], warnings: [] };
};
