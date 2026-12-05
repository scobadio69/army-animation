// One shot (or the reveal backdrop) as an unlit Three.js scene. No lights, no shadows, no post-processing.
import React, { useLayoutEffect, useMemo } from "react";
import { useThree } from "@react-three/fiber";
import * as THREE from "three";
import type { ActorPlan, EnvParams, PropPlan, ShotPlan, Vec3, VehiclePlan, Profile } from "../plan";
import { buildEnvironment, INTERIOR, SKY, type TimeOfDay } from "./environments";
import { buildProp, buildVehicle } from "./vehicles";
import { cameraPose, INTERIOR_BOUNDS, SUBJECT_SIZE } from "./camera";
import { Crowd } from "./Crowd";
import { cardTexture, phaseAt, walkFacing } from "../engine/cards";
import { drawFlag } from "../engine/flag";
import { inkHull, inkMat, lerp, rng, vcMat } from "../engine/geo";

type Ctx = { tSec: number; u: number; profile: Profile; tint: THREE.Color; yawTo: (x: number, z: number) => number; cam: Vec3; look: Vec3 };

const useTinted = (tint: THREE.Color, side: THREE.Side = THREE.FrontSide) => useMemo(() => { const m = vcMat(side); m.color.copy(tint); return m; }, [tint, side]);

const Env: React.FC<{ env: EnvParams; tint: THREE.Color }> = ({ env, tint }) => {
  const built = useMemo(() => buildEnvironment(env), [JSON.stringify(env)]);
  const mat = useTinted(tint, built.interior ? THREE.DoubleSide : THREE.FrontSide);
  useLayoutEffect(() => () => { built.geo.dispose(); built.water?.dispose(); }, [built]);
  return <>
    <mesh geometry={built.geo} material={mat} />
    {built.water && <mesh geometry={built.water} material={mat} />}
  </>;
};

const actorPos = (a: ActorPlan, u: number): [number, number] => a.walkTo ? [lerp(a.x, a.walkTo[0], u), lerp(a.z, a.walkTo[1], u)] : [a.x, a.z];

const Actor: React.FC<{ a: ActorPlan; c: Ctx }> = ({ a, c }) => {
  const res = c.profile.scale >= 1 ? 0.75 : 0.42;
  const pose = a.walkTo && a.pose === "stand" ? "walk" : a.pose;
  // walkers: the card is chosen from the walk direction RELATIVE TO THE CAMERA (back / front / screen-left / screen-right);
  // standing actors keep the facing the storyboard gives (already screen-relative)
  const walking = !!a.walkTo && Math.hypot(a.walkTo[0] - a.x, a.walkTo[1] - a.z) > 0.05;
  const facing = walking ? walkFacing([a.walkTo![0] - a.x, a.walkTo![1] - a.z], c.cam, c.look) : a.facing;
  const tex = cardTexture(a.outfit, pose, facing, phaseAt(pose, c.tSec, a.seed), a.expr, a.seed, res);
  const mat = useMemo(() => new THREE.MeshBasicMaterial({ map: tex, transparent: false, alphaTest: 0.5, side: THREE.DoubleSide, fog: true }), [tex]);
  useLayoutEffect(() => { mat.color.copy(c.tint); }, [mat, c.tint]);
  const H = (a.heightM ?? 1.75) / 0.8, W = H * 0.6;
  const [x, z] = actorPos(a, c.u);
  const flip = facing === "left" ? -1 : 1; // side cards are drawn facing screen-right
  return <mesh position={[x, H / 2 - 0.025 * H, z]} rotation={[0, c.yawTo(x, z), 0]} scale={[W * flip, H, 1]} material={mat}>
    <planeGeometry args={[1, 1]} />
  </mesh>;
};

