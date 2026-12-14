const { contextBridge, ipcRenderer } = require("electron");
contextBridge.exposeInMainWorld("desk", {
  clickable: (on) => ipcRenderer.send("clickable", on),
  drag: (dx, dy) => ipcRenderer.send("drag", dx, dy),
  ...(process.platform === "darwin" ? {
    endDrag: () => ipcRenderer.send("drag-end"),
    pin: on => ipcRenderer.send("pinned", on),
    size: percent => ipcRenderer.send("island-size", percent),
  } : {}),
  quit: () => ipcRenderer.send("quit"),
});
