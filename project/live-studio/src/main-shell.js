"use strict";
const { app, BrowserWindow, Menu, shell, Tray, screen } = require("electron");
const path = require("node:path");
const { migrateUserData } = require("./user-data-migration");

// Kennung nach dem gemeinsamen Standard; bestimmt Profilordner und AppUserModelID.
const APP_ID = "de.solvex.livestudio";
const LEGACY_USER_DATA_NAME = "mischwerk";

// Zuständigkeit: shell. Zustand bleibt in dieser Programminstanz.
function createShellRuntime(dependencies) {
  let userDataOverride,
    ownsSingleInstanceLock,
    secondInstancePending,
    mainWindow,
    liveInfoWindows,
    tray,
    isQuitting;
  function createWindow() {
    const available = screen?.getDisplayNearestPoint(screen.getCursorScreenPoint()).workAreaSize || { width: 1774, height: 960 };
    const window = new BrowserWindow({
      width: Math.min(1774, available.width),
      height: Math.min(960, available.height),
      minWidth: Math.min(960, available.width),
      minHeight: Math.min(640, available.height),
      backgroundColor: "#0b0f12",
      title: "MischWerk Live Studio",
      icon: app.isPackaged
        ? path.join(process.resourcesPath, "radio.ico")
        : path.join(__dirname, "..", "assets", "radio.ico"),
      autoHideMenuBar: true,
      webPreferences: {
        preload: path.join(__dirname, "preload.js"),
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true,
        backgroundThrottling: false,
      },
    });
    mainWindow = window;
    window.on("close", (event) => {
      if (process.platform !== "win32" || isQuitting) return;
      event.preventDefault();
      window.hide();
      tray?.displayBalloon({
        title: "MischWerk Live Studio minimiert",
        content:
          "MischWerk Live Studio läuft im Infobereich weiter. Stream und Wiedergabe bleiben aktiv.",
        iconType: "info",
        noSound: true,
        respectQuietTime: true,
      });
    });
    window.on("closed", () => {
      liveInfoWindows?.close();
      if (mainWindow === window) mainWindow = null;
    });

    window.loadFile(path.join(__dirname, "index.html"));
    window.webContents.setWindowOpenHandler(({ url }) => {
      if (url.startsWith("https://")) shell.openExternal(url);
      return { action: "deny" };
    });
  }

  function showMainWindow() {
    if (!mainWindow || mainWindow.isDestroyed()) {
      createWindow();
      return;
    }
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.show();
    mainWindow.focus();
  }

  function showAlreadyOpenNotice() {
    showMainWindow();
    if (!mainWindow || mainWindow.isDestroyed()) return;
    const notify = () => {
      if (!mainWindow || mainWindow.isDestroyed()) return;
      mainWindow.webContents.send("app:notice", {
        title: "MischWerk Live Studio ist bereits geöffnet",
        message:
          "MischWerk Live Studio läuft bereits. Das vorhandene Fenster wurde nach vorn geholt.",
        acceptLabel: "OK",
      });
    };
    if (mainWindow.webContents.isLoading())
      mainWindow.webContents.once("did-finish-load", notify);
    else notify();
  }

  async function requestApplicationQuit() {
    if (isQuitting) return true;
    isQuitting = true;
    await dependencies.audio.broadcastSession?.stop({ notify: false }).catch(() => {});
    await dependencies.audio.broadcastControl?.disconnected().catch(() => {});
    dependencies.audio.broadcastControl?.reset();
    app.quit();
    return true;
  }

  function createTray() {
    if (process.platform !== "win32" || tray) return;
    const iconPath = app.isPackaged
      ? path.join(process.resourcesPath, "radio.ico")
      : path.join(__dirname, "..", "assets", "radio.ico");
    tray = new Tray(iconPath);
    tray.setToolTip("MischWerk Live Studio – im Infobereich");
    tray.setContextMenu(
      Menu.buildFromTemplate([
        { label: "MischWerk Live Studio öffnen", click: showMainWindow },
        { type: "separator" },
        {
          label: "MischWerk Live Studio beenden",
          click: requestApplicationQuit,
        },
      ]),
    );
    tray.on("click", showMainWindow);
    tray.on("double-click", showMainWindow);
  }

  function prepare() {
    app.setName("MischWerk Live Studio");
    userDataOverride = app.commandLine.getSwitchValue("user-data-dir");
    if (userDataOverride)
      app.setPath("userData", path.resolve(userDataOverride));
    else {
      const appData = app.getPath("appData");
      app.setPath("userData", migrateUserData({
        legacyPath: path.join(appData, LEGACY_USER_DATA_NAME),
        targetPath: path.join(appData, APP_ID),
      }).path);
    }
    app.setAppUserModelId?.(APP_ID);
    ownsSingleInstanceLock = app.requestSingleInstanceLock();
    secondInstancePending = false;
    isQuitting = false;
  }
  function connect() {
    liveInfoWindows = require("./main-live-info").createLiveInfoWindows({ ipcMain: dependencies.core.ipcMain, getOwner: () => mainWindow });
    if (!ownsSingleInstanceLock) app.quit();
    else
      app.on("second-instance", () => {
        if (!app.isReady() || !mainWindow || mainWindow.isDestroyed()) {
          secondInstancePending = true;
          return;
        }
        showAlreadyOpenNotice();
      });
    dependencies.core.ipcMain.handle("app:quit", () =>
      requestApplicationQuit(),
    );
    app.whenReady().then(async () => {
      if (!ownsSingleInstanceLock) return;
      const registry = await dependencies.profiles
        .getProfileStore()
        .initialize();
      dependencies.profiles.activeProfileId = registry.activeProfileId;
      await dependencies.profiles.inheritProfileSettings(registry.profiles);
      createTray();
      createWindow();
      if (secondInstancePending) {
        secondInstancePending = false;
        showAlreadyOpenNotice();
      }
      app.on("activate", showMainWindow);
    });
    app.on("window-all-closed", () => {
      if (process.platform !== "darwin") app.quit();
    });
    app.on("before-quit", () => {
      isQuitting = true;
      tray?.destroy();
      tray = null;
      dependencies.catalog.libraryWatcher.close();
      void dependencies.audio.broadcastSession?.stop({ notify: false });
      dependencies.engine.audioEngine?.stdin.end();
      for (const worker of dependencies.catalog.analysisWorkers.values())
        worker.postMessage({ type: "cancel" });
    });
  }
  return { prepare, connect, createWindow };
}
module.exports = { createShellRuntime };
