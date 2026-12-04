"use strict";

const { createUserError } = require("./user-errors");

const path = require("node:path");
const { randomUUID } = require("node:crypto");
const { normalizeGenre, normalizeDecadeValue } = require("./playlist-rules");
const { createWishQueue } = require('./wish-queue');

function sanitizePlaylistDefinition(input) {
  const name = typeof input?.name === "string" ? input.name.trim().replace(/\s+/g, " ") : "";
  if (name.length < 1 || name.length > 48) throw createUserError("Der Playlistname muss zwischen 1 und 48 Zeichen lang sein.");
  if (input.type === "manual") {
    const trackIds = Array.isArray(input.trackIds)
      ? [...new Set(input.trackIds.filter((id) => typeof id === "string" && id.length <= 100))].slice(0, 1000)
      : [];
    return { id: typeof input.id === "string" ? input.id : randomUUID(), name, type: "manual", trackIds };
  }
  if (input.type === "genre") {
    const genre = normalizeGenre(input.value);
    if (!genre) throw createUserError("Das Playlist-Genre muss eine gültige Bezeichnung mit höchstens 4096 Zeichen sein.");
    return { id: typeof input.id === "string" ? input.id : randomUUID(), name, type: "genre", value: genre };
  }
  const decade = normalizeDecadeValue(input.value);
  if (!( ["year", "decade"].includes(input.type)) || decade === null)
    throw createUserError("Das Playlist-Jahrzehnt ist ungültig. Wähle zwischen den 50ern bis zu den 2090ern.");
  return { id: typeof input.id === "string" ? input.id : randomUUID(), name, type: "decade", value: decade };
}

function sanitizePlaylistDefinitions(input) {
  if (!Array.isArray(input)) return [];
  return input.slice(0, 100).flatMap((item) => {
    try { return [sanitizePlaylistDefinition(item)]; } catch { return []; }
  });
}

