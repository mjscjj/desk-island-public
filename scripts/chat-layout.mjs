// 本地回放：node scripts/chat-layout.mjs 5291。固定台词，不调用 AI。
import assert from "node:assert/strict";
import { chromium } from "playwright";

const port = Number(process.argv[2] ?? 5173);
const browser = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
try {
  for (const [width, height, mode] of [[1000, 632], [1400, 900], [390, 844, "mobile"], [844, 390, "mobile"], [560, 620, "app"]]) {
    const page = await browser.newPage({ viewport: { width, height }, isMobile: mode === "mobile", hasTouch: mode === "mobile" });
    await page.route("**/api/**", r => r.abort());
    await page.goto(`http://127.0.0.1:${port}/?capture&fresh&hour=15&season=winter&weather=clear&pace=5${mode === "app" ? "&app" : ""}`);
    await page.waitForFunction(() => window.__ready);
    const result = await page.evaluate(() => {
      const ui = window.__ui, pop = document.querySelector(".pop"), frame = () => window.__frame(1 / 30, false);
      const text = "这面墙得先立起来，不然屋顶没地方搁，等我装完这一块再说。";
      const box = () => [pop.offsetLeft, pop.offsetTop, pop.offsetWidth, pop.offsetHeight];
      // 冻结角色，单独推进逐字显示。
      function type(line) {
        ui.say(line);
        const positions = new Set();
        for (let i = 0; i <= line.length; i++) {
          ui.line.t0 = performance.now() - i * 45;
          ui.frame();
          positions.add(box().join());
        }
        return positions.size;
      }
      for (let i = 0; i < 300; i++) frame();
      ui.close();
      const short = type(text);
      let overlap = 0, maxStep = 0;
      const sides = new Set();
      let prev = box();
      for (let i = 0; i < 540; i++) {
        if (i % 90 === 0) ui.say(text);
        frame();
        const [x, y, w, h] = box(), a = ui.anchors.deer();
        const gap = Math.max(a.l - x - w, x - a.r, a.top - y - h, y - a.bottom);
        if (gap < 7 || pop.hidden || x < 0 || y < 0 || x + w > innerWidth || y + h > innerHeight) overlap++;
        sides.add(pop.dataset.side);
        maxStep = Math.max(maxStep, Math.hypot(x - prev[0], y - prev[1]));
        prev = [x, y];
      }
      ui.close();
      const reply = text.repeat(5), msg = "小木屋怎么样了？";
      window.__brain.s.chat = [{ who: "him", text: "早呀" }, { who: "me", text: msg }, { who: "him", text: reply }];
      ui.open();
      const long = type(reply), talk = document.querySelector(".talk");
      return { short, long, overlap, sides: sides.size, maxStep, history: talk.textContent === msg + reply, end: talk.scrollHeight - talk.scrollTop - talk.clientHeight };
    });
    console.log(width, height, result);
    assert.equal(result.short, 1);
    assert.equal(result.long, 1);
    assert.equal(result.overlap, 0);
    assert.equal(result.sides, 1);
    assert.ok(result.maxStep < 10);
    assert.ok(result.history && result.end <= 1);
    await page.close();
  }
} finally { await browser.close(); }
