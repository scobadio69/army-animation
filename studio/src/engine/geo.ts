// Low-spec geometry helpers. Everything is unlit (MeshBasicMaterial): shading is BAKED into vertex colours once from a
// fixed sun direction, so the GPU does no lighting, no shadows and no post-processing at render time.
import * as THREE from "three";

export const SUN = new THREE.Vector3(-0.45, 0.8, 0.4).normalize();
export const INK3 = new THREE.Color("#241726");

/** deterministic PRNG (mulberry32) */
export const rng = (seed: number) => {
  let a = (seed * 2654435761) >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
};
export const smoother = (t: number) => { const x = Math.min(1, Math.max(0, t)); return x * x * x * (x * (x * 6 - 15) + 10); };
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/** flat-shade a geometry: non-indexed, per-face normal → colour * (lo + hi * max(0, n·sun)) */
export const bake = (geo: THREE.BufferGeometry, color: string | THREE.Color, opts: { lo?: number; hi?: number; jitter?: number; seed?: number; top?: string; topAbove?: number } = {}) => {
  const g = geo.index ? geo.toNonIndexed() : geo;
  g.computeVertexNormals();
  const pos = g.getAttribute("position"), nor = g.getAttribute("normal");
  const base = new THREE.Color(color), top = opts.top ? new THREE.Color(opts.top) : null;
  const lo = opts.lo ?? 0.62, hi = opts.hi ?? 0.42, r = rng(opts.seed ?? 1);
  const cols = new Float32Array(pos.count * 3), n = new THREE.Vector3(), c = new THREE.Color();
  for (let i = 0; i < pos.count; i += 3) {
    n.set(nor.getX(i), nor.getY(i), nor.getZ(i));
    const k = (lo + hi * Math.max(0, n.dot(SUN))) * (1 + (opts.jitter ?? 0) * (r() - 0.5));
    const yMax = Math.max(pos.getY(i), pos.getY(i + 1), pos.getY(i + 2));
    c.copy(top && opts.topAbove !== undefined && yMax > opts.topAbove && n.y > 0.35 ? top : base).multiplyScalar(k);
    for (let j = 0; j < 3; j++) { cols[(i + j) * 3] = c.r; cols[(i + j) * 3 + 1] = c.g; cols[(i + j) * 3 + 2] = c.b; }
  }
  g.setAttribute("color", new THREE.BufferAttribute(cols, 3));
  return g;
};

/** shared unlit vertex-colour material (fog on); `tint` is applied per time-of-day via material.color */
export const vcMat = (side: THREE.Side = THREE.FrontSide) => new THREE.MeshBasicMaterial({ vertexColors: true, side, fog: true });
export const inkMat = () => new THREE.MeshBasicMaterial({ color: INK3, side: THREE.BackSide, fog: true });

/** ink outline hull: every vertex pushed out along its (flat) face normal by w — works for any size, unlike scaling */
const hullCache = new WeakMap<THREE.BufferGeometry, Map<number, THREE.BufferGeometry>>();
export const inkHull = (geo: THREE.BufferGeometry, w: number) => {
  let m = hullCache.get(geo);
  if (!m) { m = new Map(); hullCache.set(geo, m); }
  const hit = m.get(w);
  if (hit) return hit;
  const pos = geo.getAttribute("position"), out = new Float32Array(pos.count * 3);
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), n = new THREE.Vector3();
  for (let i = 0; i + 2 < pos.count; i += 3) {
    a.fromBufferAttribute(pos, i); b.fromBufferAttribute(pos, i + 1); c.fromBufferAttribute(pos, i + 2);
    n.subVectors(c, b).cross(new THREE.Vector3().subVectors(a, b)).normalize();
    for (const [k, v] of [[0, a], [1, b], [2, c]] as const) { out[(i + k) * 3] = v.x + n.x * w; out[(i + k) * 3 + 1] = v.y + n.y * w; out[(i + k) * 3 + 2] = v.z + n.z * w; }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(out, 3));
  m.set(w, g);
  return g;
};

