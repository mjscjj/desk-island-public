// 走查：node scripts/walk.mjs <网址> <输出目录> '<步骤 JSON>'
// 步骤：{"adv": 秒}（按 1/30 秒一帧往前推）、{"shot": "名字"}、{"chat": "话"}（等他回完）、{"open": true}、{"until": "js 表达式", "max": 秒}、{"eval": "js"}
import { chromium } from "playwright";
const [url, out, stepsJson, w = "1200", h = "900"] = process.argv.slice(2);
const steps = JSON.parse(stepsJson);
const b = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
const p = await b.newPage({ viewport: { width: +w, height: +h } });
p.on("pageerror", (e) => console.log("页面报错", String(e)));
p.on("console", (m) => { if (m.type() === "error" || m.type() === "warning") console.log("console", m.text()); });
await p.goto(url);
await p.waitForFunction(() => window.__ready, null, { timeout: 120000 });
await p.evaluate(() => { for (let i = 0; i < 3; i++) window.__frame(1 / 30); });
const adv = (s) => p.evaluate((n) => { for (let i = 0; i < n; i++) window.__frame(1 / 30, false); }, Math.round(s * 30)); // 快进时不画
const status = () => p.evaluate(() => { const b = window.__brain; const pr = b.progress(); return `${pr ? `${pr.goal} | ${pr.step} ${pr.placed}/${pr.parts}` : "无目标"} | thinking=${b.thinking} budget=${b.s.budget.toFixed(2)} queue=${JSON.stringify(b.s.queue)}`; });
for (const st of steps) {
  if (st.adv) await adv(st.adv);
  if (st.shot) { await p.evaluate(() => window.__frame(0)); await p.screenshot({ path: `${out}/${st.shot}.png`, timeout: 180000 }); console.log("截图", st.shot, "|", await status()); }
  if (st.open) await p.evaluate(() => window.__ui.open());
  if (st.eval) console.log("eval", JSON.stringify(await p.evaluate(st.eval)));
  if (st.chat) {
    await p.evaluate(() => window.__ui.open());
    await p.fill(".pop input", st.chat); await p.press(".pop input", "Enter");
    const t0 = Date.now();
    while (Date.now() - t0 < 90000) { await adv(0.2); if (await p.evaluate(() => !document.querySelector(".said-wait"))) break; await p.waitForTimeout(400); }
    console.log("聊天", st.chat, "→", await p.evaluate(() => window.__brain.s.chat.slice(-1)[0]?.text));
  }
  if (st.until) {
    const t0 = Date.now(); let ok = false;
    while (Date.now() - t0 < (st.max ?? 120) * 1000) { await adv(st.step ?? 1); if ((ok = await p.evaluate(st.until))) break; await p.waitForTimeout(st.real ?? 0); }
    console.log("等", st.until, ok ? "到了" : "超时", "|", await status());
  }
}
await b.close();
