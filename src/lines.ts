// 即时台词：戳、摸、哄、招手这些马上要说的话，按角色放在 content/lines/*.json，不花钱、不卡。
// 一个键可以是一组句子，也可以按亲密度分档（"0"、"2"…：取不超过当前档的最高一档）。同一会话里尽量不重复。
import deer from "../content/lines/deer.json";
import cat from "../content/lines/cat.json";
import bear from "../content/lines/bear.json";
import bunny from "../content/lines/bunny.json";
import fox from "../content/lines/fox.json";
import penguin from "../content/lines/penguin.json";
import type { Kind } from "./resident.ts";

type Pool = string[] | Record<string, string[]>;
const BOOK: Record<Kind, Record<string, Pool>> = { deer, cat, bear, bunny, fox, penguin };

// 脾气（默认值）：戳一下扣多少耐心（干活时 / 闲着时）、赌气多久、赌气时身子转开多少、熟了会不会偷看、第一下就嫌弃、
// 赌气的样子（cross 抱胳膊扭头、back 背过身、sleep 躺倒睡着、hop 气鼓鼓原地蹦、fake 装睡、sign 举牌子）、被戳先装没看见（ignore）、反应慢半拍（slow）
export type SulkStyle = "cross" | "back" | "sleep" | "hop" | "fake" | "sign";
export interface Temper { costWork: number; costIdle: number; sulk: number; turn: number; peek: boolean; disdain: boolean; style: SulkStyle; ignore: boolean; slow: boolean }
const T = (t: Partial<Temper>): Temper => ({ costWork: 0.35, costIdle: 0.25, sulk: 12, turn: 0.6, peek: false, disdain: false, style: "cross", ignore: false, slow: false, ...t });
export const TEMPER: Record<Kind, Temper> = {
  deer: T({ peek: true }),
  cat: T({ costWork: 0.42, costIdle: 0.3, sulk: 11, turn: Math.PI * 0.85, disdain: true, style: "back" }),
  bear: T({ costWork: 0.22, costIdle: 0.16, sulk: 14, turn: 0, style: "sleep", slow: true }),
  bunny: T({ costWork: 0.5, costIdle: 0.36, sulk: 9, turn: 0.4, style: "hop" }),
  fox: T({ costWork: 0.32, costIdle: 0.24, sulk: 12, turn: 0.3, style: "fake", ignore: true }),
  penguin: T({ costWork: 0.38, costIdle: 0.28, sulk: 12, turn: 0, style: "sign" }),
};

export class Lines {
  private used = new Set<string>();
  constructor(readonly kind: Kind) {}
  private pool(key: string, tier: number): string[] {
    const [k, sub] = key.split(".");
    const p = BOOK[this.kind][k];
    if (!p) return [];
    if (Array.isArray(p)) return p;
    if (sub) return p[sub] ?? [];
    const tiers = Object.keys(p).map(Number).filter((n) => !isNaN(n) && n <= tier).sort((a, b) => b - a);
    return p[String(tiers[0] ?? 0)] ?? [];
  }
  /** 从这几个键的句子里挑一句（前面的键是贴着情境的，优先）；vars 换掉 {step}、{name} 这类 */
  pick(keys: string[], tier = 0, vars: Record<string, string | number> = {}): string {
    const fill = (s: string) => s.replace(/\{(\w+)\}/g, (_, v) => String(vars[v] ?? ""));
    const ok = (s: string) => !/\{(\w+)\}/.test(s) || [...s.matchAll(/\{(\w+)\}/g)].every((m) => vars[m[1]] !== undefined && vars[m[1]] !== null && vars[m[1]] !== "");
    const all = keys.flatMap((k) => this.pool(k, tier).filter(ok).map((s) => ({ k, s })));
    if (!all.length) return "";
    // 情境句（第一个键）一半机会优先
    const first = all.filter((x) => x.k === keys[0]);
    let cand = keys.length > 1 && first.length && Math.random() < 0.5 ? first : all;
    let fresh = cand.filter((x) => !this.used.has(x.s));
    if (!fresh.length) { for (const x of cand) this.used.delete(x.s); fresh = cand; }
    const p = fresh[Math.floor(Math.random() * fresh.length)];
    this.used.add(p.s);
    return fill(p.s);
  }
}
