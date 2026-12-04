const { createApplicationIpc } = require("./user-errors");
const { ipcMain: electronIpcMain } = require("electron");
const runtime = { core: { ipcMain: createApplicationIpc(electronIpcMain) } };
runtime.profiles = require("./main-profiles.js").createProfilesRuntime({
  get audio() { return runtime.audio; },
  get catalog() {
    return runtime.catalog;
  },
  get cloud() {
    return runtime.cloud;
  },
  get core() {
    return runtime.core;
  },
  get engine() {
    return runtime.engine;
  },
  get settings() {
    return runtime.settings;
  },
});
runtime.catalog = require("./main-catalog.js").createCatalogRuntime({
  get core() {
    return runtime.core;
  },
  get profiles() {
    return runtime.profiles;
  },
});
runtime.settings = require("./main-settings.js").createSettingsRuntime({
  get core() {
    return runtime.core;
  },
  get engine() {
    return runtime.engine;
  },
  get profiles() {
    return runtime.profiles;
  },
});
runtime.cloud = require("./main-cloud.js").createCloudRuntime({
  get audio() { return runtime.audio; },
  get catalog() {
    return runtime.catalog;
  },
  get core() {
    return runtime.core;
  },
  get profiles() {
    return runtime.profiles;
  },
  get settings() {
    return runtime.settings;
  },
});
runtime.engine = require("./main-engine.js").createEngineRuntime({
  get audio() {
    return runtime.audio;
  },
});
runtime.audio = require("./main-audio.js").createAudioRuntime({
  get catalog() {
    return runtime.catalog;
  },
  get cloud() {
    return runtime.cloud;
  },
  get core() {
    return runtime.core;
  },
  get engine() {
    return runtime.engine;
  },
  get profiles() {
    return runtime.profiles;
  },
  get settings() {
    return runtime.settings;
  },
});
runtime.shell = require("./main-shell.js").createShellRuntime({
  get audio() {
    return runtime.audio;
  },
  get catalog() {
    return runtime.catalog;
  },
  get core() {
    return runtime.core;
  },
  get engine() {
    return runtime.engine;
  },
  get profiles() {
    return runtime.profiles;
  },
});
for (const component of Object.values(runtime)) component.prepare?.();
for (const component of Object.values(runtime)) component.connect?.();
module.exports = runtime;
