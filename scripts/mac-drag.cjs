// 用 Electron 运行此脚本，参数为应用的 Contents/Resources/app 目录。
// 只向独立的隐藏窗口发送事件，使用临时存档，不接管系统鼠标。
const electron = require("electron");
const { app, BrowserWindow, ipcMain } = electron;
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const vm = require("node:vm");
const assert = require("node:assert/strict");
const root = path.resolve(process.argv[2] ?? ".");
const dir = path.join(root, "electron");
const main = path.join(dir, "main.cjs");
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "desk-drag-"));
console.log("测试临时存档", tmp);
app.setPath("userData", tmp);
app.setActivationPolicy("accessory");
let win;
const errors = [], levels = [];
const bridge = { on(name, handle) {
  ipcMain.on(name, (...args) => {
    try { handle(...args); }
    catch (e) { errors.push(e.stack.split("\n").slice(0, 2).join(" ")); }
  });
} };
function HiddenWindow(opts) {
  win = new BrowserWindow({ ...opts, show: false, focusable: false, backgroundThrottling: false });
  win.showInactive = () => {}; // 测试绝不显示窗口
  const setLevel = win.setAlwaysOnTop.bind(win);
  win.setAlwaysOnTop = (...args) => { setLevel(...args); levels.push(args); };
  const load = win.loadFile.bind(win);
  win.loadFile = file => load(file, { query: { app: "1", capture: "1", hour: "14", weather: "clear", api: "http://127.0.0.1:1/api" } });
  return win;
}
async function test() {
  await app.whenReady();
  vm.runInNewContext(fs.readFileSync(main, "utf8"), {
    __dirname: dir, process, require: name => name === "electron" ? { app, BrowserWindow: HiddenWindow, ipcMain: bridge, screen: electron.screen } : require(name)
  }, { filename: main });
  await new Promise(resolve => setImmediate(resolve));
  const run = js => win.webContents.executeJavaScript(js);
  for (let i = 0; i < 120; i++) {
    if (await run('!!window.__ready')) break;
    await new Promise(resolve => setTimeout(resolve, 100));
  }
  assert.ok(await run('!!window.__ready && !!window.desk'), "应用加载失败");
  const behind = [true, "normal", -1];
  assert.deepEqual(levels.at(-1), behind);
  assert.equal(win.isVisibleOnAllWorkspaces(), false);
  const start = win.getPosition();
  const step = async (label, js) => {
    await run(js);
    await new Promise(resolve => setTimeout(resolve, 120));
    const [x, y] = win.getPosition();
    const delta = [x - start[0], y - start[1]];
    console.log(label, delta, errors.length, errors.at(-1) ?? "");
    return delta;
  };
  const drag = dx => `(() => {
    const c = document.querySelector("#island");
    function send(type, offset) {
      c.dispatchEvent(new PointerEvent(type, { bubbles:true, clientX:220, clientY:395, screenX:700+offset, screenY:500, pointerId:1, buttons:type==="pointerup"?0:1 }));
    }
    send("pointermove", 0); send("pointerdown", 0);
    for (let i=1;i<=12;i++) send("pointermove", i * ${dx} / 12);
    send("pointerup", ${dx});
  })()`;
  const left = await step("岛面左移", drag(-36));
  const back = await step("岛面复位", drag(36));
  const fractional = await step("小数位移", "window.desk.drag(-12.25,-4.875)");
  const restore = await step("小数复位", "window.desk.drag(12.25,4.875)");
  assert.equal(errors.length, 0);
  assert.deepEqual(left, [-36, 0]);
  assert.deepEqual(back, [0, 0]);
  assert.deepEqual(fractional, [-12, -5]);
  assert.deepEqual(restore, [0, 0]);

  // 右边界外拖再松手，窗口和收起后的缩影都应留在这块屏幕内。
  const work = electron.screen.getDisplayMatching(win.getBounds()).workArea;
  await step("拖过右边界", drag(144));
  const edge = win.getBounds();
  assert.equal(edge.x + edge.width, work.x + work.width);

  // 右键不能被当成左键点岛或拖窗口；收起后从缩影再展开。
  const { states, icon } = await run(`(() => {
    const c = document.querySelector("#island"), menu = document.querySelector(".island-menu");
    const right = (target, clientX, clientY) => {
      for (const type of ["pointerdown", "contextmenu", "pointerup"])
        target.dispatchEvent(new PointerEvent(type, {bubbles:true, cancelable:true, clientX, clientY, button:2, pointerId:1}));
    };
    const pick = label => [...menu.querySelectorAll("button")].find(b => b.textContent === label).click();
    const mini = document.querySelector(".mini");
    right(c, 220, 395);
    const opened = !menu.hidden;
    pick("静音");
    right(c, 220, 395);
    const mute = menu.textContent.includes("取消静音");
    pick("收起小岛");
    const folded = !mini.hidden && getComputedStyle(c).visibility === "hidden";
    const { x, y, width, height } = mini.getBoundingClientRect();
    right(mini, 504, 560);
    pick("展开小岛");
    const expanded = mini.hidden && getComputedStyle(c).visibility === "visible";
    right(c, 220, 395);
    pick("心愿板");
    document.querySelector(".board-settings").click();
    const panel = document.querySelector(".pop.settings");
    const synced = panel?.querySelector(".switch").getAttribute("aria-checked") === "false";
    return { states: [opened, mute, folded, expanded, !!panel, synced], icon: { x, y, width, height } };
  })()`);
  console.log("右键、静音、收起、展开、心愿板设置、静音同步", states);
  assert.deepEqual(states, [true, true, true, true, true, true]);
  assert.ok(icon.width > 0 && icon.height > 0);
  assert.ok(edge.x + icon.x + icon.width <= work.x + work.width);
  assert.ok(edge.y + icon.y + icon.height <= work.y + work.height);
  win.setPosition(...start);
  const pinMenu = await run(`(() => {
    const c = document.querySelector("#island");
    c.dispatchEvent(new MouseEvent("contextmenu", { bubbles:true, clientX:220, clientY:395, button:2 }));
    const b = [...document.querySelectorAll(".island-menu button")].find(b => b.textContent === "始终置顶");
    b.click();
    return document.querySelector('.desktop-choice [aria-pressed="true"]').textContent;
  })()`);
  assert.equal(pinMenu, "顶层");
  await new Promise(resolve => setTimeout(resolve, 120));
  assert.deepEqual(levels.at(-1), [true, "floating"]);
  const choose = label => run(`[...document.querySelectorAll(".desktop-choice button")].find(b => b.textContent === "${label}").click()`);
  await choose("底层");
  await new Promise(resolve => setTimeout(resolve, 120));
  assert.deepEqual(levels.at(-1), behind);
  console.log("默认贴在桌面、右键置顶、设置切回桌面", levels);
  // 拖动时预览，松手后才调整原生窗口。用非整档比例覆盖窗口像素取整。
  const area = electron.screen.getDisplayMatching(win.getBounds()).workArea;
  for (const percent of [83, 117, 60, 45, 30, 140, 100]) {
    const target = Math.round(560 * percent / 100);
    const width = Math.max(336, target), zoom = target / width;
    const height = Math.min(Math.max(560, Math.round(width * 0.75) + 200), area.height);
    const before = win.getBounds();
    if (percent === 100) await run('document.querySelector(".size-reset").click()');
    else {
      const preview = await run(`(() => {
        const s = document.querySelector(".size-control input");
        s.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true }));
        s.value = "${percent}";
        s.dispatchEvent(new Event("input", { bubbles: true }));
        window.__frame(0);
        return window.__camera.zoom;
      })()`);
      assert.deepEqual(win.getBounds(), before);
      assert.ok(Math.abs(preview - target / before.width) < 0.001);
      // 切走窗口时可能收不到松手事件，也要保存大小并调整原生窗口。
      if (percent === 117) await run('window.dispatchEvent(new Event("blur"))');
      else await run('document.querySelector(".size-control input").dispatchEvent(new PointerEvent("pointerup", { bubbles: true }))');
    }
    for (let tries = 0; tries < 60; tries++) {
      if (await run(`innerWidth === ${width} && innerHeight === ${height} && window.__camera.zoom === ${zoom}`)) break;
      await new Promise(resolve => setTimeout(resolve, 50));
    }
    const layout = await run(`(() => {
      window.__frame(0);
      const p = document.querySelector(".prefs");
      return [innerWidth, innerHeight, window.__camera.zoom, p.scrollHeight <= p.clientHeight,
        p.querySelector('[aria-pressed="true"]').textContent, p.querySelector(".size-value").textContent, Number(localStorage.di_size)];
    })()`);
    console.log(percent + "%", win.getSize(), layout);
    assert.deepEqual(win.getSize(), [width, height]);
    assert.deepEqual(layout, [width, height, zoom, true, "底层", percent + "%", percent]);
  }
  if (area.height >= 800) assert.deepEqual(win.getPosition(), start);
  assert.equal(errors.length, 0);
}
test().then(() => app.exit(0), e => { console.error(e); app.exit(1); });
