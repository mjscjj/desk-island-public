// 桌面壳：一个透明、没边框的小窗口贴在屏幕右下角，岛以外的地方鼠标直接穿过去点到桌面和别的窗口。
// 安装版自带网页，AI 走现有服务。开发时用 --dev 连 Vite。
const { app, BrowserWindow, ipcMain, screen } = require("electron");
const path = require("node:path");

const W = 560, H = 620; // 岛 420 高贴底，上面 200 给他说话的泡（空的地方鼠标穿过去）
app.whenReady().then(() => {
  const { workArea } = screen.getPrimaryDisplay();
  const win = new BrowserWindow({
    width: W, height: H, x: workArea.x + workArea.width - W - 24, y: workArea.y + workArea.height - H - 12,
    acceptFirstMouse: true, transparent: true, frame: false, resizable: false, hasShadow: false, skipTaskbar: true, show: false,
    backgroundColor: "#00000000",
    webPreferences: { preload: path.join(__dirname, "preload.cjs") },
  });
  // Mac 上用普通窗口下方一层。传 false 会把相对层级重置为 0，点击就会挡住别的应用。
  // 保持可交互，不跨桌面，不在启动时抢走当前应用的焦点。
  if (process.platform === "darwin") {
    const setPinned = pinned => {
      if (pinned) win.setAlwaysOnTop(true, "floating");
      else win.setAlwaysOnTop(true, "normal", -1);
    };
    setPinned(false);
    ipcMain.on("pinned", (_e, pinned) => setPinned(pinned === true));
    // 拖动时允许跨屏。松手和改大小时才收回到目标屏幕，避免右下角的缩影留在屏幕外。
    let percent = 100;
    const fitWindow = () => {
      const old = win.getBounds();
      const area = screen.getDisplayMatching(old).workArea;
      // 岛能缩到 30%，透明窗口仍要放得下设置和聊天。多出的空白允许点击穿透。
      const width = Math.min(Math.max(336, Math.round(W * percent / 100)), area.width);
      const height = Math.min(Math.max(560, Math.round(width * 0.75) + 200), area.height); // 小号多留空间，设置别挡住居民
      const x = Math.max(area.x, Math.min(old.x + old.width, area.x + area.width) - width);
      const y = Math.max(area.y, Math.min(old.y + old.height, area.y + area.height) - height);
      if (old.x !== x || old.y !== y || old.width !== width || old.height !== height)
        win.setBounds({ x, y, width, height });
    };
    fitWindow();
    ipcMain.on("drag-end", fitWindow);
    ipcMain.on("island-size", (_e, value) => {
      if (!Number.isInteger(value) || value < 30 || value > 140) return;
      percent = value;
      fitWindow();
    });
  } else {
    win.setAlwaysOnTop(true, "floating");
    win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: false });
  }
  win.once("ready-to-show", () => win.showInactive());
  win.setIgnoreMouseEvents(true, { forward: true }); // 默认穿透，鼠标移到岛上才接管
  if (!app.isPackaged && app.commandLine.hasSwitch("dev")) win.loadURL("http://127.0.0.1:5173/?app");
  else {
    const api = app.isPackaged ? "https://desk.mindflow.zone/api" : "http://127.0.0.1:5300/api";
    win.loadFile(path.join(__dirname, "../dist/index.html"), { query: { app: "1", api } });
  }

  ipcMain.on("clickable", (_e, on) => win.setIgnoreMouseEvents(!on, { forward: true }));
  ipcMain.on("drag", (_e, dx, dy) => {
    // Mac 触控板会给出带小数的位移，原生窗口只接受整数坐标。
    if (!Number.isFinite(dx) || !Number.isFinite(dy)) return;
    const [x, y] = win.getPosition();
    const nextX = Math.round(x + dx), nextY = Math.round(y + dy);
    if (nextX !== x || nextY !== y) win.setPosition(nextX, nextY);
  });
  ipcMain.on("quit", () => app.quit());
});
app.on("window-all-closed", () => app.quit());
