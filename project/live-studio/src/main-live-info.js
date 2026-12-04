"use strict";
const { BrowserWindow, shell, screen } = require("electron");
const path = require("node:path");
const themes = require("./color-themes");
const { createLiveInfoService } = require("./live-info-service");

function createLiveInfoWindows({ ipcMain, getOwner, service = createLiveInfoService() }) {
  let window, appearance = { theme: themes.defaultTheme, mode: "dark" };
  function update(input = {}) {
    if (!input || typeof input !== "object") input = {};
    appearance = { theme: themes.normalizeTheme(input.theme), mode: input.mode === "light" ? "light" : "dark" };
    if (window && !window.isDestroyed()) window.webContents.send("live-info:theme", appearance);
  }
  function open(input) {
    update(input);
    if (window && !window.isDestroyed()) {
      if (window.isMinimized()) window.restore();
      window.show(); window.focus(); return true;
    }
    const available = screen.getDisplayMatching(getOwner().getBounds()).workAreaSize;
    window = new BrowserWindow({ width: Math.min(1120, available.width), height: Math.min(880, available.height), minWidth: Math.min(960, available.width), minHeight: Math.min(640, available.height), show: false,
      parent: getOwner(), title: "MischWerk Live Studio – Liveinfos", autoHideMenuBar: true,
      webPreferences: { preload: path.join(__dirname, "live-info-preload.js"), sandbox: true, contextIsolation: true, nodeIntegration: false } });
    const current = window;
    current.on("closed", () => { if (window === current) window = null; });
    current.once("ready-to-show", () => { if (!current.isDestroyed()) current.show(); });
    current.webContents.setWindowOpenHandler(({ url }) => {
      if (url.startsWith("https://")) void shell.openExternal(url);
      return { action: "deny" };
    });
    current.webContents.on("will-navigate", event => event.preventDefault());
    void current.loadFile(path.join(__dirname, "live-info.html"));
    return true;
  }
  const ownsStudio = event => event.sender === getOwner()?.webContents;
  const ownsPopup = event => window && !window.isDestroyed() && event.sender === window.webContents;
  ipcMain.handle("live-info:open", (event, input) => { if (ownsStudio(event)) return open(input); return false; });
  ipcMain.handle("live-info:update-theme", (event, input) => { if (ownsStudio(event)) update(input); });
  ipcMain.handle("live-info:initial", event => ownsPopup(event) ? appearance : null);
  ipcMain.handle("live-info:load", (event, refresh) => ownsPopup(event) ? service.load({ refresh: refresh === true }) : null);
  return { close() { window?.destroy(); }, get window() { return window; } };
}
module.exports = { createLiveInfoWindows };
