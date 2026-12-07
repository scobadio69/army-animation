// Procedural flat-2D effects: multi-tongue wobbling cartoon fire with 3 nested layers + detached licks + blue base hotspots,
// parabolic flickering embers, streaking sparks, warm-to-neutral volumetric smoke, animated wave-band water,
// depth-layered weather (snow, rain + impact rings, dust/mist bands), and cloth/flag/hair wave helpers.
// 100% deterministic from (tSec, seed) — never calls Math.random() during render.
import React from "react";
import { flagGeometry, FLAG_COLORS } from "../engine/flag";
import { mix } from "../engine/toon";
import { projectPoint, type Camera2D } from "./camera2d";

export const INK_2D = "#141018";

const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));
const fract = (x: number) => x - Math.floor(x);
const hash01 = (seed: number, k: number) => fract(Math.sin(seed * 127.1 + k * 311.7) * 43758.5453);
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

// ---------------------------------------------------------------- cloth / flag / hair sway
export const clothFlutter = (t: number, seed = 1, amp = 1): number =>
  amp * (0.65 * Math.sin(t * 3.1 + seed * 1.7) + 0.35 * Math.sin(t * 5.7 + seed * 3.3));

export const hairSway = (t: number, seed = 1, amp = 1): number =>
  amp * (0.7 * Math.sin(t * 2.3 + seed * 2.1) + 0.3 * Math.cos(t * 4.1 + seed * 0.9));

/**
 * Compute waving polygon strips for the National Flag of India (respecting 2:3 ratio, saffron on top,
 * white middle, green bottom, and 24-spoke Ashoka Chakra 3/4 of the white band height).
 */
export const flagWave = (w: number, h: number, t: number, wind = 1, segments = 14) => {
  const amp = h * 0.085 * clamp(Math.abs(wind), 0.35, 1.8);
  const dyAt = (xNorm: number) =>
    amp * xNorm * (Math.sin(xNorm * 5.2 - t * 5.4) + 0.35 * Math.sin(xNorm * 9.5 - t * 8.1));
  const f = flagGeometry(h);
  const scaleX = w / f.width;
  const bandPaths = f.bands.map((b) => {
    const topPts: string[] = [];
    const botPts: string[] = [];
    for (let i = 0; i <= segments; i++) {
      const xn = i / segments;
      const x = xn * w;
      const dy = dyAt(xn);
      topPts.push(`${x.toFixed(1)},${(b.y + dy).toFixed(1)}`);
      botPts.unshift(`${x.toFixed(1)},${(b.y + b.h + dy).toFixed(1)}`);
    }
    return { color: b.color, d: `M${topPts.join(" L")} L${botPts.join(" L")} Z` };
  });
  const outlinePtsTop: string[] = [];
  const outlinePtsBot: string[] = [];
  for (let i = 0; i <= segments; i++) {
    const xn = i / segments;
    const x = xn * w;
    const dy = dyAt(xn);
    outlinePtsTop.push(`${x.toFixed(1)},${dy.toFixed(1)}`);
    outlinePtsBot.unshift(`${x.toFixed(1)},${(h + dy).toFixed(1)}`);
  }
  const outlineD = `M${outlinePtsTop.join(" L")} L${outlinePtsBot.join(" L")} Z`;
  const chakraShiftY = dyAt(0.5);
  const chakraTiltDeg = ((dyAt(0.58) - dyAt(0.42)) / (0.16 * w)) * (180 / Math.PI) * 0.65;
  return {
    bandPaths,
    outlineD,
    chakra: {
      cx: f.chakra.cx * scaleX,
      cy: f.chakra.cy + chakraShiftY,
      r: f.chakra.r,
      rimWidth: f.chakra.rimWidth,
      hubR: f.chakra.hubR,
      spokes: f.chakra.spokes.map((s) => ({
        x1: s.x1 * scaleX,
        y1: s.y1 + chakraShiftY,
        x2: s.x2 * scaleX,
        y2: s.y2 + chakraShiftY,
      })),
      tiltDeg: chakraTiltDeg,
    },
    flagColors: FLAG_COLORS,
  };
};

// ---------------------------------------------------------------- detailed 2D fire
export type TongueLayer = {
  outer: string;
  mid: string;
  core: string;
  tipX: number;
  tipY: number;
};

export type FireSpec = {
  tongues: TongueLayer[];
  detachedLicks: { d: string; color: string; opacity: number }[];
  hotspots: { cx: number; cy: number; rx: number; ry: number; opacity: number }[];
  embers: { x: number; y: number; r: number; opacity: number; color: string }[];
  sparks: { x1: number; y1: number; x2: number; y2: number; opacity: number }[];
  poolOuter: { rx: number; ry: number; opacity: number };
  poolInner: { rx: number; ry: number; opacity: number };
  inkWidth: number;
  maxTipY: number;
};

/**
 * Build an organic multi-tier closed flame tongue path with travelling upward waves on both flanks.
 * Never produces a straight triangle or symmetric teardrop.
 */
