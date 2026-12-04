const { createUserError } = require("./user-errors");
const { randomUUID } = require("node:crypto");
const fs = require("node:fs/promises");
const path = require("node:path");
const {replaceFileAtomically} = require('./atomic-file');

// Altdaten-Migration: Einstellungen aus Versionen mit abschaltbarem Live-Start enthalten noch
// autoDjOnLive. Das Feld wird beim Lesen und Speichern verworfen; nach geprüftem Bestand entfernbar.
function dropLegacySettingsFields(settings) {
  delete settings.autoDjOnLive;
  return settings;
}

function createSettingsStore(settingsPath) {
  let writeChain = Promise.resolve();

  async function read() {
    try {
      return dropLegacySettingsFields(JSON.parse(await fs.readFile(settingsPath, "utf8")));
    } catch (error) {
      if (error.code === "ENOENT") return { version: 1, server: {}, library: { queue: [] } };
      throw createUserError("Die gespeicherten Einstellungen konnten nicht gelesen werden.");
    }
  }

  async function write(nextSettings) {
    const temporaryPath = `${settingsPath}.${randomUUID()}.tmp`;
    await fs.mkdir(path.dirname(settingsPath), { recursive: true });
    try {
      await fs.writeFile(temporaryPath, JSON.stringify(nextSettings, null, 2), { encoding: "utf8", mode: 0o600 });
      await replaceFileAtomically(temporaryPath, settingsPath);
    } catch {
      await fs.rm(temporaryPath, { force: true }).catch(() => {});
      throw createUserError("Die Einstellungen konnten nicht gespeichert werden.");
    }
    return nextSettings;
  }

  function enqueue(operation) {
    const result = writeChain.then(operation);
    writeChain = result.catch(() => {});
    return result;
  }

  function save(update) {
    return enqueue(async () => {
      const stored = await read();
      const nextSettings = dropLegacySettingsFields({ ...stored, ...update, version: 1 });
      if (update.library) nextSettings.library = { ...(stored.library || {}), ...update.library };
      return write(nextSettings);
    });
  }

  function saveTrackLastPlayed(trackId, playedAt) {
    return enqueue(async () => {
      const stored = await read();
      const current = stored.library?.lastPlayed;
      const lastPlayed = current && typeof current === "object" && !Array.isArray(current) ? current : {};
      const nextSettings = {
        ...stored,
        version: 1,
        library: {
          ...(stored.library || {}),
          lastPlayed: { ...lastPlayed, [trackId]: playedAt },
        },
      };
      return write(nextSettings);
    });
  }

  return { read, save, saveTrackLastPlayed, flush: () => writeChain };
}

module.exports = { createSettingsStore };
