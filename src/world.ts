// 岛和岛上的东西：底子（树、石头、沙滩）是固定的，其余都是他造的（存档里的 built），按存档摆出来。
import * as THREE from "three";
import { undergrowth } from "./under.ts";
import { buildIsland, height, pondMask, beachMask, rimRadius, STREAM, streamMask } from "./island.ts";
import { buildCreation } from "./kit.ts";
import { addOutlines } from "./outline.ts";
import { footprint, tall, type Creation } from "./spec.ts";
import type { Built } from "./save.ts";
import * as props from "./props.ts";

const BOARD: Creation = { name: "心愿板", parts: [
  { shape: "cyl", size: [0.09, 1.25, 0.11], pos: [-0.46, 0.62, 0], mat: "wood", color: "woodDeep" },
  { shape: "cyl", size: [0.09, 1.25, 0.11], pos: [0.46, 0.62, 0], mat: "wood", color: "woodDeep" },
  { shape: "box", size: [1.04, 0.66, 0.08], pos: [0, 0.9, 0], mat: "wood", color: "wood" },
  { shape: "prism", size: [1.24, 0.2, 0.26], pos: [0, 1.33, 0], mat: "wood", color: "roof" },
  { shape: "box", size: [0.24, 0.28, 0.02], pos: [-0.27, 0.94, 0.05], rot: [0, 0, 5], mat: "cloth", color: "clothWhite" },
  { shape: "box", size: [0.22, 0.22, 0.02], pos: [0.02, 0.86, 0.05], rot: [0, 0, -6], mat: "cloth", color: "clothYellow" },
  { shape: "box", size: [0.2, 0.24, 0.02], pos: [0.29, 0.96, 0.05], rot: [0, 0, 4], mat: "cloth", color: "clothPink" },
] };

interface Spot { x: number; z: number; r: number }
export interface Site { built: Built; group: THREE.Group; pile: THREE.Vector3; door: THREE.Vector3 | null; light: THREE.PointLight | null; smoke: THREE.Group | null; path?: THREE.Group }

type Rect = readonly [number, number, number, number];
const area = (a: Rect) => Math.max(1e-6, (a[2] - a[0]) * (a[3] - a[1]));
const overlap = (a: Rect, b: Rect) => Math.max(0, Math.min(a[2], b[2]) - Math.max(a[0], b[0])) * Math.max(0, Math.min(a[3], b[3]) - Math.max(a[1], b[1]));

export class World {
  group = new THREE.Group();
  sites = new Map<number, Site>();
  flow: THREE.Texture[] = []; // 溪水和瀑布的贴图，每帧往下滚
  trees: { x: number; z: number; s: number }[] = []; // 能靠着打盹的树
  board: THREE.Group; // 心愿板：他的事（在忙的主线、纸条、日记、收着的），点它看
  private taken: Spot[] = [];
  private tufts: THREE.InstancedMesh[] = [];
  constructor(private camera: THREE.Camera, private outline: number) {
    const isl = buildIsland(); this.group.add(isl.group); this.flow = isl.flow;
    this.group.add(undergrowth(isl.under, Math.atan2(camera.position.z, camera.position.x)));
    const add = (o: THREE.Object3D, x: number, z: number, r: number) => { this.group.add(o); this.taken.push({ x, z, r }); };
    for (const [x, z, s, t] of [[-3.7, -2.8, 1.05, "leaf"], [-0.4, -4.3, 0.95, "leafLight"], [3.3, -3.6, 1, "leaf"], [-4.9, 1.6, 0.85, "leafLight"]] as const) { add(props.tree(x, z, s, t), x, z, 0.8 * s); this.trees.push({ x, z, s }); }
    for (const [x, z, s] of [[-2.0, -4.1, 1.0], [1.6, -4.8, 0.85], [-4.6, -1.6, 0.8]] as const) add(props.pine(x, z, s), x, z, 0.6 * s);
    for (const [x, z, s, f] of [[2.9, -1.9, 1, "flowerB"], [-0.9, 2.4, 1.1, "flowerA"], [4.6, 1.0, 0.8, undefined], [-3.3, 3.2, 0.9, "flowerD"]] as const) add(props.bush(x, z, s, f), x, z, 0.55 * s);
    for (const [x, z, s] of [[5.2, 2.6, 1.1], [4.4, 3.6, 0.7], [-5.3, -0.4, 0.9], [1.0, 5.3, 0.8], [-0.2, 5.2, 0.6], [-3.3, 1.7, 0.6]] as const) add(props.rock(x, z, s), x, z, 0.5 * s);
    // 心愿板：立在岛前面，朝镜头，主线标签挂在它上方
    const [bx, bz] = [4.5, -0.3]; // 右边靠里：不挡中间的他和帐篷，主线标签也不压在他头上
    this.board = buildCreation(BOARD); this.board.name = "board";
    this.board.position.set(bx, height(bx, bz), bz); this.board.rotation.y = Math.atan2(camera.position.x, camera.position.z);
    add(this.board, bx, bz, 0.7);
    if (outline) addOutlines(this.board, outline);
    this.taken.push({ x: -2.3, z: 1.2, r: 1.5 }); // 水塘
    for (const p of STREAM) this.taken.push({ x: p.x, z: p.y, r: 0.35 }); // 小溪
    this.group.add(props.beach());
    const grass = props.scatter(() => false);
    grass.traverse((o) => { if ((o as THREE.InstancedMesh).isInstancedMesh) this.tufts.push(o as THREE.InstancedMesh); });
    this.group.add(grass);
    // 岛边的小浮石
    for (const [x, y, z, s] of [[7.4, -1.6, -0.6, 0.9], [-6.8, -0.4, -3.2, 0.6], [4.6, -3.0, 5.6, 0.45]] as const) this.group.add(props.floatRock(x, y, z, s));
  }

