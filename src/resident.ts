import * as THREE from "three";
import { part } from "./kit.ts";
import { mat, decalMat, type Mat } from "./mat.ts";
import type { Shape } from "./spec.ts";

// 居民：Q 版大头（头和身子差不多大），脸是一张能换的画（眼睛、嘴、腮红），1 厘米高也认得出表情。
// 每个角色都是同一副骨架（身子、头、两条腿、两只手、耳朵、尾巴），所以动作代码通用；长相、脾气、台词各自不同。
import type { Kind } from "./characters.ts";
export { CHARACTERS, kindOf, type Kind } from "./characters.ts";

export type Expr = "normal" | "happy" | "closed" | "angry" | "teary" | "wow" | "smug" | "sleepy" | "pout" | "flat";
export interface Rig {
  kind: Kind;
  group: THREE.Group; body: THREE.Group; head: THREE.Group; legs: THREE.Group[]; armR: THREE.Group; armL: THREE.Group;
  hammer: THREE.Group; hold: THREE.Group; rod: THREE.Group; rodTip: THREE.Object3D; umbrella: THREE.Group;
  face: Face; ears: THREE.Group[]; tail: THREE.Group[]; sign: THREE.Group;
  seatH: number; // 屁股离脚底多高：坐下时整个人往下放这么多
  top: number; // 头顶（含耳朵、角）多高，头顶图标放在这上面
}

interface Colors { fur: number; furDeep: number; belly: number; inner: number; hand: number; foot: number; accent: number; accent2: number; mark: number }
const COLORS: Record<Kind, Colors> = {
  deer: { fur: 0xd99b62, furDeep: 0xb97a48, belly: 0xfbecd3, inner: 0xf5b3a8, hand: 0x8a5a3c, foot: 0x8a5a3c, accent: 0xe5554b, accent2: 0xfff4dd, mark: 0xfff1da },
  cat: { fur: 0xb8bfcf, furDeep: 0x8f97ab, belly: 0xfbf7ef, inner: 0xf4b3b5, hand: 0xfbf7ef, foot: 0xfbf7ef, accent: 0xe5554b, accent2: 0xffd36b, mark: 0x9aa2b6 },
  bear: { fur: 0xa8714c, furDeep: 0x8a5a3c, belly: 0xf3dcbc, inner: 0xe9a98f, hand: 0x7a4e34, foot: 0x7a4e34, accent: 0xffd36b, accent2: 0xe5554b, mark: 0xf3dcbc },
  bunny: { fur: 0xf6efe8, furDeep: 0xe2d6cb, belly: 0xffffff, inner: 0xf6b3bf, hand: 0xf6efe8, foot: 0xf6b3bf, accent: 0x86b8ea, accent2: 0xffd36b, mark: 0xffffff },
  fox: { fur: 0xe8823f, furDeep: 0xc9652c, belly: 0xfff4e6, inner: 0xfff4e6, hand: 0x5a3a2e, foot: 0x5a3a2e, accent: 0x8ccc68, accent2: 0xffd36b, mark: 0xfff4e6 },
  penguin: { fur: 0x3d4a66, furDeep: 0x2c3650, belly: 0xfbf7ef, inner: 0xfbf7ef, hand: 0x3d4a66, foot: 0xffa24a, accent: 0xffd36b, accent2: 0xffa24a, mark: 0xfbf7ef },
};
const HEAD: Record<Kind, [number, number, number]> = { deer: [0.36, 0.32, 0.32], cat: [0.39, 0.31, 0.32], bear: [0.38, 0.33, 0.33], bunny: [0.35, 0.31, 0.31], fox: [0.37, 0.31, 0.32], penguin: [0.36, 0.33, 0.32] };
const TOP: Record<Kind, number> = { deer: 1.4, cat: 1.32, bear: 1.3, bunny: 1.62, fox: 1.36, penguin: 1.32 };

function pm(shape: Shape, size: [number, number, number], pos: [number, number, number], color: number, rot?: [number, number, number], kind: Mat = "cloth") {
  const m = part({ shape, size, pos, rot, mat: "cloth", color: "fur" });
  m.material = mat(color, kind);
  return m;
}

