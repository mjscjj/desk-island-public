// 小特效：新造好的东西上方一闪一闪的小星星（还没来看）、东西亮相时弹一下、飘一阵花瓣 / 落叶 / 雪 / 光点。
// 岛和镜头永远不动，热闹全靠东西自己。
import * as THREE from "three";
import type { World } from "./world.ts";
import { season } from "./season.ts";

function starTexture() {
  const cv = document.createElement("canvas"); cv.width = cv.height = 64;
  const x = cv.getContext("2d")!;
  const g = x.createRadialGradient(32, 32, 0, 32, 32, 30); g.addColorStop(0, "rgba(255,246,200,0.9)"); g.addColorStop(1, "rgba(255,230,150,0)");
  x.fillStyle = g; x.fillRect(0, 0, 64, 64);
  x.fillStyle = "#fff6c8"; x.beginPath();
  for (let i = 0; i < 8; i++) { const a = (i * Math.PI) / 4, r = i % 2 ? 5 : 26; x.lineTo(32 + Math.sin(a) * r, 32 - Math.cos(a) * r); }
  x.closePath(); x.fill();
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t;
}

interface Bit { m: THREE.Mesh; v: THREE.Vector3; spin: THREE.Vector3; life: number; age: number; s: number }
export class Fx {
  group = new THREE.Group();
  private stars = new Map<number, THREE.Group>();
  private bounces: { id: number; t: number }[] = [];
  private bits: Bit[] = [];
  private starTex = starTexture();
  private t = 0;
  private ballGeo = new THREE.SphereGeometry(0.05, 8, 6);
  private petalGeo = new THREE.CircleGeometry(0.07, 6);
  constructor(private world: World) { this.group.userData.noOutline = true; this.group.add(this.lamp); }

  /** 这件东西上方冒不冒小星星（造好了、主人还没来看） */
  sparkle(id: number, on: boolean) {
    const old = this.stars.get(id);
    if (!on) { if (old) { this.group.remove(old); this.stars.delete(id); } return; }
    if (old) return;
    const g = new THREE.Group();
    for (let i = 0; i < 4; i++) {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.starTex, transparent: true, depthWrite: false }));
      s.userData.ph = i * 1.7; s.userData.off = new THREE.Vector3(Math.cos(i * 2.1) * 0.6, 0.1 + (i % 2) * 0.35, Math.sin(i * 2.1) * 0.6);
      g.add(s);
    }
    this.group.add(g); this.stars.set(id, g);
  }
  /** 弹一下：先压扁再弹起（delay 秒后） */
  bounce(id: number, delay = 0) { this.bounces.push({ id, t: -delay }); }
  /** 在 at 周围飘下一阵（随季节：春天花瓣、夏天光点、秋天落叶、冬天雪花）；hearts：往上冒的小心 */
  burst(at: THREE.Vector3, n = 22, r = 1.2, hearts = false) {
    const col = hearts ? [0xf59aa0, 0xf07c8a, 0xfcdbe4] : season === "spring" ? [0xf6c4d2, 0xfcdbe4, 0xeaa9bf] : season === "autumn" ? [0xe9893f, 0xd4612f, 0xf2b84b] : season === "winter" ? [0xffffff, 0xeaf4ff] : [0xfff3a0, 0xffd27a, 0xffffff];
    const geo = hearts || season === "winter" || season === "summer" ? this.ballGeo : this.petalGeo;
    for (let i = 0; i < n; i++) {
      const mat = new THREE.MeshBasicMaterial({ color: col[i % col.length], side: THREE.DoubleSide, transparent: true });
      const m = new THREE.Mesh(geo, mat); m.userData.noOutline = true;
      const a = Math.random() * Math.PI * 2, d = Math.random() * r;
      m.position.set(at.x + Math.cos(a) * d, at.y + (hearts ? 0.2 : 1.2 + Math.random() * 1.2), at.z + Math.sin(a) * d);
      const v = hearts ? new THREE.Vector3(Math.cos(a) * 0.3, 0.9 + Math.random() * 0.5, Math.sin(a) * 0.3) : new THREE.Vector3(Math.cos(a) * 0.25, -0.35 - Math.random() * 0.3, Math.sin(a) * 0.25);
      this.bits.push({ m, v, spin: new THREE.Vector3(Math.random() * 4, Math.random() * 4, Math.random() * 4), life: 2.2 + Math.random(), age: 0, s: 0.8 + Math.random() * 0.6 });
      this.group.add(m);
    }
  }
  /** 屋里亮一下（夜里敲门时，他在里面开了灯）。灯一直在、平时关着：临时加灯会让所有材质重新编译，卡一下 */
  private lamp = new THREE.PointLight(0xffd27a, 0, 3.5, 1.6);
  private flashT = 99;
  flash(id: number) {
    const st = this.world.sites.get(id); if (!st) return;
    const at = st.door ?? st.group.position;
    this.lamp.position.copy(at).add(new THREE.Vector3(0, 0.9, 0)).addScaledVector(st.group.position.clone().sub(at).setY(0).normalize(), 0.3);
    this.flashT = 0;
  }
  /** 东西顶上在哪（世界坐标） */
  topOf(id: number) {
    const st = this.world.sites.get(id); if (!st) return null;
    const b = new THREE.Box3().setFromObject(st.group);
    return new THREE.Vector3((b.min.x + b.max.x) / 2, b.max.y, (b.min.z + b.max.z) / 2);
  }
  update(dt: number) {
    this.t += dt;
    for (const [id, g] of this.stars) {
      const top = this.topOf(id); if (!top) { this.sparkle(id, false); continue; }
      g.position.copy(top).add(new THREE.Vector3(0, 0.35, 0));
      for (const s of g.children as THREE.Sprite[]) {
        const k = Math.max(0, Math.sin(this.t * 2.6 + s.userData.ph));
        s.position.copy(s.userData.off).add(new THREE.Vector3(0, Math.sin(this.t + s.userData.ph) * 0.08, 0));
        s.scale.setScalar(0.3 + k * 0.75); s.material.opacity = 0.35 + k * 0.65;
      }
    }
    for (const b of this.bounces) {
      b.t += dt; const st = this.world.sites.get(b.id); if (!st || b.t < 0) continue;
      const k = Math.sin(b.t * 13) * Math.exp(-b.t * 4.5) * 0.22;
      st.group.scale.set(1 + k * 0.5, 1 - k, 1 + k * 0.5);
      if (b.t > 1.4) st.group.scale.setScalar(1);
    }
    this.bounces = this.bounces.filter((b) => b.t <= 1.4);
    for (const p of this.bits) {
      p.age += dt;
      p.m.position.addScaledVector(p.v, dt); p.m.position.x += Math.sin(p.age * 3 + p.spin.x) * dt * 0.3;
      p.m.rotation.x += p.spin.x * dt; p.m.rotation.y += p.spin.y * dt;
      const fade = Math.min(1, (p.life - p.age) / 0.6, p.age / 0.2);
      p.m.scale.setScalar(p.s * Math.max(0.01, fade));
      if (p.age > p.life) { this.group.remove(p.m); (p.m.material as THREE.Material).dispose(); }
    }
    this.bits = this.bits.filter((p) => p.age <= p.life);
    this.flashT += dt; this.lamp.intensity = this.flashT < 1.4 ? 6 * Math.sin((this.flashT / 1.4) * Math.PI) : 0;
  }
}
