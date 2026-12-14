// 造物画廊：让 AI 按一串想法各造一个，单独摆在岛上拍下来，拼成一张图，用来看 AI 造得好不好看。
// node scripts/gallery.mjs <页面端口> <输出目录> [想法文件，一行一个，格式「名字｜样子」]
import { chromium } from "playwright";
import { readFileSync, writeFileSync, mkdirSync, existsSync } from "node:fs";
import { execFileSync } from "node:child_process";
const [port, out, file] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const ideas = (file ? readFileSync(file, "utf8") : `海边小咖啡馆｜蓝白条纹遮阳棚、小吧台、门口一张小圆桌
钓鱼小码头｜木板码头伸进水里，尽头有个小木墩和一根鱼竿
秋千｜木架子上挂一个秋千，旁边一丛花
小灯塔｜红白条纹的小灯塔，顶上的灯夜里会亮
蘑菇小屋｜大红蘑菇做的小房子，能进去住
花架拱门｜木头拱门上爬满花
小温室｜玻璃小温室，里面有几盆绿植
星星观测台｜小木台子上一架望远镜，旁边一盏小灯
面包窑｜圆顶石头烤炉，烟囱冒烟，旁边堆着柴
小摩天轮｜很小的彩色摩天轮，会转`).trim().split("\n").map((l) => l.split("｜"));
const api = `http://127.0.0.1:${port}/api/make`;
// 1. 并发 5 个让 AI 造
const made = await Promise.all(ideas.map(async ([title, idea], i) => {
  const f = `${out}/${i}.json`;
  if (existsSync(f)) return JSON.parse(readFileSync(f, "utf8"));
  await new Promise((r) => setTimeout(r, (i % 5) * 200 + Math.floor(i / 5) * 50000));
  const r = await fetch(api, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ goal: title, title, idea }) });
  const c = await r.json(); writeFileSync(f, JSON.stringify(c)); console.log("造好", i, title, c.parts?.length); return c;
}));
// 2. 一个个摆在空岛前面拍
const b = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
const p = await b.newPage({ viewport: { width: 1200, height: 900 } });
await p.goto(`http://127.0.0.1:${port}/?capture&time=day&seed=/shots/fixtures/empty.json`);
await p.waitForFunction(() => window.__ready, null, { timeout: 120000 });
const shots = [];
for (let i = 0; i < made.length; i++) {
  const clip = await p.evaluate((c) => {
    const br = window.__brain, w = br.world;
    for (const id of [...w.sites.keys()]) if (id >= 1000) w.remove(id);
    const built = { id: 1000, creation: c, at: [1.9, 1.5, br.face], placed: c.parts.length };
    w.place(built);
    br.life.spawn(new (br.life.door.constructor)(3.6, 0, 1.0)); br.life.setSite(null);
    for (let k = 0; k < 4; k++) window.__frame(1 / 30, false);
    const [x0, y0, x1, y1] = w.rect(1.9, 1.5, 1.6, 2.8);
    const W = innerWidth, H = innerHeight;
    return { x: Math.max(0, (x0 + 1) / 2 * W - 20), y: Math.max(0, (1 - y1) / 2 * H - 20), width: (x1 - x0) / 2 * W + 40, height: (y1 - y0) / 2 * H + 40 };
  }, made[i]);
  await p.evaluate(() => window.__frame(0));
  const f = `${out}/${i}.png`; await p.screenshot({ path: f, clip: { x: Math.round(clip.x), y: Math.round(clip.y), width: 360, height: 360 } }); shots.push(f);
}
await b.close();
// 3. 拼图（5 列，按想法顺序）
const ff = process.env.FFMPEG ?? "ffmpeg";
const inputs = shots.flatMap((f) => ["-i", f]);
const cols = 5, rows = Math.ceil(shots.length / cols);
const layout = shots.map((_, i) => `${(i % cols) * 360}_${Math.floor(i / cols) * 360}`).join("|");
execFileSync(ff, ["-y", "-loglevel", "error", ...inputs, "-filter_complex", `${shots.map((_, i) => `[${i}]`).join("")}xstack=inputs=${shots.length}:layout=${layout}:fill=white`, `${out}/sheet.png`]);
console.log("拼好", `${out}/sheet.png`, made.map((c, i) => `${i}:${c.name}(${c.parts?.length})`).join(" "));