const irregularTonguePath = (
  bx: number,
  by: number,
  halfW: number,
  h: number,
  wShift: number,
  spd: number,
  ph: number,
  t: number
): { d: string; tipX: number; tipY: number } => {
  const tiers = [
    { f: 0.0, wBase: 0.9 },
    { f: 0.22, wBase: 1.06 },
    { f: 0.48, wBase: 0.76 },
    { f: 0.74, wBase: 0.45 },
    { f: 0.91, wBase: 0.2 },
  ];
  const leftPts: [number, number][] = [];
  const rightPts: [number, number][] = [];

  for (let k = 0; k < tiers.length; k++) {
    const { f, wBase } = tiers[k];
    const y = by - h * f;
    const spine =
      bx +
      wShift * Math.pow(f, 1.25) +
      halfW * 0.42 * Math.sin(t * spd * 0.9 - f * 4.6 + ph);
    const waveL = 1 + 0.34 * Math.sin(t * spd * 1.32 - f * 5.4 + ph * 1.25);
    const waveR = 1 + 0.34 * Math.cos(t * spd * 1.24 - f * 5.0 + ph * 0.85);
    leftPts.push([spine - halfW * wBase * waveL, y]);
    rightPts.push([spine + halfW * wBase * waveR, y]);
  }

  const tipX =
    bx +
    wShift * 1.08 +
    halfW * 0.55 * Math.sin(t * spd * 1.15 - 4.8 + ph);
  const tipY = by - h;

  const segs: string[] = [`M ${leftPts[0][0].toFixed(1)} ${leftPts[0][1].toFixed(1)}`];
  // Left flank upward via smooth quadratic control midpoints
  for (let k = 0; k < leftPts.length - 1; k++) {
    const [x0, y0] = leftPts[k];
    const [x1, y1] = leftPts[k + 1];
    const mx = (x0 + x1) * 0.5 + halfW * 0.14 * Math.sin(t * spd * 1.4 - k * 1.6 + ph);
    const my = (y0 + y1) * 0.5;
    segs.push(`Q ${x0.toFixed(1)} ${y0.toFixed(1)} ${mx.toFixed(1)} ${my.toFixed(1)}`);
  }
  const lastL = leftPts[leftPts.length - 1];
  segs.push(`Q ${lastL[0].toFixed(1)} ${lastL[1].toFixed(1)} ${tipX.toFixed(1)} ${tipY.toFixed(1)}`);

  // Right flank downward
  const lastR = rightPts[rightPts.length - 1];
  segs.push(`Q ${lastR[0].toFixed(1)} ${lastR[1].toFixed(1)} ${((lastR[0] + rightPts[rightPts.length - 2][0]) * 0.5).toFixed(1)} ${((lastR[1] + rightPts[rightPts.length - 2][1]) * 0.5).toFixed(1)}`);
  for (let k = rightPts.length - 2; k >= 1; k--) {
    const [x0, y0] = rightPts[k];
    const [x1, y1] = rightPts[k - 1];
    const mx = (x0 + x1) * 0.5 + halfW * 0.14 * Math.cos(t * spd * 1.35 - k * 1.7 + ph);
    const my = (y0 + y1) * 0.5;
    segs.push(`Q ${x0.toFixed(1)} ${y0.toFixed(1)} ${mx.toFixed(1)} ${my.toFixed(1)}`);
  }
  const baseR = rightPts[0];
  segs.push(`L ${baseR[0].toFixed(1)} ${baseR[1].toFixed(1)}`);
  segs.push(`Q ${bx.toFixed(1)} ${(by + halfW * 0.34).toFixed(1)} ${leftPts[0][0].toFixed(1)} ${leftPts[0][1].toFixed(1)} Z`);
  return { d: segs.join(" "), tipX, tipY };
};

/** Irregular pinching-off flame lick that rises, warps, shrinks, and fades out. */
const detachedLickPath = (cx: number, cy: number, rx: number, ry: number, skew: number, phase: number, t: number, seed: number): string => {
  const wob1 = rx * 0.45 * Math.sin(t * 15 + seed * 2.1);
  const wob2 = rx * 0.4 * Math.cos(t * 13 + seed * 3.4);
  const topX = cx + skew * 1.3 + wob1 * 0.7;
  const topY = cy - ry;
  const botX = cx - skew * 0.4;
  const botY = cy + ry * 0.85;
  const midL = cx - rx * (0.95 - 0.3 * phase) + wob1;
  const midR = cx + rx * (0.95 - 0.3 * phase) + wob2;
  return [
    `M ${botX.toFixed(1)} ${botY.toFixed(1)}`,
    `C ${(cx - rx * 1.1).toFixed(1)} ${(cy + ry * 0.25).toFixed(1)}, ${midL.toFixed(1)} ${(cy - ry * 0.35).toFixed(1)}, ${topX.toFixed(1)} ${topY.toFixed(1)}`,
    `C ${midR.toFixed(1)} ${(cy - ry * 0.25).toFixed(1)}, ${(cx + rx * 0.95).toFixed(1)} ${(cy + ry * 0.3).toFixed(1)}, ${botX.toFixed(1)} ${botY.toFixed(1)} Z`,
  ].join(" ");
};

/**
 * Pure deterministic fire builder around local (0, 0) base.
 * Generates 6 irregular multi-tier tongues (each with 3 nested layers: deep red-orange outer, orange mid,
 * white-yellow core), detached licks that pinch off and die, 4 small blue-white base hotspots,
 * 12-30 parabolic flickering embers, streaking sparks, and ground pool dimensions.
 */
