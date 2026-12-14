import * as THREE from "three";
import { part } from "./kit.ts";
import { mat, swayMat } from "./mat.ts";
import { P, type Color } from "./palette.ts";
import { S } from "./season.ts";
import { height, beachMask, pondMask, streamMask, rimRadius } from "./island.ts";

const at = (o: THREE.Object3D, x: number, z: number, dy = 0) => { o.position.set(x, height(x, z) + dy, z); return o; };
const rng = (() => { let s = 7; return () => ((s = (s * 16807) % 2147483647) / 2147483647); })();

export function smoke(top: THREE.Vector3) {
  const g = new THREE.Group();
  for (let i = 0; i < 5; i++) {
    const m = new THREE.MeshToonMaterial({ color: 0xffffff, transparent: true, opacity: 0.85 - i * 0.15 });
    const b = new THREE.Mesh(new THREE.SphereGeometry(0.16 + i * 0.06, 16, 12), m);
    b.position.set(top.x + i * 0.12 + Math.sin(i) * 0.05, top.y + 0.25 + i * 0.32, top.z - i * 0.05);
    b.userData.noOutline = true; b.userData.puff = i;
    g.add(b);
  }
  return g;
}

// 风景的叶子按季节换色（S），冬天顶上加一层雪
type Tone = "leaf" | "leafLight";
const leaf = (p: Parameters<typeof part>[0], c: number) => { const m = part(p); m.material = mat(c, "grass"); return m; };
const SNOW = 0xfbfdff;
function capBall(g: THREE.Group, size: [number, number, number], pos: [number, number, number]) { // 球顶上的雪
  if (!S.snow) return;
  const m = new THREE.Mesh(new THREE.SphereGeometry(0.5, 24, 10, 0, Math.PI * 2, 0, Math.PI * 0.36), mat(SNOW, "grass"));
  m.scale.set(size[0] * 1.05, size[1] * 1.06, size[2] * 1.05); m.position.set(...pos); m.castShadow = m.receiveShadow = true; g.add(m);
}
export function tree(x: number, z: number, s = 1, tone: Tone = "leaf") {
  const g = new THREE.Group();
  g.add(part({ shape: "cyl", size: [0.16, 0.9, 0.24], pos: [0, 0.45, 0], mat: "wood", color: "woodDeep" }));
  const cols = tone === "leafLight" && S.blossom ? S.blossom : [S[tone], tone === "leaf" ? S.leafLight : S.leaf, S.leafDeep];
  const balls: [[number, number, number], [number, number, number], number][] = [
    [[1.25, 1.1, 1.25], [0, 1.25, 0], cols[0]], [[0.8, 0.75, 0.8], [0.35, 1.75, 0.15], cols[1]], [[0.7, 0.6, 0.7], [-0.38, 1.5, -0.2], cols[2]],
  ];
  for (const [size, pos, c] of balls) { g.add(leaf({ shape: "ball", size, pos, mat: "grass", color: "leaf" }, c)); capBall(g, size, pos); }
  g.scale.setScalar(s); g.userData.sway = { ph: x * 1.7 + z, amp: 1 };
  return at(g, x, z);
}
export function pine(x: number, z: number, s = 1) {
  const g = new THREE.Group();
  g.add(part({ shape: "cyl", size: [0.14, 0.5, 0.2], pos: [0, 0.25, 0], mat: "wood", color: "woodDeep" }));
  [[1.3, 0.9, 0.85], [1.0, 0.8, 1.4], [0.65, 0.7, 1.9]].forEach(([w, h, y]) => {
    g.add(leaf({ shape: "cone", size: [w, h, w], pos: [0, y, 0], mat: "grass", color: "pine" }, S.pine));
    if (S.snow) { const c = new THREE.Mesh(new THREE.ConeGeometry(w * 0.27, h * 0.5, 20, 1), mat(SNOW, "grass")); c.scale.setScalar(1.1); c.position.y = y + h * 0.25 + 0.01; c.castShadow = true; g.add(c); }
  });
  g.scale.setScalar(s); g.userData.sway = { ph: x * 1.3 - z, amp: 0.6 };
  return at(g, x, z);
}
export function bush(x: number, z: number, s = 1, flower?: Color) {
  const g = new THREE.Group();
  g.add(leaf({ shape: "ball", size: [0.6, 0.45, 0.6], pos: [0, 0.18, 0], mat: "grass", color: "leaf" }, S.leaf)); capBall(g, [0.6, 0.45, 0.6], [0, 0.18, 0]);
  g.add(leaf({ shape: "ball", size: [0.42, 0.36, 0.42], pos: [0.3, 0.14, 0.12], mat: "grass", color: "leaf" }, S.leafLight)); capBall(g, [0.42, 0.36, 0.42], [0.3, 0.14, 0.12]);
  if (flower && !S.snow) for (let i = 0; i < 4; i++) g.add(part({ shape: "ball", size: [0.1, 0.1, 0.1], pos: [Math.cos(i * 1.7) * 0.25, 0.36, Math.sin(i * 1.7) * 0.22], mat: "cloth", color: flower }));
  g.scale.setScalar(s); g.userData.sway = { ph: x + z * 2.1, amp: 1.6 };
  return at(g, x, z);
}
export function rock(x: number, z: number, s = 1) {
  const m = new THREE.Mesh(new THREE.DodecahedronGeometry(0.35, 0), mat("stone", "stone", { flat: true }));
  m.scale.set(s * 1.2, s * 0.75, s); m.rotation.y = x * 3; m.castShadow = m.receiveShadow = true;
  if (S.snow) { const c = new THREE.Mesh(new THREE.SphereGeometry(0.38, 16, 8, 0, Math.PI * 2, 0, Math.PI * 0.32), mat(SNOW, "grass")); c.position.y = -0.04; c.scale.set(1.02, 0.9, 1.02); c.userData.noOutline = true; m.add(c); }
  return at(m, x, z, 0.08 * s);
}
// 地上的小草和花：成丛、成片，不撒满地（满地碎点看着乱）
function bladeTuft() {
  // 一丛 3 片叶子：扁的三棱锥往外歪，看着是圆乎乎的一小簇
  const parts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 3; i++) {
    const b = new THREE.ConeGeometry(0.05, 0.26 - i * 0.03, 4, 1); b.scale(1, 1, 0.45); b.translate(0, 0.11, 0);
    b.rotateZ((i - 1) * 0.42); b.rotateY(i * 2.1); parts.push(b.toNonIndexed());
  }
  const pos = parts.flatMap((b) => Array.from(b.getAttribute("position").array as Float32Array));
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals();
  return g;
}
export function scatter(avoid: (x: number, z: number) => boolean) {
  const g = new THREE.Group();
  const tufts = new THREE.InstancedMesh(bladeTuft(), swayMat(0xffffff, "grass", true, 0.45), 560);
  const flowerGeo = new THREE.SphereGeometry(0.055, 10, 8);
  const flowers = new THREE.InstancedMesh(flowerGeo, swayMat(0xffffff, "cloth", false, 0.025), 140);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), v = new THREE.Vector3(), c = new THREE.Color();
  let nt = 0, nf = 0;
  const ok = (x: number, z: number) => { const a = Math.atan2(z, x); return Math.hypot(x, z) < rimRadius(a) * 0.9 && beachMask(x, z) < 0.1 && pondMask(x, z) < 0.05 && streamMask(x, z) < 0.05 && !avoid(x, z); };
  // 草丛：40 来个中心，每个 5～10 丛，往外越稀
  for (let k = 0; k < 600 && nt < S.tuftN; k++) {
    const a = rng() * Math.PI * 2, r = Math.sqrt(rng()) * rimRadius(a) * 0.9, cx = Math.cos(a) * r, cz = Math.sin(a) * r;
    if (!ok(cx, cz)) continue;
    const tone = S.tuft[k % S.tuft.length];
    const n = 5 + Math.floor(rng() * 6);
    for (let i = 0; i < n && nt < S.tuftN; i++) {
      const d = Math.pow(rng(), 0.7) * 0.42, b = rng() * 6.3, x = cx + Math.cos(b) * d, z = cz + Math.sin(b) * d;
      if (!ok(x, z)) continue;
      q.setFromEuler(new THREE.Euler((rng() - 0.5) * 0.25, rng() * 6, (rng() - 0.5) * 0.25)); s.setScalar((0.9 + rng() * 0.6) * (1 - d * 0.8));
      m.compose(v.set(x, height(x, z) - 0.02, z), q, s); tufts.setMatrixAt(nt, m);
      tufts.setColorAt(nt, c.set(tone).offsetHSL(0, 0, (rng() - 0.5) * 0.06)); nt++;
    }
  }
  // 花：十来片，每片同一种颜色
  for (let k = 0; k < 300 && nf < S.flowerN; k++) {
    const a = rng() * Math.PI * 2, r = Math.sqrt(rng()) * rimRadius(a) * 0.88, cx = Math.cos(a) * r, cz = Math.sin(a) * r;
    if (!ok(cx, cz)) continue;
    const col = S.flowers[k % S.flowers.length], n = 4 + Math.floor(rng() * 5);
    for (let i = 0; i < n && nf < S.flowerN; i++) {
      const d = rng() * 0.38, b = rng() * 6.3, x = cx + Math.cos(b) * d, z = cz + Math.sin(b) * d;
      if (!ok(x, z)) continue;
      m.compose(v.set(x, height(x, z) + 0.1 + rng() * 0.05, z), q.identity(), s.setScalar(0.8 + rng() * 0.5)); flowers.setMatrixAt(nf, m);
      flowers.setColorAt(nf, c.set(col)); nf++;
    }
  }
  tufts.count = nt; flowers.count = nf;
  tufts.receiveShadow = flowers.receiveShadow = true;
  g.add(tufts, flowers);
  return g;
}

