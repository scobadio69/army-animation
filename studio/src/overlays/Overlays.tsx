// DOM overlays in 1080×1920 composition space. Text stays inside the 9:16 safe area (x 90–990, y 230–1500):
// top ~230 px and bottom ~420 px are covered by platform UI on Shorts/Reels.
// Type system: one condensed display face (Bahnschrift ships with Windows; fallbacks for other systems), no boxes —
// legibility comes from soft shadows, a thin dark outline on captions and a faint corner vignette behind the title card.
import React from "react";
import { Easing, Img, interpolate, staticFile } from "remotion";
import type { CaptionPlan, Plan, RevealPlan, ShotPlan } from "../plan";

const DISPLAY = '"Bahnschrift", "DIN Alternate", "Roboto Condensed", "Arial Narrow", "Segoe UI", Arial, sans-serif';
const TEXT = '"Segoe UI", "Helvetica Neue", Arial, sans-serif';
const RED = "#e3262e", GOLD = "#ffd84d", WHITE = "#ffffff", SOFT = "rgba(255,255,255,0.82)";
const clampOpt = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;
const out = { ...clampOpt, easing: Easing.out(Easing.cubic) } as const;
const inOut = { ...clampOpt, easing: Easing.inOut(Easing.cubic) } as const;
/** on-screen text never shows em / en dashes: " — " becomes ", " (and a bare dash between words a comma too) */
export const clean = (t: string) => t.replace(/\s*[—–]\s*/g, ", ").replace(/,\s*,/g, ",").trim();
/** soft shadow stack: readable on snow and on night skies without a box */
const SHADOW = "0 2px 2px rgba(0,0,0,0.55), 0 4px 14px rgba(0,0,0,0.45), 0 0 34px rgba(0,0,0,0.25)";
/** thin dark outline painted under the fill (an outline, not a tint): keeps small text crisp on snow and sky */
const EDGE = (w: number) => ({ WebkitTextStroke: `${w}px rgba(12,9,14,0.85)`, paintOrder: "stroke fill" as const });

// ---------------------------------------------------------------- captions
/** spoken-word captions: clean outlined type; the word being spoken (estimated by character share) is highlighted */
export const Captions: React.FC<{ caps: CaptionPlan[]; frame: number }> = ({ caps, frame }) => {
  const c = caps.find((x) => frame >= x.from && frame < x.to);
  if (!c) return null;
  const local = frame - c.from, len = Math.max(1, c.to - c.from);
  const op = interpolate(local, [0, 4], [0, 1], clampOpt), y = interpolate(local, [0, 6], [18, 0], out);
  const words = clean(c.text).split(/\s+/).filter(Boolean), total = words.reduce((s, w) => s + w.length + 1, 0);
  const p = local / len;
  let acc = 0, cur = words.length - 1;
  for (let i = 0; i < words.length; i++) { acc += (words[i].length + 1) / total; if (p < acc) { cur = i; break; } }
  return <div style={{ position: "absolute", left: 90, right: 90, top: 1180, display: "flex", justifyContent: "center", opacity: op, transform: `translateY(${y}px)` }}>
    <div style={{ fontFamily: DISPLAY, fontWeight: 700, fontSize: 68, lineHeight: 1.12, letterSpacing: 0.5, color: WHITE, textAlign: "center", maxWidth: 900,
      WebkitTextStroke: "7px rgba(12,9,14,0.92)", paintOrder: "stroke fill", textShadow: SHADOW, ...({ textWrap: "balance" } as React.CSSProperties) }}>
      {words.map((w, i) => <span key={i} style={{ color: i === cur ? GOLD : WHITE }}>{w}{i < words.length - 1 ? " " : ""}</span>)}
    </div>
  </div>;
};

// ---------------------------------------------------------------- place / date / title cards
/** "Main | sub" → two lines (e.g. "SIACHEN GLACIER | Ladakh, 1987") */
const split = (t: string) => { const [a, ...b] = clean(t).split(/\s*\|\s*|\n/); return { main: a, sub: b.join(" · ") || null }; };

