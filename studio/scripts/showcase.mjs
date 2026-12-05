// Renders review stills of every library vehicle, character and the gun display (for asset review, not an episode).
// Usage: node studio/scripts/showcase.mjs [outDir]   → PNGs at 540x960 (preview scale)
import path from "node:path";
import { CFG, STUDIO } from "../cli/lib/core.mjs";
import { loadLibrary } from "../cli/lib/library.mjs";
import { renderStills } from "../cli/lib/render.mjs";

const outDir = path.resolve(process.argv[2] ?? path.join(STUDIO, ".remotion-tmp", "showcase"));
const lib = [...loadLibrary().values()].map((x) => x.asset);
const chars = lib.filter((a) => a.assetType === "character");
const base = (i, env, extra) => ({ shotId: `SH${String(i + 1).padStart(2, "0")}`, from: i * 30, to: i * 30 + 30, env: { kind: env, seed: 7 }, timeOfDay: "day", weather: "clear",
  camera: { move: "static_creep", framing: "medium", focus: [0, 0, 0], side: 1 }, actors: [], vehicles: [], props: [], onScreenText: null, reconstruction: false, ...extra });
const actor = (a, x, z, pose = "stand", facing = "front") => ({ outfit: a.renderer.params.outfit, heightM: 1.75, x, z, pose, facing, expr: "neutral", seed: 11 });
const shots = [
  base(0, "himalaya_snow", { camera: { move: "orbit_lite", framing: "wide", focus: [0, 1.5, 0], side: 1 }, vehicles: [{ type: "helicopter", motion: "parked", from: [0, 0, 0] }] }),
  base(1, "airfield", { camera: { move: "aerial", framing: "wide", focus: [0, 0, 0], side: 1 }, vehicles: [{ type: "transport_aircraft", motion: "parked", from: [0, 0, 0] }] }),
  base(2, "airfield", { camera: { move: "orbit_lite", framing: "wide", focus: [0, 1, 0], side: -1 }, vehicles: [{ type: "fighter_jet", motion: "parked", from: [0, 0, 0] }] }),
  base(3, "coast", { camera: { move: "orbit_lite", framing: "wide", focus: [0, 3, -14], side: 1 }, vehicles: [{ type: "patrol_ship", motion: "parked", from: [0, 0, -14] }] }),
  base(4, "parade_ground", { camera: { move: "push_in", framing: "medium", focus: [0, 0, 0], side: 1 }, camera: { move: "orbit_lite", framing: "wide", focus: [0, 0, -2], side: 1 }, vehicles: [{ type: "truck", motion: "parked", from: [-5, 0, -4] }, { type: "jeep", motion: "parked", from: [4, 0, -3] }], props: [{ type: "field_gun_display", x: 0, y: 0, z: 0, scale: 1, rotY: 0.6 }] }),
  base(5, "parade_ground", { camera: { move: "static_creep", framing: "medium", focus: [0, 0, 0], side: 1 }, actors: chars.slice(0, 4).map((a, i) => actor(a, -2.1 + i * 1.4, 0)) }),
  base(6, "parade_ground", { camera: { move: "static_creep", framing: "medium", focus: [0, 0, 0], side: 1 }, actors: chars.slice(4, 8).map((a, i) => actor(a, -2.1 + i * 1.4, 0)) }),
  base(7, "himalaya_snow", { camera: { move: "lateral", framing: "medium", focus: [0, 0, 0], side: 1 }, actors: chars.filter((a) => a.renderer.params.outfit.rifle).map((a, i) => actor(a, -1 + i * 2, 0, "march", "right")) }),
  base(8, "parade_ground", { camera: { move: "close_up", framing: "close", focus: 0, side: 1 }, actors: [actor(chars.find((a) => a.assetId === "chr_army_officer_generic"), 0, 0)] }),
];
const plan = {
  planVersion: 1, episodeId: "showcase", title: "Asset showcase", channelName: CFG.channelName, fps: 30, width: 1080, height: 1920, durationInFrames: shots.length * 30 + 60,
  profile: { scale: 0.5, antialias: false, outline: true, particles: 0.5 }, audio: null, captions: [], showCaptions: false, shots,
  reveal: { from: shots.length * 30, to: shots.length * 30 + 30, mode: "memorial", name: "Showcase", designationAtTime: null, idLine: "Asset review", image: null, backdrop: null, timeOfDay: "day" },
  slate: { from: shots.length * 30 + 30, to: shots.length * 30 + 60, lines: ["Asset review"] }, banners: ["ASSET REVIEW — NOT AN EPISODE"],
};
const files = await renderStills({ plan, profile: CFG.render.profiles.preview, frames: shots.map((s) => s.from + 15), outDir, log: () => {} });
console.log(files.join("\n"));
