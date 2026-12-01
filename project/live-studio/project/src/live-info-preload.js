const { contextBridge, ipcRenderer } = require("electron");
contextBridge.exposeInMainWorld("liveInfo", {
  initial: () => ipcRenderer.invoke("live-info:initial"),
  load: (refresh = false) => ipcRenderer.invoke("live-info:load", refresh === true),
  onTheme(callback) { ipcRenderer.on("live-info:theme", (_event, value) => callback(value)); },
});
