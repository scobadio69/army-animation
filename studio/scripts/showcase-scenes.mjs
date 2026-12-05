// Asset review of the scene tools (not an episode): civilian characters, front/back/side cards, crowds, and a
// walk-into-the-tent / walk-out-of-the-tent sequence with follow cameras and doorway transitions.
// Usage: node studio/scripts/showcase-scenes.mjs [outDir]   → PNGs at 540x960 (preview scale)
import path from "node:path";
import { CFG, STUDIO } from "../cli/lib/core.mjs";
import { loadLibrary } from "../cli/lib/library.mjs";
import { expandCrowd } from "../cli/lib/plan.mjs";
import { renderStills } from "../cli/lib/render.mjs";

const outDir = path.resolve(process.argv[2] ?? path.join(STUDIO, ".remotion-tmp", "showcase-scenes"));
const lib = loadLibrary();
const A = (id) => lib.get(id).asset;
const civ = [...lib.values()].map((x) => x.asset).filter((a) => a.assetType === "character" && a.service === "civilian");
const D = 30;
const base = (i, env, extra) => ({ shotId: `SC${String(i + 1).padStart(2, "0")}`, from: i * D, to: i * D + D, env: { kind: env, seed: 7 }, timeOfDay: "day", weather: "clear",
  camera: { move: "static_creep", framing: "medium", focus: [0, 0, 0], side: 1 }, actors: [], vehicles: [], props: [], onScreenText: null, reconstruction: false, transition: "dip", ...extra });