/** top-left title card: a red bar grows, the name wipes out from behind it, the sub-line follows; it all slides away */
const LocationCard: React.FC<{ text: string; kind: string; local: number; len: number }> = ({ text, kind, local, len }) => {
  const { main, sub } = split(text);
  const t0 = 6, tOut = Math.max(t0 + 30, Math.min(len - 12, t0 + 100));
  const bar = interpolate(local, [t0, t0 + 9], [0, 1], out) * interpolate(local, [tOut + 2, tOut + 12], [1, 0], inOut);
  const wipe = interpolate(local, [t0 + 5, t0 + 17], [-104, 0], out), wipeSub = interpolate(local, [t0 + 10, t0 + 22], [-104, 0], out);
  const leave = interpolate(local, [tOut, tOut + 10], [0, 1], inOut);
  const big = main.length > 20 ? 58 : main.length > 14 ? 68 : 78;
  return <>
    <div style={{ position: "absolute", left: 90, top: 300, display: "flex", alignItems: "stretch", gap: 22, opacity: 1 - leave, transform: `translateX(${-28 * leave}px)` }}>
      <div style={{ width: 9, borderRadius: 2, background: RED, transform: `scaleY(${bar})`, transformOrigin: "top", boxShadow: "0 0 18px rgba(227,38,46,0.45)" }} />
      <div style={{ display: "flex", flexDirection: "column", justifyContent: "center", gap: 6, paddingTop: 4, paddingBottom: 6 }}>
        <div style={{ overflow: "hidden", paddingRight: 12 }}>
          <div style={{ transform: `translateX(${wipe}%)`, fontFamily: DISPLAY, fontWeight: 700, fontSize: kind === "label" ? big * 0.8 : big, lineHeight: 1.02,
            letterSpacing: kind === "date" ? 3 : 5, textTransform: "uppercase", color: WHITE, textShadow: SHADOW, maxWidth: 820, ...EDGE(4) }}>{main}</div>
        </div>
        {sub && <div style={{ overflow: "hidden" }}>
          <div style={{ transform: `translateX(${wipeSub}%)`, fontFamily: TEXT, fontWeight: 700, fontSize: 38, letterSpacing: 1.5, color: WHITE, textShadow: SHADOW, ...EDGE(5) }}>{sub}</div>
        </div>}
      </div>
    </div>
  </>;
};

/** centred episode title: tracks in from wide letter-spacing, a red rule grows under it */
const TitleCard: React.FC<{ text: string; local: number; len: number }> = ({ text, local, len }) => {
  const { main, sub } = split(text);
  const t0 = 6, tOut = Math.max(t0 + 30, Math.min(len - 12, t0 + 100));
  const op = interpolate(local, [t0, t0 + 12], [0, 1], out) * interpolate(local, [tOut, tOut + 10], [1, 0], inOut);
  const track = interpolate(local, [t0, t0 + 40], [26, 8], out), rule = interpolate(local, [t0 + 8, t0 + 22], [0, 1], out);
  return <div style={{ position: "absolute", left: 90, right: 90, top: 330, display: "flex", flexDirection: "column", alignItems: "center", opacity: op }}>
    <div style={{ fontFamily: DISPLAY, fontWeight: 700, fontSize: main.length > 18 ? 74 : 92, lineHeight: 1.04, letterSpacing: track, textTransform: "uppercase",
      color: WHITE, textAlign: "center", textShadow: SHADOW }}>{main}</div>
    <div style={{ marginTop: 22, width: 220, height: 6, borderRadius: 3, background: RED, transform: `scaleX(${rule})`, boxShadow: "0 0 18px rgba(227,38,46,0.45)" }} />
    {sub && <div style={{ marginTop: 18, fontFamily: TEXT, fontWeight: 500, fontSize: 36, letterSpacing: 2, color: SOFT, textShadow: SHADOW }}>{sub}</div>}
  </div>;
};

export const OnScreenText: React.FC<{ shot: ShotPlan; frame: number }> = ({ shot, frame }) => {
  const t = shot.onScreenText;
  if (!t) return null;
  const local = frame - shot.from, len = shot.to - shot.from;
  return t.kind === "title" ? <TitleCard text={t.text} local={local} len={len} /> : <LocationCard text={t.text} kind={t.kind} local={local} len={len} />;
};

// ---------------------------------------------------------------- identity reveal: the polaroid
const HAND = '"Ink Free", "Segoe Print", "Bradley Hand", "Comic Neue", cursive';
const PAPER = "#fbf8f0";

/**
 * The reveal as a real polaroid: a camera flash, the print drops in and settles at a slight angle, the photo develops
 * (washed-out to full colour, like an instant print), the name is handwritten on the white margin above a thin
 * tricolour line, then the typeset designation / name / one-line ID come up underneath. Slow push-in on the photo.
 */
