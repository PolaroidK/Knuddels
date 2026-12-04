const { contextBridge, ipcRenderer } = require("electron");
contextBridge.exposeInMainWorld("previewLiveInfo", {
  open: value => ipcRenderer.invoke("live-info:open", value),
  theme: value => ipcRenderer.invoke("live-info:update-theme", value),
});
