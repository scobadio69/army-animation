// Camera presets for portrait 9:16 (vertical fov 50°). Pure functions of the shot-local progress u ∈ [0,1].
import type { Vec3 } from "../plan";
import { lerp, smoother } from "../engine/geo";

export type CamPose = { pos: Vec3; look: Vec3 };
const K = { wide: 1.45, medium: 1, close: 0.55 } as const;

/** approximate subject sizes (m) so vehicle shots are framed like vehicles, not people */
export const SUBJECT_SIZE: Record<string, number> = { person: 1.8, helicopter: 9, transport_aircraft: 34, fighter_jet: 14, patrol_ship: 30, truck: 8, jeep: 4 };

/** the camera stays inside these limits in an interior (no camera poking through a wall or the tent roof) */
export type Bounds = { x: number; yMax: number; zMin: number; zMax: number; k: number };
export const INTERIOR_BOUNDS: Record<string, Bounds> = {
  command_room: { x: 7.2, yMax: 4.8, zMin: -8.3, zMax: 4.2, k: 0.62 },
  tent_interior: { x: 1.55, yMax: 1.75, zMin: -3.05, zMax: 3.05, k: 0.75 },
};

/** moves that track a walking actor (camera.focus must be that actor's index) */
export const FOLLOW_MOVES = new Set(["follow", "follow_behind", "lead"]);

/**
 * @param dir  walk direction of the focus actor (x, z), for the follow moves
 *
 * follow         camera alongside the walker, tracking at the walker's speed. side = +1 → the walker moves screen-RIGHT,
 *                side = -1 → screen-LEFT (keep the same side across consecutive shots to keep screen direction).
 *                A little look-room is left in front of the walker.
 * follow_behind  over-the-shoulder from behind, walker walking away from the camera (e.g. into a tent / through a door).
 * lead           camera backs away in front of the walker, who walks toward the camera (e.g. coming out of a door).
 */
export const cameraPose = (move: string, framing: keyof typeof K, side: 1 | -1, F: Vec3, uRaw: number, bounds: Bounds | null = null,
  subject = 1.8, dir: [number, number] | null = null): CamPose => {
  const big = Math.max(1, subject / 5.5), interior = !!bounds;
  const u = smoother(uRaw), k = K[framing] * (bounds ? bounds.k : 1) * big, s = side;
  const [fx, fy, fz] = F, cy = fy + 1.0;
  let pos: Vec3, look: Vec3 = [fx, cy, fz];
  const dl = dir ? Math.hypot(dir[0], dir[1]) : 0;
  const [dx, dz] = dir && dl > 1e-6 ? [dir[0] / dl, dir[1] / dl] : [1, 0];
  const [px, pz] = [-dz, dx]; // perpendicular: camera on this side (× side) sees the walker move screen-right
  switch (dl > 1e-6 || !FOLLOW_MOVES.has(move) ? move : "static_creep") {
    case "establish_glide": pos = [fx + s * lerp(5, 2.5, u), cy + lerp(7, 3, u) * (interior ? 0.4 : 1), fz + lerp(18, 12, u) * k]; look = [fx, cy + lerp(0.4, 0, u), fz]; break;
    case "push_in": pos = [fx + s * 1.2, cy + 0.6, fz + lerp(9, 6, u) * k]; look = [fx, cy + 0.2, fz]; break;
    case "lateral": pos = [fx + s * lerp(-4, 4, u) * k, cy + 0.5, fz + 8 * k]; look = [fx + s * lerp(-1, 1, u), cy, fz]; break;
    case "crane_up": pos = [fx + s * 1.5, cy + lerp(-0.3, 4, u) * (interior ? 0.5 : 1), fz + 8 * k]; look = [fx, cy + lerp(0.6, 0, u), fz]; break;
    case "orbit_lite": { const a = s * lerp(-0.35, 0.35, u), r = 8 * k; pos = [fx + Math.sin(a) * r, cy + 0.8, fz + Math.cos(a) * r]; break; }
    case "low_angle": pos = [fx + s * 1.2, Math.max(0.35, cy - 0.7), fz + lerp(6, 5, u) * k]; look = [fx, cy + 0.9, fz]; break;
    case "close_up": pos = [fx + s * 0.4, fy + 1.5, fz + lerp(3.0, 2.5, u)]; look = [fx, fy + 1.45, fz]; break;
    case "aerial": pos = [fx + s * 3, cy + lerp(16, 13, u), fz + lerp(16, 12, u) * k]; look = [fx, fy, fz]; break;
    case "follow": { const D = 6.5 * k; pos = [fx + px * s * D + dx * 0.6 * k, cy + 0.3, fz + pz * s * D + dz * 0.6 * k]; look = [fx + dx * 0.9 * k, cy, fz + dz * 0.9 * k]; break; }
    case "follow_behind": { const B = 4.4 * k, O = 1.2 * k; pos = [fx - dx * B + px * s * O, cy + 0.6, fz - dz * B + pz * s * O]; look = [fx + dx * 2.2, cy - 0.1, fz + dz * 2.2]; break; }
    case "lead": { const A = 4.6 * k, O = 0.9 * k; pos = [fx + dx * A + px * s * O, cy + 0.25, fz + dz * A + pz * s * O]; look = [fx, cy, fz]; break; }
    case "static_creep":
    default: pos = [fx + s * 1.5, cy + 0.4, fz + lerp(7, 6.4, u) * k];
  }
  pos[1] = Math.max(0.3, pos[1]);
  if (bounds) {
    pos = [Math.min(bounds.x, Math.max(-bounds.x, pos[0])), Math.min(bounds.yMax, pos[1]), Math.min(bounds.zMax, Math.max(bounds.zMin, pos[2]))];
    // keep looking at the subject from a clamped position (avoid a degenerate look when clamped onto it)
    if (Math.hypot(look[0] - pos[0], look[2] - pos[2]) < 0.4) look = [look[0], look[1], look[2] + (pos[2] > look[2] ? -1 : 1)];
  }
  return { pos, look };
};