export const fire = (size: number, wind: number, seed: number, t: number, particlesScale = 1): FireSpec => {
  const s = Math.max(12, size);
  const wShift = wind * s * 0.44;

  // 6 distinct irregular tongues per fire body, each carrying 3 nested layers (outer, mid, core)
  const tongueConfigs = [
    { ox: -0.37, hw: 0.19, hh: 0.74, spd: 8.1 },
    { ox: -0.22, hw: 0.23, hh: 0.98, spd: 9.6 },
    { ox: -0.06, hw: 0.27, hh: 1.16, spd: 7.7 },
    { ox: 0.09, hw: 0.25, hh: 1.08, spd: 10.1 },
    { ox: 0.24, hw: 0.22, hh: 0.88, spd: 9.2 },
    { ox: 0.37, hw: 0.17, hh: 0.68, spd: 10.8 },
  ];

  const tongues: TongueLayer[] = [];
  let maxTipY = -s * 0.9;

  tongueConfigs.forEach((cfg, i) => {
    const ph = seed * 3.17 + i * 2.09;
    const h =
      s *
      cfg.hh *
      (0.84 + 0.19 * Math.sin(t * cfg.spd + ph) + 0.09 * Math.cos(t * cfg.spd * 1.47 + ph * 1.3));
    const bx = cfg.ox * s;
    const hw = cfg.hw * s;

    const outer = irregularTonguePath(bx, 0, hw, h, wShift * (0.72 + 0.35 * cfg.hh), cfg.spd, ph, t);
    const mid = irregularTonguePath(
      bx * 0.88 + wShift * 0.08,
      -s * 0.025,
      hw * 0.66,
      h * 0.73,
      wShift * 0.56,
      cfg.spd * 1.18,
      ph + 0.8,
      t
    );
    const core = irregularTonguePath(
      bx * 0.72 + wShift * 0.04,
      -s * 0.045,
      hw * 0.37,
      h * 0.45,
      wShift * 0.34,
      cfg.spd * 1.38,
      ph + 1.6,
      t
    );

    if (outer.tipY < maxTipY) maxTipY = outer.tipY;
    tongues.push({
      outer: outer.d,
      mid: mid.d,
      core: core.d,
      tipX: outer.tipX,
      tipY: outer.tipY,
    });
  });

  // 4 detached licks pinching off the outer tongue tips, rising, breaking up, and dying
  const detachedLicks: FireSpec["detachedLicks"] = [];
  for (let i = 0; i < 4; i++) {
    const cyc = fract(t * (1.15 + i * 0.28) + hash01(seed, 10 + i));
    const src = tongues[(i + 1) % tongues.length];
    const startX = src.tipX * 0.85;
    const startY = src.tipY + s * 0.06;
    const bx = startX + wShift * cyc * 0.9 + Math.sin(t * 9.5 + i * 3.1 + seed) * s * 0.11;
    const by = startY - s * (0.04 + cyc * 0.58);
    const lifeScale = Math.sin(Math.min(1, cyc * 1.05) * Math.PI) * (1 - cyc * 0.45);
    if (lifeScale > 0.12) {
      detachedLicks.push({
        d: detachedLickPath(
          bx,
          by,
          s * (0.085 - 0.03 * (i % 2)) * lifeScale,
          s * (0.16 + 0.05 * (i % 2)) * lifeScale,
          wShift * 0.24,
          cyc,
          t,
          seed + i * 7
        ),
        color: cyc < 0.38 ? "#f4881e" : "#db3e18",
        opacity: clamp(lifeScale * 1.15, 0.25, 0.96),
      });
    }
  }

  // 4 very small blue-white ignition hotspots tucked along the fuel bed
  const hotspots: FireSpec["hotspots"] = [-0.22, -0.07, 0.08, 0.21].map((ox, i) => {
    const flick = 0.65 + 0.35 * Math.sin(t * (16 + i * 3.5) + seed + i * 2.1);
    return {
      cx: ox * s + Math.sin(t * 9 + i * 2.7) * s * 0.02,
      cy: -s * (0.025 + (i % 2) * 0.022),
      rx: s * (0.022 + (i % 2) * 0.008) * flick,
      ry: s * (0.014 + (i % 2) * 0.005) * flick,
      opacity: 0.8 + 0.2 * flick,
    };
  });

  // 12-30 parabolic rising embers with wind drift, flicker, shrink & fade out
  const emberCount = clamp(Math.round(22 * Math.max(0.65, particlesScale)), 12, 30);
  const embers: FireSpec["embers"] = [];
  for (let i = 0; i < emberCount; i++) {
    const h0 = hash01(seed, 30 + i);
    const h1 = hash01(seed, 50 + i);
    const h2 = hash01(seed, 70 + i);
    const spd = 0.45 + 0.52 * h0;
    const phase = fract(t * spd + h1);
    const startX = (hash01(seed, 90 + i) - 0.5) * s * 0.68;
    const vx0 = (hash01(seed, 110 + i) - 0.5) * 0.55;
    // Parabolic upward rise (fast launch slowing toward apex) + accelerating sideways wind drift
    const y = -s * (0.14 + 2.65 * phase - 0.65 * phase * phase);
    const x =
      startX +
      vx0 * phase * s +
      wind * (0.55 * phase + 1.2 * phase * phase) * s +
      Math.sin(t * (4.6 + h2 * 3.2) + i * 2.3 + seed) * s * 0.13 * phase;
    const baseR = s * (0.042 + 0.026 * hash01(seed, 125 + i));
    const r = Math.max(1.5, baseR * (1 - 0.72 * phase));
    const flicker = 0.42 + 0.58 * (0.5 + 0.5 * Math.sin(t * (14 + 11 * h2) + i * 3.7 + seed));
    const opacity = clamp(Math.sin(Math.min(1, phase * 1.05) * Math.PI) * (1 - 0.42 * phase) * flicker, 0.05, 0.98);
    const color = phase < 0.28 ? "#fff6be" : phase < 0.62 ? "#ffb02e" : "#ea521a";
    embers.push({ x, y, r, opacity, color });
  }

  // Streaking sparks along curved launch trajectories
  const sparkCount = clamp(Math.round(5 * Math.max(0.7, particlesScale)), 3, 7);
  const sparks: FireSpec["sparks"] = [];
  for (let i = 0; i < sparkCount; i++) {
    const cyc = fract(t * (0.95 + 0.5 * hash01(seed, 140 + i)) + hash01(seed, 160 + i));
    if (cyc < 0.48) {
      const p = cyc / 0.48;
      const vx = (hash01(seed, 180 + i) - 0.5) * 0.95 + wind * 0.8;
      const vy = -(1.85 + 0.75 * hash01(seed, 195 + i));
      const x1 = vx * p * s + wind * p * p * 0.7 * s;
      const y1 = -s * 0.18 + vy * p * s + 0.45 * p * p * s;
      // Tangent direction for crisp streak tail
      const tvx = vx + 1.4 * wind * p;
      const tvy = vy + 0.9 * p;
      const tl = Math.hypot(tvx, tvy) || 1;
      const len = s * (0.18 * (1 - p * 0.55));
      sparks.push({
        x1,
        y1,
        x2: x1 - (tvx / tl) * len,
        y2: y1 - (tvy / tl) * len,
        opacity: (1 - p) * 0.96,
      });
    }
  }

  const pulse = 0.09 * Math.sin(t * 10.5 + seed) + 0.045 * Math.cos(t * 16.2 + seed * 2);
  return {
    tongues,
    detachedLicks,
    hotspots,
    embers,
    sparks,
    poolOuter: { rx: s * (1.15 + pulse), ry: s * (0.28 + pulse * 0.38), opacity: 0.34 + pulse * 0.4 },
    poolInner: { rx: s * (0.62 + pulse * 0.7), ry: s * (0.16 + pulse * 0.22), opacity: 0.48 + pulse * 0.45 },
    inkWidth: clamp(s * 0.055, 2.2, 6),
    maxTipY,
  };
};

