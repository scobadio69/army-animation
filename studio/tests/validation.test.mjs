// Schemas + semantic rules: fixtures pass; each integrity failure the brief names is caught.
import { test } from "node:test";
import assert from "node:assert/strict";
import { validateEpisode, validatePitchBatch, validateAsset } from "../cli/lib/validate.mjs";
import { loadLibrary } from "../cli/lib/library.mjs";
import { clone, fixtureBatch, fixtureEpisode, FIX_EP_DIR } from "./helpers.mjs";

const ep0 = fixtureEpisode(), b0 = fixtureBatch();
const errs = (r) => r.errors.join("\n");
const ep = (mut) => { const e = clone(ep0); mut(e); return validateEpisode(e, { epDir: FIX_EP_DIR }); };
const batch = (mut) => { const b = clone(b0); mut(b); return validatePitchBatch(b); };

test("fixtures validate", () => {
  assert.deepEqual(validatePitchBatch(b0).errors, []);
  assert.deepEqual(validateEpisode(ep0, { epDir: FIX_EP_DIR }).errors, []);
});

test("every library asset validates", () => {
  const lib = loadLibrary();
  assert.ok(lib.size >= 30);
  for (const { asset } of lib.values()) assert.deepEqual(validateAsset(asset).errors, [], asset.assetId);
});

test("exactly three pitches: 2 or 4 fail", () => {
  assert.match(errs(batch((b) => b.pitches.pop())), /must NOT have fewer than 3/);
  assert.match(errs(batch((b) => b.pitches.push(clone(b.pitches[0])))), /must NOT have more than 3/);
});

test("pitches need URLs, publication dates and confidence", () => {
  assert.ok(batch((b) => { delete b.pitches[0].sources[0].url; }).errors.length);
  assert.ok(batch((b) => { delete b.pitches[0].sources[0].publishedDate; }).errors.length);
  assert.ok(batch((b) => { delete b.pitches[0].confidence; }).errors.length);
  assert.ok(batch((b) => { b.pitches[0].sources[0].url = "not a url"; }).errors.length);
});

test("event date is required and kept separate from publication date", () => {
  assert.ok(batch((b) => { delete b.pitches[1].eventDate; }).errors.length);
  assert.ok(ep((e) => { delete e.eventDate.start; }).errors.length);
});

test("three distinct stories: duplicate subject fails", () => {
  assert.match(errs(batch((b) => { b.pitches[2].mainSubject.name = b.pitches[0].mainSubject.name; })), /share the main subject/);
});

test("'confirmed' needs two independent sources or one fully-read primary source", () => {
  const r = batch((b) => { const p = b.pitches[1]; p.claims[0].sourceIds = ["S02"]; });
  assert.match(errs(r), /'confirmed' needs two independent sources/);
  const r2 = batch((b) => { const p = b.pitches[1]; p.sources[1].derivedFrom = ["S01"]; p.sources[0].sourceClass = "reputable_news"; });
  assert.match(errs(r2), /'confirmed' needs two independent sources/);
});

test("claims resting only on unread snippets fail", () => {
  assert.match(errs(batch((b) => { for (const s of b.pitches[0].sources) s.fullyRead = false; })), /not fully read/);
});

test("Doval-style anecdote: a popular story must be audibly framed, never stated as fact", () => {
  // claim C08 is a 'popular_anecdote'; the line using it must carry framing
  assert.match(errs(ep((e) => { delete e.script.lines[10].framing; })), /popular_anecdote.*without framing/);
  // social-media-only support is allowed ONLY as a framed popular anecdote, never as confirmed
  const r = ep((e) => { e.research.sources.push({ sourceId: "S09", title: "Viral post", publisher: "Social platform", url: "https://example.invalid/post", publishedDate: "2020-01-01", accessedDate: "2026-12-05", sourceClass: "social_media", fullyRead: true, excerpt: "A widely shared retelling." }); e.research.claims.push({ claimId: "C09", text: "Widely repeated retelling", status: "confirmed", sourceIds: ["S09"] }); });
  assert.match(errs(r), /leads, not evidence/);
});

