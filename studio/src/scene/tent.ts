// Generic ridge tent, shared by the `tent` prop, the `tent_camp` environments and the `tent_interior` environment so the
// outside and the inside always match: same size, door in the +z gable, door centre at x = 0.
// Generic canvas tent: no unit markings, no real camp layout.
import * as THREE from "three";
import { at, bake, box, cyl, sphere } from "../engine/geo";

export type TentSize = { w: number; L: number; wall: number; ridge: number; doorW: number; doorH: number };
/** 5 m wide, 7 m long, 1.3 m side walls, 2.9 m ridge; doorway 1.5 m wide at the floor, 2.05 m high */
export const TENT: TentSize = { w: 5, L: 7, wall: 1.3, ridge: 2.9, doorW: 1.5, doorH: 2.05 };

/** a straight rod between two points (guy rope, pole) */
export const rod = (a: [number, number, number], b: [number, number, number], r: number, color: string) => {
  const A = new THREE.Vector3(...a), d = new THREE.Vector3(...b).sub(A), len = d.length();
  const g = new THREE.CylinderGeometry(r, r, 1, 4).translate(0, 0.5, 0);
  g.applyMatrix4(new THREE.Matrix4().compose(A, new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()), new THREE.Vector3(1, len, 1)));
  return bake(g, color);
};

const gable = (t: TentSize, door: boolean) => {
  const h = t.w / 2, dw = t.doorW / 2, s = new THREE.Shape();
  s.moveTo(-h, 0);
  if (door) { s.lineTo(-dw, 0); s.lineTo(-dw * 0.8, t.doorH); s.lineTo(dw * 0.8, t.doorH); s.lineTo(dw, 0); }
  s.lineTo(h, 0); s.lineTo(h, t.wall); s.lineTo(0, t.ridge); s.lineTo(-h, t.wall); s.closePath();
  return new THREE.ShapeGeometry(s);
};

/** walls + roof + both gables. open = the +z gable has a real doorway cut out (used by the interior). */
export const tentShell = (t: TentSize, wallCol: string, roofCol: string, open: boolean, snow = false) => {
  const h = t.w / 2, z0 = -t.L / 2, z1 = t.L / 2;
  const prof: [number, number][] = [[h, 0], [h, t.wall], [0, t.ridge], [-h, t.wall], [-h, 0]];
  const parts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 4; i++) {
    const [ax, ay] = prof[i], [bx, by] = prof[i + 1], g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(new Float32Array([ax, ay, z0, bx, by, z0, bx, by, z1, ax, ay, z0, bx, by, z1, ax, ay, z1]), 3));
    const roof = i === 1 || i === 2;
    parts.push(bake(g, roof ? roofCol : wallCol, { jitter: 0.03, seed: 3 + i, ...(snow && roof ? { top: "#f1f5fa", topAbove: t.wall + 0.2 } : {}) }));
  }
  parts.push(bake(gable(t, open).translate(0, 0, z1), wallCol, { jitter: 0.03 }));
  parts.push(bake(gable(t, false).rotateY(Math.PI).translate(0, 0, z0), wallCol, { jitter: 0.03 }));
  return parts;
};

/** the outside of a pitched tent: shell, dark doorway with tied-back flaps, ridge caps, guy ropes and pegs, seams */
export const tentExterior = (t: TentSize = TENT, colors: { wall?: string; roof?: string } = {}, snow = false) => {
  const wall = colors.wall ?? "#6f7a52", roof = colors.roof ?? "#7a865a", h = t.w / 2, z1 = t.L / 2, dw = t.doorW / 2;
  const parts = tentShell(t, wall, roof, false, snow);
  const door = new THREE.Shape([new THREE.Vector2(-dw, 0), new THREE.Vector2(dw, 0), new THREE.Vector2(dw * 0.8, t.doorH), new THREE.Vector2(-dw * 0.8, t.doorH)]);
  parts.push(bake(new THREE.ShapeGeometry(door).translate(0, 0, z1 + 0.02), "#1d1b16"));
  for (const s of [-1, 1]) {
    parts.push(at(cyl(0.11, 0.09, t.doorH * 0.92, 6, "#5c6644"), s * (dw + 0.08), 0, z1 + 0.09)); // rolled, tied-back flap
    parts.push(at(box(0.04, 0.05, 0.22, "#3a3326"), s * (dw + 0.08), t.doorH * 0.6, z1 + 0.09)); // tie
  }
  for (const z of [-t.L / 2, t.L / 2]) parts.push(at(sphere(0.09, "#4a3a2a", 6, 4), 0, t.ridge + 0.04, z));
  parts.push(at(box(0.06, 0.04, t.L + 0.1, "#55603f"), 0, t.ridge - 0.01, 0)); // ridge seam
  for (const s of [-1, 1]) for (const z of [-t.L / 3, 0, t.L / 3]) {
    const eave: [number, number, number] = [s * h, t.wall, z], peg: [number, number, number] = [s * (h + 1.3), 0.05, z];
    parts.push(rod(eave, peg, 0.012, "#d8ceb0"), at(box(0.06, 0.12, 0.06, "#4a3a2a"), peg[0], 0, peg[2]));
  }
  parts.push(rod([0, t.ridge, -t.L / 2], [0, 0.05, -(t.L / 2 + 1.6)], 0.012, "#d8ceb0")); // back gable only: the doorway stays clear
  for (const s of [-1, 1]) parts.push(at(box(0.04, 0.03, t.L, "#5c6644"), s * h * 1.002, t.wall, 0)); // eave seam
  return parts;
};
