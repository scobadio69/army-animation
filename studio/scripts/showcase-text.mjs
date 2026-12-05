// Review stills of the on-screen text system (not an episode): place card, date card, title card, captions with the
// spoken-word highlight, reconstruction tag, identity reveal and source slate — at several frames of each animation.
// Usage: node studio/scripts/showcase-text.mjs [outDir]
import fs from "node:fs";
import path from "node:path";
import { CFG, P, STUDIO } from "../cli/lib/core.mjs";
import { renderStills } from "../cli/lib/render.mjs";

const outDir = path.resolve(process.argv[2] ?? path.join(STUDIO, ".remotion-tmp", "showcase-text"));
const pub = path.join(P.publicEp, "showcase-text");
fs.mkdirSync(pub, { recursive: true });
fs.copyFileSync(path.join(STUDIO, "..", ".agents", "skills", "india-defence-stories", "examples", "fictional-demo", "episode", "assets", "reveal-illustration.svg"), path.join(pub, "reveal.svg"));
const shot = (i, env, tod, weather, onScreenText, camera) => ({ shotId: `TX${i + 1}`, from: i * 90, to: i * 90 + 90, env: { kind: env, seed: 7 }, timeOfDay: tod, weather,
  camera, actors: [], vehicles: [], props: [], onScreenText, reconstruction: true, transition: "dip" });
const shots = [
  shot(0, "himalaya_snow", "day", "snow", { text: "Forward Post | High-altitude sector · fictional", kind: "place" }, { move: "establish_glide", framing: "wide", focus: null, side: 1 }),
  shot(1, "tent_camp", "golden", "clear", { text: "Snowbound Village", kind: "title" }, { move: "establish_glide", framing: "wide", focus: [0, 0, -4], side: 1 }),
  shot(2, "village", "night", "clear", { text: "Winter, a fictional year", kind: "date" }, { move: "static_creep", framing: "wide", focus: [0, 0, -4], side: 1 }),
];
const N = shots.length * 90;
const plan = {
  planVersion: 1, episodeId: "showcase-text", title: "Text showcase", channelName: CFG.channelName, fps: 30, width: 1080, height: 1920, durationInFrames: N + 180,
  profile: { scale: 0.5, antialias: false, outline: true, particles: 0.5 }, audio: null, showCaptions: true, shots,
  captions: [{ from: 20, to: 80, text: "Barf itni thi ki raasta dikhna band" }, { from: 110, to: 170, text: "Phir gaon ke log khud aage aaye" }, { from: 200, to: 260, text: "Raat bhar kaam chalta raha" }],
  reveal: { from: N, to: N + 120, mode: "person", name: "Naik Veer Pratap", designationAtTime: "Naik (fictional)", idLine: "Fictional character for the engine demo", timeOfDay: "golden",
    image: { src: "ep/showcase-text/reveal.svg", kind: "illustration", credit: "Original SVG (repo)", licence: "Repository licence", aiGenerated: false }, backdrop: { kind: "memorial", seed: 1 } },
  slate: { from: N + 120, to: N + 180, lines: ["Fictional fixture, no real sources", "Engine demo only"] }, banners: ["ASSET REVIEW · NOT AN EPISODE"],
};
const frames = [14, 40, 120, 230, N + 3, N + 12, N + 24, N + 40, N + 52, N + 70, N + 110, N + 150];
const files = await renderStills({ plan, profile: CFG.render.profiles.preview, frames, outDir, log: () => {} });
console.log(files.join("\n"));
