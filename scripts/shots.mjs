// 截目标图：node scripts/shots.mjs <端口> <输出目录> <组合...>，组合写成 style:time[:desk]
import { chromium } from "playwright";
const [port, out, ...combos] = process.argv.slice(2);
const b = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
for (const c of combos) {
  const [style, time, desk] = c.split(":");
  const vp = desk ? { width: 1920, height: 1080 } : { width: 1200, height: 900 };
  const p = await b.newPage({ viewport: vp, deviceScaleFactor: 1 });
  const errs = [];
  p.on("pageerror", (e) => errs.push(String(e)));
  p.on("console", (m) => { if (m.type() === "error") errs.push(m.text()); });
  await p.goto(`http://127.0.0.1:${port}/?style=${style}&time=${time}${desk ? `&desk=${desk}` : ""}`);
  try { await p.waitForFunction(() => window.__ready, null, { timeout: 120000 }); } catch { console.log(c, "没画出来", errs.join(" | ")); await p.close(); continue; }
  await p.waitForTimeout(300);
  await p.screenshot({ path: `${out}/${c.replaceAll(":", "-")}.png` });
  console.log(c, errs.length ? errs.join(" | ") : "ok");
  await p.close();
}
await b.close();
