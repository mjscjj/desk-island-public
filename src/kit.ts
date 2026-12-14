import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { mat } from "./mat.ts";
import type { Shape, Part, Creation, Spin } from "./spec.ts";

// 零件库：AI 造东西时只能用这些形状 + 色板 + 8 种材质（规范在 spec.ts），所以造出来跟场景是一个画风。
export type { Part, Creation };

const geos = new Map<string, THREE.BufferGeometry>();
function geo(shape: Shape, size: [number, number, number]) {
  const key = shape + size.join(",");
  let g = geos.get(key);
  if (g) return g;
  const [x, y, z] = size;
  switch (shape) {
    case "box": g = new RoundedBoxGeometry(x, y, z, 3, Math.min(x, y, z) * 0.22); break; // 方块都带圆角
    case "cyl": g = new THREE.CylinderGeometry(x / 2, z / 2, y, 20, 1); break; // x 顶直径，z 底直径
    case "cone": g = new THREE.ConeGeometry(x / 2, y, 20, 1); break;
    case "ball": g = new THREE.SphereGeometry(0.5, 24, 16); g.scale(x, y, z); break;
    case "dome": g = new THREE.SphereGeometry(0.5, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2); g.scale(x, y * 2, z); break;
    case "capsule": g = new THREE.CapsuleGeometry(x / 2, Math.max(0.001, y - x), 6, 16); break;
    case "ring": g = new THREE.TorusGeometry(x / 2, z / 2, 10, 28); break;
    case "prism": { // 两坡屋顶：三角截面沿 z 挤出，带一点倒角
      const b = Math.min(0.08, y * 0.1, x * 0.05), sh = new THREE.Shape();
      sh.moveTo(-x / 2 + b, -y / 2 + b); sh.lineTo(0, y / 2 - b); sh.lineTo(x / 2 - b, -y / 2 + b); sh.lineTo(-x / 2 + b, -y / 2 + b);
      g = new THREE.ExtrudeGeometry(sh, { depth: Math.max(0.01, z - 2 * b), bevelEnabled: true, bevelThickness: b, bevelSize: b, bevelSegments: 3 });
      g.translate(0, 0, -(z - 2 * b) / 2);
      break;
    }
  }
  geos.set(key, g!);
  return g!;
}

export function part(p: Part) {
  const m = new THREE.Mesh(geo(p.shape, p.size), mat(p.color, p.mat));
  m.position.set(...p.pos);
  if (p.rot) m.rotation.set(...(p.rot.map((d) => (d * Math.PI) / 180) as [number, number, number]));
  m.castShadow = m.receiveShadow = true;
  return m;
}

// 造物：每个零件记下自己该在的位置（userData.target），没搭的由 life.ts 摆到材料堆
export function buildCreation(c: Creation) {
  const g = new THREE.Group();
  g.name = c.name;
  c.parts.forEach((p, i) => {
    const m = part(p);
    m.userData.target = { pos: m.position.clone(), quat: m.quaternion.clone(), i }; // i：第几件（搬过的零件在 children 里会换位置）
    m.userData.size = Math.max(...p.size);
    if (p.spin) m.userData.spin = p.spin;
    g.add(m);
  });
  return g;
}

// 造好了的造物里会动的部件转起来；t 是造好后过了多久
const q = new THREE.Quaternion(), v = new THREE.Vector3(), ax = new THREE.Vector3();
export function animateCreation(g: THREE.Group, t: number) {
  for (const m of g.children) {
    const s: Spin | undefined = m.userData.spin;
    if (!s) continue;
    const ang = s.swing ? s.swing * Math.sin(s.speed * t) * (g.userData.swingBoost ?? 0.35) : s.speed * t; // 秋千：没人时轻轻晃，有人荡得高
    if (s.swing) g.userData.swing = { center: s.center, axis: s.axis, ang };
    q.setFromAxisAngle(ax.set(...s.axis).normalize(), ang);
    const c = v.set(...s.center);
    m.position.copy(m.userData.target.pos).sub(c).applyQuaternion(q).add(c);
    m.quaternion.copy(q).multiply(m.userData.target.quat);
  }
}