// Heat shimmer never draws a grey/white haze; optical displacement happens via SVG feDisplacementMap in World2D.
export const HeatShimmer: React.FC<{ x: number; y: number; size: number; wind: number; seed: number; t: number }> = () => null;

export const Fire2D: React.FC<{
  x: number;
  y: number;
  size: number;
  wind?: number;
  seed?: number;
  t: number;
  particlesScale?: number;
  withShimmer?: boolean;
}> = ({ x, y, size, wind = 0.2, seed = 1, t, particlesScale = 1 }) => {
  const f = fire(size, wind, seed, t, particlesScale);
  const gradId = `fp_${Math.round(seed)}_${Math.round(size)}`;
  return (
    <g transform={`translate(${x.toFixed(1)}, ${y.toFixed(1)})`}>
      <defs>
        <radialGradient id={gradId} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#ffe885" stopOpacity="0.62" />
          <stop offset="38%" stopColor="#ff8924" stopOpacity="0.40" />
          <stop offset="76%" stopColor="#d13b14" stopOpacity="0.14" />
          <stop offset="100%" stopColor="#b0280c" stopOpacity="0" />
        </radialGradient>
      </defs>
      {/* Radial warm ground glow pool */}
      <ellipse cx={0} cy={size * 0.04} rx={f.poolOuter.rx.toFixed(1)} ry={f.poolOuter.ry.toFixed(1)} fill={`url(#${gradId})`} />
      {/* Outer dark-ink silhouette stroke pass (drawn behind all fills so internal seams stay seamless) */}
      <g fill="none" stroke="#26100d" strokeWidth={f.inkWidth} strokeLinejoin="round" strokeLinecap="round">
        {f.tongues.map((tg, i) => (
          <path key={`os${i}`} d={tg.outer} />
        ))}
        {f.detachedLicks.map((lk, i) => (
          <path key={`ls${i}`} d={lk.d} opacity={lk.opacity.toFixed(2)} />
        ))}
      </g>
      {/* Layer 1: Deep red-orange outer tongues + detached licks */}
      <g fill="#cf3314" stroke="none">
        {f.tongues.map((tg, i) => (
          <path key={`o${i}`} d={tg.outer} />
        ))}
        {f.detachedLicks.map((lk, i) => (
          <path key={`dl${i}`} d={lk.d} fill={lk.color} opacity={lk.opacity.toFixed(2)} />
        ))}
      </g>
      {/* Layer 2: Saturated orange mid tongues */}
      <g fill="#f5831b" stroke="none">
        {f.tongues.map((tg, i) => (
          <path key={`m${i}`} d={tg.mid} />
        ))}
      </g>
      {/* Layer 3: White-yellow hot core tongues */}
      <g fill="#fff19e" stroke="none">
        {f.tongues.map((tg, i) => (
          <path key={`c${i}`} d={tg.core} />
        ))}
      </g>
      {/* Shared inner white-hot fire heart at fuel bed */}
      <ellipse cx={0} cy={-size * 0.05} rx={size * 0.16} ry={size * 0.075} fill="#fff9d6" />
      {/* Very small blue-white ignition hotspots at base */}
      {f.hotspots.map((hs, i) => (
        <g key={`hs${i}`} opacity={hs.opacity.toFixed(2)}>
          <ellipse cx={hs.cx.toFixed(1)} cy={hs.cy.toFixed(1)} rx={(hs.rx * 1.5).toFixed(1)} ry={(hs.ry * 1.5).toFixed(1)} fill="#8be4ff" opacity="0.55" />
          <ellipse cx={hs.cx.toFixed(1)} cy={hs.cy.toFixed(1)} rx={hs.rx.toFixed(1)} ry={hs.ry.toFixed(1)} fill="#ffffff" />
        </g>
      ))}
      {/* Parabolic embers */}
      {f.embers.map((e, i) => (
        <circle key={`e${i}`} cx={e.x.toFixed(1)} cy={e.y.toFixed(1)} r={e.r.toFixed(1)} fill={e.color} opacity={e.opacity.toFixed(3)} />
      ))}
      {/* Streaking sparks */}
      {f.sparks.map((sp, i) => (
        <g key={`sp${i}`} opacity={sp.opacity.toFixed(3)} strokeLinecap="round">
          <line
            x1={sp.x1.toFixed(1)}
            y1={sp.y1.toFixed(1)}
            x2={sp.x2.toFixed(1)}
            y2={sp.y2.toFixed(1)}
            stroke="#ff9624"
            strokeWidth={Math.max(3.2, size * 0.055)}
            opacity="0.55"
          />
          <line
            x1={sp.x1.toFixed(1)}
            y1={sp.y1.toFixed(1)}
            x2={sp.x2.toFixed(1)}
            y2={sp.y2.toFixed(1)}
            stroke="#fffbe0"
            strokeWidth={Math.max(1.6, size * 0.026)}
          />
        </g>
      ))}
    </g>
  );
};

