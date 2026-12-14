import * as THREE from "three";
import { LIGHT } from "./palette.ts";

// 光跟着时间连续变：凌晨天亮（黄昏那套）、白天、傍晚、夜里，中间渐变。hour 是 0～24。
const KEYS: [number, keyof typeof LIGHT][] = [[0, "night"], [5, "night"], [6.5, "dusk"], [8, "day"], [16.5, "day"], [18.2, "dusk"], [19.8, "night"], [24, "night"]];
export interface SkyState { sun: THREE.Color; sunI: number; sunDir: THREE.Vector3; sky: THREE.Color; ground: THREE.Color; hemiI: number; glow: number; rim: THREE.Color }
export function skyAt(hour: number): SkyState {
  let i = 0; while (i < KEYS.length - 2 && hour >= KEYS[i + 1][0]) i++;
  const [h0, k0] = KEYS[i], [h1, k1] = KEYS[i + 1];
  const t = h1 === h0 ? 0 : (hour - h0) / (h1 - h0);
  const a = LIGHT[k0], b = LIGHT[k1];
  const c = (x: number, y: number) => new THREE.Color(x).lerp(new THREE.Color(y), t);
  const n = (x: number, y: number) => x + (y - x) * t;
  const glow = n(a.glow, b.glow);
  return {
    sun: c(a.sun, b.sun), sunI: n(a.sunI, b.sunI), sunDir: new THREE.Vector3(...a.sunDir).lerp(new THREE.Vector3(...b.sunDir), t),
    sky: c(a.sky, b.sky), ground: c(a.ground, b.ground), hemiI: n(a.hemiI, b.hemiI), glow,
    rim: new THREE.Color(0xe8f2ff).multiplyScalar(0.03).lerp(new THREE.Color(0x9db4ff).multiplyScalar(0.07), glow),
  };
}
