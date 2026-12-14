// 本地存档：岛上有什么、在造什么、记忆、聊天。存在 localStorage（桌面壳里也一样），格式改了就清掉重来。
import type { Creation } from "./spec.ts";
import type { Kind } from "./characters.ts";
import type { Rules } from "./rules.ts";

export interface Built { id: number; creation: Creation; at: [number, number, number]; placed: number; day?: string; by?: "me" | "him" | "gift"; said?: string; seen?: boolean; tryLine?: string } // at：x, z, 朝向；day 哪天开造；by 谁的主意（主人让造的、他自己、送主人的礼物）；said 主人当时的原话；seen 造好后主人来看过了；tryLine 他第一次试用时说的（AI 写）
export interface Step { title: string; idea: string; where?: string; creation?: Creation; at?: [number, number]; builtId?: number }
export interface Goal { text: string; steps: Step[]; by?: "me" | "him"; said?: string } // said：主人的原话
export interface Msg { who: "me" | "him"; text: string }
export interface Save {
  v: 4;
  name: string;
  built: Built[];
  home: number | null; // 住在哪个造物里（帐篷、房子）
  goal: Goal | null;
  queue: { text: string; said?: string; goal?: Goal }[]; // 主人说了、还没轮到的目标（said 主人原话；goal：做到一半被插队放回来的，接着做）
  budget: number; // 攒下的干活力气：1 = 能装一件
  memory: { summary: string; diary: { day: string; text: string; gift?: string }[] };
  today: { day: string; events: string[]; first: number; last: number; done?: boolean }; // done：今天的日记写过了 // first / last：今天电脑开着的最早、最晚时刻（小时）
  chat: Msg[];
  note: { text: string; gift?: number } | null; // 早上留给主人的纸条（还没看）
  nextId: number;
  bag?: Built[]; // 主人收起来的东西，随时能再摆出来
  kind: Kind; // 选的是哪个角色
  bond: number; // 亲密度（不给玩家看）：按天累计，有每日上限，戳他不会掉
  bondDay: { day: string; n: number };
  rules?: Partial<Rules>; // 主人改过的默认（几点睡、快慢、端茶、主动找你、礼物），没改的按 RULES
  resting?: boolean; // 主人让先别干了：停工，直到说接着干
  greetDay?: string; // 哪天跑出来打过招呼了
  wishAt?: number; // 主人上次给心愿的时间（毫秒）
  stats: { pokes: number; strikes: number; makeups: number; pets: number; teas: number }; // 今天：戳了几下、罢工几次、哄好几次、摸头几次、接了几杯茶
}
const KEY = "di_save";
export const dayKey = (d = new Date()) => `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;

export function load(fresh: () => Save): Save {
  try { const s = JSON.parse(localStorage.getItem(KEY) ?? "null"); if (s?.v === 4) return s; } catch {}
  return fresh();
}
export function store(s: Save) { localStorage.setItem(KEY, JSON.stringify(s)); }
export function wipe() { localStorage.removeItem(KEY); }
/** 存档里选的角色（建居民时 Brain 还没起来，先看一眼） */
export function savedKind(): unknown { try { return JSON.parse(localStorage.getItem(KEY) ?? "null")?.kind; } catch { return undefined; } }