// ---------------------------------------------------------------- volumetric smoke
export type SmokePuff = {
  blobs: { cx: number; cy: number; rx: number; ry: number }[];
  fill: string;
  opacity: number;
};

/**
 * Pure deterministic smoke column generator: 6-10 overlapping soft blobs rising with directional drift,
 * expanding and thinning out, lit warm orange/amber near the base and neutral higher up.
 */
export const smoke = (size: number, wind: number, seed: number, t: number, particlesScale = 1, dark = false): SmokePuff[] => {
  const s = Math.max(14, size);
  const count = clamp(Math.round(9 * Math.max(0.75, particlesScale)), 6, 10);
  const out: SmokePuff[] = [];
  for (let i = 0; i < count; i++) {
    const speed = 0.21 + 0.1 * hash01(seed, 200 + i);
    const phase = fract(t * speed + i / count + hash01(seed, 220 + i) * 0.07);
    const cx =
      wind * (0.4 * phase + 1.35 * phase * phase) * s * 2.2 +
      Math.sin(t * 1.8 + i * 1.9 + seed) * s * 0.22 * (0.35 + phase);
    const cy = -s * 0.22 - phase * s * 4.5;
    const rad = s * (0.28 + 0.92 * phase);
    const op = Math.sin(Math.min(1, phase * 1.05) * Math.PI) * (dark ? 0.68 : 0.48) * (1 - phase * 0.45);

    // Warm fire-lit tint near base (phase < 0.42), transitioning smoothly to neutral smoke higher up
    const warmAmt = clamp(1 - phase / 0.45, 0, 1);
    const neutral = dark ? (i % 2 === 0 ? "#48454e" : "#64606b") : i % 2 === 0 ? "#85818a" : "#a8a4ae";
    const warmCol = dark ? "#df7a3e" : "#ea9554";
    const fill = mix(neutral, warmCol, warmAmt * 0.78);

    const blobs = [
      { cx, cy, rx: rad, ry: rad * 0.8 },
      { cx: cx - rad * 0.38, cy: cy + rad * 0.1, rx: rad * 0.76, ry: rad * 0.64 },
      { cx: cx + rad * 0.4, cy: cy + rad * 0.06, rx: rad * 0.72, ry: rad * 0.6 },
    ];
    out.push({ blobs, fill, opacity: Math.max(0.03, op) });
  }
  return out;
};

export const Smoke2D: React.FC<{
  x: number;
  y: number;
  size: number;
  wind?: number;
  seed?: number;
  t: number;
  particlesScale?: number;
  dark?: boolean;
}> = ({ x, y, size, wind = 0.35, seed = 1, t, particlesScale = 1, dark = false }) => {
  const puffs = smoke(size, wind, seed, t, particlesScale, dark);
  const blurId = `smk_${Math.round(seed)}_${dark ? "d" : "l"}`;
  const blurStd = clamp(size * 0.065, 3.5, 9);
  return (
    <g transform={`translate(${x.toFixed(1)}, ${y.toFixed(1)})`} stroke="none">
      <defs>
        <filter id={blurId} x="-35%" y="-35%" width="170%" height="170%">
          <feGaussianBlur stdDeviation={blurStd.toFixed(1)} />
        </filter>
      </defs>
      <g filter={`url(#${blurId})`}>
        {puffs.map((p, i) => (
          <g key={i} fill={p.fill} opacity={p.opacity.toFixed(3)}>
            {p.blobs.map((b, j) => (
              <ellipse key={j} cx={b.cx.toFixed(1)} cy={b.cy.toFixed(1)} rx={b.rx.toFixed(1)} ry={b.ry.toFixed(1)} />
            ))}
          </g>
        ))}
      </g>
    </g>
  );
};