  /** 找块空地：别压着树石头和别的造物，别挡住已经造好的（镜头在 +camDir 那边）；where 由 AI 说（海边、水边、家旁边），同一个目标的几样挨着 near 放 */
  findSpot(c: Creation, near: THREE.Vector2, where = "", gap = 0.3): [number, number] | null {
    const r = footprint(c), h = tall(c);
    const others = [...this.sites.values()].map((st) => ({ rect: this.rect(st.built.at[0], st.built.at[1], footprint(st.built.creation), tall(st.built.creation)), d: this.depth(st.built.at[0], st.built.at[1]), w: Math.min(1, footprint(st.built.creation)) }));
    let best: [number, number] | null = null, bestScore = -Infinity;
    for (let x = -5.5; x <= 5.5; x += 0.3) for (let z = -5.5; z <= 5.5; z += 0.3) {
      const a = Math.atan2(z, x), d = Math.hypot(x, z);
      if (d + r > rimRadius(a) - 0.4 || pondMask(x, z) > 0.02 || streamMask(x, z) > 0.05) continue;
      if (this.taken.some((t) => Math.hypot(t.x - x, t.z - z) < t.r + r + gap)) continue;
      let score = -Math.abs(Math.hypot(x - near.x, z - near.y) - (1.2 + r)) * (where.includes("海") || where.includes("水") ? 0.3 : 1.5);
      if (where.includes("海")) score += beachMask(x, z) * 3;
      if (where.includes("水")) score -= Math.min(Math.hypot(x + 2.3, z - 1.2), ...STREAM.map((p) => Math.hypot(x - p.x, z - p.y) + 0.6)) * 0.8;
      // 画面上跟造好的东西重叠多少：在前面挡住它扣得多，在后面被它挡住扣得少；挡住小东西（信箱、路灯）不那么要紧
      const me = this.rect(x, z, r, h), dm = this.depth(x, z);
      for (const o of others) {
        const ov = overlap(me, o.rect);
        if (ov > 0) score -= dm < o.d ? 14 * o.w * ov / area(o.rect) : 4 * ov / area(me);
      }
      score += Math.sin(x * 12.9 + z * 78.2) * 0.2;
      if (score > bestScore) { bestScore = score; best = [x, z]; }
    }
    return best;
  }

  /** 在画面上占的框（x0,y0,x1,y1，NDC） */
  private rect(x: number, z: number, r: number, h: number) {
    const y = height(x, z), v = new THREE.Vector3(); let x0 = 9, y0 = 9, x1 = -9, y1 = -9;
    for (const dx of [-r, r]) for (const dz of [-r, r]) for (const dy of [0, h]) {
      v.set(x + dx * 0.8, y + dy, z + dz * 0.8).project(this.camera);
      x0 = Math.min(x0, v.x); x1 = Math.max(x1, v.x); y0 = Math.min(y0, v.y); y1 = Math.max(y1, v.y);
    }
    return [x0, y0, x1, y1] as const;
  }
  /** 站在 (x,z) 的居民会不会被前面的造物挡住（闲着时别躲到房子后面去） */
  hidden(x: number, z: number, skip?: number) {
    const v = new THREE.Vector3(x, height(x, z) + 0.8, z).project(this.camera), d = this.depth(x, z);
    for (const st of this.sites.values()) {
      const b = st.built; if (b.id === skip) continue;
      const [x0, y0, x1, y1] = this.rect(b.at[0], b.at[1], footprint(b.creation), tall(b.creation));
      if (v.x > x0 && v.x < x1 && v.y > y0 && v.y < y1 && this.depth(b.at[0], b.at[1]) < d - 0.3) return true;
    }
    for (const t of this.trees) { // 原有的树也会挡
      const [x0, y0, x1, y1] = this.rect(t.x, t.z, 0.75 * t.s, 2.8 * t.s);
      if (v.x > x0 && v.x < x1 && v.y > y0 && v.y < y1 && this.depth(t.x, t.z) < d - 0.3) return true;
    }
    const bp = this.board.position, [x0, y0, x1, y1] = this.rect(bp.x, bp.z, 1.24, 1.45); // 心愿板也会挡
    return v.x > x0 && v.x < x1 && v.y > y0 && v.y < y1 && this.depth(bp.x, bp.z) < d - 0.3;
  }
  private depth(x: number, z: number) { return new THREE.Vector3(x, height(x, z), z).distanceTo(this.camera.position); }

