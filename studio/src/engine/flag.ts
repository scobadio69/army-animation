// National Flag of India — geometry per the Flag Code of India / IS 1 specification as commonly summarised:
// ratio 2:3 (height:width), three equal horizontal bands (India saffron, white, India green), navy-blue Ashoka Chakra
// with 24 spokes centred in the white band; chakra diameter ≈ 3/4 of the white band's height.
// Colours are close sRGB renderings (the official spec defines them in CIE terms). Pure function → unit-tested.
export const FLAG_COLORS = { saffron: "#FF9933", white: "#FFFFFF", green: "#138808", navy: "#000080" } as const;

export type FlagGeometry = {
  width: number; height: number;
  bands: { color: string; y: number; h: number }[];
  chakra: { cx: number; cy: number; r: number; rimWidth: number; hubR: number; spokes: { angle: number; x1: number; y1: number; x2: number; y2: number }[] };
};

export const flagGeometry = (height: number): FlagGeometry => {
  const width = (height * 3) / 2, bh = height / 3;
  const r = (bh * 0.75) / 2, cx = width / 2, cy = height / 2;
  const spokes = Array.from({ length: 24 }, (_, i) => {
    const angle = (i * 2 * Math.PI) / 24;
    return { angle, x1: cx + Math.cos(angle) * r * 0.16, y1: cy + Math.sin(angle) * r * 0.16, x2: cx + Math.cos(angle) * r * 0.94, y2: cy + Math.sin(angle) * r * 0.94 };
  });
  return {
    width, height,
    bands: [{ color: FLAG_COLORS.saffron, y: 0, h: bh }, { color: FLAG_COLORS.white, y: bh, h: bh }, { color: FLAG_COLORS.green, y: 2 * bh, h: bh }],
    chakra: { cx, cy, r, rimWidth: Math.max(1, r * 0.08), hubR: r * 0.16, spokes },
  };
};

/** draw the flag into a 2D context at (0,0); used for the waving-flag texture */
export const drawFlag = (g: CanvasRenderingContext2D, height: number) => {
  const f = flagGeometry(height);
  for (const b of f.bands) { g.fillStyle = b.color; g.fillRect(0, b.y, f.width, b.h + 0.5); }
  const c = f.chakra;
  g.strokeStyle = FLAG_COLORS.navy; g.fillStyle = FLAG_COLORS.navy;
  g.lineWidth = c.rimWidth; g.beginPath(); g.arc(c.cx, c.cy, c.r - c.rimWidth / 2, 0, Math.PI * 2); g.stroke();
  g.lineWidth = Math.max(1, c.r * 0.045); g.lineCap = "round";
  for (const s of c.spokes) { g.beginPath(); g.moveTo(s.x1, s.y1); g.lineTo(s.x2, s.y2); g.stroke(); }
  g.beginPath(); g.arc(c.cx, c.cy, c.hubR, 0, Math.PI * 2); g.fill();
  return f;
};