// ---------------------------------------------------------------- wet specular & rain impact rings
export const WetSpecularStreak: React.FC<{
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  width?: number;
  opacity?: number;
}> = ({ x1, y1, x2, y2, width = 5, opacity = 0.58 }) => (
  <line
    x1={x1.toFixed(1)}
    y1={y1.toFixed(1)}
    x2={x2.toFixed(1)}
    y2={y2.toFixed(1)}
    stroke="#f0f8ff"
    strokeWidth={width}
    strokeLinecap="round"
    opacity={opacity.toFixed(2)}
  />
);

export const RainImpacts2D: React.FC<{
  cam: Camera2D;
  tSec: number;
  particlesScale: number;
  seed?: number;
  waterOnly?: boolean;
  zMin?: number;
  zMax?: number;
}> = ({ cam, tSec, particlesScale, seed = 1, zMin = -14, zMax = 3.5 }) => {
  const count = clamp(Math.round(20 * Math.max(0.6, particlesScale)), 10, 26);
  return (
    <g fill="none">
      {Array.from({ length: count }, (_, i) => {
        const cyc = fract(tSec * (1.8 + 0.9 * hash01(seed, 400 + i)) + hash01(seed, 430 + i));
        const rx = cam.camX + (hash01(seed, 460 + i) - 0.5) * 11;
        const rz = lerp(zMin, zMax, hash01(seed, 490 + i));
        const p = projectPoint(rx, 0, rz, cam);
        if (!p.visible) return null;
        const radX = (14 + cyc * 44) * p.scale;
        const radY = radX * 0.24;
        const op = (1 - cyc) * 0.65;
        return (
          <g key={i} opacity={op.toFixed(2)}>
            <ellipse
              cx={p.sx.toFixed(1)}
              cy={p.sy.toFixed(1)}
              rx={radX.toFixed(1)}
              ry={radY.toFixed(1)}
              stroke="#e4f3ff"
              strokeWidth={Math.max(1.4, 3.2 * p.scale * (1 - cyc * 0.5))}
            />
            {cyc < 0.25 && (
              <line
                x1={p.sx.toFixed(1)}
                y1={p.sy.toFixed(1)}
                x2={p.sx.toFixed(1)}
                y2={(p.sy - 18 * p.scale * (1 - cyc * 3)).toFixed(1)}
                stroke="#f2f9ff"
                strokeWidth={Math.max(1.5, 2.5 * p.scale)}
                strokeLinecap="round"
              />
            )}
          </g>
        );
      })}
    </g>
  );
};

// ---------------------------------------------------------------- water
export type WaterOptions = {
  x0?: number;
  width?: number;
  yTop: number;
  height: number;
  colors: [string, string, string, string];
  foamColor?: string;
  glintColor?: string;
  glintAxisX?: number;
  seed?: number;
  t: number;
  particlesScale?: number;
  sinkingWake?: { cx: number; cy: number; width: number; progress: number } | null;
  rainImpacts?: boolean;
};

const waveBandPath = (x0: number, width: number, yBase: number, yBot: number, amp: number, freq: number, phase: number, steps = 56): string => {
  const pts: string[] = [];
  for (let i = 0; i <= steps; i++) {
    const xn = i / steps;
    const x = x0 + xn * width;
    const y = yBase + amp * Math.sin(xn * freq * Math.PI * 2 + phase) + amp * 0.35 * Math.cos(xn * freq * 2.1 * Math.PI * 2 - phase * 1.3);
    pts.push(`${i === 0 ? "M" : "L"}${x.toFixed(1)},${y.toFixed(1)}`);
  }
  pts.push(`L${(x0 + width).toFixed(1)},${yBot.toFixed(1)}`);
  pts.push(`L${x0.toFixed(1)},${yBot.toFixed(1)} Z`);
  return pts.join(" ");
};

const waveCrestPolyline = (x0: number, width: number, yBase: number, amp: number, freq: number, phase: number, steps = 56): string => {
  const pts: string[] = [];
  for (let i = 0; i <= steps; i++) {
    const xn = i / steps;
    const x = x0 + xn * width;
    const y = yBase + amp * Math.sin(xn * freq * Math.PI * 2 + phase) + amp * 0.35 * Math.cos(xn * freq * 2.1 * Math.PI * 2 - phase * 1.3);
    pts.push(`${x.toFixed(1)},${y.toFixed(1)}`);
  }
  return pts.join(" ");
};