// 沙滩上的小东西：贝壳、海星、毛巾
export function beach() {
  const g = new THREE.Group();
  const star = (x: number, z: number, c: Color, r: number) => {
    const s = new THREE.Group();
    for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2; s.add(part({ shape: "capsule", size: [0.09, 0.26, 0.09], pos: [Math.cos(a) * 0.1, 0.03, Math.sin(a) * 0.1], rot: [90, 0, (a * 180) / Math.PI - 90], mat: "cloth", color: c })); }
    s.rotation.y = r; return at(s, x, z, 0.02);
  };
  g.add(star(2.6, 3.9, "roof", 0.3), star(4.9, 2.0, "clothYellow", 1.2));
  for (const [x, z, c] of [[3.1, 4.4, "clothPink"], [4.2, 3.9, "cream"], [2.2, 4.7, "cream"], [5.3, 1.3, "clothPink"]] as const) {
    const sh = part({ shape: "cone", size: [0.18, 0.12, 0.18], pos: [0, 0, 0], rot: [80, 0, 0], mat: "stone", color: c });
    g.add(at(sh, x, z, 0.05));
  }
  const towel = part({ shape: "box", size: [0.7, 0.03, 1.1], pos: [0, 0, 0], mat: "cloth", color: "clothBlue" });
  towel.rotation.y = 0.5; g.add(at(towel, 4.4, 2.7, 0.02));
  for (let i = 0; i < 3; i++) { const st = part({ shape: "box", size: [0.71, 0.035, 0.12], pos: [0, 0, 0], mat: "cloth", color: "clothWhite" }); st.rotation.y = 0.5; const o = -0.35 + i * 0.35; g.add(at(st, 4.4 + Math.sin(0.5) * o, 2.7 + Math.cos(0.5) * o, 0.025)); }
  return g;
}

