import * as THREE from "three";
import { setStyle, glowMats, rimUniform, windUniform, type Style } from "./mat.ts";
import { Ambient } from "./ambient.ts";
import { Weather } from "./weather.ts";
import { setSeason, seasonOf, season, type Season } from "./season.ts";
import { skyAt } from "./sky.ts";
import { height } from "./island.ts";
import { makeResident, kindOf, iconBubble } from "./resident.ts";
import { Fx } from "./fx.ts";
import { initTouch } from "./touch.ts";
import { Life } from "./life.ts";
import { World } from "./world.ts";
import { Brain } from "./brain.ts";
import { UI, type Pt, type Desktop } from "./ui.ts";
import { animateCreation } from "./kit.ts";
import { footprint } from "./spec.ts";
import { wipe, savedKind } from "./save.ts";

// 页面参数：style 画风；time 固定时段（day/dusk/night/dawn，不写就跟电脑时间）；speed 时间快进倍数（力气也按快进攒）；
// weather 天气（clear/rain/snow/bow）；season 季节（spring/summer/autumn/winter）；desk 假桌面（light/dark）；capture 由脚本一帧帧推；app 在桌面壳里；api AI 小服务地址；fresh 清存档重来；seed 拿一份存档开局；pace 装一件要攒几秒
const q = new URLSearchParams(location.search);
const style = (q.get("style") ?? "outline") as Style;
const desk = q.get("desk");
const speed = Number(q.get("speed") ?? 1);
const capture = q.has("capture");
const app = q.has("app");
const FIXED: Record<string, number> = { day: 11, dusk: 18.2, night: 22, late: 23.5, dawn: 6.6 };
const now = new Date();
const startHour = q.get("time") && q.get("time")! in FIXED ? FIXED[q.get("time")!] : Number(q.get("hour") ?? now.getHours() + now.getMinutes() / 60);
if (q.has("fresh")) wipe();
if (q.get("seed")) localStorage.setItem("di_save", await (await fetch(q.get("seed")!)).text()); // 走查用：拿一份存档开局
document.body.classList.add(desk ? "desk" : app ? "app" : "preview", style, ...(desk ? [desk] : []));
if (desk) {
  const win = document.querySelector<HTMLElement>(".win")!; win.style.display = "block";
  for (let i = 0; i < 14; i++) { const l = document.createElement("i"); l.style.top = `${70 + i * 36}px`; l.style.width = `${300 + ((i * 137) % 520)}px`; win.append(l); }
}
setStyle(style);
setSeason((q.get("season") as Season) ?? seasonOf(now)); // 季节跟电脑的月份走，season= 可以指定

const canvas = document.querySelector<HTMLCanvasElement>("#island")!;
const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: style !== "pixel", preserveDrawingBuffer: capture });
renderer.setClearColor(0x000000, 0);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
const scene = new THREE.Scene();

// 镜头：斜上方俯看，看得到岛底
const camera = new THREE.PerspectiveCamera(26, 4 / 3, 1, 100);
const CAM_AZ = 0.95, CAM_EL = 0.42, CAM_D = 30;
camera.position.set(Math.cos(CAM_AZ) * Math.cos(CAM_EL) * CAM_D, Math.sin(CAM_EL) * CAM_D - 1.4, Math.sin(CAM_AZ) * Math.cos(CAM_EL) * CAM_D);
camera.lookAt(0, -1.4, 0);
const camY = camera.position.y;
const FACE = Math.atan2(Math.cos(CAM_AZ), Math.sin(CAM_AZ)); // 朝镜头

// 光：主光（带影子）+ 天光 + 背后一道冷色轮廓光
const sun = new THREE.DirectionalLight(0xffffff, 1);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -9, right: 9, top: 9, bottom: -9, near: 1, far: 60 });
sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.03; sun.shadow.radius = 3;
const hemi = new THREE.HemisphereLight(0xffffff, 0x000000, 1);
const back = new THREE.DirectionalLight(0xe8f2ff, 0.8);
back.position.set(-Math.cos(CAM_AZ) * 10, 4, -Math.sin(CAM_AZ) * 10);
scene.add(sun, hemi, back);

const camDir = camera.position.clone().setY(0).normalize();
camera.updateMatrixWorld();
const world = new World(camera, style === "soft" ? 0 : style === "pixel" ? 0.05 : 0.028);
scene.add(world.group);

// 鸟、蝴蝶、光点、萤火虫
const ambient = new Ambient(); scene.add(ambient.group);
const weather = new Weather(q.get("weather"), camDir); scene.add(weather.group);

