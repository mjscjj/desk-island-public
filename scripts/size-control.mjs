// 本地回放：node scripts/size-control.mjs 5291。按住滑杆时关设置、切出窗口。
import assert from "node:assert/strict";
import { chromium } from "playwright";

const port = Number(process.argv[2] ?? 5173);
const browser = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
try {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  await page.route("**/api/**", r => r.abort());
  await page.goto(`http://127.0.0.1:${port}/?capture&hour=15&weather=clear`);
  const slider = page.getByRole("slider", { name: "小岛大小" });
  const open = async () => {
    await page.waitForFunction(() => window.__ready);
    await page.evaluate(() => { window.__ui.openMenu(160, 380); });
    await page.getByRole("menuitem", { name: "小岛设置" }).tap();
    assert.ok(await slider.isVisible(), "重新打开设置后应能看到滑杆");
    await page.locator(".pop").evaluate(el => Promise.all(el.getAnimations().map(a => a.finished)));
    const box = await slider.boundingBox();
    const ratio = await slider.evaluate(s => (s.valueAsNumber - Number(s.min)) / (Number(s.max) - Number(s.min)));
    const radius = 10.5; // 触屏圆点直径 21 像素
    return { x: box.x + radius + (box.width - 2 * radius) * ratio, y: box.y + box.height / 2 };
  };
  const cdp = await page.context().newCDPSession(page);
  const touch = (type, ...touchPoints) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints });

  // 手指只按住圆点，没有触发 input 或 change，控件也没有焦点。
  await touch("touchStart", await open());
  await page.keyboard.press("Escape");
  await touch("touchEnd");
  assert.ok(!await slider.isVisible());
  const center = await open();
  await touch("touchStart", center);
  await touch("touchMove", { x: center.x - 90, y: center.y });
  await page.waitForFunction(() => window.__camera.zoom === 0.3);
  const value = await slider.inputValue();
  assert.equal(value, "30");
  await page.evaluate(() => window.dispatchEvent(new Event("blur")));
  assert.equal(await page.evaluate(() => localStorage.di_size), value);
  await touch("touchEnd");
  await page.reload();
  await open();
  assert.equal(await slider.inputValue(), value);
  await page.getByRole("button", { name: "恢复到 100%" }).tap();
  assert.equal(await slider.inputValue(), "100");
  assert.equal(await page.evaluate(() => window.__camera.zoom), 1);
  console.log("触屏中断后重开、失焦保存、刷新恢复、复位通过");
} finally {
  await browser.close();
}
