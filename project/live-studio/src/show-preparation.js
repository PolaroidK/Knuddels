"use strict";

const { createUserError } = require("./user-errors");

function sanitizeShowPreparation(input = {}) {
  if (!input || typeof input !== "object" || Array.isArray(input)) throw createUserError("Die Sendevorbereitung ist ungültig.");
  const trackId = value => {
    if (value === null || value === undefined || value === "") return null;
    if (typeof value !== "string" || value.length > 512 || /[\u0000-\u001f\u007f]/.test(value))
      throw createUserError("Die Jingle-Auswahl ist ungültig.");
    return value;
  };
  const topic = input.topic === undefined ? "" : input.topic;
  if (typeof topic !== "string" || topic.length > 80 || /[\u0000-\u001f\u007f]/u.test(topic))
    throw createUserError("Das Sendungsthema darf höchstens 80 Zeichen enthalten.");
  if (input.wishboxOpen !== undefined && typeof input.wishboxOpen !== "boolean")
    throw createUserError("Die Wunschbox-Auswahl ist ungültig.");
  return { introTrackId: trackId(input.introTrackId), outroTrackId: trackId(input.outroTrackId), topic,
    wishboxOpen: input.wishboxOpen !== false };
}

function registerShowPreparationIpc({ ipcMain, readStoredSettings, saveStoredSettings, jingleFiles }) {
  ipcMain.handle("show:load-preparation", async () => sanitizeShowPreparation((await readStoredSettings()).showPreparation));
  ipcMain.handle("show:save-preparation", async (_event, input) => {
    const selection = sanitizeShowPreparation(input);
    for (const id of [selection.introTrackId, selection.outroTrackId]) {
      if (id && !jingleFiles.has(id)) throw createUserError("Ein ausgewählter Jingle ist nicht mehr verfügbar. Bitte wähle ihn neu aus.");
    }
    await saveStoredSettings({ showPreparation: selection });
    return selection;
  });
}

module.exports = { sanitizeShowPreparation, registerShowPreparationIpc };