// 居民
const SCALE = 1.5;
const rig = makeResident(kindOf(q.get("char") ?? savedKind())); rig.group.scale.setScalar(SCALE); // 角色：存档里选的，char= 可以临时换
const bubble = iconBubble(); bubble.scale.setScalar(0.8);
scene.add(rig.group, bubble);
if (style !== "soft") import("./outline.ts").then(({ addOutlines }) => addOutlines(rig.group, style === "pixel" ? 0.05 : 0.028));
const life = new Life(rig, bubble, height, SCALE, camDir);
scene.add(life.extras);

let simT = 0;
const hourNow = () => (startHour + (simT / 3600) * speed) % 24;
const api = q.get("api") ?? "/api";
const brain = new Brain(world, life, api, FACE, Number(q.get("pace") ?? 0), false);
weather.onChange = (k, was) => brain.weather(k, was); // 写日记时会提到；出彩虹、下雪会拉你看
const fx = new Fx(world); scene.add(fx.group); brain.useFx(fx); // 造好时的小星星、弹一下、花瓣
const touch = initTouch(canvas, camera, rig, life, brain); // 眼睛跟着鼠标、悬停、摸头
const shell = (window as any).desk as Desktop | undefined;
const ui = new UI(brain, hourNow, shell);
ui.onDeer = (o) => { life.talking = o; }; // 跟他说话时他停下来看着你
// 泡要指的地方：东西的包围盒投到屏幕上，取顶边中点（上面放不下就指底边）
const box3 = new THREE.Box3(), box1 = new THREE.Box3(), corner = new THREE.Vector3();
const screenOf = (o: THREE.Object3D): Pt | null => {
  if (!o.visible) return null;
  // 只算看得见的部件（身上收着的伞、鱼竿这些藏起来的不算）
  box3.makeEmpty();
  o.updateMatrixWorld();
  o.traverseVisible((m) => { const g = (m as THREE.Mesh).geometry; if (!(m as THREE.Mesh).isMesh || !g) return; g.boundingBox ?? g.computeBoundingBox(); box1.copy(g.boundingBox!).applyMatrix4(m.matrixWorld); box3.union(box1); });
  if (box3.isEmpty()) return null;
  const r = canvas.getBoundingClientRect();
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (let i = 0; i < 8; i++) {
    corner.set(i & 1 ? box3.max.x : box3.min.x, i & 2 ? box3.max.y : box3.min.y, i & 4 ? box3.max.z : box3.min.z).project(camera);
    const x = r.left + (corner.x * 0.5 + 0.5) * r.width, y = r.top + (-corner.y * 0.5 + 0.5) * r.height;
    x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
  }
  return { x: (x0 + x1) / 2, top: y0, bottom: y1, l: x0, r: x1 };
};
const headPt = (): Pt | null => {
  if (!rig.group.visible) { const h = brain.s.home !== null ? world.sites.get(brain.s.home) : null; return h ? screenOf(h.group) : null; } // 在屋里：从屋顶冒
  // 按他实际的包围盒算（各个形象高矮不一样）；横向以脚下为中心，不跟着手里的东西偏
  const b = screenOf(rig.group); if (!b) return null;
  const r = canvas.getBoundingClientRect(), f = rig.group.position.clone().project(camera), x = r.left + (f.x * 0.5 + 0.5) * r.width;
  // 头顶小表情的位置一直留出来（不管这会儿冒没冒），说话泡就不会盖住它，也不会跟着它一闪一闪上下跳
  const t = life.speechAnchor.clone().add(new THREE.Vector3(0, bubble.scale.y * 0.6, 0)).project(camera), top = r.top + (-t.y * 0.5 + 0.5) * r.height;
  return { ...b, x, top: Math.min(b.top, top) };
};
const buildingId = () => { for (const [id, st] of world.sites) if (st.built.placed < st.built.creation.parts.length) return id; return null; };
ui.anchors = {
  deer: headPt,
  body: () => (rig.group.visible ? headPt() : null),
  site: (id) => { const st = world.sites.get(id); return st ? screenOf(st.group) : null; },
  board: () => screenOf(world.board),
  building: buildingId,
};

