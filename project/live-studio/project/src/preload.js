const { contextBridge, ipcRenderer } = require("electron");

async function invoke(channel, ...args) {
  let result;
  try { result = await ipcRenderer.invoke(channel, ...args); }
  catch { throw new Error("Die Verbindung zum Programm wurde unterbrochen. Bitte starte MischWerk Live Studio erneut."); }
  if (result && typeof result.mischwerkUserError === "string") throw new Error(result.mischwerkUserError);
  return result;
}

contextBridge.exposeInMainWorld("mischwerk", {
  openLiveInfo: (theme) => invoke("live-info:open", theme),
  updateLiveInfoTheme: (theme) => invoke("live-info:update-theme", theme),
  getProfiles: () => invoke("profiles:load"),
  getCloudStatus: () => invoke("cloud:status"),
  listDjAccounts: (options) => invoke("cloud:list-dj-accounts", options),
  loadLiveStudioWishes: () => invoke("cloud:load-live-studio-wishes"),
  loadStudioWishActions: (requestIds) => invoke('cloud:studio-wish-status', requestIds),
  submitStudioWishAction: (input) => invoke('cloud:studio-wish-submit', input),
  loadDjHandover: () => invoke("cloud:load-dj-handover"),
  createDjHandover: (input) => invoke("cloud:create-dj-handover", input),
  transitionDjHandover: (input) => invoke("cloud:transition-dj-handover", input),
  signInCloudAccount: (credentials) => invoke("cloud:sign-in", credentials),
  updateCloudAccountName: (name) => invoke("cloud:update-name", name),
  resetCloudPassword: (email) => invoke("cloud:password-reset", email),
  signOutCloudAccount: () => invoke("cloud:sign-out"),
  saveCloudProfile: (preferences) => invoke("cloud:save-profile", preferences),
  loadCloudProfile: () => invoke("cloud:load-profile"),
  chooseMusicFolder: () => invoke("library:choose-folder"),
  loadMusicLibrary: () => invoke("library:load"),
  chooseJingleFolder: () => invoke("jingles:choose-folder"),
  loadJingleLibrary: () => invoke("jingles:load"),
  loadQueue: () => invoke("queue:load"),
  loadWishQueueState: () => invoke('queue:load-wish-state'),
  saveQueue: (queue, wishState) => invoke("queue:save", queue, wishState),
  loadPlaylists: () => invoke("playlists:load"),
  createPlaylist: (playlist) => invoke("playlists:create", playlist),
  deletePlaylist: (id) => invoke("playlists:delete", id),
  updatePlaylistTracks: (id, trackIds) => invoke("playlists:update-tracks", id, trackIds),
  audioCommand: (request) => invoke("audio:command", request),
  getServerSettings: () => invoke("settings:load-server"),
  selectServerSettings: (id) => invoke("settings:select-server", id),
  saveServerSettings: (settings) => invoke("settings:save-server", settings),
  revealServerPassword: (id) => invoke("settings:reveal-server-password", id),
  getMicrophoneSettings: () => invoke("settings:load-microphone"),
  saveMicrophoneSettings: (settings) => invoke("settings:save-microphone", settings),
  loadShowPreparation: () => invoke("show:load-preparation"),
  saveShowPreparation: (selection) => invoke("show:save-preparation", selection),
  startBroadcast: (options) => invoke("broadcast:start", options),
  stopBroadcast: (options) => invoke("broadcast:stop", options),
  getBroadcastControl: () => invoke("broadcast:control-status"),
  reserveBroadcastAgain: () => invoke("broadcast:reserve-again"),
  setBroadcastTopic: (topic) => invoke("broadcast:set-topic", topic),
  setBroadcastWishbox: (open) => invoke("broadcast:set-wishbox", open),
  onBroadcastControl: (callback) => {
    const listener = (_event, status) => callback(status);
    ipcRenderer.on("broadcast:control-event", listener);
    return () => ipcRenderer.removeListener("broadcast:control-event", listener);
  },
  updateBroadcastMetadata: (title) => invoke("broadcast:update-metadata", title),
  quitApplication: () => invoke("app:quit"),
  onApplicationNotice: (callback) => {
    if (typeof callback !== "function") return () => {};
    const listener = (_event, notice) => callback(notice);
    ipcRenderer.on("app:notice", listener);
    return () => ipcRenderer.removeListener("app:notice", listener);
  },
  onLibraryProgress: (callback) => {
    if (typeof callback !== "function") return () => {};
    const listener = (_event, progress) => callback(progress);
    ipcRenderer.on("library:progress", listener);
    return () => ipcRenderer.removeListener("library:progress", listener);
  },
  onTrackAnalysis: (callback) => {
    if (typeof callback !== "function") return () => {};
    const listener = (_event, update) => callback(update);
    ipcRenderer.on("library:analysis", listener);
    return () => ipcRenderer.removeListener("library:analysis", listener);
  },
  onLibraryChanged: (callback) => {
    if (typeof callback !== "function") return () => {};
    const listener = (_event, update) => callback(update);
    ipcRenderer.on("library:changed", listener);
    return () => ipcRenderer.removeListener("library:changed", listener);
  },
  onLibraryWatchError: (callback) => {
    if (typeof callback !== "function") return () => {};
    const listener = (_event, error) => callback(error);
    ipcRenderer.on("library:watch-error", listener);
    return () => ipcRenderer.removeListener("library:watch-error", listener);
  },
  onAudioEvent: (callback) => {
    if (typeof callback !== "function") return () => {};
    const listener = (_event, message) => callback(message);
    ipcRenderer.on("audio:event", listener);
    return () => ipcRenderer.removeListener("audio:event", listener);
  },
  onBroadcastEvent: (callback) => {
    if (typeof callback !== "function") return () => {};
    const listener = (_event, status) => callback(status);
    ipcRenderer.on("broadcast:event", listener);
    return () => ipcRenderer.removeListener("broadcast:event", listener);
  },
  onMicrophoneHotkey: (callback) => {
    if (typeof callback !== "function") return () => {};
    const listener = (_event, state) => callback(state);
    ipcRenderer.on("microphone:hotkey", listener);
    return () => ipcRenderer.removeListener("microphone:hotkey", listener);
  },
});