/** merge several baked geometries into one (fewer draw calls) */
export const merge = (parts: THREE.BufferGeometry[]) => {
  let count = 0;
  for (const p of parts) count += p.getAttribute("position").count;
  const pos = new Float32Array(count * 3), col = new Float32Array(count * 3);
  let o = 0;
  for (const p of parts) {
    const pp = p.getAttribute("position"), pc = p.getAttribute("color");
    pos.set(pp.array as Float32Array, o * 3);
    if (pc) col.set(pc.array as Float32Array, o * 3);
    o += pp.count;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  g.setAttribute("color", new THREE.BufferAttribute(col, 3));
  g.computeBoundingSphere();
  return g;
};

/** place a baked part: translate/rotate/scale a geometry (returns it for chaining) */
export const at = (g: THREE.BufferGeometry, x: number, y: number, z: number, ry = 0, s: number | [number, number, number] = 1) => {
  const m = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, ry, 0)), Array.isArray(s) ? new THREE.Vector3(...s) : new THREE.Vector3(s, s, s));
  g.applyMatrix4(m);
  return g;
};

export const box = (w: number, h: number, d: number, color: string, o: Parameters<typeof bake>[2] = {}) => bake(new THREE.BoxGeometry(w, h, d).translate(0, h / 2, 0), color, o);
export const cone = (r: number, h: number, seg: number, color: string, o: Parameters<typeof bake>[2] = {}) => bake(new THREE.ConeGeometry(r, h, seg).translate(0, h / 2, 0), color, o);
export const cyl = (r0: number, r1: number, h: number, seg: number, color: string, o: Parameters<typeof bake>[2] = {}) => bake(new THREE.CylinderGeometry(r0, r1, h, seg).translate(0, h / 2, 0), color, o);
export const sphere = (r: number, color: string, ws = 8, hs = 6, o: Parameters<typeof bake>[2] = {}) => bake(new THREE.SphereGeometry(r, ws, hs), color, o);

/** jagged mountain ridge: a vertical strip from a 1D noise profile, snow above `snowAt` (fraction of height) */
export const ridge = (seed: number, width: number, height: number, z: number, color: string, snow: string | null, snowAt = 0.62, peaks = 7) => {
  const r = rng(seed), N = peaks * 4, xs: number[] = [], ys: number[] = [];
  for (let i = 0; i <= N; i++) {
    const t = i / N, x = (t - 0.5) * width;
    const base = Math.sin(t * Math.PI) * 0.35 + 0.45;
    const peak = (i % 4 === 2 ? 0.55 + 0.45 * r() : i % 2 ? 0.25 + 0.3 * r() : 0.1 + 0.25 * r());
    xs.push(x); ys.push(height * Math.min(1, base * 0.6 + peak * 0.6));
  }
  const pos: number[] = [];
  for (let i = 0; i < N; i++) {
    const [x0, x1, y0, y1] = [xs[i], xs[i + 1], ys[i], ys[i + 1]];
    pos.push(x0, 0, z, x1, 0, z, x1, y1, z, x0, 0, z, x1, y1, z, x0, y0, z);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(pos), 3));
  // colour per vertex: rock below, snow cap above snowAt
  const base = new THREE.Color(color), sn = snow ? new THREE.Color(snow) : null, cols: number[] = [];
  for (let i = 0; i < pos.length; i += 3) {
    const y = pos[i + 1], f = y / height;
    const c = sn && f > snowAt ? sn.clone() : base.clone().multiplyScalar(0.85 + 0.25 * f);
    cols.push(c.r, c.g, c.b);
  }
  g.setAttribute("color", new THREE.BufferAttribute(new Float32Array(cols), 3));
  return g;
};

/** large ground disc with gentle colour variation */
export const ground = (radius: number, color: string, seed: number, variation = 0.08, second?: string) => {
  const g = new THREE.PlaneGeometry(radius * 2, radius * 2, 28, 28).rotateX(-Math.PI / 2).toNonIndexed();
  const pos = g.getAttribute("position"), r = rng(seed), a = new THREE.Color(color), b = new THREE.Color(second ?? color), c = new THREE.Color();
  const cols = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i += 3) {
    c.copy(a).lerp(b, r() * (second ? 0.6 : 0)).multiplyScalar(1 + variation * (r() - 0.5) * 2);
    for (let j = 0; j < 3; j++) { cols[(i + j) * 3] = c.r; cols[(i + j) * 3 + 1] = c.g; cols[(i + j) * 3 + 2] = c.b; }
  }
  g.setAttribute("color", new THREE.BufferAttribute(cols, 3));
  return g;
};
