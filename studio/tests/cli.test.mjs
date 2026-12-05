// End-to-end CLI behaviour in an isolated productions folder: present → stop → approve → gates → blocked TTS.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { FIX, ids, read, tmpDir } from "./helpers.mjs";

const prod = tmpDir("prod");
const batchFile = path.join(prod, "pitches", "2026-12-05-fixture", "pitch-batch.json");
fs.mkdirSync(path.dirname(batchFile), { recursive: true });
const b = read(path.join(FIX, "pitch-batch.json"));
b.status = "draft";
fs.writeFileSync(batchFile, JSON.stringify(b, null, 2));

test("pitches:new creates a skeleton of exactly three pitches that does not validate until researched", () => {
  const r = ids(["pitches:new", "--date", "2026-12-06"], { productions: prod });
  assert.equal(r.code, 0, r.out);
  const f = path.join(prod, "pitches", "2026-12-06", "pitch-batch.json");
  assert.equal(read(f).pitches.length, 3);
  assert.equal(ids(["validate", f], { productions: prod }).code, 1);
});

test("approve refuses before the batch has been presented to the user", () => {
  const r = ids(["approve", batchFile, "1", "--user-said", "1"], { productions: prod });
  assert.notEqual(r.code, 0);
  assert.match(r.out, /present it first/);
});

test("present shows exactly three pitches with sources and ends with the question (then stops)", () => {
  const r = ids(["present", batchFile], { productions: prod });
  assert.equal(r.code, 0, r.out);
  assert.equal((r.out.match(/^### \d\. /gm) ?? []).length, 3);
  assert.match(r.out, /https:\/\/example\.invalid\//);
  assert.match(r.out, /Confidence:/);
  assert.match(r.out.trim(), /Which one should I make — 1, 2 or 3\? \(Or ask me to revise or replace a pitch\.\)$/);
  assert.equal(read(batchFile).status, "awaiting_selection");
});

test("approve requires the user's own words", () => {
  const r = ids(["approve", batchFile, "1"], { productions: prod });
  assert.equal(r.code, 2);
  assert.match(r.out, /--user-said is required/);
});

let epFile;
test("selection creates the episode: manifest, dossier and script templates; batch records the choice", () => {
  const r = ids(["approve", batchFile, "1", "--user-said", "Let's do 1", "--episode-id", "test-snow"], { productions: prod });
  assert.equal(r.code, 0, r.out);
  epFile = path.join(prod, "episodes", "test-snow", "episode.json");
  const ep = read(epFile);
  assert.equal(ep.approval.userSaid, "Let's do 1");
  assert.equal(ep.approval.approvedBy, "user");
  assert.equal(ep.focus, "person");
  assert.equal(ep.reveal.mode, "person");
  assert.ok(ep.research.claims.length >= 2 && ep.research.sources.length >= 2);
  assert.ok(fs.existsSync(path.join(prod, "episodes", "test-snow", "dossier.md")));
  assert.ok(fs.existsSync(path.join(prod, "episodes", "test-snow", "SCRIPT.md")));
  const bb = read(batchFile);
  assert.equal(bb.status, "selected"); assert.equal(bb.selection.episodeId, "test-snow");
  assert.ok(!fs.existsSync(path.join(prod, "content-log.json")), "fixtures must not enter the content log");
});

test("a fresh episode cannot skip ahead: script gate fails until the script exists", () => {
  const r = ids(["gate", epFile, "script"], { productions: prod });
  assert.equal(r.code, 1);
  assert.match(r.out, /reveal.lineId L99 is not a script line/);
});

let demoFile;
test("demo fixture: render-preview gate passes; final render of a fixture is refused", () => {
  assert.equal(ids(["demo"], { productions: prod }).code, 0);
  demoFile = path.join(prod, "episodes", "fixture-snowbound-village", "episode.json");
  assert.equal(ids(["gate", demoFile, "render-preview"], { productions: prod }).code, 0);
  const r = ids(["gate", demoFile, "render-final"], { productions: prod });
  assert.equal(r.code, 1);
  assert.match(r.out, /Cartesia narration/);
  assert.match(r.out, /FICTIONAL fixture/);
});

test("Cartesia TTS without a key exits 3 (BLOCKED), records the blocker, and offers the manual fallback", () => {
  const r = ids(["tts", demoFile], { productions: prod });
  assert.equal(r.code, 3, r.out);
  assert.match(r.out, /BLOCKED: CARTESIA_API_KEY is not set/);
  assert.match(r.out, /Manual fallback/);
  assert.ok(read(demoFile).blockers.some((x) => x.stage === "voice"));
});

test("the placeholder voice is refused for real (non-fixture) episodes", () => {
  const real = read(epFile); delete real.fixture; fs.writeFileSync(epFile, JSON.stringify(real, null, 2));
  const r = ids(["tts", epFile, "--demo-placeholder"], { productions: prod });
  assert.notEqual(r.code, 0);
  assert.match(r.out, /only allowed for fictional fixtures/);
});

test("editing the script invalidates the safety review", () => {
  const ep = read(demoFile);
  ep.script.lines[0].text = "Ek gaon, chaaron taraf barf. Phir kya hua?";
  fs.writeFileSync(demoFile, JSON.stringify(ep, null, 2));
  const r = ids(["gate", demoFile, "voice"], { productions: prod });
  assert.equal(r.code, 1);
  assert.match(r.out, /scriptHash is stale/);
});