export const Water2D: React.FC<WaterOptions> = ({
  x0 = -700,
  width = 2480,
  yTop,
  height,
  colors,
  foamColor = "#d9effc",
  glintColor,
  glintAxisX = 540,
  seed = 1,
  t,
  particlesScale = 1,
  sinkingWake = null,
  rainImpacts = false,
}) => {
  const yBot = yTop + height;
  const bandFracs = [0.0, 0.18, 0.42, 0.70];
  const glintCount = glintColor ? Math.max(6, Math.round(18 * particlesScale)) : 0;

  return (
    <g>
      <rect x={x0} y={yTop} width={width} height={height} fill={colors[0]} />
      {bandFracs.slice(1).map((frac, idx) => {
        const bIdx = idx + 1;
        const yb = yTop + height * frac;
        const amp = 6 + bIdx * 4.5;
        const freq = 3.5 + bIdx * 0.8;
        const speed = (0.7 + bIdx * 0.45) * (bIdx % 2 === 0 ? 1 : -1);
        const phase = t * speed + seed * 0.9 + bIdx * 1.4;
        const d = waveBandPath(x0, width, yb, yBot, amp, freq, phase);
        const crestPts = waveCrestPolyline(x0, width, yb, amp, freq, phase);
        return (
          <g key={bIdx}>
            <path d={d} fill={colors[bIdx]} />
            <polyline
              points={crestPts}
              fill="none"
              stroke={foamColor}
              strokeWidth={2.5 + bIdx * 1.1}
              strokeDasharray={`${28 + bIdx * 14} ${18 + bIdx * 10}`}
              strokeDashoffset={(t * 40 * (bIdx % 2 === 0 ? -1 : 1)).toFixed(1)}
              strokeLinecap="round"
              opacity={0.72}
            />
            <polyline points={crestPts} fill="none" stroke={INK_2D} strokeWidth={2 + bIdx * 0.7} opacity={0.45} />
          </g>
        );
      })}
      {/* Horizon ink rule */}
      <line x1={x0} y1={yTop} x2={x0 + width} y2={yTop} stroke={INK_2D} strokeWidth={3.5} opacity={0.75} />
      {/* Moonlight / sunlight specular glints */}
      {glintColor &&
        Array.from({ length: glintCount }, (_, i) => {
          const frac = (i + 0.5) / glintCount;
          const gy = yTop + 14 + frac * (height * 0.78);
          const spread = 24 + frac * 170;
          const gx = glintAxisX + (hash01(seed, 300 + i) - 0.5) * spread + Math.sin(t * 2.4 + i * 1.7) * (8 + frac * 18);
          const gw = (18 + frac * 48) * (0.65 + 0.35 * Math.sin(t * 3.8 + i * 2.5));
          const gh = 3 + frac * 5.5;
          const op = (0.38 + 0.45 * Math.sin(t * 3.1 + i * 2.1)) * (1 - frac * 0.25);
          return <ellipse key={`gl${i}`} cx={gx.toFixed(1)} cy={gy.toFixed(1)} rx={Math.max(4, gw).toFixed(1)} ry={gh.toFixed(1)} fill={glintColor} opacity={clamp(op, 0.15, 0.9).toFixed(2)} />;
        })}
      {/* Rain impact rings on water surface */}
      {rainImpacts &&
        Array.from({ length: 14 }, (_, i) => {
          const cyc = fract(t * (1.7 + 0.8 * hash01(seed, 510 + i)) + hash01(seed, 530 + i));
          const frac = 0.08 + 0.86 * hash01(seed, 550 + i);
          const ry = yTop + frac * height;
          const rx = -100 + 1280 * hash01(seed, 570 + i);
          const radX = (10 + cyc * 32) * (0.35 + 0.75 * frac);
          const radY = radX * 0.25;
          return (
            <ellipse
              key={`wr${i}`}
              cx={rx.toFixed(1)}
              cy={ry.toFixed(1)}
              rx={radX.toFixed(1)}
              ry={radY.toFixed(1)}
              fill="none"
              stroke={foamColor}
              strokeWidth={Math.max(1.2, 2.8 * (1 - cyc))}
              opacity={((1 - cyc) * 0.72).toFixed(2)}
            />
          );
        })}
      {/* Churning wake around a sinking hull */}
      {sinkingWake && (
        <g transform={`translate(${sinkingWake.cx.toFixed(1)}, ${sinkingWake.cy.toFixed(1)})`}>
          {[0, 1, 2, 3].map((k) => {
            const p = fract(t * 0.65 + k * 0.25);
            const rx = sinkingWake.width * (0.36 + p * 0.52);
            const ry = 8 + p * 22;
            return (
              <ellipse
                key={k}
                cx={0}
                cy={p * 12}
                rx={rx.toFixed(1)}
                ry={ry.toFixed(1)}
                fill="none"
                stroke={foamColor}
                strokeWidth={Math.max(2, 5.5 * (1 - p))}
                opacity={((1 - p) * 0.85).toFixed(2)}
              />
            );
          })}
          {Array.from({ length: 9 }, (_, j) => {
            const bx = ((j - 4) / 4.5) * sinkingWake.width * 0.48 + Math.sin(t * 5 + j) * 8;
            const by = -6 - Math.abs(Math.sin(t * 4.5 + j * 1.8)) * (10 + sinkingWake.progress * 14);
            const br = 5 + (j % 3) * 3;
            return <circle key={`sb${j}`} cx={bx.toFixed(1)} cy={by.toFixed(1)} r={br} fill={foamColor} stroke={INK_2D} strokeWidth={2.5} />;
          })}
        </g>
      )}
    </g>
  );
};

