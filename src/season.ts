// 季节：按电脑的月份走（3～5 春、6～8 夏、9～11 秋、12～2 冬）。只换岛上风景（草地、树、花）的颜色和飘落的东西，
// 小鹿造的东西保持原色。S 是风景用的颜色，建岛前 setSeason 一次。
import { P } from "./palette.ts";

export type Season = "spring" | "summer" | "autumn" | "winter";
export function seasonOf(d: Date): Season {
  const m = d.getMonth() + 1;
  return m >= 3 && m <= 5 ? "spring" : m <= 8 && m >= 6 ? "summer" : m >= 9 && m <= 11 ? "autumn" : "winter";
}

interface Look { grass: number; grassLight: number; grassDeep: number; grassEdge: number; sand: number; sandDeep: number; leaf: number; leafLight: number; leafDeep: number; pine: number; tuft: number[]; flowers: number[]; flowerN: number; tuftN: number; snow: boolean; blossom?: number[] }
const BASE: Look = {
  grass: P.grass, grassLight: P.grassLight, grassDeep: P.grassDeep, grassEdge: P.grassEdge,
  sand: P.sand, sandDeep: P.sandDeep,
  leaf: P.leaf, leafLight: P.leafLight, leafDeep: P.leafDeep, pine: P.pine,
  tuft: [P.grass, P.grassDeep, P.leafLight, P.grassLight],
  flowers: [P.flowerA, P.flowerB, P.flowerC, P.flowerD],
  flowerN: 90, tuftN: 560,
  snow: false,
};
const LOOK: Record<Season, Partial<Look>> = {
  // 春：浅一点的嫩绿，浅色那两棵整棵开成樱花，花多
  spring: { grassLight: 0xa8dc78, blossom: [0xf6c4d2, 0xfcdbe4, 0xeaa9bf], tuft: [P.grass, P.grassLight, 0xa8dc78, P.grassDeep], flowers: [P.flowerA, 0xffc2d4, P.flowerC, P.flowerB], flowerN: 130 },
  summer: {},
  // 秋：树变橙、金、砖红，草地偏黄，地上的「花」换成落叶的颜色
  autumn: {
    grass: 0x9dbb5c, grassLight: 0xc5cd6c, grassDeep: 0x7f9a4c, grassEdge: 0x6e8845,
    leaf: 0xea9a43, leafLight: 0xf4c457, leafDeep: 0xc9633c,
    tuft: [0x9dbb5c, 0xb5c464, 0x8aa651, 0xc9c26a], flowers: [0xe9823f, 0xf2b84b, 0xd2603a, 0xe9a35a], flowerN: 110,
  },
  // 冬：地上一层雪，树冠和松树顶上积雪（props 里加雪帽），草只露几丛，没有花
  winter: {
    grass: 0xeef3f9, grassLight: 0xffffff, grassDeep: 0xd8e2ee, grassEdge: 0xc3d0e1,
    sand: 0xf2ead8, sandDeep: 0xe4d6b8,
    tuft: [0x8fae86, 0x7f9f7c, 0x9cb88f], flowerN: 0, tuftN: 140, snow: true,
  },
};

export let season: Season = "summer";
export const S: Look = { ...BASE };
export function setSeason(s: Season) { season = s; Object.assign(S, BASE, LOOK[s]); }
