// 天气：大多是晴天，偶尔下一阵小雨（雨丝、池塘涟漪、天暗一点，小鹿打伞），白天雨停后挂一道淡淡的彩虹。冬天是有时下雪、有时晴。
// 按日期和两小时一段算（同一时段刷新也一样），weather= 可以指定（clear / rain / snow / bow 直接看彩虹）。
import * as THREE from "three";
import { height, rimRadius, pondMask, POND } from "./island.ts";
import { season } from "./season.ts";
import { dayKey } from "./save.ts";

export type Kind = "clear" | "rain" | "snow";
function hash(s: string) { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return ((h >>> 0) % 10000) / 10000; }
function scheduled(hour: number): Kind {
  const r = hash(`${dayKey()}:${Math.floor(hour / 2)}`);
  if (season === "winter") return r < 0.45 ? "snow" : "clear";
  return r < 0.14 ? "rain" : "clear";
}

const N = 260, RIPPLES = 9;
export class Weather {
  group = new THREE.Group();
  kind: Kind = "clear";
  rain = 0; // 雨有多大（0～1，慢慢变）
  snow = 0;
  bow = 0; // 彩虹（0～1）
  private bowLeft = 0;
  private drops: THREE.InstancedMesh;
  private dropMat: THREE.MeshBasicMaterial;
  private dropPos: { x: number; y: number; z: number }[] = [];
  private ripples: THREE.Mesh[] = [];
  private arc = new THREE.Group();
  private arcMats: THREE.MeshBasicMaterial[] = [];
  onChange: (k: Kind, was: Kind) => void = () => {};
  constructor(private force: string | null, camDir: THREE.Vector3) {
    this.dropMat = new THREE.MeshBasicMaterial({ color: 0xb8cde2, transparent: true, opacity: 0, depthWrite: false });
    this.drops = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.008, 0.008, 0.34, 3), this.dropMat, N);
    for (let i = 0; i < N; i++) {
      const a = Math.random() * Math.PI * 2, r = Math.sqrt(Math.random()) * rimRadius(a) * 0.95;
      this.dropPos.push({ x: Math.cos(a) * r, z: Math.sin(a) * r, y: Math.random() * 6 });
    }
    // 池塘上的涟漪：一圈圈扩开、变淡
    for (let i = 0; i < RIPPLES; i++) {
      const m = new THREE.Mesh(new THREE.RingGeometry(0.07, 0.085, 28), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false }));
      m.rotation.x = -Math.PI / 2; m.userData.ph = i / RIPPLES; this.ripples.push(m); this.group.add(m);
    }
    // 彩虹：六道淡淡的半圆，在岛的后面，两头渐隐
    const cv = document.createElement("canvas"); cv.width = 64; cv.height = 4;
    const ctx = cv.getContext("2d")!, gr = ctx.createLinearGradient(0, 0, 64, 0);
    gr.addColorStop(0, "#000"); gr.addColorStop(0.3, "#fff"); gr.addColorStop(0.7, "#fff"); gr.addColorStop(1, "#000");
    ctx.fillStyle = gr; ctx.fillRect(0, 0, 64, 4);
    const fade = new THREE.CanvasTexture(cv);
    [0xff9b9b, 0xffc68a, 0xfff09a, 0xa8e6a3, 0x99cbff, 0xc6adff].forEach((c, i) => {
      const m = new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0, depthWrite: false, alphaMap: fade });
      this.arcMats.push(m);
      this.arc.add(new THREE.Mesh(new THREE.TorusGeometry(7.4 - i * 0.22, 0.12, 4, 80, Math.PI), m));
    });
    this.arc.position.copy(camDir).multiplyScalar(-7).setY(-3);
    this.arc.lookAt(camDir.clone().multiplyScalar(30));
    this.group.add(this.drops, this.arc);
    this.group.traverse((o) => (o.userData.noOutline = true));
  }
  update(t: number, dt: number, hour: number, day: boolean) {
    const f = this.force;
    const k: Kind = f === "rain" || f === "snow" || f === "clear" ? f : f === "bow" ? "clear" : scheduled(hour);
    if (k !== this.kind) {
      if (this.kind === "rain" && day) this.bowLeft = 600; // 白天雨停了：彩虹挂 10 分钟
      const was = this.kind; this.kind = k; this.onChange(k, was);
    }
    if (f === "bow") this.bowLeft = 600;
    const ease = (v: number, to: number, s: number) => v + Math.sign(to - v) * Math.min(Math.abs(to - v), dt / s);
    this.rain = ease(this.rain, k === "rain" ? 1 : 0, 15);
    this.snow = ease(this.snow, k === "snow" ? 1 : 0, 20);
    this.bowLeft = Math.max(0, this.bowLeft - dt);
    this.bow = ease(this.bow, this.bowLeft > 60 && day ? 1 : 0, 25);
    // 雨丝
    this.drops.visible = this.rain > 0.01;
    if (this.drops.visible) {
      this.dropMat.opacity = 0.55 * this.rain;
      const o = new THREE.Object3D(); o.rotation.z = 0.1;
      this.dropPos.forEach((d, i) => {
        d.y -= dt * 6.5; const g = height(d.x, d.z);
        if (d.y < g) d.y = g + 5.5 + Math.random();
        o.position.set(d.x + (d.y - g) * 0.1, d.y, d.z); o.updateMatrix(); this.drops.setMatrixAt(i, o.matrix);
      });
      this.drops.instanceMatrix.needsUpdate = true;
    }
    for (const r of this.ripples) {
      const p = (t * 0.7 + r.userData.ph) % 1;
      if (p < r.userData.last || r.userData.last === undefined) { // 换个地方再起一圈
        let x = 0, z = 0;
        for (let i = 0; i < 20; i++) { x = POND.x + (Math.random() - 0.5) * 1.8; z = POND.y + (Math.random() - 0.5) * 1.4; if (pondMask(x, z) > 0.85) break; }
        r.position.set(x, height(POND.x, POND.y) + 0.185, z);
      }
      r.userData.last = p;
      r.scale.setScalar(1 + p * 3.2);
      (r.material as THREE.MeshBasicMaterial).opacity = (1 - p) * 0.7 * this.rain;
      r.visible = this.rain > 0.01;
    }
    this.arc.visible = this.bow > 0.01;
    for (const m of this.arcMats) m.opacity = 0.32 * this.bow;
  }
}
