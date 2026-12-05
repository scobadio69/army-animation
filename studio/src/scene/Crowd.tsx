// Many background people as instanced billboards: one InstancedMesh per (outfit variant × walk-phase offset), so a
// crowd of 300 costs ~ variants × 8 draw calls. Members are fixed in the plan (deterministic); motion is a pure
// function of time: walkers drift along `heading` and wrap inside the area, standers sway slightly.
import React, { useLayoutEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import type { CrowdPlan, Vec3 } from "../plan";
import { cardTexture, PHASES, phaseAt, walkFacing } from "../engine/cards";

type Props = { crowd: CrowdPlan; tSec: number; cam: Vec3; look: Vec3; tint: THREE.Color; res: number };

const Group: React.FC<Props & { v: number; k: number; idx: number[] }> = ({ crowd, tSec, cam, look, tint, res, v, k, idx }) => {
  const ref = useRef<THREE.InstancedMesh>(null);
  const variant = crowd.variants[v];
  const moving = crowd.pose === "walk" && crowd.speed > 0;
  const [hx, hz] = crowd.heading, hl = Math.hypot(hx, hz) || 1;
  const facing = moving ? walkFacing([hx, hz], cam, look) : "front";
  const phase = (phaseAt(crowd.pose, tSec, 0) + k) % PHASES;
  const tex = cardTexture(variant.outfit, crowd.pose, facing, phase, "neutral", 3 + v, res);
  const mat = useMemo(() => new THREE.MeshBasicMaterial({ alphaTest: 0.5, side: THREE.DoubleSide, fog: true }), []);
  const geo = useMemo(() => new THREE.PlaneGeometry(1, 1), []);
  mat.map = tex; mat.color.copy(tint); mat.needsUpdate = true;
  useLayoutEffect(() => {
    const m = ref.current; if (!m) return;
    const [x0, z0, x1, z1] = crowd.area, W = x1 - x0, D = z1 - z0;
    const o = new THREE.Object3D();
    idx.forEach((mi, i) => {
      const mem = crowd.members[mi];
      let x = mem.x, z = mem.z;
      if (moving) {
        x = x0 + ((((x - x0) + (hx / hl) * crowd.speed * tSec) % W) + W) % W;
        z = z0 + ((((z - z0) + (hz / hl) * crowd.speed * tSec) % D) + D) % D;
      } else x += 0.04 * Math.sin(tSec * 1.3 + mi);
      const H = (variant.heightM / 0.8) * mem.s, Wd = H * 0.6;
      o.position.set(x, H / 2 - 0.025 * H, z);
      o.rotation.set(0, Math.atan2(cam[0] - x, cam[2] - z), 0);
      o.scale.set(Wd * (facing === "left" ? -1 : 1), H, 1);
      o.updateMatrix();
      m.setMatrixAt(i, o.matrix);
    });
    m.instanceMatrix.needsUpdate = true;
    m.computeBoundingSphere();
  });
  return <instancedMesh ref={ref} args={[geo, mat, idx.length]} frustumCulled={false} />;
};

export const Crowd: React.FC<Props> = (p) => {
  const groups = useMemo(() => {
    const g = new Map<string, number[]>();
    p.crowd.members.forEach((m, i) => { const key = `${m.v}:${m.k}`; if (!g.has(key)) g.set(key, []); g.get(key)!.push(i); });
    return [...g.entries()].map(([key, idx]) => ({ v: +key.split(":")[0], k: +key.split(":")[1], idx }));
  }, [p.crowd]);
  return <>{groups.map((g) => <Group key={`${g.v}:${g.k}`} {...p} {...g} />)}</>;
};