function createLibraryIpc(runtime) {
  const {
    ipcMain, dialog, mediaFiles, jingleFiles, prioritizeAnalysisPath = () => {},
    readCatalog, readStoredSettings, saveStoredSettings,
    setWatchedFolder, sendLibraryEvent, scheduleCatalogRefreshRetry, reportLibraryWatchError,
  } = runtime;

  async function chooseCatalogFolder(event, { title, kind, map, settingKey }) {
    const result = await dialog.showOpenDialog({ title, properties: ["openDirectory", "createDirectory"] });
    if (result.canceled) return null;

    const folder = result.filePaths[0];
    const folderName = path.basename(folder);
    try {
      const catalog = await readCatalog(folder, kind, map, (progress) => {
        if (!event.sender.isDestroyed()) event.sender.send("library:progress", progress);
      });
      await saveStoredSettings({ library: { [settingKey]: folder } });
      setWatchedFolder(kind === "music" ? "music" : "jingles", folder);
      if (catalog.skipped > 0) {
        const watchedKind = kind === "music" ? "music" : "jingles";
        sendLibraryEvent("library:watch-error", { kind: watchedKind, incomplete: true, skipped: catalog.skipped, issues: catalog.issues });
        scheduleCatalogRefreshRetry(watchedKind);
      }
      return catalog;
    } catch {
      return { folderName, tracks: [], skipped: 0, error: "Ordner konnte nicht eingelesen werden." };
    }
  }

  async function pruneMissingPlaylistTracks() {
    const stored = await readStoredSettings();
    const definitions = sanitizePlaylistDefinitions(stored.library?.playlists);
    let changed = false;
    for (const playlist of definitions) {
      if (playlist.type !== "manual") continue;
      const remaining = playlist.trackIds.filter((id) => mediaFiles.has(id));
      if (remaining.length !== playlist.trackIds.length) {
        playlist.trackIds = remaining;
        changed = true;
      }
    }
    if (changed) await saveStoredSettings({ library: { playlists: definitions } });
  }

  function register() {
    ipcMain.handle("library:choose-folder", async (event) => chooseCatalogFolder(event, {
      title: "Musikordner auswählen", kind: "music", map: mediaFiles, settingKey: "musicFolder",
    }));
    ipcMain.handle("jingles:choose-folder", async (event) => chooseCatalogFolder(event, {
      title: "Jingle-Ordner auswählen", kind: "jingle", map: jingleFiles, settingKey: "jingleFolder",
    }));

    ipcMain.handle("library:load", async (event) => {
      const stored = await readStoredSettings();
      const folder = stored.library?.musicFolder;
      if (!folder) return null;
      setWatchedFolder("music", folder);
      try {
        const catalog = await readCatalog(folder, "music", mediaFiles, (progress) => {
          if (!event.sender.isDestroyed()) event.sender.send("library:progress", progress);
        });
        setWatchedFolder("music", folder);
        if (catalog.skipped > 0) {
          sendLibraryEvent("library:watch-error", { kind: "music", incomplete: true, skipped: catalog.skipped, issues: catalog.issues });
          scheduleCatalogRefreshRetry("music");
        }
        return catalog;
      } catch {
        reportLibraryWatchError("music");
        scheduleCatalogRefreshRetry("music");
        return { folderName: path.basename(folder), tracks: [], skipped: 0, error: "Der gespeicherte Musikordner ist nicht verfügbar." };
      }
    });

    ipcMain.handle("jingles:load", async (event) => {
      const stored = await readStoredSettings();
      const folder = stored.library?.jingleFolder;
      if (!folder) return null;
      setWatchedFolder("jingles", folder);
      try {
        const catalog = await readCatalog(folder, "jingle", jingleFiles, (progress) => {
          if (!event.sender.isDestroyed()) event.sender.send("library:progress", progress);
        });
        setWatchedFolder("jingles", folder);
        if (catalog.skipped > 0) {
          sendLibraryEvent("library:watch-error", { kind: "jingles", incomplete: true, skipped: catalog.skipped, issues: catalog.issues });
          scheduleCatalogRefreshRetry("jingles");
        }
        return catalog;
      } catch {
        reportLibraryWatchError("jingles");
        scheduleCatalogRefreshRetry("jingles");
        return { folderName: path.basename(folder), tracks: [], skipped: 0, error: "Der gespeicherte Jingle-Ordner ist nicht verfügbar." };
      }
    });

    ipcMain.handle("queue:load", async () => {
      const stored = await readStoredSettings();
      const savedQueue = Array.isArray(stored.library?.queue) ? stored.library.queue : [];
      return savedQueue.filter((id) => mediaFiles.has(id) || jingleFiles.has(id)).slice(0, 1000);
    });

    ipcMain.handle('queue:load-wish-state', async () => {
      const stored = await readStoredSettings();
      const state = stored.library?.wishQueue;
      if (!state) return null;
      const model = createWishQueue();
      model.restore(stored.library.queue || [], state);
      const filtered = state.entries.filter(entry => mediaFiles.has(entry.trackId) || jingleFiles.has(entry.trackId));
      model.restore(filtered.map(entry => entry.trackId), { ...state, entries: filtered });
      return model.snapshot();
    });
    ipcMain.handle("queue:save", async (_event, input, wishState) => {
      if (!Array.isArray(input) || input.length > 1000) throw createUserError("Die Warteschlange ist ungültig.");
      const queue = input.filter((id) => typeof id === "string" && (mediaFiles.has(id) || jingleFiles.has(id)));
      for (const id of queue.slice(0, 3).reverse()) {
        const filePath = mediaFiles.get(id) || jingleFiles.get(id);
        prioritizeAnalysisPath(filePath);
      }
      let wishQueue = null;
      if (wishState !== undefined) {
        const model = createWishQueue();
        try { model.restore(queue, wishState); } catch { throw createUserError('Die Wunschzuordnung der Warteschlange konnte nicht gespeichert werden.'); }
        wishQueue = model.snapshot();
      }
      await saveStoredSettings({ library: { queue, wishQueue } });
      return { saved: queue.length };
    });

    ipcMain.handle("playlists:load", async () => {
      const stored = await readStoredSettings();
      return sanitizePlaylistDefinitions(stored.library?.playlists);
    });

    ipcMain.handle("playlists:create", async (_event, input) => {
      if (!input || typeof input !== "object") throw createUserError("Die Playlist ist ungültig.");
      const stored = await readStoredSettings();
      const playlists = sanitizePlaylistDefinitions(stored.library?.playlists);
      if (playlists.length >= 100) throw createUserError("Es können höchstens 100 Playlists gespeichert werden.");
      const requested = { ...input, id: randomUUID() };
      if (requested.type === "genre") {
        requested.value = normalizeGenre(requested.value);
        if (!requested.value) throw createUserError("Gib eine gültige Genrebezeichnung mit höchstens 4096 Zeichen ein.");
      }
      const playlist = sanitizePlaylistDefinition(requested);
      if (playlists.some((item) => item.name.toLocaleLowerCase("de-DE") === playlist.name.toLocaleLowerCase("de-DE")))
        throw createUserError("Eine Playlist mit diesem Namen gibt es bereits.");
      playlists.push(playlist);
      await saveStoredSettings({ library: { playlists } });
      return playlist;
    });

    ipcMain.handle("playlists:delete", async (_event, id) => {
      if (typeof id !== "string") throw createUserError("Die Playlist ist ungültig.");
      const stored = await readStoredSettings();
      const playlists = sanitizePlaylistDefinitions(stored.library?.playlists).filter((playlist) => playlist.id !== id);
      await saveStoredSettings({ library: { playlists } });
      return playlists;
    });

    ipcMain.handle("playlists:update-tracks", async (_event, id, input) => {
      if (typeof id !== "string" || !Array.isArray(input) || input.length > 1000)
        throw createUserError("Die Titelauswahl ist ungültig.");
      const stored = await readStoredSettings();
      const playlists = sanitizePlaylistDefinitions(stored.library?.playlists);
      const playlist = playlists.find((item) => item.id === id && item.type === "manual");
      if (!playlist) throw createUserError("Die eigene Playlist wurde nicht gefunden.");
      playlist.trackIds = [...new Set(input.filter((trackId) => typeof trackId === "string" && mediaFiles.has(trackId)))];
      await saveStoredSettings({ library: { playlists } });
      return playlist;
    });
  }

  return { register, pruneMissingPlaylistTracks };
}

module.exports = { createLibraryIpc, sanitizePlaylistDefinitions };
