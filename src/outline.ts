import * as THREE from "three";
import { mergeVertices } from "three/addons/utils/BufferGeometryUtils.js";

// 描边：把模型沿法线撑大一圈、只画背面（inverted hull），一次绘制，很省。
const hulls = new Map<string, THREE.BufferGeometry>();
function hullGeometry(g: THREE.BufferGeometry) {
  let h = hulls.get(g.uuid);
  if (!h) {
    const c = new THREE.BufferGeometry();
    c.setAttribute("position", g.getAttribute("position").clone());
    if (g.index) c.setIndex(g.index.clone());
    h = mergeVertices(c, 1e-3);
    h.computeVertexNormals();
    hulls.set(g.uuid, h);
  }
  return h;
}

export function addOutlines(root: THREE.Object3D, worldThickness: number) {
  const list: THREE.Mesh[] = [];
  root.traverse((o) => { if ((o as THREE.Mesh).isMesh && !(o as THREE.InstancedMesh).isInstancedMesh && !o.userData.noOutline) list.push(o as THREE.Mesh); });
  const s = new THREE.Vector3();
  for (const m of list) {
    m.getWorldScale(s);
    const t = worldThickness / ((Math.abs(s.x) + Math.abs(s.y) + Math.abs(s.z)) / 3);
    const base = (m.material as THREE.MeshToonMaterial).color ?? new THREE.Color(0x333333);
    const col = new THREE.Color(base).multiplyScalar(0.32).lerp(new THREE.Color(0x2a2230), 0.45);
    const hm = new THREE.MeshBasicMaterial({ color: col, side: THREE.BackSide });
    hm.onBeforeCompile = (sh) => { sh.vertexShader = sh.vertexShader.replace("#include <begin_vertex>", `#include <begin_vertex>\ntransformed += normalize(normal) * ${t.toFixed(5)};`); };
    hm.customProgramCacheKey = () => t.toFixed(5);
    const hull = new THREE.Mesh(hullGeometry(m.geometry), hm);
    hull.userData.noOutline = true;
    hull.castShadow = false; hull.receiveShadow = false;
    m.add(hull);
  }
}