  /** 把一个造物摆到岛上：已装的在原位，没装的由 Life 摆到材料堆 */
  place(b: Built): Site {
    const c = b.creation, [x, z, ry] = b.at;
    const g = buildCreation(c);
    g.position.set(x, height(x, z), z); g.rotation.y = ry;
    g.traverse((o) => { if ((o as THREE.Mesh).isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    if (this.outline) addOutlines(g, this.outline);
    this.group.add(g); g.updateMatrixWorld(true);
    const r = footprint(c);
    this.taken.push({ x, z, r });
    this.clearGrass(x, z, r * 0.9);
    // 材料堆：在造物朝镜头那一侧、偏一点
    const side = new THREE.Vector3(Math.sin(ry + 0.9), 0, Math.cos(ry + 0.9)).multiplyScalar(r + 0.7);
    const pile = new THREE.Vector3(x + side.x, 0, z + side.z); pile.y = height(pile.x, pile.z);
    const door = c.door ? new THREE.Vector3(c.door[0], 0, c.door[1] + 0.2).applyMatrix4(g.matrixWorld) : null;
    if (door) door.y = height(door.x, door.z);
    // 发光零件配一盏灯（夜里照亮周围）
    let light: THREE.PointLight | null = null;
    const glows = c.parts.filter((p) => p.mat === "glow");
    if (glows.length) {
      const p = glows.reduce((s, q) => s.add(new THREE.Vector3(...q.pos)), new THREE.Vector3()).divideScalar(glows.length);
      light = new THREE.PointLight(0xffc46b, 0, 5, 1.5); light.position.copy(p.add(new THREE.Vector3(0, 0, 0.4)).applyMatrix4(g.matrixWorld));
      light.userData.power = Math.min(3.5, 1.5 + glows.length * 0.7); this.group.add(light);
    }
    let smoke: THREE.Group | null = null;
    if (c.smoke) { smoke = props.smoke(new THREE.Vector3(...c.smoke).applyMatrix4(g.matrixWorld)); this.group.add(smoke); }
    const site: Site = { built: b, group: g, pile, door, light, smoke };
    this.sites.set(b.id, site);
    return site;
  }

  /** 从家门口到这个造物铺一串踏脚石（造好时调） */
  pave(id: number, from: THREE.Vector3) {
    const s = this.sites.get(id); if (!s || s.path) return;
    const to = s.door ?? s.pile; // 能进的到门口，其余到它跟前
    const end = new THREE.Vector2(to.x, to.z), start = new THREE.Vector2(from.x, from.z);
    if (start.distanceTo(end) < 0.8) return;
    const r = footprint(s.built.creation);
    s.path = props.steps(start, end, (x, z) => streamMask(x, z) > 0.2 || [...this.sites.values()].some((o) => o !== s && Math.hypot(o.built.at[0] - x, o.built.at[1] - z) < footprint(o.built.creation) * 0.85) || Math.hypot(s.built.at[0] - x, s.built.at[1] - z) < r * 0.85);
    this.group.add(s.path);
  }

  /** 主人拖着摆：在岛上、不在水里、不跟别的造物挤在一起 */
  canPut(id: number, x: number, z: number) {
    const st = this.sites.get(id); if (!st) return false;
    const r = footprint(st.built.creation), a = Math.atan2(z, x);
    if (Math.hypot(x, z) + r * 0.7 > rimRadius(a) - 0.2 || pondMask(x, z) > 0.05 || streamMask(x, z) > 0.1) return false;
    return ![...this.sites.values()].some((o) => o !== st && Math.hypot(o.built.at[0] - x, o.built.at[1] - z) < (footprint(o.built.creation) + r) * 0.6);
  }
  remove(id: number) {
    const s = this.sites.get(id); if (!s) return;
    for (const o of [s.group, s.light, s.smoke, s.path]) if (o) this.group.remove(o);
    const [x, z] = s.built.at; this.taken = this.taken.filter((t) => t.x !== x || t.z !== z);
    this.sites.delete(id);
  }

  private clearGrass(x: number, z: number, r: number) {
    const m = new THREE.Matrix4(), p = new THREE.Vector3(), zero = new THREE.Matrix4().makeScale(0, 0, 0);
    for (const t of this.tufts) {
      for (let i = 0; i < t.count; i++) { t.getMatrixAt(i, m); p.setFromMatrixPosition(m); if (Math.hypot(p.x - x, p.z - z) < r) t.setMatrixAt(i, zero); }
      t.instanceMatrix.needsUpdate = true;
    }
  }
}
