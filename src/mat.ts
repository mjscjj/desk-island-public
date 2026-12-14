import * as THREE from "three";
import { P, type Color } from "./palette.ts";

export type Style = "soft" | "outline" | "pixel";
let gradient: THREE.DataTexture;
// 平涂分层：soft 是柔和过渡，outline / pixel 是三层硬分界
export function setStyle(style: Style) {
  const steps = style === "soft" ? [150, 205, 240, 255] : [140, 140, 215, 255];
  const data = new Uint8Array(steps.flatMap((v) => [v, v, v, 255]));
  gradient = new THREE.DataTexture(data, steps.length, 1, THREE.RGBAFormat);
  gradient.minFilter = gradient.magFilter = style === "soft" ? THREE.LinearFilter : THREE.NearestFilter;
  gradient.needsUpdate = true;
}

// 8 种材质：木、石、草、布、金属、玻璃、发光、水。画法都是同一种平涂，只差透明和自发光。
export type Mat = "wood" | "stone" | "grass" | "cloth" | "metal" | "glass" | "glow" | "water";
export const glowMats: THREE.MeshToonMaterial[] = [];
// 轮廓光：所有材质边缘加一点亮色，深色壁纸上也看得清形状（颜色跟时段走，见 sky.ts）
export const rimUniform = { value: new THREE.Color(0x000000) };
function withRim(m: THREE.MeshToonMaterial) {
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uRim = rimUniform;
    sh.fragmentShader = "uniform vec3 uRim;\n" + sh.fragmentShader.replace("#include <opaque_fragment>", "outgoingLight += uRim * pow(1.0 - clamp(dot(normal, geometryViewDir), 0.0, 1.0), 2.5);\n#include <opaque_fragment>");
  };
  return m;
}
const cache = new Map<string, THREE.Material>();
export function mat(color: Color | number, kind: Mat = "wood", extra: { flat?: boolean; vertexColors?: boolean } = {}) {
  const c = typeof color === "number" ? color : P[color];
  const key = `${c}|${kind}|${extra.flat}|${extra.vertexColors}`;
  let m = cache.get(key) as THREE.MeshToonMaterial | undefined;
  if (!m) {
    m = new THREE.MeshToonMaterial({ color: c, gradientMap: gradient, vertexColors: !!extra.vertexColors }); // 平面着色靠不共用顶点的几何（岛底、石头）
    withRim(m);
    if (kind === "glass") { m.transparent = true; m.opacity = 0.38; m.depthWrite = false; m.emissive.set(0xe8fbff); m.emissiveIntensity = 0.25; } // 玻璃：透、偏亮，不像铁皮
    if (kind === "water") { m.transparent = true; m.opacity = 0.9; }
    if (kind === "glow") { m.emissive.set(c); m.emissiveIntensity = 0; glowMats.push(m); }
    cache.set(key, m);
  }
  return m;
}

// 风：草和花的顶点跟着时间轻轻摆（每丛按自己的位置错开节奏）。byHeight：越高摆得越多（草叶）；否则整体摆 amp（花）
export const windUniform = { value: 0 };
export function swayMat(color: Color | number, kind: Mat, byHeight: boolean, amp: number) {
  const m = new THREE.MeshToonMaterial({ color: typeof color === "number" ? color : P[color], gradientMap: gradient });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uRim = rimUniform; sh.uniforms.uWind = windUniform;
    sh.fragmentShader = "uniform vec3 uRim;\n" + sh.fragmentShader.replace("#include <opaque_fragment>", "outgoingLight += uRim * pow(1.0 - clamp(dot(normal, geometryViewDir), 0.0, 1.0), 2.5);\n#include <opaque_fragment>");
    sh.vertexShader = "uniform float uWind;\n" + sh.vertexShader.replace("#include <begin_vertex>", `#include <begin_vertex>
      vec4 wp = instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
      float k = ${byHeight ? `max(position.y, 0.0) * ${amp.toFixed(3)}` : amp.toFixed(3)};
      float g = 0.6 + 0.4 * sin(uWind * 0.37 + wp.x * 0.3); // 一阵一阵的
      transformed.x += sin(uWind * 1.7 + wp.x * 0.9 + wp.z * 0.7) * k * g;
      transformed.z += cos(uWind * 1.3 + wp.x * 0.6 - wp.z * 0.5) * k * 0.5 * g;`);
  };
  m.customProgramCacheKey = () => `sway${byHeight}${amp}${kind}`;
  return m;
}

// 贴在身上的画（居民的脸）：跟别的材质同一套平涂和轮廓光，透明处露出底下的毛色
export function decalMat(map: THREE.Texture) {
  const m = withRim(new THREE.MeshToonMaterial({ map, gradientMap: gradient, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
  return m;
}
