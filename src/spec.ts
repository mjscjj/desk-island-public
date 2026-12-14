// 造物规范（不依赖 three，服务端也用）：AI 只能用这些形状、材质、颜色；它给的清单先过 clean() 再造。
import { P, type Color } from "./palette.ts";

export const SHAPES = ["box", "cyl", "cone", "ball", "dome", "capsule", "ring", "prism"] as const;
export type Shape = (typeof SHAPES)[number];
export const MATS = ["wood", "stone", "grass", "cloth", "metal", "glass", "glow", "water"] as const;
export type Mat = (typeof MATS)[number];
type V3 = [number, number, number];
// spin：造好后这件绕 center 沿 axis 转（每秒 speed 弧度），几件写同一个 center 就一起转；不写不转
export interface Spin { center: V3; axis: V3; speed: number; swing?: number } // swing：来回荡（幅度，弧度），不写就一直转
// uses：居民闲着时怎么用它。kind：sit 坐 / fish 钓鱼 / swing 荡秋千 / lie 躺着打盹 / look 站着看风景；at 人在哪（本地 x,z），y 座面高，face 人朝哪（度，0 朝 +z）
export const USES = ["sit", "fish", "swing", "lie", "look"] as const;
export interface Use { kind: (typeof USES)[number]; at: [number, number]; y?: number; face?: number }
export interface Part { shape: Shape; size: V3; pos: V3; rot?: V3; mat: Mat; color: Color; spin?: Spin }
// door：能进去住的门口（本地 x,z），他晚上就回这儿睡；smoke：烟囱口（本地坐标），冒烟
export interface Creation { name: string; parts: Part[]; door?: [number, number]; smoke?: V3; uses?: Use[]; mail?: boolean } // mail：这是信箱，纸条放这里

// 给 AI 看的说明（提示词里直接用）
export const SPEC_TEXT = `坐标：y 朝上，地面 y=0，正面朝 +z（玩家从 +z 那边看）。单位米，居民身高约 1.6。
pos 是零件中心；rot 是绕 x、y、z 的角度（度），可不写。
形状和 size 的意思：
- box 圆角方块 [宽x, 高y, 深z]
- cyl 圆柱 [顶直径, 高, 底直径]（顶底不同就是台形）
- cone 圆锥 [底直径, 高, 不用]
- ball 球/椭球 [x, y, z 三个直径]
- dome 半球（平的一面朝下，pos 是平面中心）[x 直径, 高, z 直径]
- capsule 胶囊（竖着）[直径, 总长, 不用]
- ring 圆环（立在 xy 平面，要平放写 rot [90,0,0]）[外直径, 不用, 管粗]
- prism 两坡屋顶（三角截面，屋脊沿 z）[宽x, 高y, 长z]
材质 mat：${MATS.join(" / ")}（glow 夜里会亮，glass 半透明）
颜色 color 只能用：${Object.keys(P).join(" ")}
可选：spin {center:[x,y,z], axis:[x,y,z], speed:弧度每秒} 造好后绕 center 转，几件写同一个 center 一起转（风车叶、水车）；加 swing:幅度(弧度) 就变成来回荡（秋千的座和绳子，center 写在横梁上）；
door [x,z] 能进去住的门口；smoke [x,y,z] 烟囱口会冒烟；
uses [{kind, at:[x,z], y, face}] 居民闲着时会来用它：sit 坐（y 写座面高）、fish 钓鱼（at 写他坐的地方，face 朝水）、swing 荡秋千（at 写座位，y 座面高）、lie 躺着打盹、look 站着看风景；face 是他朝哪（度，0 朝 +z）。能坐能玩的东西都写上，可以写好几个。`;

const num = (v: unknown, lo: number, hi: number, d: number) => { const n = Number(v); return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : d; };
const v3 = (v: unknown, lo: number, hi: number, d: number): V3 => { const a = Array.isArray(v) ? v : []; return [num(a[0], lo, hi, d), num(a[1], lo, hi, d), num(a[2], lo, hi, d)]; };

