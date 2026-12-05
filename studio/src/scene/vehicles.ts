// Detailed-but-generic vehicles and props from baked primitives (nose along +x, ground/waterline at y = 0).
// They read as "a helicopter / a transport aircraft / a jet / a patrol ship" without replicating a specific real type.
// Markings: only the national roundel (saffron-white-green, outside → in) when params.markings !== false.
// Weapons (ship deck gun, display field gun) are generic silhouettes, always at rest — never firing (safety rules).
import * as THREE from "three";
import { at, bake, box, cone, cyl, merge, sphere } from "../engine/geo";
import { TENT, tentExterior } from "./tent";

export type Rotor = { geo: THREE.BufferGeometry; pos: [number, number, number]; axis: "x" | "y" | "z"; speed: number };
export type BuiltVehicle = { body: THREE.BufferGeometry; rotors: Rotor[] };
const GLASS = "#25323f", DARK = "#2a2d31", TYRE = "#1f2124";

const alongX = (g: THREE.BufferGeometry) => g.rotateZ(-Math.PI / 2); // geometry built along +y → along +x
const capsuleX = (r: number, len: number, col: string, s: [number, number, number] = [1, 1, 1]) =>
  bake(new THREE.CapsuleGeometry(r, Math.max(0.01, len - 2 * r), 5, 14).rotateZ(Math.PI / 2).scale(...s), col, { lo: 0.6, hi: 0.45 });
const cylX = (r0: number, r1: number, len: number, col: string, seg = 12) => bake(alongX(new THREE.CylinderGeometry(r1, r0, len, seg)), col); // r0 at -x, r1 at +x
const cylZ = (r: number, len: number, col: string, seg = 14) => bake(new THREE.CylinderGeometry(r, r, len, seg).rotateX(Math.PI / 2), col);
const slab = (pts: [number, number][], depth: number, col: string) => bake(new THREE.ExtrudeGeometry(new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y))), { depth, bevelEnabled: false }), col);
/** horizontal planform (x, z) of thickness th, e.g. wings */
const planform = (pts: [number, number][], th: number, col: string) => slab(pts, th, col).rotateX(Math.PI / 2);
/** vertical profile (x, y) centred on z = 0, e.g. fins */
const profile = (pts: [number, number][], th: number, col: string) => slab(pts, th, col).translate(0, 0, -th / 2);
const wheel = (r: number, w: number) => merge([cylZ(r, w, TYRE), cylZ(r * 0.5, w + 0.02, "#6b7075", 10)]);

/** national roundel: saffron (outer) / white / green (centre); facing ±z (side) or +y (top) */
const roundel = (r: number, face: "z+" | "z-" | "y") => {
  const disc = (rr: number, col: string, d: number) => {
    const g = bake(new THREE.CylinderGeometry(rr, rr, 0.02, 24), col, { lo: 0.95, hi: 0.05 });
    if (face === "y") return g.translate(0, d, 0);
    return g.rotateX(Math.PI / 2).translate(0, 0, face === "z+" ? d : -d);
  };
  return [disc(r, "#FF9933", 0), disc(r * 0.66, "#FFFFFF", 0.012), disc(r * 0.33, "#138808", 0.024)];
};
const blades = (n: number, len: number, chord: number, col: string, plane: "xz" | "yz" | "xy") => {
  const parts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const g = new THREE.BoxGeometry(len, 0.05, chord).translate(len / 2, 0, 0);
    if (plane === "xz") g.rotateY(a); else if (plane === "yz") { g.rotateZ(Math.PI / 2).rotateX(a); } else { g.rotateX(Math.PI / 2).rotateZ(a); }
    parts.push(bake(g, col));
  }
  return merge(parts);
};

