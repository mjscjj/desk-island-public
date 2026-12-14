// 录一段：node scripts/record.mjs <端口> <输出目录> <秒数> <参数串> [宽] [高] [快放倍数]，按 30 帧一帧帧推，存 png
// 环境变量 PRE=某个 js 文件：开录前先在页面里跑一下（摆场景、叫他去干什么），WARM=秒：开录前先快进几秒
import { chromium } from "playwright";
const [port, out, secs, params, w = "1200", h = "900", stride = "1"] = process.argv.slice(2);
const b = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
const p = await b.newPage({ viewport: { width: +w, height: +h }, deviceScaleFactor: 1 });
p.on("pageerror", (e) => console.log("err", String(e)));
await p.goto(`http://127.0.0.1:${port}/?capture&${params}`);
await p.waitForFunction(() => window.__ready, null, { timeout: 120000 });
import { readFileSync } from "node:fs";
if (process.env.PRE) console.log("pre", await p.evaluate(readFileSync(process.env.PRE, "utf8")));
await p.evaluate((n) => { for (let i = 0; i < n; i++) window.__frame(1 / 30, false); }, Math.round(+(process.env.WARM ?? 0) * 30));
const n = Math.round(+secs * 30);
for (let i = 0; i < n; i++) {
  await p.evaluate((k) => { for (let j = 1; j < k; j++) window.__frame(1 / 30, false); window.__frame(1 / 30); }, +stride);
  await p.screenshot({ path: `${out}/f${String(i).padStart(5, "0")}.png` });
  if (i % 60 === 0) console.log(i, "/", n);
}
await b.close();