const actor = (a, x, z, pose = "stand", facing = "front", walkTo) => ({ outfit: a.renderer.params.outfit, heightM: 1.75, x, z, pose, facing, expr: "neutral", seed: 11, ...(walkTo ? { walkTo } : {}) });
const soldier = A("chr_army_soldier_fieldcap");
const crowd = (cr) => expandCrowd(cr, A);
const shots = [
  // 1–2 civilian line-ups (front cards)
  base(0, "village", { camera: { move: "static_creep", framing: "wide", focus: [0, 0, 0], side: 1 }, actors: civ.slice(0, 4).map((a, i) => actor(a, -1.65 + i * 1.1, 0)) }),
  base(1, "village", { camera: { move: "static_creep", framing: "wide", focus: [0, 0, 0], side: 1 }, actors: civ.slice(4, 8).map((a, i) => actor(a, -1.65 + i * 1.1, 0)) }),
  // 3 back view: walking away from the camera
  base(2, "village", { camera: { move: "follow_behind", framing: "wide", focus: 0, side: 1 }, actors: [actor(A("chr_civilian_woman_burqa"), -0.5, 2, "walk", "front", [-0.5, -4]), actor(A("chr_civilian_man_kurta_topi"), 0.6, 2, "walk", "front", [0.6, -4])] }),
  // 4 celebration crowd, standing / waving (civilians, all communities, no weapons)
  base(3, "village", { camera: { move: "establish_glide", framing: "wide", focus: [0, 0, -6], side: 1 }, timeOfDay: "golden",
    crowd: crowd({ pool: civ.map((a) => a.assetId), count: 160, area: [-12, -16, 12, 2], pose: "wave", seed: 3 }) }),
  // 5 evacuation crowd walking (screen-right)
  base(4, "village", { camera: { move: "lateral", framing: "wide", focus: [0, 0, -4], side: 1 }, timeOfDay: "overcast",
    crowd: crowd({ pool: civ.map((a) => a.assetId), count: 90, area: [-14, -9, 14, 0], pose: "walk", heading: [1, 0], speed: 1.1, seed: 5 }) }),
  // 6–9: walk INTO the tent (outside, follow_behind) → doorway → inside (lead) → walk OUT (inside follow_behind) → doorway → outside (lead)
  base(5, "tent_camp", { camera: { move: "follow_behind", framing: "medium", focus: 0, side: 1 }, actors: [actor(soldier, 0.4, 5, "walk", "front", [0, -2.4])] }),
  base(6, "tent_interior", { transition: "doorway", camera: { move: "lead", framing: "medium", focus: 0, side: 1 }, actors: [actor(soldier, 0, 3.4, "walk", "front", [0, 0.2])] }),
  base(7, "tent_interior", { transition: "cut", camera: { move: "follow_behind", framing: "medium", focus: 0, side: -1 }, actors: [actor(soldier, 0.3, -1.2, "walk", "front", [0, 3.4])] }),
  base(8, "tent_camp", { transition: "doorway", camera: { move: "lead", framing: "medium", focus: 0, side: -1 }, actors: [actor(soldier, 0, -2.4, "walk", "front", [0.6, 4])] }),
  // 10 follow alongside (screen-right) on the snow camp lane
  base(9, "tent_camp_snow", { weather: "snow", camera: { move: "follow", framing: "medium", focus: 0, side: 1 }, actors: [actor(soldier, -4, 1, "walk", "front", [4, 1])] }),
  // 11 static wide of the camp
  base(10, "tent_camp", { camera: { move: "establish_glide", framing: "wide", focus: [0, 0, -4], side: 1 } }),
  // 12 inside the tent, looking toward the back (cots, table, lantern)
  base(11, "tent_interior", { camera: { move: "static_creep", framing: "wide", focus: [0, 0, -1.5], side: -1 }, actors: [actor(A("chr_army_officer_generic"), 0.9, -1.2, "stand", "front"), actor(soldier, -1.75, -1.6, "sit", "front")] }),
  // 13 Muslim women and men, front: black burqa, burqa with niqab, hijab, kurta-topi man
  base(12, "village", { camera: { move: "static_creep", framing: "wide", focus: [0, 0, 0], side: 1 }, actors: ["chr_civilian_woman_burqa", "chr_civilian_woman_burqa_niqab", "chr_civilian_woman_hijab", "chr_civilian_man_kurta_topi"].map((id, i) => actor(A(id), -1.65 + i * 1.1, 0)) }),
  // 14 side view walking (follow alongside): burqa with niqab and burqa
  base(13, "city", { camera: { move: "follow", framing: "wide", focus: 0, side: 1 }, actors: [actor(A("chr_civilian_woman_burqa_niqab"), -3, 0, "walk", "front", [3, 0]), actor(A("chr_civilian_woman_burqa"), -4.2, 0.6, "walk", "front", [1.8, 0.6])] }),
  // 15 a gathering where most women wear black burqas (pool weighted by repetition)
  base(14, "city", { camera: { move: "establish_glide", framing: "wide", focus: [0, 0, -6], side: 1 }, timeOfDay: "golden",
    crowd: crowd({ pool: ["chr_civilian_woman_burqa", "chr_civilian_woman_burqa", "chr_civilian_woman_burqa_niqab", "chr_civilian_woman_burqa_niqab", "chr_civilian_woman_hijab", "chr_civilian_man_kurta_topi", "chr_civilian_man_kurta_topi", "chr_civilian_man_kurta", "chr_civilian_elder_man", "chr_civilian_boy"], count: 140, area: [-10, -16, 10, 0], pose: "stand", seed: 9 }) }),
];
const plan = {
  planVersion: 1, episodeId: "showcase-scenes", title: "Scene showcase", channelName: CFG.channelName, fps: 30, width: 1080, height: 1920, durationInFrames: shots.length * D + 60,
  profile: { scale: 0.5, antialias: false, outline: true, particles: 0.5 }, audio: null, captions: [], showCaptions: false, shots,
  reveal: { from: shots.length * D, to: shots.length * D + 30, mode: "memorial", name: "Showcase", designationAtTime: null, idLine: "Asset review", image: null, backdrop: null, timeOfDay: "day" },
  slate: { from: shots.length * D + 30, to: shots.length * D + 60, lines: ["Asset review"] }, banners: ["ASSET REVIEW — NOT AN EPISODE"],
};
// mid-frame of every shot, plus start/end of the walk-through shots and the frames either side of the doorway cuts
const frames = [...new Set([...shots.map((s) => s.from + 15), 5 * D + 2, 5 * D + 27, 6 * D + 2, 6 * D + 27, 8 * D + 2, 8 * D + 27, 6 * D - 3, 6 * D + 3])].sort((a, b) => a - b);
const files = await renderStills({ plan, profile: CFG.render.profiles.preview, frames, outDir, log: () => {} });
console.log(files.join("\n"));
