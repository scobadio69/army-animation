// Safety lint, flag geometry, low-spec render defaults, timeline + plan.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { lintText, lintEpisode } from "../cli/lib/lint.mjs";
import { computeTimeline } from "../cli/lib/timeline.mjs";
import { buildPlan, captionChunks } from "../cli/lib/plan.mjs";
import { CFG } from "../cli/lib/core.mjs";
import { flagGeometry, FLAG_COLORS } from "../src/engine/flag.ts";
import { clone, fixtureEpisode, FIX_EP_DIR, STUDIO } from "./helpers.mjs";

test("lint catches attack timelines, weapon models, tactics, graphic content and invented dialogue", () => {
  const rules = (s) => lintText(s).map((h) => h.rule);
  assert.ok(rules("Raat 11:45 baje team andar gayi").includes("clock-time"));
  assert.ok(rules("unke paas AK-47 thi").includes("weapon-model"));
  assert.ok(rules("unhone entry point se breach kiya").includes("tactics"));
  assert.ok(rules("har taraf khoon tha").includes("graphic"));
  assert.ok(rules('Major ne kaha, "aage badho"').includes("dialogue-marker"));
  assert.deepEqual(rules("Barf gehri thi aur hawa tez thi."), []);
});

test("a sourced quote line does not trip the dialogue rule; the fixture is clean", () => {
  const ep = clone(fixtureEpisode());
  ep.script.lines[4] = { ...ep.script.lines[4], kind: "quote", quoteSourceId: "S01", text: '"Hum pahunch gaye," report mein likha hai.' };
  assert.equal(lintEpisode(ep).filter((h) => h.rule === "dialogue-marker").length, 0);
  assert.deepEqual(lintEpisode(fixtureEpisode()), []);
});

test("Indian flag geometry: 2:3, equal bands in order, navy 24-spoke chakra 3/4 of the white band", () => {
  const f = flagGeometry(300);
  assert.equal(f.width / f.height, 1.5);
  assert.deepEqual(f.bands.map((b) => b.color), [FLAG_COLORS.saffron, FLAG_COLORS.white, FLAG_COLORS.green]);
  assert.ok(f.bands.every((b) => Math.abs(b.h - 100) < 1e-9));
  assert.equal(f.chakra.spokes.length, 24);
  assert.ok(Math.abs(f.chakra.r * 2 - 0.75 * 100) < 1e-9);
  assert.deepEqual([f.chakra.cx, f.chakra.cy], [225, 150]);
  const step = f.chakra.spokes[1].angle - f.chakra.spokes[0].angle;
  assert.ok(Math.abs(step - (2 * Math.PI) / 24) < 1e-12);
  assert.equal(FLAG_COLORS.navy, "#000080");
});

test("native 9:16 1080x1920 @ 30 fps; preview profile is 540x960", () => {
  assert.deepEqual([CFG.video.width, CFG.video.height, CFG.video.fps], [1080, 1920, 30]);
  assert.equal(CFG.render.profiles.preview.scale, 0.5);
  assert.equal(CFG.render.profiles.final.scale, 1);
});

test("renderer has no shadows, post-processing or lights by default", () => {
  const files = fs.readdirSync(path.join(STUDIO, "src"), { recursive: true }).filter((f) => /\.(ts|tsx)$/.test(f)).map((f) => path.join(STUDIO, "src", f));
  const src = files.filter((f) => !f.endsWith("toon.ts")).map((f) => fs.readFileSync(f, "utf8").replace(/\/\/.*$/gm, "")).join("\n"); // code only, not comments
  assert.doesNotMatch(src, /postprocessing|EffectComposer|castShadow|receiveShadow|shadows[=\s{]|SSAO|Bloom|DepthOfField/);
  assert.doesNotMatch(src, /<(ambientLight|directionalLight|pointLight|spotLight|hemisphereLight)/);
  assert.doesNotMatch(src, /MeshStandardMaterial|MeshPhysicalMaterial|MeshToonMaterial/);
  const pkg = JSON.parse(fs.readFileSync(path.join(STUDIO, "package.json"), "utf8"));
  assert.ok(!("postprocessing" in (pkg.dependencies ?? {})));
});

test("timeline: reveal starts on its line, lasts 5-12 s, slate follows, total in range", () => {
  const tl = computeTimeline(fixtureEpisode());
  assert.deepEqual(tl.errors, []);
  assert.ok(tl.revealSeconds >= 5 && tl.revealSeconds <= 12);
  assert.ok(tl.total >= 60 && tl.total <= 100, `total ${tl.total}`);
  assert.ok(Math.abs(tl.slateStart - tl.revealEnd) < 1e-9);
  assert.equal(tl.shots[0].start, 0);
  for (let i = 1; i < tl.shots.length; i++) assert.equal(tl.shots[i].start, tl.shots[i - 1].end);
});

test("render plan: frames, captions, reveal image, fixture banner", () => {
  const { plan } = buildPlan(fixtureEpisode(), FIX_EP_DIR, { profileName: "preview" });
  assert.equal(plan.width, 1080); assert.equal(plan.height, 1920); assert.equal(plan.fps, 30);
  assert.ok(plan.banners.includes("FICTIONAL TEST · NOT A REAL STORY"));
  assert.ok(plan.banners.every((b) => !/[—–]/.test(b)), "no em/en dashes on screen");
  assert.equal(plan.reveal.mode, "person");
  assert.equal(plan.reveal.image.kind, "illustration");
  assert.ok(plan.captions.every((c) => c.text.split(" ").length <= 6 && c.to > c.from));
  assert.equal(plan.slate.to, plan.durationInFrames);
  assert.deepEqual(captionChunks("a b c d e f g h", 0, 8).map((c) => c.text), ["a b c d", "e f g h"]);
});