export function makeResident(kind: Kind): Rig {
  const c = COLORS[kind], R = HEAD[kind];
  const group = new THREE.Group();
  const body = new THREE.Group(); group.add(body);
  // 身子：梨形，肚皮浅色（小企鹅是一大片白肚皮）
  body.add(pm("ball", [0.46, 0.5, 0.42], [0, 0.37, 0], c.fur));
  body.add(kind === "penguin" ? pm("ball", [0.38, 0.44, 0.2], [0, 0.36, 0.12], c.belly) : pm("ball", [0.3, 0.32, 0.14], [0, 0.35, 0.15], c.belly));
  // 腿：短粗，脚掌另一个颜色（鹿蹄、白爪子、企鹅的橙色脚蹼）
  const legs = [-0.11, 0.11].map((x) => {
    const l = new THREE.Group(); l.position.set(x, 0.2, 0.02); group.add(l);
    l.add(pm("capsule", [0.14, 0.2, 0.14], [0, -0.08, 0], c.fur));
    l.add(kind === "penguin" ? pm("ball", [0.17, 0.06, 0.24], [0, -0.17, 0.06], c.foot) : pm("ball", [0.15, 0.08, 0.17], [0, -0.165, 0.015], c.foot));
    return l;
  });
  // 手：短短的，手掌一个小球（小企鹅是扁扁的翅膀）
  const arm = (x: number) => {
    const a = new THREE.Group(); a.position.set(x, 0.5, 0.02); body.add(a);
    if (kind === "penguin") a.add(pm("capsule", [0.07, 0.3, 0.14], [0, -0.11, 0], c.fur));
    else { a.add(pm("capsule", [0.11, 0.24, 0.11], [0, -0.09, 0], c.fur)); a.add(pm("ball", [0.12, 0.12, 0.12], [0, -0.2, 0], c.hand)); }
    return a;
  };
  const armR = arm(0.21), armL = arm(-0.21);
  // 头：大，稍扁；脸是一张画（见 Face）
  const head = new THREE.Group(); head.position.set(0, 0.86, 0.02); body.add(head);
  head.add(pm("ball", [R[0] * 2, R[1] * 2, R[2] * 2], [0, 0, 0], c.fur));
  const face = new Face(kind, c, R); head.add(face.mesh);
  const ears: THREE.Group[] = [];
  const ear = (s: number, x: number, y: number, tilt: number) => { const e = new THREE.Group(); e.position.set(s * x, y, -0.02); e.rotation.set(0, 0, s * tilt); e.userData.base = e.rotation.z; head.add(e); ears.push(e); return e; };
  for (const s of [-1, 1]) {
    if (kind === "deer") { // 叶子形的耳朵朝两边，里面粉色；小鹿角圆头圆脑两叉
      const e = ear(s, 0.27, 0.1, -0.3);
      e.add(pm("ball", [0.3, 0.13, 0.09], [s * 0.13, 0, 0], c.fur));
      e.add(pm("ball", [0.19, 0.07, 0.03], [s * 0.13, 0, 0.035], c.inner));
      const ant = new THREE.Group(); ant.position.set(s * 0.12, 0.26, -0.05); ant.rotation.z = s * -0.28; head.add(ant);
      ant.add(pm("capsule", [0.065, 0.24, 0.065], [0, 0.1, 0], 0xf1dfb6, undefined, "wood"));
      ant.add(pm("capsule", [0.055, 0.14, 0.055], [s * 0.05, 0.15, 0], 0xf1dfb6, [0, 0, s * -55], "wood"));
    } else if (kind === "cat") { // 三角耳朵立着，里面粉色
      const e = ear(s, 0.22, 0.2, -0.32);
      e.add(pm("cone", [0.24, 0.24, 0.24], [0, 0.1, 0], c.fur));
      e.add(pm("cone", [0.14, 0.15, 0.14], [0, 0.07, 0.05], c.inner, [8, 0, 0]));
    } else if (kind === "fox") { // 高高的尖耳朵，耳尖深色
      const e = ear(s, 0.21, 0.2, -0.25);
      e.add(pm("cone", [0.24, 0.32, 0.22], [0, 0.13, 0], c.fur));
      e.add(pm("cone", [0.13, 0.2, 0.12], [0, 0.09, 0.05], c.inner, [8, 0, 0]));
      e.add(pm("cone", [0.11, 0.11, 0.1], [0, 0.25, 0], c.hand));
    } else if (kind === "bear") { // 圆耳朵
      const e = ear(s, 0.25, 0.22, -0.45);
      e.add(pm("ball", [0.19, 0.19, 0.09], [0, 0.04, 0], c.fur));
      e.add(pm("ball", [0.11, 0.11, 0.03], [0, 0.04, 0.04], c.inner));
    } else if (kind === "bunny") { // 长耳朵竖着，里面粉色
      const e = ear(s, 0.12, 0.24, -0.14);
      e.add(pm("capsule", [0.14, 0.48, 0.08], [0, 0.22, 0], c.fur));
      e.add(pm("capsule", [0.08, 0.36, 0.03], [0, 0.22, 0.04], c.inner));
    }
  }
  if (kind === "cat") for (const [x, r] of [[-0.075, 14], [0, 0], [0.075, -14]] as const) head.add(pm("capsule", [0.04, 0.13, 0.03], [x, 0.24, 0.17], c.mark, [-38, 0, r])); // 额头三道纹
  if (kind === "penguin") { // 橙色小嘴，头上一顶黄色安全帽
    head.add(pm("cone", [0.11, 0.14, 0.09], [0, -0.05, 0.33], c.foot, [90, 0, 0]));
    head.add(pm("dome", [0.6, 0.2, 0.58], [0, 0.13, -0.01], c.accent, [-8, 0, 0], "metal"));
    head.add(pm("cyl", [0.66, 0.03, 0.66], [0, 0.14, 0.04], c.accent, [-8, 0, 0], "metal"));
    head.add(pm("capsule", [0.06, 0.3, 0.05], [0, 0.32, 0], 0xf4c04a, [90, 0, 0], "metal"));
  }
  if (kind === "bunny") head.add(pm("ball", [0.07, 0.07, 0.07], [0.12, 0.23, 0.19], c.accent)); // 耳边一颗小蓝珠
  // 脖子：围巾（小鹿红、小熊黄、小狐狸绿）/ 项圈加铃铛（小猫）/ 蝴蝶结（小兔）
  if (kind === "deer" || kind === "bear" || kind === "fox") {
    body.add(pm("ring", [0.38, 0.1, 0.1], [0, 0.6, 0.01], c.accent, [90, 0, 0]));
    body.add(pm("capsule", [0.08, 0.2, 0.06], [0.09, 0.5, 0.17], c.accent, [12, 0, 14]));
  }
  if (kind === "deer") for (const [x, y] of [[0.09, 0.47], [-0.1, 0.38], [0.04, 0.28]] as const) { const z = -0.21 * Math.sqrt(1 - ((y - 0.37) / 0.25) ** 2 - (x / 0.23) ** 2), d = pm("ball", [0.075, 0.075, 0.02], [x, y, z], c.mark); d.lookAt(x * 3, y, z * 3); d.userData.noOutline = true; body.add(d); } // 背上的小白点，贴着身子
  if (kind === "cat") { body.add(pm("ring", [0.36, 0.06, 0.07], [0, 0.6, 0.01], c.accent, [90, 0, 0])); body.add(pm("ball", [0.09, 0.09, 0.09], [0, 0.55, 0.19], c.accent2, undefined, "metal")); }
  if (kind === "bunny") for (const sx of [-1, 1]) { body.add(pm("ball", [0.16, 0.12, 0.06], [sx * 0.08, 0.6, 0.18], c.accent, [0, 0, sx * -20])); body.add(pm("ball", [0.06, 0.06, 0.06], [0, 0.6, 0.2], c.accent)); }
  // 尾巴：一节一节的，能甩（小猫长尾巴、小狐狸大蓬尾巴，其他是一小团）
  const tail: THREE.Group[] = [];
  let parent: THREE.Object3D = body;
  const segs = kind === "cat" ? 5 : kind === "fox" ? 3 : kind === "penguin" ? 0 : 1;
  for (let i = 0; i < segs; i++) {
    const t = new THREE.Group();
    if (i === 0) { t.position.set(0, 0.24, -0.19); t.rotation.x = kind === "cat" ? -0.9 : kind === "fox" ? -1.1 : -0.4; } else { t.position.set(0, kind === "fox" ? 0.15 : 0.11, 0); t.rotation.x = kind === "fox" ? -0.35 : -0.22; }
    t.userData.base = t.rotation.x;
    if (kind === "cat") t.add(pm("capsule", [0.075, 0.15, 0.075], [0, 0.055, 0], i === segs - 1 ? c.furDeep : i % 2 ? c.mark : c.fur));
    else if (kind === "fox") { const w = [0.16, 0.22, 0.18][i]; t.add(pm("ball", [w, 0.22, w], [0, 0.08, 0], i === segs - 1 ? c.mark : c.fur)); }
    else t.add(pm("ball", kind === "bunny" ? [0.15, 0.15, 0.13] : [0.13, 0.15, 0.11], [0, 0.05, -0.02], kind === "bear" ? c.fur : c.mark));
    parent.add(t); tail.push(t); parent = t;
  }
  // 手里的东西
  const hammer = new THREE.Group(); hammer.position.set(0, -0.2, 0.02); armR.add(hammer);
  hammer.add(part({ shape: "cyl", size: [0.05, 0.42, 0.05], pos: [0, 0, 0.16], rot: [90, 0, 0], mat: "wood", color: "wood" }));
  hammer.add(part({ shape: "box", size: [0.09, 0.18, 0.09], pos: [0, 0, 0.36], mat: "metal", color: "metal" }));
  const hold = new THREE.Group(); hold.position.set(0, 1.5, 0.05); body.add(hold); // 搬东西时顶在头上
  const rod = new THREE.Group(); rod.position.set(0, -0.2, 0.02); rod.rotation.x = 0.5; armR.add(rod); rod.visible = false;
  rod.add(part({ shape: "cyl", size: [0.025, 1.1, 0.045], pos: [0, 0, 0.5], rot: [90, 0, 0], mat: "wood", color: "woodDeep" }));
  rod.add(part({ shape: "ball", size: [0.08, 0.08, 0.08], pos: [0, 0, 0.02], mat: "metal", color: "metal" }));
  const rodTip = new THREE.Object3D(); rodTip.position.set(0, 0, 1.05); rod.add(rodTip);
  // 伞（下雨时左手举着）：手臂举起来时手的 -y 朝上
  const umbrella = new THREE.Group(); umbrella.position.set(0, -0.2, 0.02); armL.add(umbrella); umbrella.visible = false;
  umbrella.add(part({ shape: "cyl", size: [0.03, 0.8, 0.03], pos: [0, -0.35, 0], mat: "wood", color: "woodDeep" }));
  umbrella.add(part({ shape: "dome", size: [0.95, 0.26, 0.95], pos: [0, -0.74, 0], rot: [180, 0, 0], mat: "cloth", color: "clothPink" }));
  umbrella.add(part({ shape: "ball", size: [0.07, 0.07, 0.07], pos: [0, -1.02, 0], mat: "wood", color: "cream" }));
  // 「罢工中」小木牌：赌气时被戳个没完就举起来（小企鹅是「施工中」，一赌气就举）
  const sign = new THREE.Group(); sign.position.set(0, 1.42, 0.12); body.add(sign); sign.visible = false;
  sign.add(part({ shape: "cyl", size: [0.035, 0.5, 0.035], pos: [0, -0.3, -0.02], mat: "wood", color: "woodDeep" }));
  sign.add(part({ shape: "box", size: [0.66, 0.3, 0.05], pos: [0, 0, 0], mat: "wood", color: "wood" }));
  const word = new THREE.Mesh(new THREE.PlaneGeometry(0.58, 0.24), new THREE.MeshBasicMaterial({ map: textTexture(kind === "penguin" ? "施工中" : "罢工中"), transparent: true }));
  word.position.z = 0.03; word.userData.noOutline = true; sign.add(word);
  group.traverse((o) => { if ((o as THREE.Mesh).isMesh && o !== face.mesh && o !== word) o.castShadow = true; });
  return { kind, group, body, head, legs, armR, armL, hammer, hold, rod, rodTip, umbrella, face, ears, tail, sign, seatH: 0.13, top: TOP[kind] };
}

