// 岛底下的小惊喜：岛边垂下来的藤蔓（跟着风慢慢晃，按季节换色），岩壁上一簇簇小蘑菇（夜里发微光）。只放在镜头看得到的那一面。
import * as THREE from "three";
import { part } from "./kit.ts";
import { mat } from "./mat.ts";
import { height, rimRadius } from "./island.ts";
import { S, season } from "./season.ts";

const rng = (() => { let s = 11; return () => ((s = (s * 16807) % 2147483647) / 2147483647); })();
export function undergrowth(under: THREE.Mesh, camAz: number) {
  const g = new THREE.Group(), V = THREE.Vector3, ray = new THREE.Raycaster();
  under.updateMatrixWorld(true);
  const hit = (a: number, y: number) => {
    ray.set(new V(Math.cos(a) * 14, y, Math.sin(a) * 14), new V(-Math.cos(a), 0, -Math.sin(a)));
    const h = ray.intersectObject(under)[0];
    return h?.face ? { p: h.point, n: h.face.normal.clone() } : null;
  };
  // 藤蔓：从岛边垂下来，一串小叶子左右交错，偶尔一朵小花
  const leafCols = [S.leaf, S.leafDeep, S.leafLight], flowers = season === "spring" || season === "summer";
  for (let i = 0; i < 11; i++) {
    const a = camAz + (i / 10 - 0.5) * 2.9 + (rng() - 0.5) * 0.15, r = rimRadius(a) * 1.0;
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    const v = new THREE.Group(); v.position.set(x, height(x, z) - 0.12, z);
    const n = 5 + Math.floor(rng() * 7);
    for (let k = 0; k < n; k++) {
      const side = k % 2 ? 1 : -1, y = -0.08 - k * 0.16;
      v.add(part({ shape: "cyl", size: [0.025, 0.17, 0.025], pos: [0, y, 0], mat: "grass", color: "leafDeep" }));
      const lf = part({ shape: "ball", size: [0.15, 0.07, 0.11], pos: [side * 0.07, y - 0.03, 0], rot: [0, 0, side * 35], mat: "grass", color: "leaf" });
      lf.material = mat(leafCols[k % 3], "grass"); v.add(lf);
      if (flowers && rng() < 0.18) v.add(part({ shape: "ball", size: [0.08, 0.08, 0.08], pos: [-side * 0.05, y, 0.04], mat: "cloth", color: rng() < 0.5 ? "flowerC" : "flowerA" }));
    }
    v.rotation.y = -a; v.userData.sway = { ph: i * 1.9, amp: 2.2 };
    g.add(v);
  }
  // 小蘑菇：岩壁上一簇两三个，菌盖用发光材质（白天是浅色，入夜慢慢亮）
  const caps = [0x9ff0e2, 0xc9b6ff, 0xffd0a8];
  for (let i = 0; i < 13; i++) {
    const a = camAz + (rng() - 0.5) * 2.4, h = hit(a, -0.8 - rng() * 1.9);
    if (!h) continue;
    const c = new THREE.Group(); c.position.copy(h.p);
    c.quaternion.setFromUnitVectors(new V(0, 1, 0), h.n.add(new V(0, 1.1, 0)).normalize()); // 往外、往上长
    const col = caps[i % caps.length], m = 2 + Math.floor(rng() * 2);
    for (let k = 0; k < m; k++) {
      const s = (k === 0 ? 1 : 0.55 + rng() * 0.3) * 1.35, ox = (k - (m - 1) / 2) * 0.14;
      c.add(part({ shape: "cyl", size: [0.045 * s, 0.16 * s, 0.06 * s], pos: [ox, 0.08 * s, 0], mat: "cloth", color: "cream" }));
      const cap = new THREE.Mesh(new THREE.SphereGeometry(0.5, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), mat(col, "glow"));
      cap.scale.set(0.17 * s, 0.11 * s, 0.17 * s); cap.position.set(ox, 0.15 * s, 0); c.add(cap);
    }
    g.add(c);
  }
  return g;
}