/** 把 AI 给的清单收拾成能造的：不认识的形状、材质、颜色换成默认，尺寸和位置限在范围里，最多 40 件，整体落地 */
export function clean(raw: any, maxParts = 40): Creation {
  const parts: Part[] = [];
  for (const p of (Array.isArray(raw?.parts) ? raw.parts : []).slice(0, maxParts)) {
    const shape = SHAPES.includes(p?.shape) ? p.shape : "box";
    const part: Part = {
      shape, size: v3(p?.size, 0.03, 4, 0.3), pos: v3(p?.pos, -3, 5, 0),
      mat: MATS.includes(p?.mat) ? p.mat : "wood", color: p?.color in P ? p.color : "wood",
    };
    if (Array.isArray(p?.rot)) part.rot = v3(p.rot, -360, 360, 0);
    if (p?.spin && Array.isArray(p.spin.center)) part.spin = { center: v3(p.spin.center, -3, 5, 0), axis: v3(p.spin.axis, -1, 1, 0), speed: num(p.spin.speed, -6, 6, 1), ...(p.spin.swing ? { swing: num(p.spin.swing, 0, 1.2, 0.4) } : {}) };
    if (part.spin && !part.spin.axis.some((x) => x)) part.spin.axis = [0, 0, 1];
    parts.push(part);
  }
  // 最低的零件贴地
  const low0 = Math.min(...parts.map((p) => p.pos[1] - (p.shape === "dome" ? 0 : p.shape === "ring" ? p.size[0] / 2 : p.size[1] / 2)));
  const low = Number.isFinite(low0) && Math.abs(low0) > 0.01 ? low0 : 0;
  if (low) for (const p of parts) { p.pos[1] -= low; if (p.spin) p.spin.center[1] -= low; }
  const c: Creation = { name: String(raw?.name ?? "小东西").slice(0, 20), parts };
  if (Array.isArray(raw?.door)) c.door = [num(raw.door[0], -3, 3, 0), num(raw.door[1], -3, 3, 1)];
  if (Array.isArray(raw?.smoke)) c.smoke = v3(raw.smoke, -3, 6, 0);
  const uses = (Array.isArray(raw?.uses) ? raw.uses : []).filter((u: any) => USES.includes(u?.kind) && Array.isArray(u.at)).slice(0, 4)
    .map((u: any): Use => ({ kind: u.kind, at: [num(u.at[0], -3, 3, 0), num(u.at[1], -3, 3, 0)], y: Math.max(0, num(u.y, 0, 3, 0) - low), face: num(u.face, -360, 360, 0) }));
  if (uses.length) c.uses = uses;
  return c;
}

/** 高度 */
export function tall(c: Creation) { return Math.max(0.3, ...c.parts.map((p) => p.pos[1] + p.size[1] / 2)); }

/** 占地半径（从中心算） */
export function footprint(c: Creation) {
  let r = 0.3;
  for (const p of c.parts) r = Math.max(r, Math.hypot(p.pos[0], p.pos[2]) + Math.max(p.size[0], p.size[2]) / 2);
  return Math.min(r, 3);
}

/** 太大的整体等比缩小，占地半径不超过 maxR（岛直径只有 11 米） */
export function fit(c: Creation, maxR: number): Creation {
  const k = maxR / footprint(c);
  if (k >= 1) return c;
  const m = (v: [number, number, number]) => v.map((x) => +(x * k).toFixed(3)) as [number, number, number];
  return { ...c, parts: c.parts.map((p) => ({ ...p, size: m(p.size), pos: m(p.pos), ...(p.spin ? { spin: { ...p.spin, center: m(p.spin.center) } } : {}) })), ...(c.door ? { door: [c.door[0] * k, c.door[1] * k] as [number, number] } : {}), ...(c.smoke ? { smoke: m(c.smoke) } : {}), ...(c.uses ? { uses: c.uses.map((u) => ({ ...u, at: [u.at[0] * k, u.at[1] * k] as [number, number], y: (u.y ?? 0) * k })) } : {}) };
}