const Vehicle: React.FC<{ v: VehiclePlan; c: Ctx; outline: boolean }> = ({ v, c, outline }) => {
  const built = useMemo(() => buildVehicle(v.type, v.colors, v.params), [v.type, JSON.stringify(v.colors ?? {}), JSON.stringify(v.params ?? {})]);
  const mat = useTinted(c.tint), ink = useMemo(() => inkMat(), []);
  const to = v.to ?? v.from, moving = v.motion !== "parked" && v.motion !== "hover";
  const t = moving ? c.u : 0;
  const pos: Vec3 = [lerp(v.from[0], to[0], t), lerp(v.from[1], to[1], t) + (v.motion === "hover" ? 0.25 * Math.sin(c.tSec * 1.6) : 0), lerp(v.from[2], to[2], t)];
  const dx = to[0] - v.from[0], dz = to[2] - v.from[2];
  const yaw = Math.abs(dx) + Math.abs(dz) > 1e-3 ? Math.atan2(-dz, dx) : 0;
  const roll = v.motion === "sail" ? 0.03 * Math.sin(c.tSec * 0.9) : v.motion === "flyby" ? -0.06 : 0;
  const s = v.scale ?? 1;
  return <group position={pos} rotation={[roll, yaw, 0]} scale={s}>
    <mesh geometry={built.body} material={mat} />
    {outline && <mesh geometry={inkHull(built.body, 0.05)} material={ink} />}
    {built.rotors.map((r, i) => <mesh key={i} geometry={r.geo} material={mat} position={r.pos}
      rotation={[r.axis === "x" ? c.tSec * r.speed : 0, r.axis === "y" ? c.tSec * r.speed : 0, r.axis === "z" ? c.tSec * r.speed : 0]} />)}
  </group>;
};

const flagTexCache = new Map<number, THREE.CanvasTexture>();
const flagTexture = (h: number) => {
  if (!flagTexCache.has(h)) {
    const cv = document.createElement("canvas"); cv.width = Math.round(h * 1.5); cv.height = h;
    drawFlag(cv.getContext("2d")!, h);
    const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; flagTexCache.set(h, t);
  }
  return flagTexCache.get(h)!;
};

const Flag: React.FC<{ w: number; h: number; pos: [number, number, number]; c: Ctx }> = ({ w, h, pos, c }) => {
  const geo = useMemo(() => new THREE.PlaneGeometry(w, h, 12, 4).translate(w / 2, 0, 0), [w, h]);
  const base = useMemo(() => Float32Array.from(geo.getAttribute("position").array as Float32Array), [geo]);
  const mat = useMemo(() => new THREE.MeshBasicMaterial({ map: flagTexture(c.profile.scale >= 1 ? 256 : 128), side: THREE.DoubleSide, fog: true }), [c.profile.scale]);
  useLayoutEffect(() => { mat.color.copy(c.tint).lerp(new THREE.Color("#ffffff"), 0.35); }, [mat, c.tint]);
  // gentle deterministic wave (amplitude grows from the hoist to the fly end)
  const p = geo.getAttribute("position") as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) { const x = base[i * 3]; p.setZ(i, (x / w) * 0.12 * Math.sin(x * 3.2 - c.tSec * 5)); }
  p.needsUpdate = true;
  return <mesh geometry={geo} material={mat} position={pos} />;
};

const Prop: React.FC<{ pr: PropPlan; c: Ctx; outline: boolean }> = ({ pr, c, outline }) => {
  const built = useMemo(() => buildProp(pr.type, pr.params), [pr.type, JSON.stringify(pr.params ?? {})]);
  const mat = useTinted(c.tint), ink = useMemo(() => inkMat(), []);
  return <group position={[pr.x, pr.y, pr.z]} rotation={[0, pr.rotY, 0]} scale={pr.scale}>
    <mesh geometry={built.geo} material={mat} />
    {outline && <mesh geometry={inkHull(built.geo, 0.025)} material={ink} />}
    {built.flag && <Flag {...built.flag} c={c} />}
  </group>;
};

const Weather: React.FC<{ kind: string; c: Ctx; center: Vec3 }> = ({ kind, c, center }) => {
  const n = Math.round((kind === "rain" ? 700 : 500) * c.profile.particles);
  const seeds = useMemo(() => { const r = rng(42); return Float32Array.from({ length: n * 3 }, () => r()); }, [n]);
  const geo = useMemo(() => { const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(n * 3), 3)); return g; }, [n]);
  const mat = useMemo(() => new THREE.PointsMaterial({ color: kind === "dust" ? "#d9b98a" : kind === "rain" ? "#b9c8d8" : "#ffffff", size: kind === "rain" ? 0.05 : 0.08, transparent: true, opacity: 0.85, fog: false }), [kind]);
  if (!n || (kind !== "snow" && kind !== "rain" && kind !== "dust")) return null;
  const p = geo.getAttribute("position") as THREE.BufferAttribute;
  const fall = kind === "rain" ? 9 : kind === "snow" ? 0.9 : 0.15, drift = kind === "dust" ? 1.6 : 0.3, Hh = 10;
  for (let i = 0; i < n; i++) {
    const sx = seeds[i * 3], sy = seeds[i * 3 + 1], sz = seeds[i * 3 + 2];
    const y = (((sy * Hh - c.tSec * fall * (0.7 + 0.6 * sx)) % Hh) + Hh) % Hh;
    p.setXYZ(i, center[0] + (sx - 0.5) * 24 + Math.sin(c.tSec * 0.7 + sz * 9) * drift, y, center[2] + (sz - 0.5) * 24);
  }
  p.needsUpdate = true;
  return <points geometry={geo} material={mat} />;
};