// 点小鹿聊天；桌面壳里鼠标在岛或界面上才接管（能拖着岛挪位置），空白处穿透
const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
const aim = (e: MouseEvent) => { const r = canvas.getBoundingClientRect(); ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1); ray.setFromCamera(ndc, camera); };
const hitAt = (e: MouseEvent, obj: THREE.Object3D) => { aim(e); return ray.intersectObject(obj, true).length > 0; };
const onHud = (e: Event) => !!(e.target as HTMLElement).closest?.(".pop,.goal,.ring,.island-menu,.mini");
let over = false, drag: { x: number; y: number; moved: number } | null = null;
const onIsland = (e: MouseEvent) => !ui.folded && (rig.group.visible && hitAt(e, rig.group) || hitAt(e, world.group));
const clickable = (hit: boolean) => {
  if (hit === over) return;
  over = hit; shell?.clickable(hit); canvas.style.cursor = hit ? "pointer" : "";
};
ui.onFold = (folded, preview) => {
  if (folded) {
    // 缩起来的按钮用这座岛自己的快照。之后只推进生活和工期，不再画整座岛。
    preview.width = preview.height = 160;
    const size = Math.min(canvas.width, canvas.height * 1.35) * Math.min(1, camera.zoom);
    renderer.render(scene, camera);
    preview.getContext("2d")!.drawImage(canvas, (canvas.width - size) / 2, (canvas.height - size) / 2, size, size, 0, 0, 160, 160);
    clickable(false);
  } else renderer.render(scene, camera);
};