function textTexture(s: string) {
  const cv = document.createElement("canvas"); cv.width = 256; cv.height = 104;
  const x = cv.getContext("2d")!;
  x.fillStyle = "#5a3a26"; x.font = "bold 64px 'PingFang SC','Noto Sans CJK SC',sans-serif"; x.textAlign = "center"; x.textBaseline = "middle";
  x.fillText(s, 128, 56);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t;
}

// 脸：头前面贴一片稍大一点的球面，上面画眼睛、鼻子、嘴、腮红。换表情、眨眼、眼珠跟着看，都是重画这张图（只在变了时画）。
const W = 256, H = 192, PL = 1.8, TS = Math.PI / 2 - 0.85, TL = 1.6;
const ink = "#2c2933", mouthIn = "#9b3b43", tongue = "#f08a8a";
export class Face {
  mesh: THREE.Mesh;
  expr: Expr = "normal";
  blush = 0.35; // 0～1，1 是脸通红（带几道斜线）
  look = new THREE.Vector2(); // 眼珠往哪看，-1～1
  tear = 0; // 眼泪汪汪的程度
  private cv = document.createElement("canvas");
  private x: CanvasRenderingContext2D;
  private tex: THREE.CanvasTexture;
  private blinkIn = 2 + Math.random() * 3;
  private blinkT = 0;
  private key = "";
  constructor(private kind: Kind, private c: Colors, r: [number, number, number]) {
    this.cv.width = W; this.cv.height = H;
    this.x = this.cv.getContext("2d")!;
    this.tex = new THREE.CanvasTexture(this.cv); this.tex.colorSpace = THREE.SRGBColorSpace; this.tex.anisotropy = 4;
    const g = new THREE.SphereGeometry(0.5, 40, 24, Math.PI / 2 - PL / 2, PL, TS, TL);
    g.scale(r[0] * 2 * 1.015, r[1] * 2 * 1.015, r[2] * 2 * 1.015);
    this.mesh = new THREE.Mesh(g, decalMat(this.tex));
    this.mesh.userData.noOutline = true; this.mesh.renderOrder = 1;
    this.draw();
  }
  /** 眨一下（被戳、被看时） */
  blink() { this.blinkT = 0.13; }
  update(dt: number) {
    this.blinkIn -= dt;
    if (this.blinkIn <= 0) { this.blinkT = 0.13; this.blinkIn = 2.2 + Math.random() * 3.5; if (Math.random() < 0.2) this.blinkIn = 0.3; } // 偶尔连眨两下
    if (this.blinkT > 0) this.blinkT -= dt;
    const open = ["normal", "wow", "teary", "smug", "sleepy", "pout"].includes(this.expr);
    const key = `${this.expr}|${open && this.blinkT > 0}|${Math.round(this.look.x * 4)}|${Math.round(this.look.y * 3)}|${Math.round(this.blush * 6)}|${Math.round(this.tear * 3)}`;
    if (key !== this.key) { this.key = key; this.draw(); }
  }
  private draw() {
    const x = this.x, e = this.expr, cx = W / 2, ey = 97, ex = 60;
    const blinking = this.blinkT > 0 && ["normal", "wow", "teary", "smug", "sleepy", "pout"].includes(e);
    const lx = this.look.x * 7, ly = this.look.y * 5;
    x.clearRect(0, 0, W, H);
    x.lineCap = "round"; x.lineJoin = "round";
    // 嘴巴周围：小鹿、小熊一块浅色口鼻；小猫、小兔两团白腮帮；小狐狸白脸颊；小企鹅一整片白脸
    const c = this.c, hex = (n: number) => "#" + n.toString(16).padStart(6, "0"), k = this.kind;
    x.fillStyle = hex(c.belly);
    if (k === "deer" || k === "bear") { x.beginPath(); x.ellipse(cx, k === "bear" ? 146 : 147, k === "bear" ? 44 : 38, k === "bear" ? 30 : 26, 0, 0, Math.PI * 2); x.fill(); }
    else if (k === "cat" || k === "bunny") { for (const s of [-1, 1]) { x.beginPath(); x.arc(cx + s * 15, 148, 19, 0, Math.PI * 2); x.fill(); } }
    else if (k === "fox") { x.beginPath(); x.moveTo(cx - 100, 112); x.quadraticCurveTo(cx - 40, 120, cx, 128); x.quadraticCurveTo(cx + 40, 120, cx + 100, 112); x.quadraticCurveTo(cx + 70, 175, cx, 178); x.quadraticCurveTo(cx - 70, 175, cx - 100, 112); x.fill(); }
    else if (k === "penguin") { for (const s of [-1, 1]) { x.beginPath(); x.arc(cx + s * 50, 102, 46, 0, Math.PI * 2); x.fill(); } x.beginPath(); x.ellipse(cx, 140, 74, 46, 0, 0, Math.PI * 2); x.fill(); }
    if (k === "cat") { x.strokeStyle = "#6f6a78"; x.lineWidth = 2.5; for (const s of [-1, 1]) for (const q of [-1, 0, 1]) { x.beginPath(); x.moveTo(cx + s * 40, 146 + q * 7); x.lineTo(cx + s * 70, 140 + q * 11); x.stroke(); } }
    // 鼻子
    if (k === "deer" || k === "bear" || k === "fox") { const w = k === "bear" ? 13 : 10; x.fillStyle = ink; x.beginPath(); x.ellipse(cx, 135, w, w * 0.7, 0, 0, Math.PI * 2); x.fill(); x.fillStyle = "#fff"; x.globalAlpha = 0.6; x.beginPath(); x.ellipse(cx - 3, 132, 3.5, 2, 0, 0, Math.PI * 2); x.fill(); x.globalAlpha = 1; }
    else if (k === "cat" || k === "bunny") { x.fillStyle = "#e98a95"; x.beginPath(); x.moveTo(cx - 8, 134); x.lineTo(cx + 8, 134); x.lineTo(cx, 142); x.closePath(); x.fill(); }
    // 腮红
    if (this.blush > 0.02) {
      x.globalAlpha = Math.min(1, 0.25 + this.blush * 0.6); x.fillStyle = "#f59aa0";
      for (const s of [-1, 1]) { x.beginPath(); x.ellipse(cx + s * 88, 124, 20, 11, 0, 0, Math.PI * 2); x.fill(); }
      x.globalAlpha = 1;
      if (this.blush > 0.7) { x.strokeStyle = "#e0707c"; x.lineWidth = 3; for (const s of [-1, 1]) for (let i = -1; i <= 1; i++) { x.beginPath(); x.moveTo(cx + s * 88 + i * 9 - 4, 130); x.lineTo(cx + s * 88 + i * 9 + 4, 118); x.stroke(); } }
    }
    // 眼睛
    x.strokeStyle = ink; x.fillStyle = ink;
    for (const s of [-1, 1]) {
      const px = cx + s * ex, py = ey;
      x.lineWidth = 7;
      if (blinking || e === "closed") { x.lineWidth = 8; x.beginPath(); x.arc(px, py - 10, 18, Math.PI * 0.2, Math.PI * 0.8); x.stroke(); } // ‿ 闭着
      else if (e === "happy") { x.lineWidth = 8; x.beginPath(); x.arc(px, py + 10, 18, Math.PI * 1.15, Math.PI * 1.85); x.stroke(); } // ^ 笑眯
      else if (e === "angry") { x.lineWidth = 8; x.beginPath(); x.moveTo(px - s * 14, py - 16); x.lineTo(px + s * 13, py); x.lineTo(px - s * 14, py + 16); x.stroke(); } // > <
      else if (e === "flat") { x.lineWidth = 8; x.beginPath(); x.moveTo(px - 18, py + 2); x.lineTo(px + 18, py + 2); x.stroke(); } // — —
      else if (e === "wow") { // ○ 瞪圆
        x.fillStyle = "#fff"; x.lineWidth = 6; x.beginPath(); x.arc(px, py, 22, 0, Math.PI * 2); x.fill(); x.stroke();
        x.fillStyle = ink; x.beginPath(); x.arc(px + lx * 0.7, py + ly * 0.7, 8, 0, Math.PI * 2); x.fill();
      } else { // 普通、委屈、得意、犯困、噘嘴：椭圆眼珠，后三种上眼皮盖住一部分
        const rx = this.kind === "cat" || this.kind === "bunny" ? 20 : 19, ry = e === "teary" ? 27 : 25, ox = px + lx, oy = py + ly;
        const lid = e === "smug" ? 0.45 : e === "sleepy" ? 0.55 : e === "pout" ? 0.35 : 0;
        x.save();
        if (lid) { x.beginPath(); const tilt = e === "pout" ? s * 7 : 0; x.moveTo(ox - 30, oy - ry + ry * 2 * lid + tilt); x.lineTo(ox + 30, oy - ry + ry * 2 * lid - tilt); x.lineTo(ox + 30, oy + 40); x.lineTo(ox - 30, oy + 40); x.closePath(); x.clip(); }
        x.fillStyle = ink; x.beginPath(); x.ellipse(ox, oy, rx, ry, 0, 0, Math.PI * 2); x.fill();
        if (e === "teary" || this.tear > 0.3) { x.fillStyle = "#7fc0f0"; x.globalAlpha = 0.85; x.beginPath(); x.ellipse(ox, oy + ry * 0.55, rx * 0.9, ry * 0.4, 0, 0, Math.PI * 2); x.fill(); x.globalAlpha = 1; }
        x.fillStyle = "#fff"; x.beginPath(); x.arc(ox - 6 + lx * 0.3, oy - 9, e === "teary" ? 9 : 7.5, 0, Math.PI * 2); x.fill();
        x.beginPath(); x.arc(ox + 7, oy + 10, e === "teary" ? 5 : 3.5, 0, Math.PI * 2); x.fill();
        x.restore();
        if (lid) { x.lineWidth = 5; x.beginPath(); const tilt = e === "pout" ? s * 7 : 0, yy = oy - ry + ry * 2 * lid; x.moveTo(ox - rx - 2, yy + tilt * 1.1); x.lineTo(ox + rx + 2, yy - tilt * 1.1); x.stroke(); }
      }
      // 眉毛：生气往里压，委屈往上挑
      x.lineWidth = 5;
      if (e === "angry" || e === "pout") { x.lineWidth = 6; x.beginPath(); x.moveTo(px - s * 16, py - 30); x.lineTo(px + s * 16, py - 42); x.stroke(); }
      if (e === "teary") { x.lineWidth = 6; x.beginPath(); x.moveTo(px - s * 16, py - 42); x.lineTo(px + s * 16, py - 34); x.stroke(); }
      if (e === "teary" && this.tear > 0.6) { x.fillStyle = "#7fc0f0"; x.beginPath(); x.ellipse(px - s * 8, py + 34, 5, 9, 0, 0, Math.PI * 2); x.fill(); }
    }
    // 嘴（小企鹅的嘴是立体的小尖嘴，不画）
    if (this.kind === "penguin") { this.tex.needsUpdate = true; return; }
    const my = this.kind === "deer" ? 152 : 151;
    x.strokeStyle = ink; x.lineWidth = 4.5;
    const smile = (w: number) => { if (this.kind === "cat" || this.kind === "bunny") { x.beginPath(); x.arc(cx - w / 2, my - 4, w / 2, Math.PI * 0.1, Math.PI * 0.95); x.stroke(); x.beginPath(); x.arc(cx + w / 2, my - 4, w / 2, Math.PI * 0.05, Math.PI * 0.9); x.stroke(); } else { x.beginPath(); x.arc(cx, my - 8, w, Math.PI * 0.25, Math.PI * 0.75); x.stroke(); } };
    const open = (w: number, h: number, round = false) => {
      x.fillStyle = mouthIn; x.beginPath();
      if (round) x.ellipse(cx, my + 2, w, h, 0, 0, Math.PI * 2); else { x.moveTo(cx - w, my - 4); x.quadraticCurveTo(cx, my - 6, cx + w, my - 4); x.quadraticCurveTo(cx + w * 0.8, my + h * 1.6, cx, my + h * 1.6); x.quadraticCurveTo(cx - w * 0.8, my + h * 1.6, cx - w, my - 4); }
      x.fill(); x.lineWidth = 3.5; x.stroke();
      if (!round) { x.fillStyle = tongue; x.beginPath(); x.ellipse(cx, my + h * 1.1, w * 0.5, h * 0.45, 0, 0, Math.PI * 2); x.fill(); }
    };
    const wave = () => { x.beginPath(); x.moveTo(cx - 14, my); x.quadraticCurveTo(cx - 7, my - 6, cx, my); x.quadraticCurveTo(cx + 7, my + 6, cx + 14, my); x.stroke(); };
    if (e === "happy") open(15, 10);
    else if (e === "angry") open(13, 8, true);
    else if (e === "wow" || e === "sleepy") { x.fillStyle = mouthIn; x.beginPath(); x.ellipse(cx, my + 1, 6, 7, 0, 0, Math.PI * 2); x.fill(); x.lineWidth = 3; x.stroke(); }
    else if (e === "teary" || e === "flat") wave();
    else if (e === "pout") { x.beginPath(); x.moveTo(cx - 10, my + 4); x.quadraticCurveTo(cx, my - 6, cx + 10, my + 4); x.stroke(); } // へ
    else if (e === "smug") { x.beginPath(); x.moveTo(cx - 10, my - 1); x.quadraticCurveTo(cx + 4, my + 6, cx + 16, my - 6); x.stroke(); }
    else smile(e === "closed" ? 10 : 9);
    this.tex.needsUpdate = true;
  }
}