export const World: React.FC<{ shot: Pick<ShotPlan, "env" | "timeOfDay" | "weather" | "camera" | "actors" | "vehicles" | "props"> & { crowd?: ShotPlan["crowd"] }; tSec: number; u: number; profile: Profile }> = ({ shot, tSec, u, profile }) => {
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera;
  const sky = SKY[shot.timeOfDay as TimeOfDay];
  const tint = useMemo(() => new THREE.Color(sky.tint), [sky.tint]);
  const bounds = INTERIOR_BOUNDS[shot.env.kind] ?? null, interior = INTERIOR.has(shot.env.kind);
  const focusActor = typeof shot.camera.focus === "number" ? shot.actors[shot.camera.focus] : undefined;
  const dir: [number, number] | null = focusActor?.walkTo ? [focusActor.walkTo[0] - focusActor.x, focusActor.walkTo[1] - focusActor.z] : null;
  const F: Vec3 = typeof shot.camera.focus === "number" && shot.actors[shot.camera.focus]
    ? (() => { const [x, z] = actorPos(shot.actors[shot.camera.focus as number], u); return [x, 0, z] as Vec3; })()
    : Array.isArray(shot.camera.focus) ? shot.camera.focus
    : shot.actors.length ? [shot.actors.reduce((s, a) => s + actorPos(a, u)[0], 0) / shot.actors.length, 0, shot.actors.reduce((s, a) => s + actorPos(a, u)[1], 0) / shot.actors.length]
    : [0, 0, 0];
  // frame vehicles by their size when the shot is about them (no actors, or the focus is a world point near a vehicle)
  const subject = shot.actors.length && typeof shot.camera.focus === "number" ? 1.8
    : Math.max(1.8, ...shot.vehicles.map((v) => (SUBJECT_SIZE[v.type] ?? 4) * (v.scale ?? 1) * (shot.actors.length ? 0.5 : 1)));
  const pose = cameraPose(shot.camera.move, shot.camera.framing, shot.camera.side, F, u, bounds, subject, dir);
  useLayoutEffect(() => {
    camera.fov = 50; camera.near = 0.1; camera.far = 600;
    camera.position.set(...pose.pos); camera.lookAt(...pose.look); camera.updateProjectionMatrix();
  });
  const c: Ctx = { tSec, u, profile, tint, yawTo: (x, z) => Math.atan2(pose.pos[0] - x, pose.pos[2] - z), cam: pose.pos, look: pose.look };
  const fogNear = interior ? 30 : shot.weather === "mist" ? 8 : 30, fogFar = interior ? 120 : shot.weather === "mist" ? 70 : shot.weather === "snow" ? 170 : 260;
  return <>
    <fog attach="fog" args={[new THREE.Color(interior ? "#3a4048" : sky.fog), fogNear, fogFar]} />
    <Env env={shot.env} tint={tint} />
    {shot.props.map((pr, i) => <Prop key={`p${i}`} pr={pr} c={c} outline={profile.outline} />)}
    {shot.vehicles.map((v, i) => <Vehicle key={`v${i}`} v={v} c={c} outline={profile.outline} />)}
    {shot.actors.map((a, i) => <Actor key={`a${i}`} a={a} c={c} />)}
    {shot.crowd && <Crowd crowd={shot.crowd} tSec={tSec} cam={pose.pos} look={pose.look} tint={tint} res={profile.scale >= 1 ? 0.32 : 0.2} />}
    {!interior && <Weather kind={shot.weather} c={c} center={F} />}
  </>;
};
