// 主人的鼠标：在岛上移动 → 他的眼睛和头跟着看；停在他身上 1 秒 → 抬头看你、挥挥手；在他身上来回蹭 → 摸头（赌气时就是哄）。
// 只听移动，不碰点击（点击归 main.ts）。不记轨迹。
import * as THREE from "three";
import type { Rig } from "./resident.ts";
import type { Life } from "./life.ts";
import type { Brain } from "./brain.ts";

export function initTouch(canvas: HTMLCanvasElement, camera: THREE.Camera, rig: Rig, life: Life, brain: Brain) {
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.4), hit = new THREE.Vector3();
  let over = false, hoverDone = false, lastX = 0, lastY = 0, dir = 0, flips: number[] = [], path = 0, lastPet = 0, lastTouch = -99;
  const now = () => performance.now() / 1000;
  addEventListener("pointermove", (e) => {
    if (document.body.classList.contains("folded") || (e.target as HTMLElement).closest?.("#hud")) {
      over = false; life.hover = 0; life.gaze = null; return;
    }
    if (e.buttons) return; // 按着键拖（挪东西、拖窗口）不算
    const r = canvas.getBoundingClientRect();
    ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    const onIsland = ray.ray.intersectPlane(plane, hit) && Math.hypot(hit.x, hit.z) < 6.5;
    life.gaze = onIsland ? hit.clone() : null;
    const t = now();
    if (onIsland && t - lastTouch > 4) { lastTouch = t; brain.touched(); }
    const on = rig.group.visible && ray.intersectObject(rig.group, true).length > 0;
    if (on) {
      const dx = e.clientX - lastX;
      if (over && Math.abs(dx) > 1.5) {
        const s = Math.sign(dx);
        if (s !== dir) { flips.push(t); dir = s; }
        path += Math.abs(dx) + Math.abs(e.clientY - lastY);
      }
      flips = flips.filter((f) => t - f < 1.2);
      if (flips.length >= 3 && path > 30 && t - lastPet > 0.25) { lastPet = t; path = 0; hoverDone = true; brain.pet(); }
    } else { flips = []; path = 0; life.hover = 0; hoverDone = false; }
    over = on; lastX = e.clientX; lastY = e.clientY;
  });
  addEventListener("pointerleave", () => { life.gaze = null; over = false; life.hover = 0; });
  document.addEventListener("mouseleave", () => { life.gaze = null; over = false; life.hover = 0; });
  return {
    update(dt: number) {
      if (!over) return;
      life.hover += dt;
      if (life.hover > 1.1 && !hoverDone && !flips.length) { hoverDone = true; brain.hovered(); }
    },
  };
}
