// 氛围小东西：白天的鸟和蝴蝶、黄昏飘的金色光点、夜里的萤火虫。都慢、都小。
import * as THREE from "three";
import { mat } from "./mat.ts";
import { height, rimRadius } from "./island.ts";
import { season, S } from "./season.ts";
import type { SkyState } from "./sky.ts";

export class Ambient {
  group = new THREE.Group();
  private birds = new THREE.Group();
  private flies = new THREE.Group();
  private butterflies = new THREE.Group();
  private motes = new THREE.Group();
  fallAmount = 1; // 冬天下不下雪由天气定
  private fall?: THREE.InstancedMesh; // 春天的花瓣、秋天的落叶、冬天的雪
  private fallers: { x: number; z: number; y: number; v: number; ph: number; spin: number }[] = [];
  constructor() {
    this.group.add(this.birds, this.flies, this.butterflies, this.motes);
    for (let i = 0; i < 3; i++) {
      const b = new THREE.Group();
      for (const s of [-1, 1]) { const w = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.03, 0.06), mat("stoneDeep", "cloth")); w.position.x = s * 0.1; w.rotation.z = s * 0.45; w.userData.wing = s; b.add(w); }
      b.userData.i = i; this.birds.add(b);
    }
    for (let i = 0; i < 26; i++) {
      const f = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 6), new THREE.MeshBasicMaterial({ color: 0xfff3a0, transparent: true }));
      const a = i * 2.4, r = 1.5 + (i % 7) * 0.6;
      f.position.set(-1.5 + Math.cos(a) * r, height(Math.cos(a) * r, Math.sin(a) * r) + 0.4 + (i % 5) * 0.25, 0.5 + Math.sin(a) * r);
      // 有几只绕到岛底下
      if (i % 6 === 0) f.position.y = -1.2 - (i % 4) * 0.6;
      f.userData.base = f.position.clone(); this.flies.add(f);
    }
    // 蝴蝶：两片翅膀，慢慢扇，在花丛间绕
    const wingGeo = new THREE.CircleGeometry(0.15, 12); wingGeo.scale(1, 0.8, 1);
    for (const [i, c] of (["clothYellow", "clothPink", "cream"] as const).entries()) {
      const b = new THREE.Group();
      for (const s of [-1, 1]) {
        const hinge = new THREE.Group(); hinge.userData.wing = s; b.add(hinge);
        const w = new THREE.Mesh(wingGeo, new THREE.MeshToonMaterial({ color: (mat(c, "cloth") as THREE.MeshToonMaterial).color, side: THREE.DoubleSide, gradientMap: (mat(c, "cloth") as THREE.MeshToonMaterial).gradientMap }));
        w.rotation.x = -Math.PI / 2; w.position.x = s * 0.14; hinge.add(w);
      }
      b.userData.i = i; this.butterflies.add(b);
    }
    // 黄昏的光点
    const moteMat = new THREE.MeshBasicMaterial({ color: 0xffe3a3, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false });
    for (let i = 0; i < 36; i++) {
      const m = new THREE.Mesh(new THREE.SphereGeometry(0.045, 6, 4), moteMat);
      m.userData.seed = i; this.motes.add(m);
    }
    this.motes.userData.mat = moteMat;
    if (season !== "summer") {
      const snow = season === "winter", n = snow ? 170 : season === "spring" ? 46 : 34;
      const geo = snow ? new THREE.SphereGeometry(0.035, 6, 4) : new THREE.CircleGeometry(0.075, 8).scale(1, season === "spring" ? 0.65 : 1.1, 1);
      const m = snow ? new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9 }) : new THREE.MeshToonMaterial({ color: 0xffffff, side: THREE.DoubleSide, gradientMap: (mat("leaf", "grass") as THREE.MeshToonMaterial).gradientMap });
      this.fall = new THREE.InstancedMesh(geo, m, n);
      const cols = season === "spring" ? [0xffc9d6, 0xffe0e8, 0xf6b0c4] : season === "autumn" ? [S.leaf, S.leafLight, S.leafDeep] : [0xffffff];
      const c = new THREE.Color();
      for (let i = 0; i < n; i++) {
        const a = Math.random() * Math.PI * 2, r = Math.sqrt(Math.random()) * rimRadius(a) * 0.95;
        this.fallers.push({ x: Math.cos(a) * r, z: Math.sin(a) * r, y: Math.random() * 4.5, v: snow ? 0.35 + Math.random() * 0.25 : 0.3 + Math.random() * 0.2, ph: Math.random() * 6.3, spin: 0.8 + Math.random() * 1.2 });
        this.fall.setColorAt(i, c.set(cols[i % cols.length]));
      }
      this.group.add(this.fall);
    }
    this.group.traverse((o) => (o.userData.noOutline = true));
  }
  update(t: number, s: SkyState, dt = 1 / 30) {
    if (this.fall) { // 慢慢飘下来，左右晃；落到地上就回到天上重新飘
      const o = new THREE.Object3D();
      this.fallers.forEach((f, i) => {
        f.y -= f.v * dt;
        const x = f.x + Math.sin(t * 0.6 + f.ph) * 0.35, z = f.z + Math.cos(t * 0.45 + f.ph) * 0.25, g = height(f.x, f.z);
        if (f.y < g) f.y = 3.8 + Math.random(); // 从树梢上方一点开始飘，别飘到岛外的桌面上
        o.position.set(x, f.y, z); o.rotation.set(t * f.spin + f.ph, f.ph, Math.sin(t * f.spin) * 0.8);
        o.scale.setScalar(Math.min(1, (f.y - g) * 3) * Math.min(1, Math.max(0, this.fallAmount * 1.6 - (i % 10) / 10 * 0.6))); // 着地时化掉；雪小的时候只剩一部分
        o.updateMatrix(); this.fall!.setMatrixAt(i, o.matrix);
      });
      this.fall.instanceMatrix.needsUpdate = true; this.fall.visible = this.fallAmount > 0.01;
    }
    const day = s.glow < 0.25;
    this.birds.visible = day; this.butterflies.visible = day && season !== "winter"; this.flies.visible = s.glow > 0.35 && season !== "winter"; // 冬天没有蝴蝶和萤火虫
    for (const b of this.birds.children) {
      const i = b.userData.i, a = t * 0.25 + i * 0.5;
      b.position.set(Math.cos(a) * 5.5 - 1, 6.2 + Math.sin(t * 0.7 + i) * 0.3 + (i % 2) * 0.5, Math.sin(a) * 4.5 - 2.5);
      b.lookAt(b.position.x - Math.sin(a), b.position.y, b.position.z + Math.cos(a));
      for (const w of b.children) w.rotation.z = w.userData.wing * (0.45 + Math.sin(t * 9 + i) * 0.35);
    }
    for (const b of this.butterflies.children) {
      const i = b.userData.i, a = t * 0.16 + i * 2.1;
      const cx = [0.8, -0.6, 2.4][i], cz = [1.8, -0.2, -1.2][i];
      const x = cx + Math.sin(a * 1.3) * 1.3, z = cz + Math.sin(a * 0.9 + 1) * 1.1;
      b.position.set(x, height(x, z) + 0.55 + Math.sin(t * 1.9 + i) * 0.18, z);
      b.rotation.y = Math.atan2(Math.cos(a * 1.3) * 1.3 * 1.3, Math.cos(a * 0.9 + 1) * 1.1 * 0.9);
      for (const h of b.children) h.rotation.z = h.userData.wing * (0.15 + Math.abs(Math.sin(t * 7 + i)) * 0.9);
    }
    for (const f of this.flies.children) { const b = f.userData.base; f.position.set(b.x + Math.sin(t * 0.8 + b.z) * 0.25, b.y + Math.sin(t * 1.3 + b.x) * 0.15, b.z + Math.cos(t * 0.7 + b.x) * 0.25); ((f as THREE.Mesh).material as THREE.MeshBasicMaterial).opacity = 0.5 + 0.5 * Math.sin(t * 3 + b.x * 5); }
    // 光点只在傍晚、天亮前后出来
    const dusk = Math.max(0, 1 - Math.abs(s.glow - 0.5) / 0.3);
    (this.motes.userData.mat as THREE.MeshBasicMaterial).opacity = dusk * 0.8;
    this.motes.visible = dusk > 0.01;
    for (const m of this.motes.children) {
      const k = m.userData.seed, a = k * 2.39996, r = 1 + (k % 9) * 0.55, rise = (t * 0.05 + k * 0.137) % 1;
      const x = Math.cos(a + t * 0.03) * r, z = Math.sin(a + t * 0.03) * r;
      m.position.set(x + Math.sin(t * 0.4 + k) * 0.2, height(x, z) + 0.3 + rise * 2.2, z);
      m.scale.setScalar(Math.sin(rise * Math.PI));
    }
  }
}