// 头顶的小图标
export type Icon = "hammer" | "sleep" | "heart" | "think" | "letter" | "huh" | "anger" | "sweat" | "note" | "spark";
const tex = new Map<Icon, THREE.Texture>();
function iconTexture(kind: Icon) {
  let t = tex.get(kind);
  if (t) return t;
  const cv = document.createElement("canvas"); cv.width = cv.height = 128;
  const x = cv.getContext("2d")!;
  x.fillStyle = "#fffaf0"; x.strokeStyle = "#3a3040"; x.lineWidth = 7;
  x.beginPath(); x.roundRect(10, 8, 108, 92, 30); x.fill(); x.stroke();
  x.beginPath(); x.moveTo(52, 98); x.lineTo(64, 120); x.lineTo(76, 98); x.fill(); x.stroke();
  x.fillStyle = "#fffaf0"; x.fillRect(50, 90, 28, 12);
  x.lineCap = "round"; x.lineJoin = "round";
  if (kind === "hammer") {
    x.strokeStyle = "#9c6640"; x.lineWidth = 11; x.beginPath(); x.moveTo(44, 80); x.lineTo(74, 46); x.stroke();
    x.fillStyle = "#8d96a3"; x.strokeStyle = "#3a3040"; x.lineWidth = 5;
    x.save(); x.translate(76, 40); x.rotate(-0.85); x.beginPath(); x.roundRect(-24, -10, 48, 22, 6); x.fill(); x.stroke(); x.restore();
  } else if (kind === "sleep") {
    x.fillStyle = "#3a3040"; x.font = "bold 46px sans-serif"; x.fillText("z", 40, 76); x.font = "bold 30px sans-serif"; x.fillText("z", 74, 48);
  } else if (kind === "letter") {
    x.fillStyle = "#fff"; x.strokeStyle = "#3a3040"; x.lineWidth = 6;
    x.beginPath(); x.roundRect(30, 32, 68, 46, 6); x.fill(); x.stroke();
    x.beginPath(); x.moveTo(32, 36); x.lineTo(64, 60); x.lineTo(96, 36); x.stroke();
    x.fillStyle = "#e5554b"; x.beginPath(); x.arc(64, 60, 7, 0, Math.PI * 2); x.fill();
  } else if (kind === "think") {
    x.fillStyle = "#3a3040"; for (const cx of [40, 64, 88]) { x.beginPath(); x.arc(cx, 56, 8, 0, Math.PI * 2); x.fill(); }
  } else if (kind === "huh") { // 「？！」被打断时愣一下
    x.fillStyle = "#3a3040"; x.font = "bold 58px sans-serif"; x.textAlign = "center"; x.fillText("?!", 64, 76);
  } else if (kind === "anger") { // 漫画里的「青筋」
    x.strokeStyle = "#e5554b"; x.lineWidth = 9;
    for (const [sx, sy] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) { x.beginPath(); x.moveTo(64 + sx * 8, 54 + sy * 26); x.quadraticCurveTo(64 + sx * 8, 54 + sy * 8, 64 + sx * 26, 54 + sy * 8); x.stroke(); }
  } else if (kind === "sweat") { // 一滴汗：没办法了
    x.fillStyle = "#86b8ea"; x.strokeStyle = "#3a3040"; x.lineWidth = 5;
    x.beginPath(); x.moveTo(64, 24); x.bezierCurveTo(80, 48, 88, 60, 82, 72); x.arc(64, 68, 19, 0.2, Math.PI - 0.2); x.bezierCurveTo(40, 60, 48, 48, 64, 24); x.fill(); x.stroke();
  } else if (kind === "note") { // 小音符：心情好，哼歌
    x.fillStyle = "#3a3040"; x.strokeStyle = "#3a3040"; x.lineWidth = 7;
    x.beginPath(); x.ellipse(50, 74, 13, 10, -0.4, 0, Math.PI * 2); x.fill(); x.beginPath(); x.ellipse(86, 66, 13, 10, -0.4, 0, Math.PI * 2); x.fill();
    x.beginPath(); x.moveTo(61, 72); x.lineTo(61, 26); x.lineTo(97, 18); x.lineTo(97, 64); x.stroke();
  } else if (kind === "spark") { // 亮晶晶：造好啦、来看
    x.fillStyle = "#ffc94d"; x.strokeStyle = "#3a3040"; x.lineWidth = 5;
    const star = (sx: number, sy: number, r: number) => { x.beginPath(); for (let i = 0; i < 8; i++) { const a = (i * Math.PI) / 4, rr = i % 2 ? r * 0.38 : r; x.lineTo(sx + Math.sin(a) * rr, sy - Math.cos(a) * rr); } x.closePath(); x.fill(); x.stroke(); };
    star(58, 58, 30); star(92, 32, 13);
  } else {
    x.fillStyle = "#f07c8a"; x.beginPath(); x.moveTo(64, 82); x.bezierCurveTo(18, 50, 36, 16, 64, 38); x.bezierCurveTo(92, 16, 110, 50, 64, 82); x.fill();
  }
  t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace;
  tex.set(kind, t);
  return t;
}
export function iconBubble() {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: iconTexture("hammer") }));
  s.userData.noOutline = true;
  return Object.assign(s, { show(kind: Icon | null) { s.visible = !!kind; if (kind) s.material.map = iconTexture(kind); } });
}