export const buildVehicle = (type: string, colors: Record<string, string> = {}, params: Record<string, unknown> = {}): BuiltVehicle => {
  const c = (k: string, d: string) => colors[k] ?? d;
  const marks = params.markings !== false;
  switch (type) {
    case "helicopter": {
      const b = c("body", "#5f6b4e"), d = c("detail", "#4b5540");
      const parts = [
        at(capsuleX(1.0, 4.6, b, [1, 1, 0.86]), 0.3, 1.6, 0),
        at(sphere(0.86, GLASS, 12, 8), 2.25, 1.72, 0, 0, [1.0, 0.78, 0.84]),
        ...[0.15, 0.95].flatMap((x) => [-1, 1].map((s) => at(box(0.55, 0.42, 0.04, GLASS), x, 1.68, s * 0.84))),
        ...[-1, 1].map((s) => at(box(0.05, 1.0, 0.05, DARK), -0.45, 1.15, s * 0.85)),
        at(box(2.3, 0.6, 1.05, d), -0.1, 2.35, 0),
        ...[-1, 1].map((s) => at(cylX(0.18, 0.22, 0.7, DARK), -1.35, 2.7, s * 0.36)),
        at(cyl(0.12, 0.14, 0.5, 8, DARK), 0.4, 2.95, 0),
        at(cylX(0.18, 0.46, 5.2, b), -4.3, 1.9, 0),
        at(profile([[0, 0], [0.9, 0], [0.5, 1.5], [-0.25, 1.5]], 0.12, b), -6.9, 1.9, 0),
        at(box(0.7, 0.06, 1.7, b), -5.8, 1.95, 0),
        ...[-1, 1].flatMap((s) => [at(box(4.4, 0.08, 0.12, DARK), 0.2, 0.05, s * 0.9), at(box(0.5, 0.08, 0.12, DARK), 2.55, 0.18, s * 0.9, 0, 1).rotateZ(0)]),
        ...[-1, 1].flatMap((s) => [-0.9, 1.2].map((x) => at(box(0.08, 0.75, 0.08, DARK), x, 0.05, s * 0.75))),
        ...(marks ? [-1, 1].flatMap((s) => roundel(0.38, s > 0 ? "z+" : "z-").map((g) => at(g, -1.25, 1.75, s * 0.86))) : []),
      ];
      return {
        body: merge(parts),
        rotors: [
          { geo: merge([blades(4, 5.4, 0.32, "#25282b", "xz"), cyl(0.22, 0.22, 0.2, 10, DARK)]), pos: [0.4, 3.45, 0], axis: "y", speed: 14 },
          { geo: blades(2, 0.75, 0.14, "#25282b", "xy"), pos: [-6.6, 2.75, 0.14], axis: "z", speed: 30 },
        ],
      };
    }
    case "transport_aircraft": {
      const b = c("body", "#8c949a"), d = c("detail", "#737b81");
      const Y = 2.4;
      const parts = [
        at(capsuleX(1.6, 19, b), 0, Y, 0),
        at(sphere(1.6, b, 14, 10), 9.0, Y - 0.1, 0, 0, [1.25, 0.95, 1]),
        at(box(1.0, 0.42, 2.6, GLASS), 10.0, Y + 0.85, 0),
        ...[-1, 1].map((s) => at(box(0.9, 0.35, 0.04, GLASS), 9.4, Y + 0.75, s * 1.45)),
        ...[-1, 1].flatMap((s) => [3, 0.5, -2, -4.5].map((x) => at(box(0.35, 0.35, 0.04, GLASS), x, Y + 0.45, s * 1.6))),
        at(cylX(0.55, 1.6, 6, b, 14), -12, Y + 0.55, 0),
        at(planform([[2.6, 0], [1.6, 15.5], [0.4, 15.5], [-1.2, 0], [0.4, -15.5], [1.6, -15.5]], 0.32, b), 0, Y + 1.85, 0),
        ...[-8.4, -4.2, 4.2, 8.4].flatMap((z) => [at(cylX(0.38, 0.5, 3.0, d), 2.2, Y + 1.25, z), at(alongX(bake(new THREE.ConeGeometry(0.32, 0.6, 10), DARK)), 3.95, Y + 1.25, z)]),
        at(profile([[0, 0], [3.2, 0], [1.2, 5.2], [-0.4, 5.2]], 0.3, b), -15.2, Y + 1.2, 0),
        at(planform([[0.6, 0], [-0.2, 5.2], [-1.4, 5.2], [-1.8, 0], [-1.4, -5.2], [-0.2, -5.2]], 0.22, b), -14.0, Y + 6.3, 0),
        ...[-1, 1].map((s) => at(box(5.4, 1.2, 0.7, d), 0, 0.85, s * 1.45)),
        ...[-1, 1].flatMap((s) => [-1.4, 1.4].map((x) => at(wheel(0.5, 0.4), x, 0.5, s * 1.6))),
        at(wheel(0.4, 0.3), 8.4, 0.4, 0), at(box(0.12, 1.2, 0.12, DARK), 8.4, 0.4, 0),
        ...(marks ? [...[-1, 1].flatMap((s) => roundel(0.7, s > 0 ? "z+" : "z-").map((g) => at(g, -6.5, Y + 0.3, s * 1.6))), ...[-1, 1].flatMap((s) => roundel(1.0, "y").map((g) => at(g, 1.0, Y + 1.85, s * 11)))] : []),
      ];
      return { body: merge(parts), rotors: [-8.4, -4.2, 4.2, 8.4].map((z) => ({ geo: blades(4, 1.9, 0.26, "#2b2e31", "yz"), pos: [4.15, Y + 1.25, z] as [number, number, number], axis: "x" as const, speed: 22 })) };
    }
    case "fighter_jet": {
      const b = c("body", "#7f8a93"), d = c("detail", "#6b757d");
      const Y = 1.6;
      const parts = [
        at(capsuleX(0.72, 11.5, b), -0.4, Y, 0),
        at(alongX(bake(new THREE.ConeGeometry(0.72, 3.2, 14), d)), 6.9, Y, 0),
        at(cylX(0.03, 0.03, 1.0, DARK, 6), 8.9, Y, 0),
        at(sphere(0.7, GLASS, 14, 8), 3.1, Y + 0.5, 0, 0, [2.0, 0.65, 0.6]),
        at(box(0.06, 0.45, 0.8, DARK), 4.0, Y + 0.45, 0),
        at(planform([[2.4, 0], [-3.6, 4.7], [-4.7, 4.5], [-4.7, -4.5], [-3.6, -4.7]], 0.14, b), 0, Y - 0.05, 0),
        ...[-1, 1].flatMap((s) => [at(box(2.0, 0.75, 0.5, d), 0.9, Y - 0.35, s * 0.82), at(box(0.06, 0.6, 0.42, DARK), 1.92, Y - 0.32, s * 0.82)]),
        at(profile([[-2.0, 0], [-4.4, 3.0], [-5.3, 3.0], [-5.2, 0]], 0.14, b), 0, Y + 0.45, 0),
        at(cylX(0.5, 0.6, 1.0, DARK), -6.4, Y, 0),
        at(cylX(0.4, 0.4, 0.1, "#151618"), -6.95, Y, 0),
        at(box(0.08, 1.1, 0.08, DARK), 5.0, 0.4, 0), at(wheel(0.28, 0.22), 5.0, 0.28, 0),
        ...[-1, 1].flatMap((s) => [at(box(0.08, 1.1, 0.08, DARK), -2.2, 0.4, s * 1.4), at(wheel(0.36, 0.26), -2.2, 0.36, s * 1.4)]),
        ...(marks ? [-1, 1].flatMap((s) => roundel(0.55, "y").map((g) => at(g, -2.6, Y + 0.03, s * 2.7))) : []),
      ];
      return { body: merge(parts), rotors: [] };
    }
    case "patrol_ship": {
      const hull = c("body", "#8d969c"), sup = c("deck", "#b7bec3");
      const h = new THREE.BoxGeometry(30, 3, 6, 10, 1, 1), p = h.getAttribute("position");
      for (let i = 0; i < p.count; i++) { const x = p.getX(i); if (x > 6) p.setZ(i, p.getZ(i) * Math.max(0.05, 1 - (x - 6) / 9.5)); if (p.getY(i) < 0) p.setZ(i, p.getZ(i) * 0.72); }
      const radar = merge([box(0.15, 0.6, 2.6, "#d9dde0"), box(0.3, 0.3, 0.3, DARK)]);
      const parts = [
        bake(h.translate(0, 0.9, 0), hull),
        at(box(29.6, 0.5, 5.9, "#7a2b2b"), 0, -0.6, 0),
        at(box(24, 0.12, 5.2, "#7d8388"), -2.5, 2.4, 0),
        at(box(10, 2.6, 4.4, sup), -3.5, 2.4, 0),
        at(box(4.6, 2.0, 4.0, sup), -1.2, 5.0, 0),
        at(box(0.6, 0.55, 4.06, GLASS), 1.0, 6.1, 0),
        ...[-1, 1].map((s) => at(box(3.6, 0.45, 0.04, GLASS), -1.4, 6.1, s * 2.02)),
        at(cyl(0.16, 0.24, 5, 8, "#5c6166"), -1.5, 7.0, 0),
        at(box(0.12, 0.12, 2.6, "#5c6166"), -1.5, 10.0, 0), at(box(0.12, 0.12, 1.8, "#5c6166"), -1.5, 11.0, 0),
        at(box(2.0, 2.4, 2.2, sup), -7.2, 4.9, 0), at(box(2.05, 0.4, 2.25, "#2b2d30"), -7.2, 7.2, 0),
        ...[-1, 1].flatMap((s) => [-5.4, -2.2].map((x) => at(capsuleX(0.42, 2.4, "#e8732c", [1, 0.8, 1]), x, 4.2, s * 2.45))),
        ...[-1, 1].map((s) => at(box(24, 0.06, 0.06, "#cfd4d8"), -2.5, 3.2, s * 2.75)),
        ...[-1, 1].flatMap((s) => Array.from({ length: 12 }, (_, i) => at(box(0.05, 0.8, 0.05, "#cfd4d8"), -14 + i * 2.2, 2.4, s * 2.75))),
        // generic deck gun at rest on the bow
        at(cyl(0.95, 1.05, 0.9, 16, "#9aa2a8"), 7.8, 2.4, 0), at(box(1.5, 0.7, 1.3, "#9aa2a8"), 7.9, 3.1, 0),
        at(cylX(0.13, 0.1, 3.2, "#6d7378"), 10.0, 3.45, 0),
      ];
      return { body: merge(parts), rotors: [{ geo: radar, pos: [-1.5, 11.6, 0], axis: "y", speed: 2.2 }] };
    }
    case "truck": {
      const b = c("body", "#5c6a45"), cv = c("canvas", "#6e7a52");
      const parts = [
        at(box(7.6, 0.35, 2.3, DARK), -0.4, 0.75, 0),
        at(box(2.3, 1.9, 2.4, b), 3.0, 1.0, 0), at(box(0.9, 0.9, 2.3, b), 4.5, 1.0, 0),
        at(box(0.08, 0.7, 2.0, GLASS), 4.16, 2.0, 0), ...[-1, 1].map((s) => at(box(0.9, 0.6, 0.04, GLASS), 3.2, 2.0, s * 1.21)),
        at(box(0.06, 0.6, 1.6, "#3b3f36"), 4.97, 1.1, 0), ...[-1, 1].map((s) => at(box(0.08, 0.22, 0.3, "#f2e3a0"), 4.98, 1.5, s * 0.85)),
        at(box(0.25, 0.25, 2.5, DARK), 5.05, 0.75, 0),
        at(box(5.2, 0.6, 2.5, b), -1.1, 1.1, 0), at(box(5.2, 1.9, 2.5, cv), -1.1, 1.7, 0),
        ...[-3.2, -1.1, 1.0].map((x) => at(box(0.08, 1.95, 2.56, "#4f5a3e"), x, 1.7, 0)),
        ...[-2.7, -1.0, 3.2].flatMap((x) => [-1.15, 1.15].map((z) => at(wheel(0.55, 0.4), x, 0.55, z))),
        at(wheel(0.5, 0.3).rotateX(Math.PI / 2), 1.7, 1.4, 1.3),
      ];
      return { body: merge(parts), rotors: [] };
    }
    case "jeep": {
      const b = c("body", "#5c6a45");
      const parts = [
        at(box(3.6, 0.8, 1.7, b), 0, 0.55, 0), at(box(1.2, 0.25, 1.6, b), 1.2, 1.35, 0),
        at(box(0.06, 0.65, 1.5, GLASS), 0.55, 1.35, 0), at(box(0.08, 0.08, 1.6, DARK), 0.55, 2.0, 0),
        ...[-1, 1].map((s) => at(box(0.08, 0.18, 0.18, "#f2e3a0"), 1.82, 1.05, s * 0.6)), at(box(0.05, 0.45, 1.0, "#3b3f36"), 1.82, 0.7, 0),
        ...[-1.2, 1.2].flatMap((x) => [-0.9, 0.9].map((z) => at(wheel(0.42, 0.3), x, 0.42, z))),
        at(wheel(0.4, 0.25).rotateY(Math.PI / 2).rotateZ(0), -1.9, 1.0, 0),
        at(box(0.9, 0.5, 0.5, "#4f5a3e"), -0.6, 1.35, -0.5), at(box(0.9, 0.5, 0.5, "#4f5a3e"), -0.6, 1.35, 0.5),
      ];
      return { body: merge(parts), rotors: [] };
    }
    default:
      return { body: box(2, 1, 1, "#888888"), rotors: [] };
  }
};

