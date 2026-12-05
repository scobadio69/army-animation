// Scene tools: crowd rules, crowd expansion, camera-follow and inside/outside continuity checks, new library assets.
import { test } from "node:test";
import assert from "node:assert/strict";
import { validateEpisode, checkContinuity } from "../cli/lib/validate.mjs";
import { expandCrowd } from "../cli/lib/plan.mjs";
import { loadLibrary } from "../cli/lib/library.mjs";
import { clone, fixtureEpisode, FIX_EP_DIR } from "./helpers.mjs";

const lib = loadLibrary();
const A = (id) => lib.get(id).asset;
const ep0 = fixtureEpisode();
const withCrowd = (crowd, camera) => {
  const ep = clone(ep0);
  ep.storyboard.shots[0].crowd = crowd;
  if (camera) Object.assign(ep.storyboard.shots[0].camera, camera);
  return validateEpisode(ep, { epDir: FIX_EP_DIR });
};
const has = (list, re) => list.some((m) => re.test(m));

test("crowd: civilians in a gathering validate", () => {
  const r = withCrowd({ pool: ["chr_civilian_woman_burqa", "chr_civilian_man_kurta_topi", "chr_civilian_man_kurta"], count: 120, area: [-10, -12, 10, 0], context: "gathering" });
  assert.ok(!has(r.errors, /crowd/), r.errors.join("\n"));
});

test("crowd: armed figures are refused in a civilian crowd", () => {
  const r = withCrowd({ pool: ["chr_army_soldier_helmet", "chr_civilian_man_kurta"], count: 40, area: [-5, -5, 5, 0], context: "evacuation" });
  assert.ok(has(r.errors, /armed figures/), r.errors.join("\n"));
});

test("crowd: distant unrest never uses religious-dress characters, and must be wide, distant and labelled", () => {
  const r = withCrowd({ pool: ["chr_civilian_woman_burqa", "chr_civilian_man_kurta"], count: 60, area: [-10, -30, 10, -20], context: "unrest_distant" }, { move: "close_up", framing: "close" });
  assert.ok(has(r.errors, /religious-dress/));
  assert.ok(has(r.errors, /wide and distant/));
});

test("crowd: area must be ordered", () => {
  const r = withCrowd({ pool: ["chr_civilian_man_kurta"], count: 10, area: [5, 0, -5, -5], context: "gathering" });
  assert.ok(has(r.errors, /crowd.area/));
});

test("expandCrowd is deterministic and exact in count", () => {
  const cr = { pool: ["chr_civilian_woman_burqa", "chr_civilian_man_kurta_topi"], count: 157, area: [-8, -10, 8, 0], pose: "walk", seed: 4 };
  const a = expandCrowd(cr, A), b = expandCrowd(cr, A);
  assert.equal(a.members.length, 157);
  assert.deepEqual(a, b);
  assert.ok(a.members.every((m) => m.x >= -8 && m.x <= 8 && m.z >= -10 && m.z <= 0));
  assert.equal(a.speed, 1.1);
});

test("library: burqa / niqab / hijab / topi / turban civilians exist, unarmed and tagged", () => {
  for (const id of ["chr_civilian_woman_burqa", "chr_civilian_woman_burqa_niqab", "chr_civilian_woman_hijab", "chr_civilian_man_kurta_topi", "chr_civilian_man_turban"]) {
    const a = A(id);
    assert.equal(a.service, "civilian");
    assert.equal(a.renderer.params.outfit.rifle, false);
    assert.ok(a.tags.includes("religious-dress"), id);
  }
  assert.equal(A("chr_civilian_woman_burqa").renderer.params.outfit.robe, "#1d1d22");
  assert.ok(A("chr_civilian_woman_burqa_niqab").renderer.params.outfit.niqab);
  for (const id of ["env_tent_camp", "env_tent_camp_snow", "env_tent_interior", "prp_tent"]) assert.ok(lib.get(id), id);
});

// ---- continuity (pure function, minimal storyboard) ----
const kinds = new Map([["env_camp", "tent_camp"], ["env_in", "tent_interior"], ["env_v", "village"]].map(([id, kind]) => [id, { asset: { renderer: { params: { kind } } } }]));
const shot = (id, env, camera, actors = [], extra = {}) => ({ shotId: id, environment: env, camera, actors, ...extra });
const walker = (x, z, to, assetId = "chr_a") => ({ assetId, x, z, walkTo: to });
const run = (shots) => { const E = [], W = []; checkContinuity({ storyboard: { shots } }, kinds, E, W); return { E, W }; };

test("follow moves need a focused walker", () => {
  const r = run([shot("SH01", "env_v", { move: "follow", focus: 0 }, [{ assetId: "chr_a", x: 0, z: 0 }]), shot("SH02", "env_v", { move: "lead" })]);
  assert.ok(has(r.E, /SH01.*no walkTo/));
  assert.ok(has(r.E, /SH02.*camera.focus/));
});

test("walking into the tent: a matched doorway cut passes cleanly", () => {
  const r = run([
    shot("SH01", "env_camp", { move: "follow_behind", focus: 0 }, [walker(0, 5, [0, -2.4])]),
    shot("SH02", "env_in", { move: "lead", focus: 0 }, [walker(0, 3.4, [0, 0.2])], { transition: "doorway" }),
  ]);
  assert.deepEqual(r.E, []);
  assert.deepEqual(r.W, []);
});

test("inside <-> outside without a doorway transition, or with mismatched door positions, is flagged", () => {
  const r = run([
    shot("SH01", "env_camp", { move: "follow_behind", focus: 0 }, [walker(0, 5, [3, 2])]),
    shot("SH02", "env_in", { move: "lead", focus: 0 }, [walker(1.5, -2, [0, 0])]),
  ]);
  assert.ok(has(r.W, /set transition "doorway"/));
  assert.ok(has(r.W, /SH01: the walker should end at the doorway/));
  assert.ok(has(r.W, /SH02: the walker should start at the doorway/));
});

test("screen direction: the same walker flipping camera side between follow shots is flagged", () => {
  const r = run([
    shot("SH01", "env_v", { move: "follow", focus: 0, side: 1 }, [walker(-3, 0, [3, 0])]),
    shot("SH02", "env_v", { move: "follow", focus: 0, side: -1 }, [walker(-3, 0, [3, 0])]),
  ]);
  assert.ok(has(r.W, /flips screen direction/));
});

test("big crane / aerial moves inside a tent are warned", () => {
  const r = run([shot("SH01", "env_in", { move: "aerial" })]);
  assert.ok(has(r.W, /inside a tent/));
});