// 岛边飘着的小浮石
export function floatRock(x: number, y: number, z: number, s: number) {
  const r = new THREE.Mesh(new THREE.DodecahedronGeometry(0.6, 0), mat("soil2", "stone"));
  r.scale.set(s * 1.4, s, s * 1.2); r.position.set(x, y, z); r.castShadow = true;
  const cap = new THREE.Mesh(new THREE.SphereGeometry(0.62, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), mat(S.grass, "grass"));
  cap.scale.set(1.12, 0.4, 1.12); cap.position.y = 0.45; cap.userData.noOutline = true; r.add(cap); r.userData.bob = x;
  return r;
}

// 踏脚石小路：从 a 到 b，一步一块；skip 的地方（小溪）不铺
export function steps(a: THREE.Vector2, b: THREE.Vector2, skip: (x: number, z: number) => boolean) {
  const g = new THREE.Group();
  const n = Math.max(1, Math.round(a.distanceTo(b) / 0.5));
  for (let i = 1; i < n; i++) {
    const p = a.clone().lerp(b, i / n).add(new THREE.Vector2(Math.sin(i * 2.1) * 0.1, Math.cos(i * 1.3) * 0.08));
    if (skip(p.x, p.y)) continue;
    const st = part({ shape: "cyl", size: [0.36, 0.07, 0.4], pos: [0, 0, 0], mat: "stone", color: "stoneLight" });
    st.scale.set(1 + (i % 2) * 0.18, 1, 0.82); st.rotation.y = i * 1.7; st.receiveShadow = true;
    g.add(at(st, p.x, p.y, 0.01));
  }
  return g;
}
