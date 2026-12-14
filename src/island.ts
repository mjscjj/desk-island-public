import { S as SC } from "./season.ts";
import * as THREE from "three";
import { mat } from "./mat.ts";
import { P } from "./palette.ts";

// 浮岛：上面是草地、沙滩、小水塘；下面是分层的土和岩石，像个摆件。
export const R = 6;
const BEACH = 0.55; // 沙滩在正前偏右（朝镜头）
export const POND = new THREE.Vector2(-2.3, 1.2);
// 小溪：从水塘流到岛边（朝镜头偏左），从边上落下去成小瀑布
const FALL_A = 1.85;
const fallR = () => R * (1 + 0.09 * Math.sin(3 * FALL_A + 1) + 0.05 * Math.sin(5 * FALL_A + 2) + 0.03 * Math.sin(8 * FALL_A + 0.5));
export const STREAM: THREE.Vector2[] = (() => {
  const a = new THREE.Vector2(-1.75, 1.95), c = new THREE.Vector2(-1.2, 3.6), b = new THREE.Vector2(Math.cos(FALL_A), Math.sin(FALL_A)).multiplyScalar(fallR() + 0.05);
  return Array.from({ length: 13 }, (_, i) => { const t = i / 12; return a.clone().multiplyScalar((1 - t) ** 2).add(c.clone().multiplyScalar(2 * t * (1 - t))).add(b.clone().multiplyScalar(t * t)); });
})();
function streamDist(x: number, z: number) {
  let d = 9;
  for (let i = 0; i < STREAM.length - 1; i++) {
    const a = STREAM[i], b = STREAM[i + 1], abx = b.x - a.x, abz = b.y - a.y;
    const t = Math.max(0, Math.min(1, ((x - a.x) * abx + (z - a.y) * abz) / (abx * abx + abz * abz)));
    d = Math.min(d, Math.hypot(x - a.x - abx * t, z - a.y - abz * t));
  }
  return d;
}
export function streamMask(x: number, z: number) { return 1 - sm(0.22, 0.5, streamDist(x, z)); }

export function rimRadius(a: number) {
  return R * (1 + 0.09 * Math.sin(3 * a + 1) + 0.05 * Math.sin(5 * a + 2) + 0.03 * Math.sin(8 * a + 0.5));
}
function angDist(a: number, b: number) { return Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b))); }
function sm(e0: number, e1: number, x: number) { const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0))); return t * t * (3 - 2 * t); }
function noise(x: number, z: number) { return Math.sin(x * 1.3 + z * 0.7) * 0.5 + Math.sin(x * 0.4 - z * 1.7 + 1.3) * 0.5; }

export function beachMask(x: number, z: number) {
  const a = Math.atan2(z, x), t = Math.hypot(x, z) / rimRadius(a);
  return (1 - sm(0.45, 0.85, angDist(a, BEACH))) * sm(0.55, 0.75, t);
}
export function pondMask(x: number, z: number) { return 1 - sm(0.9, 1.35, Math.hypot(x - POND.x, (z - POND.y) * 1.25)); }

export function height(x: number, z: number) {
  const a = Math.atan2(z, x), t = Math.hypot(x, z) / rimRadius(a);
  let h = 0.18 * Math.sin(x * 0.55 + 0.4) * Math.cos(z * 0.45) + 0.12 * Math.max(0, -z / R); // 后面略高
  h -= sm(0.86, 1, t) * 0.32; // 圆润的边
  h -= beachMask(x, z) * 0.22;
  h -= pondMask(x, z) * 0.32;
  h -= streamMask(x, z) * 0.1;
  return h;
}

