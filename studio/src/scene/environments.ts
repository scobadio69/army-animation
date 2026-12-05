// Procedural, generic environments (no real-place likeness, no maps). Each builds ONE merged vertex-coloured mesh
// (≈1 draw call) from a deterministic seed. Kinds: himalaya_snow, desert, coast, airfield, city, village,
// command_room, forest, memorial, parade_ground, tent_camp, tent_camp_snow, tent_interior.
// The hero tent of tent_camp stands at (0, 0, -6) with its door facing +z (doorway at z = -2.5, x = 0); tent_interior is
// the SAME tent from inside, centred at the origin, doorway at z = +3.5 — so "walks in" / "walks out" cut together.
import * as THREE from "three";
import type { EnvParams } from "../plan";
import { at, bake, box, cone, cyl, ground, merge, ridge, rng, sphere } from "../engine/geo";
import { TENT, rod, tentExterior, tentShell } from "./tent";

/** where the hero tent's doorway is, per environment (world x, z of the threshold) */
export const DOORWAY: Record<string, [number, number]> = { tent_camp: [0, -2.5], tent_camp_snow: [0, -2.5], tent_interior: [0, TENT.L / 2] };

export type TimeOfDay = "day" | "dawn" | "golden" | "overcast" | "night";
export const SKY: Record<TimeOfDay, { top: string; horizon: string; tint: string; fog: string }> = {
  day: { top: "#6fa8dc", horizon: "#d9ecfa", tint: "#ffffff", fog: "#cfe3f3" },
  dawn: { top: "#5d6fa6", horizon: "#f4c39a", tint: "#f2dccb", fog: "#e8c3a8" },
  golden: { top: "#e58f4f", horizon: "#ffd89a", tint: "#ffe2b8", fog: "#f5c890" },
  overcast: { top: "#8e9aa6", horizon: "#d3d8dd", tint: "#d8dde2", fog: "#c9cfd5" },
  night: { top: "#0b1430", horizon: "#2b3c6b", tint: "#6f7fb0", fog: "#1d2a4e" },
};
export const INTERIOR = new Set(["command_room", "tent_interior"]);

const tree = (r: () => number, x: number, z: number, s: number, col: string, trunk = "#5a3e2b") => [
  at(cyl(0.08, 0.12, 0.6, 5, trunk), x, 0, z, 0, s),
  at(cone(0.6, 1.5, 6, col, { jitter: 0.1, seed: Math.floor(r() * 1e6) }), x, 0.45 * s, z, r() * 3, s),
  at(cone(0.45, 1.1, 6, col, { jitter: 0.1, seed: Math.floor(r() * 1e6) }), x, 1.15 * s, z, r() * 3, s),
];
const broadTree = (r: () => number, x: number, z: number, s: number, col: string) => [
  at(cyl(0.1, 0.14, 1.0, 5, "#6b4a32"), x, 0, z, 0, s),
  at(sphere(0.8, col, 7, 5, { jitter: 0.15, seed: Math.floor(r() * 1e6) }), x, 1.5 * s, z, r() * 3, [s, s * 0.85, s]),
];
const rock = (r: () => number, x: number, z: number, s: number, col: string) => at(bake(new THREE.DodecahedronGeometry(0.5, 0), col, { jitter: 0.2, seed: Math.floor(r() * 1e6) }), x, 0.15 * s, z, r() * 6, [s, s * 0.6, s]);
const hut = (r: () => number, x: number, z: number, s: number, wall: string, roof: string) => [
  at(box(2, 1.5, 1.6, wall, { jitter: 0.05 }), x, 0, z, r() * 0.6, s),
  at(bake(new THREE.ConeGeometry(1.6, 1, 4).rotateY(Math.PI / 4).translate(0, 2, 0), roof), x, 0, z, r() * 0.6, [s, s, s * 0.8]),
];
/** scatter positions away from the stage area (|x| < clearX && z > -clearZ stays empty for the actors) */
const scatter = (r: () => number, n: number, xr: number, z0: number, z1: number, clearX = 5, clearZ = 6) => {
  const out: [number, number][] = [];
  for (let i = 0; out.length < n && i < n * 6; i++) {
    const x = (r() - 0.5) * 2 * xr, z = z0 + (z1 - z0) * r();
    if (Math.abs(x) < clearX && z > -clearZ) continue;
    out.push([x, z]);
  }
  return out;
};