// ---------------------------------------------------------------- depth-parallax weather & layered dust/mist bands
export const Weather2D: React.FC<{
  kind: string;
  tSec: number;
  particlesScale: number;
  mistColor?: string;
  horizonY?: number;
}> = ({ kind, tSec, particlesScale, mistColor = "#dde6ef", horizonY = 740 }) => {
  if (kind === "clear") return null;

  if (kind === "mist") {
    // Thinner & subtler further away near the horizon, thicker & closer toward the foreground
    const bands = [
      { dy: -15, h: 36, spd: 18, op: 0.11 },
      { dy: 95, h: 68, spd: -14, op: 0.15 },
      { dy: 255, h: 110, spd: 22, op: 0.19 },
      { dy: 470, h: 158, spd: -19, op: 0.22 },
    ];
    return (
      <g stroke="none">
        <defs>
          <filter id="mist-blur" x="-10%" y="-30%" width="120%" height="160%">
            <feGaussianBlur stdDeviation="12" />
          </filter>
        </defs>
        <g filter="url(#mist-blur)">
          {bands.map((b, i) => {
            const drift = Math.sin(tSec * 0.35 + i * 1.9) * 140;
            const y = horizonY + b.dy;
            return (
              <g key={i} opacity={b.op}>
                <rect x={-400} y={y - b.h * 0.4} width={1880} height={b.h * 0.8} rx={b.h * 0.4} fill={mistColor} />
                <ellipse cx={540 + drift} cy={y} rx={860} ry={b.h * 0.45} fill={mistColor} />
              </g>
            );
          })}
        </g>
      </g>
    );
  }

  const layers = [
    { name: "far", depthScale: 0.48, countBase: kind === "rain" ? 42 : 28, speedMul: 0.65, opacity: 0.55 },
    { name: "mid", depthScale: 0.80, countBase: kind === "rain" ? 36 : 24, speedMul: 1.0, opacity: 0.78 },
    { name: "near", depthScale: 1.25, countBase: kind === "rain" ? 24 : 16, speedMul: 1.45, opacity: 0.92 },
  ];

  const W = 1280;
  const H = 2120;

  return (
    <g>
      {/* Layered dust/haze bands: thinner & fainter further away near the horizon, wider closer */}
      {kind === "dust" && (
        <g stroke="none">
          <defs>
            <filter id="dust-band-blur" x="-10%" y="-40%" width="120%" height="180%">
              <feGaussianBlur stdDeviation="10" />
            </filter>
          </defs>
          <g filter="url(#dust-band-blur)">
            {[
              { dy: -10, h: 24, spd: 28, op: 0.09, col: "#e6cfa4" },
              { dy: 85, h: 46, spd: 42, op: 0.14, col: "#dfb984" },
              { dy: 235, h: 78, spd: 65, op: 0.19, col: "#d6ab72" },
              { dy: 450, h: 118, spd: 95, op: 0.24, col: "#c99a62" },
            ].map((b, i) => {
              const cx = (((540 + tSec * b.spd + i * 290) % 1800) + 1800) % 1800 - 360;
              return (
                <g key={`db${i}`} opacity={b.op}>
                  <rect x={-400} y={horizonY + b.dy - b.h * 0.35} width={1880} height={b.h * 0.7} fill={b.col} />
                  <ellipse cx={cx.toFixed(1)} cy={horizonY + b.dy} rx={680} ry={b.h * 0.52} fill={b.col} />
                </g>
              );
            })}
          </g>
        </g>
      )}
      {layers.map((layer, li) => {
        const n = Math.max(4, Math.round(layer.countBase * particlesScale));
        return (
          <g key={layer.name} opacity={layer.opacity}>
            {Array.from({ length: n }, (_, i) => {
              const sx = hash01(17 + li * 97, i * 3 + 1);
              const sy = hash01(17 + li * 97, i * 3 + 2);
              const sv = hash01(17 + li * 97, i * 3 + 3);
              if (kind === "snow") {
                const fall = (115 + sv * 65) * layer.speedMul;
                const y = (((sy * H + tSec * fall) % H) + H) % H - 100;
                const x = (((sx * W + Math.sin(tSec * 1.4 + i * 2.1 + li) * 34 * layer.depthScale + tSec * 22 * layer.depthScale) % W) + W) % W - 100;
                const r = (4 + sv * 4.5) * layer.depthScale;
                return (
                  <circle
                    key={i}
                    cx={x.toFixed(1)}
                    cy={y.toFixed(1)}
                    r={r.toFixed(1)}
                    fill="#f4f8fc"
                    stroke={li === 2 ? INK_2D : "none"}
                    strokeWidth={li === 2 ? 1.8 : 0}
                  />
                );
              }
              if (kind === "rain") {
                const fall = (920 + sv * 260) * layer.speedMul;
                const y = (((sy * H + tSec * fall) % H) + H) % H - 100;
                const x = (((sx * W - y * 0.14) % W) + W) % W - 100;
                const len = (28 + sv * 18) * layer.depthScale;
                return (
                  <line
                    key={i}
                    x1={x.toFixed(1)}
                    y1={y.toFixed(1)}
                    x2={(x - len * 0.18).toFixed(1)}
                    y2={(y + len).toFixed(1)}
                    stroke="#cfe3f5"
                    strokeWidth={(2.2 * layer.depthScale).toFixed(1)}
                    strokeLinecap="round"
                  />
                );
              }
              // dust particles (smaller higher/farther, larger lower/closer)
              const drift = (140 + sv * 110) * layer.speedMul;
              const x = (((sx * W + tSec * drift) % W) + W) % W - 100;
              const y = horizonY - 40 + sy * 1180 + Math.sin(tSec * 1.8 + i * 1.7) * 22 * layer.depthScale;
              const rx = (10 + sv * 22) * layer.depthScale;
              const ry = (3 + sv * 3.5) * layer.depthScale;
              return <ellipse key={i} cx={x.toFixed(1)} cy={y.toFixed(1)} rx={rx.toFixed(1)} ry={ry.toFixed(1)} fill="#d9b98a" opacity={0.42} />;
            })}
          </g>
        );
      })}
    </g>
  );
};