function topColor(x: number, z: number, out: THREE.Color) {
  const a = Math.atan2(z, x), t = Math.hypot(x, z) / rimRadius(a);
  const n = noise(x * 0.9, z * 0.9);
  out.set(SC.grass).lerp(new THREE.Color(SC.grassLight), Math.max(0, n) * 0.8).lerp(new THREE.Color(SC.grassDeep), Math.max(0, -n) * 0.55);
  out.lerp(new THREE.Color(SC.grassEdge), sm(0.88, 1, t) * 0.7);
  const b = beachMask(x, z);
  if (b > 0) out.lerp(new THREE.Color(SC.sand), sm(0.15, 0.5, b)).lerp(new THREE.Color(SC.sandDeep), sm(0.3, 0.9, b) * Math.max(0, noise(x * 2.2 + 3, z * 2.2)) * 0.5);
  const p = Math.max(pondMask(x, z), streamMask(x, z) * 0.8);
  if (p > 0) out.lerp(new THREE.Color(SC.sandDeep), sm(0.2, 0.6, p));
  return out;
}

export function buildIsland() {
  const g = new THREE.Group();
  // 顶面：极坐标网格
  const N = 22, M = 120;
  const pos: number[] = [], col: number[] = [], idx: number[] = [];
  const c = new THREE.Color();
  pos.push(0, height(0, 0), 0); topColor(0, 0, c); col.push(c.r, c.g, c.b);
  for (let k = 1; k <= N; k++) for (let j = 0; j < M; j++) {
    const a = (j / M) * Math.PI * 2, r = (k / N) * rimRadius(a);
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    pos.push(x, height(x, z), z); topColor(x, z, c); col.push(c.r, c.g, c.b);
  }
  const vi = (k: number, j: number) => (k === 0 ? 0 : 1 + (k - 1) * M + (j % M));
  for (let j = 0; j < M; j++) idx.push(0, vi(1, j + 1), vi(1, j));
  for (let k = 1; k < N; k++) for (let j = 0; j < M; j++) {
    idx.push(vi(k, j), vi(k, j + 1), vi(k + 1, j)); idx.push(vi(k, j + 1), vi(k + 1, j + 1), vi(k + 1, j));
  }
  const top = new THREE.BufferGeometry();
  top.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  top.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  top.setIndex(idx); top.computeVertexNormals();
  const topMesh = new THREE.Mesh(top, mat(0xffffff, "grass", { vertexColors: true }));
  topMesh.receiveShadow = true; topMesh.castShadow = true; topMesh.userData.noOutline = true;
  g.add(topMesh);

  // 下面：一圈圈往下收的土层和岩石，底部参差，平面着色显出石头的棱
  const L = 11, S = 64;
  const rings: THREE.Vector3[][] = [];
  for (let l = 0; l <= L; l++) {
    const ring: THREE.Vector3[] = [];
    for (let j = 0; j < S; j++) {
      const a = (j / S) * Math.PI * 2;
      const r0 = rimRadius(a);
      const jag = 0.5 + 0.5 * Math.sin(a * 7 + 1.7) * Math.sin(a * 3 + 0.3);
      const f = l === 0 ? 1.0 : l === 1 ? 1.015 : Math.max(0.04, 1 - Math.pow((l - 1) / (L - 1), 1.35) * (0.93 + 0.05 * Math.sin(a * 5)));
      const x = Math.cos(a) * r0 * f, z = Math.sin(a) * r0 * f;
      const yTop = height(Math.cos(a) * r0, Math.sin(a) * r0);
      const y = l === 0 ? yTop : l === 1 ? yTop - 0.18 : yTop - 0.18 - (l - 1) * 0.43 - Math.pow((l - 1) / (L - 1), 2) * jag * 1.6;
      ring.push(new THREE.Vector3(x, y, z));
    }
    rings.push(ring);
  }
  const tip = new THREE.Vector3(0.3, -6.0, -0.2);
  const sp: number[] = [], sc: number[] = [];
  const band = (y: number, a: number) => {
    const w = y + 0.25 * Math.sin(a * 4 + 0.6);
    if (w > -0.12) return SC.grassEdge;
    if (w > -1.0) return P.soil1;
    if (w > -1.9) return P.soil2;
    if (w > -2.7) return P.soil3;
    if (w > -3.9) return P.stone;
    return P.stoneDeep;
  };
  const tri = (a: THREE.Vector3, b: THREE.Vector3, d: THREE.Vector3, ang: number) => {
    sp.push(a.x, a.y, a.z, b.x, b.y, b.z, d.x, d.y, d.z);
    const cc = new THREE.Color(band((a.y + b.y + d.y) / 3, ang));
    for (let i = 0; i < 3; i++) sc.push(cc.r, cc.g, cc.b);
  };
  for (let l = 0; l < L; l++) for (let j = 0; j < S; j++) {
    const a = rings[l][j], b = rings[l][(j + 1) % S], d = rings[l + 1][j], e = rings[l + 1][(j + 1) % S];
    const ang = (j / S) * Math.PI * 2;
    tri(a, b, d, ang); tri(b, e, d, ang);
  }
  for (let j = 0; j < S; j++) tri(rings[L][j], rings[L][(j + 1) % S], tip, (j / S) * Math.PI * 2);
  // 底下再挂几块小石尖
  for (const [x, z, h, w] of [[1.6, 0.9, 1.3, 0.55], [-1.4, -1.2, 1.0, 0.45], [0.3, 2.0, 0.8, 0.4]] as const) {
    const sp2 = new THREE.Mesh(new THREE.ConeGeometry(w, h, 5, 1), mat("stoneDeep", "stone"));
    sp2.rotation.x = Math.PI; sp2.position.set(x, -4.1 - h / 2 + Math.abs(x) * 0.35, z); sp2.castShadow = true; sp2.userData.noOutline = true;
    g.add(sp2);
  }
  const under = new THREE.BufferGeometry();
  under.setAttribute("position", new THREE.Float32BufferAttribute(sp, 3));
  under.setAttribute("color", new THREE.Float32BufferAttribute(sc, 3));
  under.computeVertexNormals();
  const underMesh = new THREE.Mesh(under, mat(0xffffff, "stone", { vertexColors: true, flat: true }));
  underMesh.castShadow = true; underMesh.receiveShadow = true; underMesh.userData.noOutline = true;
  g.add(underMesh);

  // 小水塘
  const pond = new THREE.Mesh(new THREE.CircleGeometry(1.0, 40), mat("water", "water"));
  pond.scale.set(1.08, 0.86, 1); pond.rotation.x = -Math.PI / 2;
  pond.position.set(POND.x, height(POND.x, POND.y) + 0.17, POND.y);
  pond.receiveShadow = true; pond.userData.noOutline = true;
  g.add(pond);
  const deep = new THREE.Mesh(new THREE.CircleGeometry(0.55, 32), mat("waterDeep", "water"));
  deep.rotation.x = -Math.PI / 2; deep.position.set(POND.x + 0.1, pond.position.y + 0.005, POND.y - 0.05); deep.userData.noOutline = true;
  g.add(deep);
  const flow = waterfall(g);
  return { group: g, pond: pond.position.clone(), flow, under: underMesh };
}

