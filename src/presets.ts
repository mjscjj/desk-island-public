// 写好的造物：开局的帐篷、第一个目标「给自己盖个家」要造的东西，以及给 AI 看画风的例子。都只用零件库。
import type { Creation } from "./spec.ts";

export const TENT: Creation = { name: "小帐篷", door: [0, 0.9], uses: [{ kind: "sit", at: [0.75, 1.05], y: 0, face: 120 }], parts: [
  { shape: "prism", size: [1.5, 1.15, 1.6], pos: [0, 0.575, 0], mat: "cloth", color: "clothBlue" },
  { shape: "prism", size: [0.62, 0.62, 0.06], pos: [0, 0.31, 0.79], mat: "cloth", color: "ink" },
  { shape: "cyl", size: [0.05, 0.4, 0.05], pos: [0, 1.3, 0.7], mat: "wood", color: "woodDeep" },
  { shape: "box", size: [0.26, 0.16, 0.02], pos: [0.13, 1.42, 0.7], mat: "cloth", color: "clothYellow" },
  { shape: "ring", size: [0.6, 0.6, 0.1], pos: [1.15, 0.05, 0.55], rot: [90, 0, 0], mat: "stone", color: "stone" },
  { shape: "cone", size: [0.24, 0.3, 0.24], pos: [1.15, 0.15, 0.55], mat: "glow", color: "glow" },
] };

export const HOUSE: Creation = { name: "小木屋", door: [-0.35, 1.45], smoke: [0.55, 2.85, -0.35], uses: [{ kind: "sit", at: [-0.35, 1.2], y: 0.29, face: 0 }], parts: [
  { shape: "box", size: [2.3, 0.28, 1.95], pos: [0, 0.14, 0], mat: "stone", color: "stoneLight" },
  { shape: "box", size: [2.0, 1.35, 1.6], pos: [0, 0.95, 0], mat: "wood", color: "wall" },
  { shape: "box", size: [0.5, 0.85, 0.12], pos: [-0.35, 0.72, 0.82], mat: "wood", color: "woodDeep" },
  { shape: "ball", size: [0.07, 0.07, 0.07], pos: [-0.17, 0.74, 0.9], mat: "metal", color: "clothYellow" },
  { shape: "box", size: [0.7, 0.14, 0.45], pos: [-0.35, 0.22, 1.1], mat: "stone", color: "stoneLight" },
  { shape: "box", size: [0.5, 0.5, 0.1], pos: [0.45, 1.0, 0.81], mat: "wood", color: "woodDeep" },
  { shape: "box", size: [0.36, 0.36, 0.12], pos: [0.45, 1.0, 0.82], mat: "glow", color: "glow" },
  { shape: "box", size: [0.62, 0.12, 0.26], pos: [0.45, 0.66, 0.89], mat: "wood", color: "wood" },
  { shape: "ball", size: [0.12, 0.12, 0.12], pos: [0.28, 0.76, 0.93], mat: "cloth", color: "flowerC" },
  { shape: "ball", size: [0.12, 0.12, 0.12], pos: [0.45, 0.76, 0.93], mat: "cloth", color: "flowerB" },
  { shape: "ball", size: [0.12, 0.12, 0.12], pos: [0.62, 0.76, 0.93], mat: "cloth", color: "flowerA" },
  { shape: "box", size: [0.5, 0.5, 0.1], pos: [1.01, 1.0, 0.1], rot: [0, 90, 0], mat: "wood", color: "woodDeep" },
  { shape: "box", size: [0.36, 0.36, 0.12], pos: [1.02, 1.0, 0.1], rot: [0, 90, 0], mat: "glow", color: "glow" },
  { shape: "box", size: [0.62, 0.12, 0.26], pos: [1.09, 0.66, 0.1], rot: [0, 90, 0], mat: "wood", color: "wood" },
  { shape: "prism", size: [2.75, 1.05, 2.15], pos: [0, 2.12, 0], mat: "wood", color: "roof" },
  { shape: "ball", size: [0.26, 0.26, 0.1], pos: [0, 2.0, 1.07], mat: "glow", color: "glow" },
  { shape: "box", size: [0.34, 0.75, 0.34], pos: [0.55, 2.4, -0.35], mat: "stone", color: "stoneLight" },
  { shape: "box", size: [0.42, 0.12, 0.42], pos: [0.55, 2.79, -0.35], mat: "stone", color: "stone" },
] };

export const MAILBOX: Creation = { name: "信箱", mail: true, parts: [
  { shape: "cyl", size: [0.1, 0.8, 0.12], pos: [0, 0.4, 0], mat: "wood", color: "woodDeep" },
  { shape: "box", size: [0.34, 0.3, 0.46], pos: [0, 0.92, 0], mat: "metal", color: "clothBlue" },
  { shape: "cyl", size: [0.34, 0.46, 0.34], pos: [0, 1.07, 0], rot: [90, 0, 0], mat: "metal", color: "clothBlue" },
  { shape: "box", size: [0.04, 0.3, 0.12], pos: [0.19, 1.12, -0.08], mat: "cloth", color: "red" },
] };

export const LANTERN: Creation = { name: "路灯", parts: [
  { shape: "cyl", size: [0.08, 1.0, 0.1], pos: [0, 0.5, 0], mat: "wood", color: "woodDeep" },
  { shape: "box", size: [0.26, 0.3, 0.26], pos: [0, 1.1, 0], mat: "glow", color: "glow" },
  { shape: "cone", size: [0.4, 0.2, 0.4], pos: [0, 1.34, 0], mat: "metal", color: "roofDeep" },
] };

