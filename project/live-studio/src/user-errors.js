"use strict";

function createUserError(message) {
  return Object.assign(new Error(message), { isUserMessage: true });
}

const systemMessages = {
  ENOENT: "Die benötigte Datei wurde nicht gefunden. Prüfe den ausgewählten Ordner.",
  EACCES: "Der Zugriff wurde verweigert. Prüfe die Zugriffsrechte und die Windows-Einstellungen.",
  EPERM: "Windows hat den Zugriff verweigert. Prüfe die Zugriffsrechte und die Windows-Einstellungen.",
  ENOSPC: "Auf dem Laufwerk ist nicht genügend freier Speicherplatz vorhanden.",
  EBUSY: "Die Datei oder das Gerät wird gerade verwendet. Bitte versuche es erneut.",
  ECONNREFUSED: "Die Gegenstelle hat die Verbindung abgelehnt. Prüfe die Verbindungseinstellungen.",
  ECONNRESET: "Die Verbindung wurde unterbrochen. Bitte versuche es erneut.",
  ENOTFOUND: "Die Serveradresse konnte nicht gefunden werden. Prüfe die Adresse und deine Internetverbindung.",
  EAI_AGAIN: "Die Serveradresse kann gerade nicht aufgelöst werden. Bitte versuche es erneut.",
  ETIMEDOUT: "Die Gegenstelle antwortet nicht rechtzeitig. Prüfe deine Internetverbindung und versuche es erneut.",
};

function userErrorMessage(error, fallback = "Die Aktion konnte nicht abgeschlossen werden. Bitte versuche es erneut.") {
  if (error?.isUserMessage === true && typeof error.message === "string" && error.message) return error.message;
  return systemMessages[error?.code] || fallback;
}

// Alle IPC-Aufrufe einschließlich der eingebundenen Fachmodule verwenden dieselbe Fehlergrenze.
function createApplicationIpc(ipcMain) {
  return {
    handle(channel, handler) {
      ipcMain.handle(channel, async (...args) => {
        try { return await handler(...args); }
        catch (error) { return { mischwerkUserError: userErrorMessage(error) }; }
      });
    },
  };
}

module.exports = { createUserError, userErrorMessage, createApplicationIpc };