// 流水的条纹贴图：浅水色底，一道道白色水纹，往下滚动
function streakTexture() {
  const cv = document.createElement("canvas"); cv.width = 64; cv.height = 256;
  const x = cv.getContext("2d")!;
  x.fillStyle = "#8fdde4"; x.fillRect(0, 0, 64, 256);
  let s = 3; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 34; i++) { x.fillStyle = r() < 0.5 ? "#ffffff" : "#c9f1f3"; x.globalAlpha = 0.55 + r() * 0.45; const w = 2 + r() * 4; x.fillRect(r() * 64, r() * 256, w, 20 + r() * 50); }
  const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
function fadeTexture(stops: [number, number][]) {
  const cv = document.createElement("canvas"); cv.width = 4; cv.height = 64;
  const x = cv.getContext("2d")!, gr = x.createLinearGradient(0, 0, 0, 64);
  for (const [o, v] of stops) gr.addColorStop(o, `rgb(${v},${v},${v})`);
  x.fillStyle = gr; x.fillRect(0, 0, 4, 64);
  return new THREE.CanvasTexture(cv);
}
// 一条带子：沿着中线 pts，宽 w(t)，横向是 side(t)
function ribbon(pts: THREE.Vector3[], side: (i: number) => THREE.Vector3, w: (t: number) => number, vRepeat: number) {
  const pos: number[] = [], uv: number[] = [], idx: number[] = [];
  pts.forEach((p, i) => {
    const t = i / (pts.length - 1), sd = side(i).multiplyScalar(w(t) / 2);
    pos.push(p.x - sd.x, p.y - sd.y, p.z - sd.z, p.x + sd.x, p.y + sd.y, p.z + sd.z);
    uv.push(0, t * vRepeat, 1, t * vRepeat);
    if (i) idx.push((i - 1) * 2, (i - 1) * 2 + 1, i * 2, (i - 1) * 2 + 1, i * 2 + 1, i * 2);
  });
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx); geo.computeVertexNormals();
  return geo;
}
function waterfall(g: THREE.Group) {
  const flow: THREE.Texture[] = [];
  const waterMat = (fade: [number, number][], rep: number) => {
    const map = streakTexture(); map.repeat.set(1, 1); flow.push(map);
    const alpha = fadeTexture(fade); alpha.flipY = false; alpha.repeat.set(1, 1 / rep);
    const m = new THREE.MeshToonMaterial({ map, alphaMap: alpha, transparent: true, depthWrite: false, side: THREE.DoubleSide, gradientMap: (mat("water", "water") as THREE.MeshToonMaterial).gradientMap });
    m.emissive.set(0x5cc6d2); m.emissiveMap = map; m.emissiveIntensity = 0.35; // 自带一点水色，傍晚不会被照成泥黄
    m.userData.rep = rep;
    return m;
  };
  // 溪面
  const top = STREAM.map((p) => new THREE.Vector3(p.x, height(p.x, p.y) + 0.06, p.y));
  top[0].y = top[1].y;
  const along = (i: number) => { const a = top[Math.max(0, i - 1)], b = top[Math.min(top.length - 1, i + 1)]; return b.clone().sub(a).setY(0).normalize(); };
  const brook = new THREE.Mesh(ribbon(top, (i) => { const d = along(i); return new THREE.Vector3(-d.z, 0, d.x); }, (t) => 0.42 + 0.1 * Math.sin(t * 9), 5), waterMat([[0, 230], [0.5, 230], [1, 230]], 5));
  brook.userData.noOutline = true; brook.renderOrder = 2; g.add(brook);
  // 瀑布：从岛边往外、往下落，越往下越淡
  const lip = top[top.length - 1], out = new THREE.Vector3(Math.cos(FALL_A), 0, Math.sin(FALL_A)), acrs = new THREE.Vector3(-out.z, 0, out.x);
  const fallPts = Array.from({ length: 18 }, (_, i) => { const t = i / 17; return lip.clone().add(out.clone().multiplyScalar(0.12 + 0.55 * Math.sqrt(t) + t * 0.2)).add(new THREE.Vector3(0, -0.05 - t * 3.4, 0)); });
  const fall = new THREE.Mesh(ribbon(fallPts, () => acrs.clone(), (t) => 0.5 + 0.35 * t, 3), waterMat([[0, 255], [0.55, 220], [1, 0]], 3));
  fall.userData.noOutline = true; fall.renderOrder = 2; g.add(fall);
  // 落下去的地方飘一点水雾，岛边翻一点白浪
  const foam = mat("clothWhite", "cloth");
  for (const [dx, dy, r] of [[-0.18, 0.02, 0.09], [0.05, 0.04, 0.11], [0.22, 0.01, 0.08]] as const) {
    const b = new THREE.Mesh(new THREE.SphereGeometry(r, 12, 8), foam);
    b.position.copy(lip).add(acrs.clone().multiplyScalar(dx)).add(out.clone().multiplyScalar(0.12)).add(new THREE.Vector3(0, dy, 0)); b.userData.noOutline = true; g.add(b);
  }
  return flow;
}