// 右键和长按共用菜单。只接管岛面、主线标签和收起图标，输入框仍可右键复制粘贴。
let hold = 0;
const stopHold = () => { clearTimeout(hold); hold = 0; };
const finishGesture = () => {
  stopHold();
  if (drag?.moved) shell?.endDrag?.();
  drag = null;
};
const menuAt = (x: number, y: number) => {
  finishGesture();
  ui.openMenu(x, y);
};
addEventListener("contextmenu", e => {
  const target = e.target as HTMLElement;
  if (target.closest(".island-menu")) { e.preventDefault(); return; }
  if (!target.closest(".goal,.mini") && !(target === canvas && onIsland(e))) return;
  e.preventDefault();
  menuAt(e.clientX, e.clientY);
});
addEventListener("pointercancel", finishGesture);
addEventListener("blur", finishGesture);
// 挪一挪：点了东西泡里选「挪一挪」，按住它拖到别处，松手放下（放不下就弹回去）
const ring = new THREE.Mesh(new THREE.RingGeometry(0.92, 1, 48), new THREE.MeshBasicMaterial({ color: 0xfffaf0, transparent: true, opacity: 0.85, depthWrite: false }));
ring.rotation.x = -Math.PI / 2; ring.visible = false; ring.userData.noOutline = true; scene.add(ring);
let picked: number | null = null, moving: { id: number; x: number; z: number; ok: boolean } | null = null;
const siteAt = (e: PointerEvent) => {
  let best: { id: number; d: number } | null = null;
  aim(e);
  for (const [id, st] of world.sites) {
    if (st.built.placed < st.built.creation.parts.length) continue;
    const h = ray.intersectObject(st.group, true)[0];
    if (h && (!best || h.distance < best.d)) best = { id, d: h.distance };
  }
  return best?.id ?? null;
};
const groundAt = (e: PointerEvent) => { aim(e); const p = new THREE.Vector3(); return ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.35), p) ? p : null; };
const showRing = () => {
  const st = picked !== null ? world.sites.get(picked) : null; ring.visible = !!st; if (!st) return;
  const p = st.group.position, r = footprint(st.built.creation) * 1.05;
  ring.position.set(p.x, height(p.x, p.z) + 0.06, p.z); ring.scale.setScalar(r);
  (ring.material as THREE.MeshBasicMaterial).color.set(moving && !moving.ok ? 0xff8a7a : 0xfffaf0);
};
ui.onMove = (id) => { picked = id; moving = null; showRing(); if (shell) shell.clickable(true); };
ui.onRotate = (id) => { const b = world.sites.get(id)!.built; brain.moveTo(id, b.at[0], b.at[1], b.at[2] + Math.PI / 4); showRing(); };
addEventListener("wheel", (e) => { if (ui.arranging && picked !== null && !onHud(e)) { e.preventDefault(); const b = world.sites.get(picked)!.built; brain.moveTo(picked, b.at[0], b.at[1], b.at[2] + Math.sign(e.deltaY) * Math.PI / 8); showRing(); } }, { passive: false });
addEventListener("pointermove", (e) => {
  if (hold && drag && Math.hypot(e.screenX - drag.x, e.screenY - drag.y) > 8) { finishGesture(); }
  if (ui.arranging) {
    if (!moving) { canvas.style.cursor = siteAt(e) !== null ? "grab" : ""; return; }
    const p = groundAt(e); if (!p) return;
    const st = world.sites.get(moving.id)!;
    moving.x = p.x; moving.z = p.z; moving.ok = world.canPut(moving.id, p.x, p.z);
    st.group.position.set(p.x, height(p.x, p.z) + 0.12, p.z); showRing();
    return;
  }
  if (drag && shell) { const dx = e.screenX - drag.x, dy = e.screenY - drag.y; drag.moved += Math.abs(dx) + Math.abs(dy); shell.drag(dx, dy); drag.x = e.screenX; drag.y = e.screenY; return; }
  clickable(onHud(e) || onIsland(e));
});
addEventListener("pointerdown", (e) => {
  if (e.button !== 0 || (e.ctrlKey && e.pointerType === "mouse")) { finishGesture(); return; }
  if (ui.menuOpen) {
    if (!(e.target as HTMLElement).closest(".island-menu")) {
      ui.dismissMenu();
      e.preventDefault();
    }
    return;
  }
  if (e.pointerType === "touch" && (e.target as HTMLElement).closest(".goal,.mini")) {
    hold = window.setTimeout(() => menuAt(e.clientX, e.clientY), 500);
    return;
  }
  if (ui.folded) return;
  if (ui.arranging) {
    if (onHud(e)) return;
    if (siteAt(e) !== picked || picked === null) { ui.openThing(picked!); return; } // 点别处就算挪好了
    const b = world.sites.get(picked)!.built; moving = { id: picked, x: b.at[0], z: b.at[1], ok: true }; canvas.style.cursor = "grabbing";
    showRing(); return;
  }
  if (!onHud(e) && (over || !shell)) {
    drag = { x: e.screenX, y: e.screenY, moved: 0 };
    if (e.pointerType === "touch" && onIsland(e)) hold = window.setTimeout(() => menuAt(e.clientX, e.clientY), 500);
  }
});
addEventListener("pointerup", (e) => {
  stopHold();
  if (e.button !== 0 || ui.menuOpen || ui.folded) return;
  if (ui.arranging) {
    if (!moving) return;
    const m = moving, b = world.sites.get(m.id)!.built; moving = null;
    if (m.ok) brain.moveTo(m.id, m.x, m.z, b.at[2]); else world.sites.get(m.id)!.group.position.set(b.at[0], height(b.at[0], b.at[1]), b.at[1]);
    showRing(); canvas.style.cursor = "grab";
    return;
  }
  const d = drag; finishGesture();
  if (!d || d.moved > 6 || onHud(e)) return;
  // 点他：摸一下（他的反应），同时冒出跟他说话的泡；点造好的东西、心愿板：从它身上冒泡；点空白处关上
  if (rig.group.visible && hitAt(e, rig.group)) { if (brain.asleep) brain.knock(); else brain.poke(); ui.open(); return; } // 露天睡着的他：点一下叫醒，不算戳 // 在屋里时身子藏着，射线照样打得到，不算点他
  const id = siteAt(e);
  if (id !== null && life.state === "inside" && id === brain.s.home) { brain.knock(); ui.open(); return; } // 他在屋里：敲敲门，跟他说话的泡从屋顶冒
  if (id !== null) { brain.seeThing(id); if (!ui.showingAt(id)) ui.openThing(id); return; } // 新造好的：他先说来历（点那句再看详情）
  if (hitAt(e, world.board)) { ui.openBoard(); return; }
  if (ui.isOpen) { ui.close(); return; } // 点空白处先关泡；泡本来就没开，他才跑过去看看
  const g = groundAt(e); if (g && hitAt(e, world.group)) brain.curious(g.x, g.z);
});

// 网页用镜头缩放，点击检测和气泡沿用同一台相机。Mac 拖动时先预览，松手后再改原生窗口。
function zoomIsland() {
  const base = shell?.size ? canvas.clientWidth : 100;
  const target = shell?.size ? Math.round(560 * ui.sizePercent / 100) : ui.sizePercent;
  camera.zoom = target / base;
  // 小岛比透明窗口窄时仍贴着右下角。点击和气泡都按画布的实际位置计算。
  if (shell?.size) {
    const offset = Math.max(0, Math.min(base, 336) - target) / 2;
    canvas.style.translate = `${offset}px ${offset * 0.75}px`;
  }
  camera.updateProjectionMatrix();
}
ui.onScale = zoomIsland;