export type BuiltProp = { geo: THREE.BufferGeometry; flag?: { w: number; h: number; pos: [number, number, number] } };
export const buildProp = (type: string, params: Record<string, unknown> = {}): BuiltProp => {
  switch (type) {
    case "flag_india": {
      const H = (params.poleHeight as number) ?? 5;
      return { geo: merge([at(cyl(0.05, 0.07, H, 6, "#d9d9d9"), 0, 0, 0), at(sphere(0.1, "#e0b84a", 6, 4), 0, H, 0), at(cyl(0.5, 0.6, 0.25, 8, "#b8b2a4"), 0, 0, 0)]), flag: { w: 1.8, h: 1.2, pos: [0.05, H - 0.65, 0] } };
    }
    case "field_gun_display": {
      // generic towed field gun on a display plinth, barrel at rest — museum/memorial context only
      const col = (params.color as string) ?? "#56603f";
      return { geo: merge([
        at(box(4.4, 0.3, 2.6, "#b9b2a2"), 0, 0, 0),
        ...[-1, 1].map((s) => at(wheel(0.62, 0.22), 0, 0.92, s * 0.95)),
        at(cylZ(0.08, 1.9, DARK), 0, 0.92, 0),
        at(box(0.12, 1.0, 1.6, col), 0.25, 1.0, 0, 0, 1).rotateZ(0),
        at(box(1.4, 0.45, 0.55, col), 0.1, 1.05, 0),
        at(cylX(0.12, 0.09, 2.8, col), 1.9, 1.35, 0),
        ...[-1, 1].map((s) => at(box(2.2, 0.16, 0.16, col), -1.15, 0.45, s * 0.35, s * 0.18)),
      ]) };
    }
    case "tent": return { geo: merge(tentExterior(TENT, { wall: params.color as string | undefined }, !!params.snow)) };
    case "bell_tent": return { geo: merge([bake(new THREE.ConeGeometry(2, 2.2, 4).rotateY(Math.PI / 4).translate(0, 1.1, 0), (params.color as string) ?? "#6f7a52", { jitter: 0.04 }), at(box(0.7, 1.2, 0.05, "#3c3f33"), 0, 0, 1.42), at(cyl(0.03, 0.03, 2.4, 5, "#4a3a2a"), 0, 0, 0)]) };
    case "crates": return { geo: merge([at(box(1, 0.8, 0.8, "#8a6a42", { jitter: 0.08 }), 0, 0, 0), at(box(0.9, 0.7, 0.8, "#7d5f3b", { jitter: 0.08 }), 1.05, 0, 0.1, 0.2), at(box(0.8, 0.6, 0.7, "#937248"), 0.4, 0.8, 0, 0.4), at(box(1.02, 0.08, 0.82, "#5a4630"), 0, 0.4, 0), at(box(0.34, 0.34, 0.02, "#e9e2d0"), 0, 0.42, 0.41)]) };
    case "wreath": return { geo: merge([bake(new THREE.TorusGeometry(0.5, 0.14, 6, 14).translate(0, 0.65, 0), "#3f6b38", { jitter: 0.2 }), at(box(0.12, 0.7, 0.12, "#5a4a3a"), -0.3, 0, -0.1, 0.3), at(box(0.12, 0.7, 0.12, "#5a4a3a"), 0.3, 0, -0.1, -0.3), at(sphere(0.12, "#e98a2a", 6, 4), 0, 0.2, 0.14), at(sphere(0.1, "#e98a2a", 6, 4), 0.35, 0.5, 0.12), at(sphere(0.1, "#e98a2a", 6, 4), -0.35, 0.5, 0.12)]) };
    case "signpost": return { geo: merge([at(box(0.12, 2.2, 0.12, "#6b4f3a"), 0, 0, 0), at(box(1.4, 0.4, 0.06, "#d8cfb8"), 0.5, 1.7, 0)]) };
    case "campfire": return { geo: merge([...[0, 1, 2, 3, 4].map((i) => at(sphere(0.18, "#6d6a66", 5, 4), Math.cos(i * 1.26) * 0.5, 0.05, Math.sin(i * 1.26) * 0.5)), at(cone(0.3, 0.6, 5, "#f29a2e"), 0, 0, 0), at(cone(0.16, 0.45, 5, "#ffd86b"), 0, 0.05, 0)]) };
    case "memorial_stone": return { geo: merge([at(box(1.6, 0.3, 0.8, "#9c978d"), 0, 0, 0), at(box(1.2, 1.4, 0.35, "#b6b0a4"), 0, 0.3, 0)]) };
    case "bench": return { geo: merge([at(box(2, 0.1, 0.5, "#7a5a3a"), 0, 0.45, 0), at(box(0.1, 0.45, 0.45, "#4a3a2a"), -0.8, 0, 0), at(box(0.1, 0.45, 0.45, "#4a3a2a"), 0.8, 0, 0)]) };
    default: return { geo: box(0.6, 0.6, 0.6, "#999999") };
  }
};