export const RevealCard: React.FC<{ r: RevealPlan; frame: number }> = ({ r, frame }) => {
  const local = frame - r.from, dur = Math.max(1, r.to - r.from);
  const img = r.image;
  const flash = interpolate(local, [0, 2, 9], [0, 0.85, 0], clampOpt);
  const drop = interpolate(local, [2, 20], [-1500, 0], { ...clampOpt, easing: Easing.out(Easing.back(1.25)) });
  const rot = interpolate(local, [2, 22, 30], [-16, -1.2, -2.6], { ...clampOpt, easing: Easing.out(Easing.cubic) });
  const lift = interpolate(local, [2, 22], [1.08, 1], out);
  const develop = interpolate(local, [16, 58], [0, 1], { ...clampOpt, easing: Easing.inOut(Easing.quad) });
  const write = interpolate(local, [34, 56], [0, 100], clampOpt);
  const tape = interpolate(local, [22, 28], [0, 1], clampOpt);
  const rule = interpolate(local, [48, 60], [0, 1], out), textOp = interpolate(local, [46, 58], [0, 1], clampOpt), textY = interpolate(local, [46, 62], [24, 0], out);
  const push = interpolate(local, [16, dur], [1.02, 1.1], clampOpt);
  const W = 700, PAD = 36, PH = 760, BOTTOM = 178, H = PAD + PH + BOTTOM;
  const credit = img ? `${img.kind === "photograph" ? "Photo" : "Illustration"}: ${clean(img.credit)} · ${clean(img.licence)}` : null;
  return <div style={{ position: "absolute", inset: 0 }}>
    {/* the print */}
    <div style={{ position: "absolute", left: (1080 - W) / 2, top: 250, width: W, height: H, transform: `translateY(${drop}px) rotate(${rot}deg) scale(${lift})`, transformOrigin: "50% 40%" }}>
      <div style={{ position: "absolute", inset: 0, background: PAPER, borderRadius: 6,
        boxShadow: `0 ${18 + 30 * (lift - 1) * 10}px ${50 + 40 * (lift - 1) * 10}px rgba(0,0,0,0.42), 0 2px 4px rgba(0,0,0,0.25), inset 0 0 0 1px rgba(0,0,0,0.06)` }} />
      {/* photo window */}
      <div style={{ position: "absolute", left: PAD, top: PAD, width: W - 2 * PAD, height: PH, overflow: "hidden", background: "#2b2a30", boxShadow: "inset 0 0 0 1px rgba(0,0,0,0.25)" }}>
        {img ? <Img src={staticFile(img.src)} style={{ width: "100%", height: "100%", objectFit: "cover", objectPosition: "50% 28%", transform: `scale(${push})`,
            filter: `brightness(${1 + 0.9 * (1 - develop)}) saturate(${develop}) contrast(${0.55 + 0.45 * develop}) sepia(${0.35 * (1 - develop)})` }} />
          : <div style={{ display: "flex", alignItems: "center", justifyContent: "center", height: "100%", color: WHITE, fontFamily: DISPLAY, fontWeight: 700, fontSize: 60, letterSpacing: 4, textTransform: "uppercase", textAlign: "center", padding: 40 }}>{clean(r.name)}</div>}
        {/* instant-print developing haze + a soft paper sheen */}
        <div style={{ position: "absolute", inset: 0, background: "#e8e4d8", opacity: 0.92 * (1 - develop) }} />
        <div style={{ position: "absolute", inset: 0, background: "linear-gradient(125deg, rgba(255,255,255,0.18) 0%, rgba(255,255,255,0) 35%)" }} />
      </div>
      {/* handwritten name on the margin, written left to right, and a thin tricolour line under it */}
      <div style={{ position: "absolute", left: PAD, right: PAD, top: PAD + PH + 26, display: "flex", flexDirection: "column", alignItems: "center" }}>
        <div style={{ fontFamily: HAND, fontSize: r.name.length > 22 ? 46 : 56, fontWeight: 600, color: "#1f2b5c", lineHeight: 1.1, whiteSpace: "nowrap",
          clipPath: `inset(-20% ${100 - write}% -20% 0)` }}>{clean(r.name)}</div>
        <div style={{ marginTop: 14, display: "flex", width: 260 * rule, height: 5, borderRadius: 3, overflow: "hidden" }}>
          <div style={{ flex: 1, background: "#ff9933" }} /><div style={{ flex: 1, background: "#f4f1ea", boxShadow: "inset 0 0 0 1px rgba(0,0,0,0.08)" }} /><div style={{ flex: 1, background: "#138808" }} />
        </div>
      </div>
      {/* tape holding the print */}
      <div style={{ position: "absolute", left: W / 2 - 95, top: -26, width: 190, height: 56, background: "rgba(236,226,196,0.78)", transform: `rotate(4deg) scale(${tape})`,
        boxShadow: "0 2px 6px rgba(0,0,0,0.18)", borderLeft: "2px dashed rgba(0,0,0,0.06)", borderRight: "2px dashed rgba(0,0,0,0.06)" }} />
    </div>
    {/* typeset details under the print */}
    <div style={{ position: "absolute", left: 90, right: 90, top: 1250, display: "flex", flexDirection: "column", alignItems: "center", textAlign: "center", opacity: textOp, transform: `translateY(${textY}px)` }}>
      {r.designationAtTime && <div style={{ fontFamily: DISPLAY, fontWeight: 700, fontSize: 34, letterSpacing: 6, textTransform: "uppercase", color: GOLD, textShadow: SHADOW, marginBottom: 8, ...EDGE(5) }}>{clean(r.designationAtTime)}</div>}
      <div style={{ fontFamily: DISPLAY, fontWeight: 700, fontSize: r.name.length > 22 ? 62 : 76, lineHeight: 1.02, letterSpacing: 3, textTransform: "uppercase", color: WHITE, textShadow: SHADOW, ...EDGE(5) }}>{clean(r.name)}</div>
      <div style={{ marginTop: 14, width: 160, height: 5, borderRadius: 3, background: RED, transform: `scaleX(${rule})` }} />
      <div style={{ marginTop: 14, fontFamily: TEXT, fontWeight: 700, fontSize: 34, lineHeight: 1.3, color: WHITE, textShadow: SHADOW, maxWidth: 860, ...EDGE(5) }}>{clean(r.idLine)}</div>
      {credit && <div style={{ marginTop: 10, fontFamily: TEXT, fontWeight: 600, fontSize: 26, letterSpacing: 0.3, color: WHITE, textShadow: SHADOW, ...EDGE(4) }}>{credit}</div>}
    </div>
    {flash > 0 && <div style={{ position: "absolute", inset: 0, background: "#fffdf6", opacity: flash }} />}
  </div>;
};

