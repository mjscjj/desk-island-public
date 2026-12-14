// 美术规范：色板。场景、居民、AI 造物只能用这里的颜色（docs/art.md）。
export const P = {
  grassLight: 0x9bd36f, grass: 0x78bd5e, grassDeep: 0x5a9e50, grassEdge: 0x4b8a4a,
  sand: 0xf3dea9, sandDeep: 0xe2c38a,
  soil1: 0xb07a4f, soil2: 0x93603f, soil3: 0x774a33, stone: 0xa39a8c, stoneDeep: 0x857b70, stoneLight: 0xdcd5c6,
  water: 0x7fd6da, waterDeep: 0x48aac4,
  wood: 0xcf915e, woodDeep: 0x9c6640, wall: 0xf7ecd6, roof: 0xe56a50, roofDeep: 0xc4513f,
  leaf: 0x66b45d, leafLight: 0x8ccc68, leafDeep: 0x418d52, pine: 0x3f8a64,
  clothPink: 0xf4b3b5, clothBlue: 0x86b8ea, clothWhite: 0xfbf7ef, clothYellow: 0xffd36b,
  metal: 0xaab4c0, red: 0xe5554b, glow: 0xffd27a, cream: 0xfff4dd,
  fur: 0xd99b62, furDeep: 0xb97a48, belly: 0xf7e4c8, antler: 0xf1dfb6, ink: 0x2c2933, blush: 0xf5a1a0,
  flowerA: 0xffffff, flowerB: 0xffd84d, flowerC: 0xff9fb6, flowerD: 0xb8a2ff,
} as const;
export type Color = keyof typeof P;

export type TimeOfDay = "day" | "dusk" | "night";
export const LIGHT: Record<TimeOfDay, { sun: number; sunI: number; sunDir: [number, number, number]; sky: number; ground: number; hemiI: number; glow: number; tint: number }> = {
  day: { sun: 0xfff3df, sunI: 2.4, sunDir: [-6, 10, 5], sky: 0xd6ecff, ground: 0x9a8a68, hemiI: 1.25, glow: 0, tint: 0xffffff },
  dusk: { sun: 0xffa772, sunI: 2.3, sunDir: [-9, 4, 3], sky: 0xffc7a6, ground: 0x6b5276, hemiI: 1.05, glow: 0.55, tint: 0xfff0e6 },
  night: { sun: 0x8fa8ff, sunI: 0.55, sunDir: [5, 8, -4], sky: 0x34437a, ground: 0x151829, hemiI: 0.42, glow: 1, tint: 0xd8e0ff },
};
