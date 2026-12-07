// Flat 2D vector World renderer: drop-in counterpart to 3D World.tsx with identical props ({ shot, tSec, u, profile }).
// Projects world coordinates (x, y, z) with unified perspective, sorts drawables back-to-front,
// applies all 12 camera moves, renders crisp character cards with blinking & breathing sway,
// pose-following cast shadows, contact shadows, optical heat shimmer, mandatory firelight pools & directional rim light,
// atmospheric distance fade, snow/wet/dust materials, and blurred dark foreground framing.
import React from "react";
import type { ActorPlan, Profile, PropPlan, ShotPlan, Vec3, VehiclePlan } from "../plan";
import { PHASES, phaseAt, walkFacing } from "../engine/cards";
import { lerp } from "../engine/geo";
import { mix } from "../engine/toon";
import { SKY, type TimeOfDay } from "../scene/environments";
import { actorPos2D, computeCamera2D, projectPoint, STAGE, toScreen } from "./camera2d";
import { blinkAt, charCardDataUrl } from "./chars2d";
import {
  ContactShadow2D,
  EnvForeground2D,
  EnvGroundDetails2D,
  EnvSkyAndGround2D,
  envStageDrawables,
  INTERIOR_2D,
  skyPaletteFor,
} from "./env2d";
import { clothFlutter, Weather2D } from "./fx2d";
import { PROP_FOOTPRINT_M, Prop2D, VEHICLE_FOOTPRINT_M, Vehicle2D } from "./props2d";

export type World2DProps = {
  shot: Pick<ShotPlan, "env" | "timeOfDay" | "weather" | "camera" | "actors" | "vehicles" | "props"> & {
    crowd?: ShotPlan["crowd"];
  };
  tSec: number;
  u: number;
  profile: Profile;
};

type Drawable = {
  key: string;
  z: number;
  isFireSource?: boolean;
  render: () => React.ReactNode;
};

type FireSource = {
  x: number;
  y: number;
  z: number;
  reachM: number;
  sizeM: number;
  strength: number;
  tips: { x: number; y: number; z: number; sizeM: number }[];
};

const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));