// 给 AI 看的画风例子
export const MUSHROOM: Creation = { name: "蘑菇灯", parts: [
  { shape: "cyl", size: [0.32, 0.7, 0.42], pos: [0, 0.35, 0], mat: "wood", color: "cream" },
  { shape: "dome", size: [1.1, 0.42, 1.1], pos: [0, 0.66, 0], mat: "cloth", color: "red" },
  { shape: "ball", size: [0.16, 0.08, 0.16], pos: [0.22, 1.02, 0.18], mat: "cloth", color: "cream" },
  { shape: "ball", size: [0.13, 0.07, 0.13], pos: [-0.25, 0.98, 0.1], mat: "cloth", color: "cream" },
  { shape: "ball", size: [0.22, 0.22, 0.22], pos: [0, 0.5, 0.26], mat: "glow", color: "glow" },
  { shape: "ring", size: [0.5, 0.5, 0.05], pos: [0, 0.08, 0], rot: [90, 0, 0], mat: "stone", color: "stoneLight" },
] };
const HUB = { center: [0, 1.4, 0.64] as [number, number, number], axis: [0, 0, 1] as [number, number, number], speed: 1.2 };
export const WINDMILL: Creation = { name: "小风车", parts: [
  { shape: "cyl", size: [0.7, 1.5, 1.05], pos: [0, 0.75, 0], mat: "stone", color: "stoneLight" },
  { shape: "box", size: [0.34, 0.5, 0.08], pos: [0, 0.3, 0.46], mat: "wood", color: "woodDeep" },
  { shape: "cone", size: [1.05, 0.7, 1.05], pos: [0, 1.85, 0], mat: "wood", color: "roof" },
  { shape: "cyl", size: [0.1, 0.35, 0.1], pos: [0, 1.4, 0.48], rot: [90, 0, 0], mat: "wood", color: "woodDeep" },
  { shape: "box", size: [0.22, 1.3, 0.04], pos: [0, 1.95, 0.64], mat: "cloth", color: "clothWhite", spin: HUB },
  { shape: "box", size: [1.3, 0.22, 0.04], pos: [0, 1.4, 0.66], mat: "cloth", color: "clothWhite", spin: HUB },
  { shape: "box", size: [0.22, 1.3, 0.04], pos: [0, 0.85, 0.64], mat: "cloth", color: "clothWhite", spin: HUB },
  { shape: "box", size: [1.3, 0.22, 0.04], pos: [0, 1.4, 0.62], mat: "cloth", color: "clothWhite", spin: HUB },
] };

// 第一个目标：自带，不花 AI。at 是岛上的位置 [x, z]，相对房子摆
export const FIRST_GOAL = {
  text: "给自己盖个家",
  steps: [
    { title: "小木屋", idea: "能住的小木屋，红屋顶、带烟囱和花窗台", creation: HOUSE, at: [-1.3, -1.7] as [number, number] },
    { title: "信箱", idea: "门口的蓝色信箱，给主人留纸条用", creation: MAILBOX, at: [-1.25, 0.35] as [number, number] },
    { title: "门口的路灯", idea: "夜里照着回家的路", creation: LANTERN, at: [-0.05, -0.6] as [number, number] },
  ],
};

export const BENCH: Creation = { name: "看海的长椅", uses: [{ kind: "sit", at: [-0.3, 0.05], y: 0.47, face: 0 }, { kind: "sit", at: [0.3, 0.05], y: 0.47, face: 0 }], parts: [
  { shape: "box", size: [0.12, 0.42, 0.4], pos: [-0.55, 0.21, 0], mat: "stone", color: "stone" },
  { shape: "box", size: [0.12, 0.42, 0.4], pos: [0.55, 0.21, 0], mat: "stone", color: "stone" },
  { shape: "box", size: [1.3, 0.1, 0.42], pos: [0, 0.47, 0], mat: "wood", color: "wood" },
  { shape: "box", size: [1.3, 0.3, 0.08], pos: [0, 0.72, -0.2], rot: [-12, 0, 0], mat: "wood", color: "wood" },
] };
const BAR = { center: [0, 2.26, 0] as [number, number, number], axis: [1, 0, 0] as [number, number, number], speed: 1.6, swing: 0.6 };
export const SWING: Creation = { name: "小秋千", uses: [{ kind: "swing", at: [0, 0], y: 0.5, face: 0 }], parts: [
  { shape: "cyl", size: [0.12, 2.3, 0.14], pos: [-0.85, 1.15, 0], rot: [0, 0, -6], mat: "wood", color: "woodDeep" },
  { shape: "cyl", size: [0.12, 2.3, 0.14], pos: [0.85, 1.15, 0], rot: [0, 0, 6], mat: "wood", color: "woodDeep" },
  { shape: "cyl", size: [0.1, 1.95, 0.1], pos: [0, 2.26, 0], rot: [0, 0, 90], mat: "wood", color: "wood" },
  { shape: "cyl", size: [0.025, 1.74, 0.025], pos: [-0.4, 1.4, 0], mat: "cloth", color: "cream", spin: BAR },
  { shape: "cyl", size: [0.025, 1.74, 0.025], pos: [0.4, 1.4, 0], mat: "cloth", color: "cream", spin: BAR },
  { shape: "box", size: [0.9, 0.07, 0.36], pos: [0, 0.52, 0], mat: "wood", color: "clothPink", spin: BAR },
  { shape: "ball", size: [0.14, 0.14, 0.14], pos: [-0.4, 2.3, 0.06], mat: "cloth", color: "flowerA" },
] };