// ---------------------------------------------------------------- source slate
export const Slate: React.FC<{ plan: Plan; frame: number }> = ({ plan, frame }) => {
  const local = frame - plan.slate.from, op = interpolate(local, [0, 8], [0, 1], clampOpt);
  return <div style={{ position: "absolute", inset: 0, background: "radial-gradient(ellipse at 30% 20%, #262030 0%, #141018 70%)", opacity: op, display: "flex", flexDirection: "column", justifyContent: "center", padding: "0 110px" }}>
    <div style={{ display: "flex", alignItems: "center", gap: 20, marginBottom: 40 }}>
      <div style={{ width: 9, height: 58, background: RED, borderRadius: 2, transform: `scaleY(${interpolate(local, [2, 12], [0, 1], out)})`, transformOrigin: "top" }} />
      <div style={{ fontFamily: DISPLAY, fontWeight: 700, fontSize: 58, letterSpacing: 8, textTransform: "uppercase", color: WHITE }}>Sources</div>
    </div>
    {plan.slate.lines.map((l, i) => <div key={i} style={{ display: "flex", gap: 18, marginBottom: 18, opacity: interpolate(local, [6 + i * 3, 14 + i * 3], [0, 1], clampOpt) }}>
      <div style={{ fontFamily: DISPLAY, fontWeight: 700, fontSize: 34, color: RED, minWidth: 34 }}>{String(i + 1).padStart(2, "0")}</div>
      <div style={{ fontFamily: TEXT, fontSize: 36, lineHeight: 1.3, color: "#f2eee8" }}>{clean(l)}</div>
    </div>)}
    <div style={{ marginTop: 36, fontFamily: TEXT, fontSize: 28, lineHeight: 1.4, color: "rgba(255,255,255,0.6)" }}>Animated scenes are illustrative reconstructions. Full sources in the description.</div>
    <div style={{ marginTop: 34, fontFamily: DISPLAY, fontWeight: 700, fontSize: 34, letterSpacing: 6, textTransform: "uppercase", color: WHITE }}>{plan.channelName}</div>
  </div>;
};

// ---------------------------------------------------------------- test / review banners (never on a real episode)
export const Banners: React.FC<{ banners: string[] }> = ({ banners }) => !banners.length ? null : <div style={{ position: "absolute", left: 0, right: 0, top: 34, display: "flex", flexDirection: "column", alignItems: "center", gap: 6 }}>
  {banners.map((b, i) => <div key={i} style={{ display: "flex", alignItems: "center", gap: 12 }}>
    <div style={{ width: 22, height: 5, background: RED, borderRadius: 2 }} />
    <div style={{ fontFamily: DISPLAY, fontWeight: 700, fontSize: 26, letterSpacing: 4, textTransform: "uppercase", color: WHITE, textShadow: SHADOW }}>{clean(b)}</div>
    <div style={{ width: 22, height: 5, background: RED, borderRadius: 2 }} />
  </div>)}
</div>;