function resize() {
  const w = canvas.clientWidth, h = canvas.clientHeight;
  renderer.setPixelRatio(style === "pixel" ? 1 / 3 : Math.min(2, window.devicePixelRatio));
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  // 竖屏（手机）：镜头拉宽到跟 4:3 时一样宽，整座岛都放得下
  // Mac 窗口取整后宽高比可能略小于 4:3，不能因此切到竖屏镜头。
  camera.fov = !shell?.size && camera.aspect < 4 / 3 ? (2 * Math.atan((Math.tan((13 * Math.PI) / 180) * 4 * 0.8) / 3 / camera.aspect) * 180) / Math.PI : 26;
  zoomIsland();
}
resize(); addEventListener("resize", resize);

function frame(dt: number, draw = true) {
  simT += dt;
  const hour = hourNow();
  const s = skyAt(hour);
  weather.update(simT, dt, hour, s.glow < 0.3);
  const wet = weather.rain * 0.5 + weather.snow * 0.15; // 下雨天暗一点、灰一点
  s.sunI *= 1 - wet; s.sky.lerp(new THREE.Color(0xb9c3cf), wet * 0.8); s.hemiI *= 1 - wet * 0.2;
  life.rain = weather.rain > 0.5;
  ambient.fallAmount = season === "winter" ? weather.snow : 1;
  sun.color.copy(s.sun); sun.intensity = s.sunI; sun.position.copy(s.sunDir).multiplyScalar(1.6);
  hemi.color.copy(s.sky); hemi.groundColor.copy(s.ground); hemi.intensity = s.hemiI;
  back.intensity = 0.6 + s.glow * 0.5; back.color.set(s.glow > 0.5 ? 0x9db4ff : 0xe8f2ff);
  rimUniform.value.copy(s.rim);
  for (const m of glowMats) m.emissiveIntensity = 0.15 + s.glow * 1.1;
  for (const site of world.sites.values()) {
    const done = site.built.placed >= site.built.creation.parts.length;
    if (site.light) site.light.intensity = done ? site.light.userData.power * s.glow : 0;
    if (site.smoke) site.smoke.visible = done;
    if (done && site !== life.site) animateCreation(site.group, simT);
  }
  ambient.update(simT, s, dt);
  windUniform.value = simT;
  camera.position.y = camY + Math.sin(simT * 0.45) * 0.07; // 整座岛在桌面上慢慢浮动
  for (const t of world.flow) t.offset.y -= dt * 0.9;
  world.group.traverse((o) => {
    if (o.userData.puff !== undefined) { const k = (simT * 0.35 + o.userData.puff / 5) % 1; o.userData.y0 ??= o.position.y; o.position.y = o.userData.y0 - o.userData.puff * 0.32 + k * 1.6; o.scale.setScalar(0.6 + k * 1.2); ((o as THREE.Mesh).material as THREE.MeshToonMaterial).opacity = 0.85 * (1 - k); }
    if (o.userData.bob !== undefined) o.position.y += Math.sin(simT * 0.8 + o.userData.bob) * 0.0015;
    if (o.userData.sway) { const { ph, amp } = o.userData.sway, g = 0.6 + 0.4 * Math.sin(simT * 0.37 + ph * 0.3); o.rotation.z = Math.sin(simT * 1.1 + ph) * 0.016 * amp * g; o.rotation.x = Math.cos(simT * 0.8 + ph) * 0.01 * amp * g; }
  });
  brain.tick(dt * speed, hour);
  life.update(dt, brain.asleep);
  fx.update(dt); touch.update(dt);
  ui.frame();
  if (draw && !ui.folded) renderer.render(scene, camera);
}

if (capture) {
  (window as any).__frame = (dt: number, draw = true) => frame(dt, draw);
  (window as any).__brain = brain; (window as any).__ui = ui; (window as any).__life = life; (window as any).__rig = rig; (window as any).__camera = camera; (window as any).__fx = fx;
  import("./presets.ts").then((m) => ((window as any).__presets = m));
  frame(0.016); (window as any).__ready = true;
} else {
  // 省电：最多 30 帧；窗口看不见时浏览器自己会停
  let last = performance.now(), acc = 0, n = 0;
  renderer.setAnimationLoop((t) => {
    acc += t - last; last = t;
    if (acc < 1000 / 30 - 2) return;
    frame(Math.min(0.1, acc / 1000)); acc = 0;
    if (++n === 4) (window as any).__ready = true;
  });
}