export type BuiltEnv = { geo: THREE.BufferGeometry; water?: THREE.BufferGeometry; interior: boolean };

export const buildEnvironment = (p: EnvParams): BuiltEnv => {
  const seed = p.seed ?? 1, r = rng(seed), d = p.density ?? 1, parts: THREE.BufferGeometry[] = [];
  const far = (col: string, snow: string | null, z: number, h: number, w = 260, sa = 0.6) => parts.push(ridge(seed + z, w, h, z, col, snow, sa));
  let water: THREE.BufferGeometry | undefined;
  switch (p.kind) {
    case "himalaya_snow": {
      parts.push(ground(90, p.ground ?? "#e9f0f7", seed, 0.05, "#d5e1ee"));
      far("#6e7f99", "#f4f8fc", -150, 70, 340, 0.45); far("#56657c", "#eef3f9", -95, 42, 260, 0.55); far("#7d8ea3", "#f7fafd", -55, 18, 200, 0.5);
      for (const [x, z] of scatter(r, 40 * d, 45, -45, 12)) parts.push(rock(r, x, z, 0.6 + r() * 1.6, "#8a93a0"));
      for (const [x, z] of scatter(r, 18 * d, 40, -40, -8, 7)) parts.push(...tree(r, x, z, 0.8 + r() * 0.8, "#2f5a4a"));
      break;
    }
    case "desert": {
      parts.push(ground(90, p.ground ?? "#e2c189", seed, 0.06, "#d6ad6e"));
      far("#c99a62", null, -120, 16, 320); far("#d6aa70", null, -70, 7, 240);
      for (const [x, z] of scatter(r, 30 * d, 45, -50, 12)) parts.push(rock(r, x, z, 0.4 + r(), "#b88b5c"));
      for (const [x, z] of scatter(r, 16 * d, 40, -45, 10)) parts.push(at(sphere(0.5, "#8a8f4a", 6, 4, { jitter: 0.2 }), x, 0.2, z, 0, [1, 0.5, 1]));
      break;
    }
    case "coast": {
      parts.push(at(ground(40, p.ground ?? "#e8d6a8", seed, 0.05), 0, 0, 10));
      water = ground(200, "#2f6f9f", seed + 1, 0.06, "#3c86b8").translate(0, -0.05, -150);
      far("#5d7f6a", null, -170, 14, 160); far("#4b6b58", null, -140, 8, 90);
      for (const [x, z] of scatter(r, 12 * d, 30, -8, 20, 6, -30)) parts.push(rock(r, x, z, 0.5 + r() * 1.2, "#7d7468"));
      for (const [x, z] of scatter(r, 8 * d, 30, 14, 30, 6, -30)) parts.push(...broadTree(r, x, z, 0.9 + r() * 0.5, "#3f7a46"));
      break;
    }
    case "airfield": {
      parts.push(ground(110, p.ground ?? "#9cab7a", seed, 0.05, "#8d9c6c"));
      parts.push(at(box(14, 0.02, 160, "#585c60"), 0, 0, -40));
      for (let i = 0; i < 16; i++) parts.push(at(box(0.35, 0.03, 3, "#e9e6dc"), 0, 0, 30 - i * 9));
      for (let i = 0; i < 3; i++) parts.push(at(box(12, 6, 14, "#9aa1a6", { jitter: 0.04 }), -24 - i * 15, 0, -30), at(bake(new THREE.CylinderGeometry(7, 7, 14, 10, 1, false, 0, Math.PI).rotateZ(Math.PI / 2).rotateY(Math.PI / 2).translate(0, 6, 0), "#868d93"), -24 - i * 15, 0, -30));
      parts.push(at(box(3, 9, 3, "#c9c2b0"), 22, 0, -24), at(box(4.6, 2.2, 4.6, "#6f8fa6"), 22, 9, -24), at(box(5, 0.3, 5, "#4b4f55"), 22, 11.2, -24));
      far("#7c8f7a", null, -160, 22, 360); far("#91a38c", null, -110, 10, 280);
      break;
    }
    case "city": {
      parts.push(ground(90, p.ground ?? "#8f8a82", seed, 0.04));
      parts.push(at(box(10, 0.02, 160, "#4f5256"), 0, 0, -40));
      for (const side of [-1, 1]) for (let i = 0; i < 10 * d; i++) {
        const h = 6 + r() * 22, w = 6 + r() * 5, col = ["#c9b8a0", "#b2a28c", "#d6cbb8", "#a99c8f", "#c4a78a"][Math.floor(r() * 5)];
        parts.push(at(box(w, h, 7, col, { jitter: 0.03 }), side * (11 + w / 2 + r() * 3), 0, 10 - i * 11));
        for (let k = 1; k < h / 3; k++) parts.push(at(box(w * 0.8, 0.5, 7.08, "#3e4a5a"), side * (11 + w / 2), k * 3 - 0.8, 10 - i * 11));
      }
      far("#9aa3ad", null, -170, 30, 300);
      break;
    }
    case "village": {
      parts.push(ground(90, p.ground ?? "#93a95a", seed, 0.08, "#c8b46a"));
      for (const [x, z] of scatter(r, 10 * d, 35, -40, 6, 7)) parts.push(...hut(r, x, z, 0.9 + r() * 0.4, "#c9a77c", "#7a5a3a"));
      for (const [x, z] of scatter(r, 22 * d, 45, -50, 14, 6)) parts.push(...broadTree(r, x, z, 0.8 + r() * 0.7, "#4e7d3a"));
      far("#6f8a64", null, -130, 12, 300);
      break;
    }
    case "forest": {
      parts.push(ground(90, p.ground ?? "#5e7c45", seed, 0.08, "#4d6a3a"));
      for (const [x, z] of scatter(r, 70 * d, 45, -55, 14, 4, 4)) parts.push(...tree(r, x, z, 0.9 + r() * 1.2, r() < 0.5 ? "#2e5a3a" : "#3b6b42"));
      far("#3f5f4a", null, -120, 20, 300);
      break;
    }
    case "memorial": {
      parts.push(ground(90, p.ground ?? "#a7b08a", seed, 0.05));
      parts.push(at(cyl(9, 9.4, 0.25, 32, "#cfc8b8"), 0, 0, -10));
      parts.push(at(box(3, 0.6, 3, "#b9b2a2"), 0, 0.25, -10), at(box(2.2, 0.6, 2.2, "#c7c0b0"), 0, 0.85, -10), at(box(1.2, 9, 1.2, "#e2ddd0", { jitter: 0.02 }), 0, 1.45, -10), at(cone(0.85, 1.1, 4, "#e2ddd0"), 0, 10.45, -10, Math.PI / 4));
      for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; parts.push(at(box(0.5, 1.2, 0.5, "#c7c0b0"), Math.cos(a) * 8.5, 0, -10 + Math.sin(a) * 8.5)); }
      for (const [x, z] of scatter(r, 24 * d, 45, -50, 10, 12, -2)) parts.push(...broadTree(r, x, z, 0.9 + r() * 0.6, "#4e7a3e"));
      far("#7c8f7a", null, -140, 16, 300);
      break;
    }
    case "parade_ground": {
      parts.push(ground(100, p.ground ?? "#b9a98a", seed, 0.04));
      parts.push(at(box(8, 0.8, 3, "#d8d0c0"), 0, 0, -14), at(box(8.4, 0.15, 3.4, "#9b2f35"), 0, 0.8, -14));
      for (let i = 0; i < 14; i++) parts.push(at(box(0.25, 0.4, 0.25, "#f2efe6"), -26 + i * 4, 0, -20));
      for (const [x, z] of scatter(r, 18 * d, 50, -55, -22, 0, 99)) parts.push(...broadTree(r, x, z, 1 + r() * 0.5, "#4e7a3e"));
      far("#8a9a84", null, -140, 12, 300);
      break;
    }
    case "command_room": {
      // generic room: floor, three walls, a long table, blank status screens (no maps, no real systems)
      parts.push(at(box(16, 0.1, 14, "#5a5f66"), 0, -0.1, -2));
      parts.push(at(box(16, 6, 0.3, "#7b8590"), 0, 0, -9), at(box(0.3, 6, 14, "#6e7883"), -8, 0, -2), at(box(0.3, 6, 14, "#6e7883"), 8, 0, -2));
      parts.push(at(box(16, 0.3, 14, "#4a5058"), 0, 6, -2));
      for (let i = -1; i <= 1; i++) parts.push(at(box(3.6, 2, 0.12, "#1e2b38"), i * 4.2, 2.2, -8.8), at(box(3.2, 0.12, 0.14, "#5fd0a0"), i * 4.2, 3.6 - (i + 1) * 0.3, -8.72), at(box(2.2, 0.12, 0.14, "#e0b75a"), i * 4.2 - 0.4, 2.9, -8.72));
      parts.push(at(box(7, 0.12, 2.4, "#6b4f3a"), 0, 0.95, -3), at(box(0.2, 0.95, 0.2, "#3d3a38"), -3.2, 0, -3), at(box(0.2, 0.95, 0.2, "#3d3a38"), 3.2, 0, -3));
      for (let i = 0; i < 5; i++) parts.push(at(box(0.6, 0.5, 0.6, "#2f3338"), -3 + i * 1.5, 0, -1.4));
      parts.push(at(box(2.5, 0.08, 1.6, "#d9d2c0"), 0.8, 1.07, -3.1));
      return { geo: merge(parts), interior: true };
    }
    case "tent_camp":
    case "tent_camp_snow": {
      const snow = p.kind === "tent_camp_snow";
      parts.push(ground(90, p.ground ?? (snow ? "#e9f0f7" : "#b5a77c"), seed, 0.05, snow ? "#d5e1ee" : "#a3966c"));
      if (snow) { far("#6e7f99", "#f4f8fc", -150, 60, 340, 0.45); far("#56657c", "#eef3f9", -90, 30, 260, 0.55); }
      else { far("#7c8f7a", null, -140, 18, 320); far("#91a38c", null, -95, 8, 260); }
      // hero tent: door faces the camera side (+z), threshold at (0, -2.5)
      for (const g of tentExterior(TENT, {}, snow)) parts.push(at(g, 0, 0, -6));
      // duckboard path to the door
      for (let z = -2.2; z < 7; z += 0.55) parts.push(at(box(1.1, 0.05, 0.36, "#7a5a3a", { jitter: 0.12, seed: Math.floor(z * 100) + 500 }), 0, 0, z));
      // two rows of tents along the lane, doors facing the lane
      for (const s of [-1, 1]) for (let i = 0; i < 3; i++) for (const g of tentExterior(TENT, i % 2 ? { wall: "#66704b", roof: "#727e54" } : {}, snow)) parts.push(at(g, s * 10, 0, -2 - i * 10, -s * Math.PI / 2));
      // generic stores beside the hero tent (crates, jerrycans) and a low sandbag wall — no weapons
      parts.push(at(box(1, 0.8, 0.8, "#8a6a42", { jitter: 0.08 }), 3.4, 0, -3.2, 0.2), at(box(0.9, 0.7, 0.8, "#7d5f3b", { jitter: 0.08 }), 3.5, 0.8, -3.3, 0.5));
      for (let i = 0; i < 3; i++) parts.push(at(box(0.35, 0.5, 0.18, "#4d5a39"), -3.2 + i * 0.4, 0, -2.9));
      for (let i = 0; i < 9; i++) parts.push(at(sphere(0.42, snow ? "#c9c2ad" : "#a8976b", 6, 4, { jitter: 0.15, seed: i + 90 }), -7 + (i % 5) * 0.75, 0.2 + Math.floor(i / 5) * 0.32, 3, 0, [1, 0.42, 0.6]));
      for (const [x, z] of scatter(r, 14 * d, 45, -55, -30, 14)) parts.push(...(snow ? tree(r, x, z, 0.9 + r() * 0.8, "#2f5a4a") : broadTree(r, x, z, 0.9 + r() * 0.5, "#4e7a3e")));
      break;
    }
    case "tent_interior": {
      // the hero tent from inside: centred at the origin, doorway at z = +L/2 (x = 0), back wall at z = -L/2
      const t = TENT, h = t.w / 2, z0 = -t.L / 2, z1 = t.L / 2;
      parts.push(at(ground(30, p.ground ?? "#9cab7a", seed, 0.05), 0, -0.02, 0));
      parts.push(at(box(t.w - 0.15, 0.03, t.L - 0.15, "#4b4a3a"), 0, 0, 0)); // groundsheet
      parts.push(...tentShell(t, "#7d8458", "#6c7350", true));
      parts.push(at(box(0.1, 0.1, t.L, "#5a4632"), 0, t.ridge - 0.12, 0)); // ridge beam
      parts.push(rod([0, 0, z0 + 0.12], [0, t.ridge - 0.1, z0 + 0.12], 0.05, "#5a4632")); // back pole
      for (const s of [-1, 1]) parts.push(rod([s * 0.78, 0, z1 - 0.08], [s * 0.62, t.doorH, z1 - 0.08], 0.04, "#5a4632")); // door frame
      parts.push(at(box(1.3, 0.07, 0.07, "#5a4632"), 0, t.doorH, z1 - 0.08));
      for (let i = -2; i <= 2; i++) if (i) parts.push(at(box(0.03, 0.03, t.L - 0.1, "#646b48"), (i / 2.4) * h * 0.82, t.wall + (1 - Math.abs(i) / 2.4) * (t.ridge - t.wall) * 0.82 - 0.04, 0)); // roof seams
      // camp cot on the left wall
      const cot = (x: number, z0c: number) => {
        parts.push(at(box(0.8, 0.07, 2, "#5b6a43"), x, 0.38, z0c), at(box(0.78, 0.09, 1.3, "#4d5a39", { jitter: 0.1 }), x, 0.45, z0c + 0.3), at(box(0.5, 0.1, 0.32, "#d8d2c0"), x, 0.45, z0c - 0.75));
        for (const sx of [-1, 1]) for (const sz of [-1, 1]) parts.push(at(box(0.05, 0.38, 0.05, "#3d3a38"), x + sx * 0.35, 0, z0c + sz * 0.92));
      };
      cot(-1.75, -1.6); cot(-1.75, 1.1);
      // folding table, stools, a blank generic radio box, a hanging lantern, stores at the back right
      parts.push(at(box(1.1, 0.05, 0.7, "#8a6a42"), 1.7, 0.72, -1.4));
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) parts.push(at(box(0.04, 0.72, 0.04, "#3d3a38"), 1.7 + sx * 0.5, 0, -1.4 + sz * 0.3));
      parts.push(at(box(0.42, 0.26, 0.3, "#3d4436"), 1.85, 0.77, -1.45), at(box(0.3, 0.06, 0.02, "#9aa58a"), 1.85, 0.92, -1.29), at(box(0.3, 0.02, 0.4, "#e9e2d0"), 1.45, 0.77, -1.35, 0.2));
      parts.push(at(cyl(0.18, 0.18, 0.45, 8, "#6b4f3a"), 1.1, 0, -0.9), at(cyl(0.18, 0.18, 0.45, 8, "#6b4f3a"), 1.6, 0, -0.6));
      parts.push(at(box(0.9, 0.7, 0.7, "#7d5f3b", { jitter: 0.08 }), 1.8, 0, -3), at(box(0.8, 0.5, 0.6, "#8a6a42"), 1.75, 0.7, -3.05, 0.2));
      parts.push(rod([0, t.ridge - 0.12, -0.6], [0, t.ridge - 0.65, -0.6], 0.01, "#2a2622"), at(cyl(0.1, 0.12, 0.22, 8, "#ffd86b"), 0, t.ridge - 0.9, -0.6), at(cone(0.12, 0.08, 8, "#3d3a38"), 0, t.ridge - 0.68, -0.6));
      // daylight beyond the doorway (tinted by time of day like everything else)
      parts.push(at(box(60, 30, 0.2, "#e9eff2"), 0, -1, z1 + 14));
      return { geo: merge(parts), interior: true };
    }
    default: {
      parts.push(ground(90, p.ground ?? "#9cab7a", seed, 0.06));
      far("#7c8f7a", null, -120, 14, 300);
    }
  }
  return { geo: merge(parts), water, interior: false };
};