test("unverified / excluded claims can never be narrated", () => {
  assert.match(errs(ep((e) => { e.research.claims[1].status = "unverified"; })), /not allowed in narration/);
});

test("every factual line must map to the claim ledger", () => {
  assert.match(errs(ep((e) => { e.script.lines[3].claimIds = []; })), /factual line with no claimIds/);
});

test("fabricated quotes fail: a quote needs a fully-read source", () => {
  assert.match(errs(ep((e) => { e.script.lines[4].kind = "quote"; })), /quote needs quoteSourceId/);
  assert.equal(ep((e) => { e.script.lines[4].kind = "quote"; e.script.lines[4].quoteSourceId = "S01"; }).errors.length, 0);
});

test("person-led story requires a person reveal with designation and a credited image", () => {
  assert.match(errs(ep((e) => { e.reveal.mode = "memorial"; })), /requires reveal.mode 'person'/);
  assert.match(errs(ep((e) => { delete e.reveal.designationAtTime; })), /designationAtTime/);
  assert.match(errs(ep((e) => { delete e.reveal.image; })), /requires an image/);
  assert.ok(ep((e) => { delete e.reveal.image.credit; }).errors.length);
  assert.match(errs(ep((e) => { e.reveal.image.licence = "unknown"; })), /licence/);
  assert.match(errs(ep((e) => { e.reveal.image.aiGenerated = true; e.reveal.image.kind = "photograph"; })), /AI-generated reveal images are not used/);
  assert.match(errs(ep((e) => { e.reveal.image.aiGenerated = true; })), /AI-generated reveal images are not used/);
  // a real (non-fixture) person reveal should be a real photograph
  assert.ok(ep((e) => { delete e.fixture; }).warnings.some((w) => /find a real, licensed photograph/.test(w)));
});

test("em/en dashes in narration or on-screen text are flagged", () => {
  assert.ok(ep((e) => { e.script.lines[0].text += " — aur phir"; }).warnings.some((w) => /em\/en dash/.test(w)));
  assert.ok(!ep0 || !validateEpisode(ep0, { epDir: FIX_EP_DIR }).warnings.some((w) => /em\/en dash/.test(w)), "fixture has no dashes");
});

test("event story gets a group/place reveal (no person reveal required)", () => {
  const r = ep((e) => { e.focus = "event"; e.reveal = { mode: "group", lineId: "L12", name: "The relief team (fictional)", idLine: "Fictional group reveal", holdSeconds: 7, backdropEnvironment: "env_memorial" }; });
  assert.deepEqual(r.errors, []);
  const w = ep((e) => { e.focus = "event"; });
  assert.match(w.warnings.join("\n"), /single-person reveal/);
});

test("approval is mandatory before production", () => {
  assert.ok(ep((e) => { delete e.approval; }).errors.length);
  assert.ok(ep((e) => { e.approval.approvedBy = "agent"; }).errors.length);
});

test("duration outside 60-100 s fails once timing is measured", () => {
  const r = ep((e) => { e.voice = { provider: "cartesia", timingSource: "cartesia_word_timestamps", durationSec: 40 }; let t = 0.3; for (const l of e.script.lines) { l.start = t; l.end = t + 2.5; t += 2.85; } });
  assert.match(errs(r), /total runtime .* must be 60-100/);
  const r2 = ep((e) => { e.voice = { provider: "cartesia", timingSource: "cartesia_word_timestamps" }; let t = 0.3; for (const l of e.script.lines) { l.start = t; l.end = t + 9; t += 9.35; } });
  assert.match(errs(r2), /total runtime .* must be 60-100/);
});

test("hinglish scripts must be Roman script only (no Devanagari mixing)", () => {
  assert.match(errs(ep((e) => { e.script.lines[0].text += " देखो"; })), /Devanagari/);
});

test("unknown assets and unapproved assets block rendering", () => {
  assert.match(errs(ep((e) => { e.storyboard.shots[0].environment = "env_does_not_exist"; })), /not found in the library/);
});