const hexRgb = (hex: string): [number, number, number] => {
  const n = parseInt(hex.slice(1), 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
};

const todMatrix = (tod: TimeOfDay): string | null => {
  if (tod === "day") return null;
  const [r, g, b] = hexRgb(SKY[tod].tint);
  const strength = tod === "night" ? 0.52 : 0.42;
  const mr = (1 - strength + r * strength).toFixed(3);
  const mg = (1 - strength + g * strength).toFixed(3);
  const mb = (1 - strength + b * strength).toFixed(3);
  return `${mr} 0 0 0 0  0 ${mg} 0 0 0  0 0 ${mb} 0 0  0 0 0 1 0`;
};

const isShipSinking = (v: VehiclePlan, shot: World2DProps["shot"]): boolean => {
  if (v.type !== "patrol_ship") return false;
  if (v.params?.sinking || v.motion === "sinking" || /sink/i.test(String(v.params?.state ?? ""))) return true;
  const txt = (shot as Partial<ShotPlan>).onScreenText?.text ?? "";
  return /sink|doob/i.test(txt);
};

const collectFireSources = (shot: World2DProps["shot"]): FireSource[] => {
  const out: FireSource[] = [];
  for (const pr of shot.props) {
    if (pr.type === "campfire") {
      const sz = 0.95 * (pr.scale ?? 1);
      out.push({
        x: pr.x,
        y: (pr.y ?? 0) + 0.45,
        z: pr.z,
        reachM: 2.75,
        sizeM: sz,
        strength: 1.0,
        tips: [{ x: pr.x, y: (pr.y ?? 0) + 1.05 * sz, z: pr.z, sizeM: sz }],
      });
    }
  }
  if (shot.env.kind === "burning_structure") {
    out.push({
      x: 0,
      y: 1.05,
      z: -4.5,
      reachM: 4.5,
      sizeM: 1.6,
      strength: 1.35,
      tips: [
        { x: 0, y: 1.35, z: -4.5, sizeM: 1.28 },
        { x: -0.9, y: 3.45, z: -4.5, sizeM: 1.18 },
        { x: 0.55, y: 3.95, z: -4.5, sizeM: 1.45 },
      ],
    });
  }
  return out;
};

type RimDef = { id: string; dx: number; dy: number; intensity: number };

const evaluateFireLight = (
  wx: number,
  wy: number,
  wz: number,
  fires: FireSource[],
  cam: ReturnType<typeof computeCamera2D>,
  tSec: number
): { intensity: number; nx: number; ny: number; fx: number; fy: number; fireSide: number } | null => {
  if (fires.length === 0) return null;
  let bestStrength = 0;
  let bestFire: FireSource | null = null;
  for (const f of fires) {
    const dist = Math.hypot(wx - f.x, wz - f.z);
    if (dist > f.reachM + 0.6) continue;
    // Strong inside ~2.5 m (or structure reach), smooth falloff across the boundary
    const falloff = dist <= f.reachM * 0.72 ? 1 : clamp(1 - (dist - f.reachM * 0.72) / (f.reachM * 0.45 + 0.6), 0, 1);
    const s = falloff * f.strength;
    if (s > bestStrength) {
      bestStrength = s;
      bestFire = f;
    }
  }
  if (!bestFire || bestStrength <= 0.06) return null;

  const pObj = projectPoint(wx, wy, wz, cam);
  const pFire = projectPoint(bestFire.x, bestFire.y, bestFire.z, cam);
  const dx = pFire.sx - pObj.sx;
  const dy = pFire.sy - pObj.sy;
  const len = Math.hypot(dx, dy) || 1;
  const flick = 0.88 + 0.12 * Math.sin(tSec * 12.4 + wx * 3.1 + wz * 2.3);
  return {
    intensity: clamp(bestStrength * flick, 0, 1),
    nx: dx / len,
    ny: dy / len,
    fx: pFire.sx,
    fy: pFire.sy,
    fireSide: dx < -18 ? -1 : dx > 18 ? 1 : 0,
  };
};

export const World2D: React.FC<World2DProps> = ({ shot, tSec, u, profile }) => {
  const cam = computeCamera2D(shot, u);
  const tod = (shot.timeOfDay as TimeOfDay) ?? "day";
  const interior = INTERIOR_2D.has(shot.env.kind);
  const framing = shot.camera.framing ?? "medium";
  const isSnowy = shot.env.kind === "himalaya_snow" || shot.env.kind === "tent_camp_snow" || shot.weather === "snow";
  const isWet = shot.weather === "rain";

  // Crisp character card resolution scaled by framing so faces (eyes/brows/mouth) remain sharp at medium/close
  const actorRes =
    profile.scale >= 1
      ? framing === "close"
        ? 1.75
        : framing === "medium"
          ? 1.45
          : 1.2
      : framing === "close"
        ? 1.35
        : framing === "medium"
          ? 1.1
          : 0.85;
  const crowdRes = profile.scale >= 1 ? 0.65 : 0.45;
  const tintMat = todMatrix(tod);
  const filterId = `tod-${tod}`;
  const shadowFilterId = `cast-shadow-${tod}`;
  const skyHaze = skyPaletteFor(tod, shot.env.kind).low;
  const hyScreen = toScreen(STAGE.width / 2, cam.horizonY, cam).y;

  // Subtle living camera micro-drift so even a static shot never freezes
  const driftX = 3.2 * Math.sin(tSec * 0.92);
  const driftY = 2.4 * Math.cos(tSec * 0.71);
  const liveCamTransform = `translate(${driftX.toFixed(2)}, ${driftY.toFixed(2)}) ${cam.transform}`;

  const fires = collectFireSources(shot);
  const rimDefs: RimDef[] = [];
  const registerRim = (key: string, fl: ReturnType<typeof evaluateFireLight>): string | undefined => {
    if (!fl || fl.intensity <= 0.08) return undefined;
    const id = `rim_${key}`;
    rimDefs.push({
      id,
      dx: -fl.nx * 6.5,
      dy: -fl.ny * 4.5,
      intensity: fl.intensity,
    });
    return `url(#${id})`;
  };

  // Detect sinking ship waterline wake so Water2D draws live ripples & foam around the sinking hull
  let sinkingWake: { cx: number; cy: number; width: number; progress: number } | null = null;
  for (const v of shot.vehicles) {
    if (isShipSinking(v, shot)) {
      const to = v.to ?? v.from;
      const t = v.motion !== "parked" && v.motion !== "hover" ? u : 0;
      const vx = lerp(v.from[0], to[0], t);
      const vy = lerp(v.from[1], to[1], t);
      const vz = lerp(v.from[2], to[2], t);
      const pv = projectPoint(vx, vy, vz, cam);
      if (pv.visible) {
        const sp = toScreen(pv.sx, pv.sy, cam);
        sinkingWake = { cx: sp.x, cy: sp.y, width: 20 * STAGE.ppm * pv.scale * (v.scale ?? 1) * cam.zoom, progress: u };
      }
      break;
    }
  }

  // Atmospheric fade buckets (25-44% mix toward sky horizon for far drawables)
  const atmoBucketFilter = (depth: number, isFireSource = false): string | undefined => {
    if (interior || isFireSource || depth <= 5.5) return undefined;
    if (depth > 22) return "url(#atmo-3)";
    if (depth > 13) return "url(#atmo-2)";
    return "url(#atmo-1)";
  };

  const drawables: Drawable[] = [];

  // 1. Environment mid-stage props/architecture
  for (const d of envStageDrawables(shot.env, tSec, u, profile.particles, shot.weather)) {
    drawables.push({
      key: `env_${d.key}`,
      z: d.z,
      isFireSource: d.isFireSource,
      render: () => {
        const depth = cam.zRef - d.z;
        const fl = d.isFireSource ? null : evaluateFireLight(0, 0.8, d.z, fires, cam, tSec);
        const rimF = registerRim(`env_${d.key}`, fl);
        const atmoF = rimF ? undefined : atmoBucketFilter(depth, d.isFireSource);
        return (
          <g filter={rimF ?? atmoF}>
            {d.render(cam)}
          </g>
        );
      },
    });
  }

  // 2. Storyboard props
  shot.props.forEach((pr: PropPlan, i: number) => {
    const isFire = pr.type === "campfire";
    drawables.push({
      key: `prop_${i}`,
      z: pr.z,
      isFireSource: isFire,
      render: () => {
        const p = projectPoint(pr.x, pr.y ?? 0, pr.z, cam);
        if (!p.visible) return null;
        const sc = pr.scale ?? 1;
        const s = p.scale * sc;
        const fp = PROP_FOOTPRINT_M[pr.type] ?? 0.65;
        const fl = isFire ? null : evaluateFireLight(pr.x, (pr.y ?? 0) + 0.4, pr.z, fires, cam, tSec);
        const rimF = registerRim(`pr_${i}`, fl);
        const atmoF = rimF ? undefined : atmoBucketFilter(p.depth, isFire);
        return (
          <g key={`pr_${i}`} transform={`translate(${p.sx.toFixed(1)}, ${p.sy.toFixed(1)}) scale(${s.toFixed(4)})`}>
            {pr.type !== "bridge_span" && (
              <ContactShadow2D
                rx={(fp * STAGE.ppm) / sc}
                ry={(fp * STAGE.ppm * 0.22) / sc}
                opacity={isFire ? 0.22 : 0.36}
              />
            )}
            <g filter={rimF ?? atmoF}>
              <Prop2D
                pr={pr}
                tSec={tSec}
                u={u}
                particlesScale={profile.particles}
                seed={(shot.env.seed ?? 1) + i * 17}
                snow={isSnowy}
                wet={isWet}
              />
            </g>
          </g>
        );
      },
    });
  });

  // 3. Storyboard vehicles
  shot.vehicles.forEach((v: VehiclePlan, i: number) => {
    const to = v.to ?? v.from;
    const moving = v.motion !== "parked" && v.motion !== "hover";
    const t = moving ? u : 0;
    const pos: Vec3 = [
      lerp(v.from[0], to[0], t),
      lerp(v.from[1], to[1], t) + (v.motion === "hover" ? 0.25 * Math.sin(tSec * 1.6) : 0),
      lerp(v.from[2], to[2], t),
    ];
    drawables.push({
      key: `veh_${i}`,
      z: pos[2],
      render: () => {
        const p = projectPoint(pos[0], pos[1], pos[2], cam);
        if (!p.visible) return null;
        const s = p.scale * (v.scale ?? 1);
        const fp = VEHICLE_FOOTPRINT_M[v.type] ?? 2.2;
        const grounded = pos[1] < 0.25 && v.type !== "patrol_ship";
        const airborneNear = !grounded && pos[1] < 14 && v.type !== "patrol_ship";
        const gPt = grounded || airborneNear ? projectPoint(pos[0], 0, pos[2], cam) : null;
        const altFade = airborneNear ? clamp(1 - pos[1] / 16, 0.14, 0.4) : 0.4;
        const fl = evaluateFireLight(pos[0], pos[1] + 1.0, pos[2], fires, cam, tSec);
        const rimF = registerRim(`vh_${i}`, fl);
        const atmoF = rimF ? undefined : atmoBucketFilter(p.depth, false);
        return (
          <g key={`vh_${i}`}>
            {gPt && gPt.visible && (
              <ContactShadow2D
                cx={gPt.sx}
                cy={gPt.sy + 3 * s}
                rx={STAGE.ppm * fp * gPt.scale * (v.scale ?? 1)}
                ry={STAGE.ppm * fp * 0.22 * gPt.scale * (v.scale ?? 1)}
                opacity={altFade}
              />
            )}
            <g transform={`translate(${p.sx.toFixed(1)}, ${p.sy.toFixed(1)}) scale(${s.toFixed(4)})`} filter={rimF ?? atmoF}>
              <Vehicle2D
                v={v}
                tSec={tSec}
                u={u}
                particlesScale={profile.particles}
                sinkingHint={isShipSinking(v, shot)}
                uid={`v${i}_${Math.round(tSec * 30)}`}
                wet={isWet}
              />
            </g>
          </g>
        );
      },
    });
  });

  // 4. Actors (high-res crisp 2D character cards with blinking, breathing sway, pose-following cast shadow, & firelight)
  shot.actors.forEach((a: ActorPlan, i: number) => {
    const [x, z] = actorPos2D(a, u);
    drawables.push({
      key: `act_${i}`,
      z,
      render: () => {
        const p = projectPoint(x, 0, z, cam);
        if (!p.visible) return null;
        const pose = a.walkTo && a.pose === "stand" ? "walk" : a.pose;
        const walking = !!a.walkTo && Math.hypot(a.walkTo[0] - a.x, a.walkTo[1] - a.z) > 0.05;
        const facing = walking ? walkFacing([a.walkTo![0] - a.x, a.walkTo![1] - a.z], cam.cam, cam.look) : a.facing;
        const blink = blinkAt(tSec, a.seed);

        const fl = evaluateFireLight(x, 1.0, z, fires, cam, tSec);
        const rimF = registerRim(`act_${i}`, fl);
        const atmoF = rimF ? undefined : atmoBucketFilter(p.depth, false);

        // Facing-toward-fire check for warm bounce on the face
        let fireBounce = 0;
        let lightAngle = (-120 * Math.PI) / 180;
        if (fl) {
          lightAngle = Math.atan2(fl.fy - (p.sy - 180 * p.scale), fl.fx - p.sx);
          const facingFire =
            facing === "front" ||
            (facing === "left" && fl.fireSide <= 0) ||
            (facing === "right" && fl.fireSide >= 0);
          fireBounce = fl.intensity * (facingFire ? 1.0 : 0.35);
        }

        const url = charCardDataUrl({
          outfit: a.outfit,
          pose,
          facing,
          phaseIdx: phaseAt(pose, tSec, a.seed),
          expr: a.expr,
          seed: a.seed,
          res: actorRes,
          blink,
          light: lightAngle,
          fireBounce,
          fireSide: fl ? fl.fireSide : 0,
        });

        const H = ((a.heightM ?? 1.75) / 0.8) * STAGE.ppm * p.scale;
        const W = H * 0.6;
        const flip = facing === "left" ? -1 : 1;

        // Smooth ~3 s breathing sway (2-3 px visible screen sway) on held/idle poses
        const isIdle = pose === "stand" || pose === "look" || pose === "sit" || pose === "wave";
        const omega = (Math.PI * 2) / 3.0;
        const breatheScaleY = isIdle ? 1 + 0.0085 * Math.sin(tSec * omega + a.seed) : 1;
        const swayX = isIdle ? (2.6 / Math.max(0.7, cam.zoom)) * Math.sin(tSec * omega + a.seed * 0.7) : 0;
        const headSwayDeg = isIdle ? 0.9 * Math.sin(tSec * omega + a.seed * 1.3) : 0;

        // Cast shadow direction: away from fire if fire-lit, else away from upper-left key light
        const skewDeg = fl ? clamp(-fl.fireSide * 38 - 10, -48, 48) : -34;
        const shadowShiftX = fl ? -fl.fireSide * W * 0.14 : W * 0.12;

        // Animated scarf / dupatta / hair ribbon tip for living movement on static shots
        const scarfCol = a.outfit.scarf ?? (a.outfit.hat === "dupatta" ? a.outfit.hatColor : undefined);
        const scarfSway = scarfCol ? clothFlutter(tSec, a.seed + 5, W * 0.045) : 0;

        return (
          <g key={`ac_${i}`} transform={`translate(${p.sx.toFixed(1)}, ${p.sy.toFixed(1)})`}>
            {/* Pose-following cast shadow projected on the ground plane */}
            <g
              filter={`url(#${shadowFilterId})`}
              transform={`translate(${shadowShiftX.toFixed(1)}, 0) skewX(${skewDeg.toFixed(1)}) scale(${flip}, 0.24)`}
            >
              <image href={url} x={(-W / 2).toFixed(1)} y={(-H * 0.975).toFixed(1)} width={W.toFixed(1)} height={H.toFixed(1)} />
            </g>

            {/* Tight soft contact shadow ellipse under the feet */}
            <ContactShadow2D rx={W * 0.28} ry={W * 0.068} opacity={0.44} />

            {/* Actor sprite with breathing sway & firelight rim / atmospheric fade (filter outside flip so rim stays fire-facing) */}
            <g filter={rimF ?? atmoF}>
              <g
                transform={`translate(${swayX.toFixed(2)}, 0) rotate(${headSwayDeg.toFixed(2)}, 0, ${(-H * 0.35).toFixed(1)}) scale(${flip}, ${breatheScaleY.toFixed(4)})`}
              >
                <image href={url} x={(-W / 2).toFixed(1)} y={(-H * 0.975).toFixed(1)} width={W.toFixed(1)} height={H.toFixed(1)} />
                {scarfCol && facing !== "back" && (
                  <path
                    d={`M ${(W * 0.09).toFixed(1)} ${(-H * 0.54).toFixed(1)} Q ${(W * 0.14 + scarfSway).toFixed(1)} ${(-H * 0.44).toFixed(1)} ${(W * 0.12 + scarfSway * 1.4).toFixed(1)} ${(-H * 0.36).toFixed(1)}`}
                    fill="none"
                    stroke={scarfCol}
                    strokeWidth={Math.max(3, W * 0.025)}
                    strokeLinecap="round"
                    opacity={0.85}
                  />
                )}
              </g>
            </g>
          </g>
        );
      },
    });
  });

  // 5. Background crowd (deterministic wrapped positions, depth-sorted)
  if (shot.crowd) {
    const cr = shot.crowd;
    const [x0, z0, x1, z1] = cr.area;
    const W = Math.max(0.1, x1 - x0);
    const D = Math.max(0.1, z1 - z0);
    const moving = cr.pose === "walk" && cr.speed > 0;
    const [hx, hz] = cr.heading;
    const hl = Math.hypot(hx, hz) || 1;
    const facing = moving ? walkFacing([hx, hz], cam.cam, cam.look) : "front";
    const flip = facing === "left" ? -1 : 1;

    cr.members.forEach((mem, mi) => {
      let x = mem.x;
      let z = mem.z;
      if (moving) {
        x = x0 + ((((x - x0) + (hx / hl) * cr.speed * tSec) % W) + W) % W;
        z = z0 + ((((z - z0) + (hz / hl) * cr.speed * tSec) % D) + D) % D;
      } else {
        x += 0.045 * Math.sin(tSec * 1.9 + mi);
      }
      const variant = cr.variants[mem.v];
      if (!variant) return;
      drawables.push({
        key: `crd_${mi}`,
        z,
        render: () => {
          const p = projectPoint(x, 0, z, cam);
          if (!p.visible) return null;
          const phase = (phaseAt(cr.pose, tSec, 0) + mem.k) % PHASES;
          const url = charCardDataUrl({
            outfit: variant.outfit,
            pose: cr.pose,
            facing,
            phaseIdx: phase,
            expr: "neutral",
            seed: 3 + mem.v,
            res: crowdRes,
            blink: blinkAt(tSec, 3 + mi * 7),
          });
          const H = (variant.heightM / 0.8) * mem.s * STAGE.ppm * p.scale;
          const Wd = H * 0.6;
          const atmoF = atmoBucketFilter(p.depth, false);
          return (
            <g key={`cm_${mi}`} transform={`translate(${p.sx.toFixed(1)}, ${p.sy.toFixed(1)})`}>
              <g filter={`url(#${shadowFilterId})`} transform={`translate(${(Wd * 0.1).toFixed(1)}, 0) skewX(-32) scale(${flip}, 0.22)`}>
                <image href={url} x={(-Wd / 2).toFixed(1)} y={(-H * 0.975).toFixed(1)} width={Wd.toFixed(1)} height={H.toFixed(1)} />
              </g>
              <ContactShadow2D rx={Wd * 0.25} ry={Wd * 0.055} opacity={0.32} />
              <g transform={`scale(${flip}, 1)`} filter={atmoF}>
                <image href={url} x={(-Wd / 2).toFixed(1)} y={(-H * 0.975).toFixed(1)} width={Wd.toFixed(1)} height={H.toFixed(1)} />
              </g>
            </g>
          );
        },
      });
    });
  }

  // Sort strictly back-to-front (smaller / more negative z first, larger z in front)
  drawables.sort((a, b) => a.z - b.z);
  // Pre-render drawable nodes so rimDefs are populated cleanly before <defs> is emitted
  const renderedDrawables = drawables.map((d) => ({ key: d.key, z: d.z, isFireSource: d.isFireSource, node: d.render() }));
  const envBgNodesForShimmer =
    fires.length > 0
      ? renderedDrawables.filter((d) => d.key.startsWith("env_") && !d.isFireSource && d.z < Math.max(...fires.map((f) => f.z)) - 0.5)
      : [];

  // Primary fire screen center for radial ground/background distance darkening
  const primaryFire = fires[0];
  const primaryFireScreen = primaryFire
    ? (() => {
        const pf = projectPoint(primaryFire.x, primaryFire.y, primaryFire.z, cam);
        const sp = toScreen(pf.sx, pf.sy, cam);
        return {
          cxPct: clamp((sp.x / STAGE.width) * 100, 10, 90).toFixed(1),
          cyPct: clamp((sp.y / STAGE.height) * 100, 20, 85).toFixed(1),
        };
      })()
    : null;
  const darkAlpha = tod === "night" ? 0.48 : tod === "dawn" || tod === "golden" ? 0.34 : 0.24;

  // Screen-space shimmer columns positioned strictly above flame tips
  const shimmerColumns = fires.flatMap((f, fi) =>
    f.tips.map((tip, ti) => {
      const pt = projectPoint(tip.x, tip.y, tip.z, cam);
      if (!pt.visible) return null;
      const sp = toScreen(pt.sx, pt.sy, cam);
      const sizePx = tip.sizeM * STAGE.ppm * pt.scale * cam.zoom;
      return {
        key: `sh_${fi}_${ti}`,
        cx: sp.x,
        cy: sp.y - sizePx * 0.85,
        rx: Math.max(24, sizePx * 0.72),
        ry: Math.max(48, sizePx * 1.15),
      };
    })
  );

  const shadowAlpha = tod === "overcast" || tod === "night" ? 0.22 : 0.34;

  return (
    <svg
      viewBox={`0 0 ${STAGE.width} ${STAGE.height}`}
      width="100%"
      height="100%"
      preserveAspectRatio="xMidYMid slice"
      style={{ display: "block", width: "100%", height: "100%" }}
    >
      <defs>
        <radialGradient id="soft-contact-grad" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#0d0914" stopOpacity="0.58" />
          <stop offset="52%" stopColor="#0d0914" stopOpacity="0.26" />
          <stop offset="100%" stopColor="#0d0914" stopOpacity="0" />
        </radialGradient>

        <radialGradient id="fire-ground-pool" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#ffea96" stopOpacity="0.65" />
          <stop offset="34%" stopColor="#ff8b22" stopOpacity="0.42" />
          <stop offset="72%" stopColor="#cf3d14" stopOpacity="0.16" />
          <stop offset="100%" stopColor="#a8260a" stopOpacity="0" />
        </radialGradient>

        {primaryFireScreen && (
          <radialGradient
            id="fire-distance-darken"
            cx={`${primaryFireScreen.cxPct}%`}
            cy={`${primaryFireScreen.cyPct}%`}
            r="78%"
          >
            <stop offset="0%" stopColor="#08060e" stopOpacity="0" />
            <stop offset="28%" stopColor="#08060e" stopOpacity={(darkAlpha * 0.25).toFixed(2)} />
            <stop offset="65%" stopColor="#08060e" stopOpacity={(darkAlpha * 0.68).toFixed(2)} />
            <stop offset="100%" stopColor="#08060e" stopOpacity={darkAlpha.toFixed(2)} />
          </radialGradient>
        )}

        {tintMat && (
          <filter id={filterId}>
            <feColorMatrix type="matrix" values={tintMat} />
          </filter>
        )}

        {/* Pose-following soft cast shadow filter */}
        <filter id={shadowFilterId} x="-15%" y="-15%" width="130%" height="130%">
          <feColorMatrix type="matrix" values={`0 0 0 0 0.08  0 0 0 0 0.06  0 0 0 0 0.12  0 0 0 ${shadowAlpha} 0`} />
          <feGaussianBlur stdDeviation="3.4" />
        </filter>

        {/* Atmospheric distance haze filters (25-43% toward sky horizon color) */}
        {[
          { id: "atmo-1", op: "0.25" },
          { id: "atmo-2", op: "0.34" },
          { id: "atmo-3", op: "0.43" },
        ].map((at) => (
          <filter key={at.id} id={at.id} x="-5%" y="-5%" width="110%" height="110%">
            <feFlood floodColor={skyHaze} floodOpacity={at.op} result="haze" />
            <feComposite in="haze" in2="SourceAlpha" operator="in" result="maskedHaze" />
            <feMerge>
              <feMergeNode in="SourceGraphic" />
              <feMergeNode in="maskedHaze" />
            </feMerge>
          </filter>
        ))}

        {/* Directional warm orange rim-light filters for objects within ~2.5 m of fire */}
        {rimDefs.map((rm) => (
          <filter key={rm.id} id={rm.id} x="-12%" y="-12%" width="124%" height="124%">
            <feOffset in="SourceAlpha" dx={rm.dx.toFixed(1)} dy={rm.dy.toFixed(1)} result="sh1" />
            <feComposite in="SourceAlpha" in2="sh1" operator="out" result="rim1" />
            <feGaussianBlur in="rim1" stdDeviation="1.6" result="rim1Blur" />
            <feComposite in="rim1Blur" in2="SourceAlpha" operator="in" result="rim1Clip" />
            <feFlood floodColor="#ff942e" floodOpacity={(0.86 * rm.intensity).toFixed(2)} result="c1" />
            <feComposite in="c1" in2="rim1Clip" operator="in" result="warmEdge" />

            <feOffset in="SourceAlpha" dx={(rm.dx * 2.4).toFixed(1)} dy={(rm.dy * 2.2).toFixed(1)} result="sh2" />
            <feComposite in="SourceAlpha" in2="sh2" operator="out" result="rim2" />
            <feGaussianBlur in="rim2" stdDeviation="3.5" result="rim2Blur" />
            <feComposite in="rim2Blur" in2="SourceAlpha" operator="in" result="rim2Clip" />
            <feFlood floodColor="#ff6618" floodOpacity={(0.3 * rm.intensity).toFixed(2)} result="c2" />
            <feComposite in="c2" in2="rim2Clip" operator="in" result="warmBounce" />

            <feMerge>
              <feMergeNode in="SourceGraphic" />
              <feMergeNode in="warmBounce" />
              <feMergeNode in="warmEdge" />
            </feMerge>
          </filter>
        ))}

        {/* Optical heat shimmer: displaces background behind flame tips using upward-scrolling turbulence */}
        {fires.length > 0 && (
          <>
            <filter id="heat-shimmer-disp" x="-10%" y="-10%" width="120%" height="120%">
              <feTurbulence
                type="fractalNoise"
                baseFrequency="0.028 0.085"
                numOctaves="2"
                seed={7}
                y="-100%"
                height="300%"
                result="noise"
              />
              <feOffset
                in="noise"
                dx={(Math.sin(tSec * 6.5) * 4.5).toFixed(1)}
                dy={(-((tSec * 115) % 160)).toFixed(1)}
                result="movedNoise"
              />
              <feDisplacementMap in="SourceGraphic" in2="movedNoise" scale="9" xChannelSelector="R" yChannelSelector="G" />
            </filter>
            <radialGradient id="shimmer-plume-grad" cx="50%" cy="55%" r="50%">
              <stop offset="0%" stopColor="#ffffff" stopOpacity="1" />
              <stop offset="55%" stopColor="#ffffff" stopOpacity="0.72" />
              <stop offset="100%" stopColor="#ffffff" stopOpacity="0" />
            </radialGradient>
            <mask id="heat-shimmer-mask">
              <rect x={-400} y={-400} width={1880} height={2720} fill="#000000" />
              {shimmerColumns.map(
                (col) =>
                  col && (
                    <ellipse
                      key={col.key}
                      cx={col.cx.toFixed(1)}
                      cy={col.cy.toFixed(1)}
                      rx={col.rx.toFixed(1)}
                      ry={col.ry.toFixed(1)}
                      fill="url(#shimmer-plume-grad)"
                    />
                  )
              )}
            </mask>
          </>
        )}
      </defs>

      <EnvSkyAndGround2D
        env={shot.env}
        tod={tod}
        weather={shot.weather}
        cam={cam}
        tSec={tSec}
        particlesScale={profile.particles}
        sinkingWake={sinkingWake}
      />

      {/* Optical heat shimmer pass: displaces the sky, ridges & background structures behind the rising heat column */}
      {fires.length > 0 && (
        <g mask="url(#heat-shimmer-mask)" filter="url(#heat-shimmer-disp)">
          <EnvSkyAndGround2D
            env={shot.env}
            tod={tod}
            weather={shot.weather}
            cam={cam}
            tSec={tSec}
            particlesScale={profile.particles}
            sinkingWake={sinkingWake}
            idPrefix="shm_"
          />
          {envBgNodesForShimmer.length > 0 && (
            <g transform={liveCamTransform}>
              {envBgNodesForShimmer.map((d) => (
                <React.Fragment key={`shm_${d.key}`}>{d.node}</React.Fragment>
              ))}
            </g>
          )}
        </g>
      )}

      {/* Subtle darkening of ground & background as distance from fire increases */}
      {primaryFireScreen && (
        <rect x={-400} y={-400} width={1880} height={2720} fill="url(#fire-distance-darken)" />
      )}

      <g transform={liveCamTransform}>
        <EnvGroundDetails2D
          env={shot.env}
          cam={cam}
          tSec={tSec}
          weather={shot.weather}
          particlesScale={profile.particles}
        />

        {/* Radial warm lit ground pools around every fire source */}
        {fires.map((f, fi) => {
          const gp = projectPoint(f.x, 0, f.z, cam);
          if (!gp.visible) return null;
          const pulse = 1 + 0.08 * Math.sin(tSec * 11 + fi * 2.1);
          const rx = f.reachM * STAGE.ppm * gp.scale * pulse;
          const ry = rx * 0.27;
          return (
            <ellipse
              key={`fpool_${fi}`}
              cx={gp.sx.toFixed(1)}
              cy={(gp.sy + 4 * gp.scale).toFixed(1)}
              rx={rx.toFixed(1)}
              ry={ry.toFixed(1)}
              fill="url(#fire-ground-pool)"
              opacity={clamp(0.75 * f.strength, 0.55, 0.96).toFixed(2)}
            />
          );
        })}

        <g filter={tintMat ? `url(#${filterId})` : undefined}>
          {renderedDrawables.map((d) => (
            <React.Fragment key={d.key}>{d.node}</React.Fragment>
          ))}
        </g>
      </g>

      {!interior && (
        <Weather2D
          kind={shot.weather}
          tSec={tSec}
          particlesScale={profile.particles}
          mistColor={SKY[tod].fog}
          horizonY={hyScreen}
        />
      )}
      <EnvForeground2D env={shot.env} tod={tod} framing={framing} tSec={tSec} />
    </svg>
  );
};
