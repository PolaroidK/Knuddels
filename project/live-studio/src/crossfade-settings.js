(function exposeCrossfadeSettings(root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.MischwerkCrossfadeSettings = api;
})(globalThis, () => {
  "use strict";
  // Einzige Stelle für Lesen, Schreiben und Begrenzen der profilbezogenen Überblendungseinstellung.
  const MIN_SECONDS = 0;
  const MAX_SECONDS = 20;
  const DEFAULT_SECONDS = 3;

  function clampSeconds(value) {
    return Math.max(MIN_SECONDS, Math.min(MAX_SECONDS, value));
  }

  // Normalisiert eine abgeschlossene Eingabe; ungültige Werte fallen auf den gespeicherten Wert zurück.
  function normalizeInput(valueAsNumber, fallback = DEFAULT_SECONDS) {
    return clampSeconds(Number.isFinite(valueAsNumber) ? valueAsNumber : fallback).toFixed(1);
  }

  function createCrossfadeSettings({ storage, preferenceKey, isDefaultProfile }) {
    const keys = {
      seconds: () => preferenceKey("crossfade-seconds"),
      enabled: () => preferenceKey("crossfade-enabled"),
      dynamicVersion: () => preferenceKey("crossfade-dynamic-version"),
    };
    const read = (key, fallback) => {
      try {
        return storage.getItem(key) || fallback;
      } catch {
        return fallback;
      }
    };
    const write = (key, value) => {
      try {
        storage.setItem(key, value);
      } catch {}
    };

    // Altdaten-Migration (localStorage): Das Standardprofil übernimmt Werte aus den früheren
    // profillosen Schlüsseln mischwerk-crossfade-seconds/-enabled, solange der profilbezogene
    // Schlüssel fehlt. Ohne mischwerk-<Profil>-crossfade-dynamic-version wird eine alte
    // 8-Sekunden-Vorgabe einmalig auf die aktuelle Vorgabe gesetzt.
    function legacyValue(name, fallback) {
      if (!isDefaultProfile()) return fallback;
      return read(`mischwerk-${name}`, fallback);
    }

    function loadProfile() {
      let seconds = String(DEFAULT_SECONDS);
      let enabled = "true";
      try {
        seconds =
          storage.getItem(keys.seconds()) ||
          legacyValue("crossfade-seconds", String(DEFAULT_SECONDS));
        if (!storage.getItem(keys.dynamicVersion())) {
          if (seconds === "8") seconds = String(DEFAULT_SECONDS);
          storage.setItem(keys.seconds(), seconds);
          storage.setItem(keys.dynamicVersion(), "1");
        }
        enabled = storage.getItem(keys.enabled()) || legacyValue("crossfade-enabled", "true");
      } catch {}
      return {
        seconds: String(clampSeconds(Number(seconds) || 0)),
        enabled: enabled !== "false",
      };
    }

    return Object.freeze({
      loadProfile,
      readSeconds: () => Number(read(keys.seconds(), String(DEFAULT_SECONDS))),
      readEnabled: () => read(keys.enabled(), "true") !== "false",
      storedSecondsOr(fallback = DEFAULT_SECONDS) {
        try {
          return Number(storage.getItem(keys.seconds()) ?? fallback);
        } catch {
          return fallback;
        }
      },
      writeSeconds: (value) => write(keys.seconds(), String(value)),
      writeEnabled: (enabled) => write(keys.enabled(), String(enabled === true)),
    });
  }

  return { MIN_SECONDS, MAX_SECONDS, DEFAULT_SECONDS, clampSeconds, normalizeInput, createCrossfadeSettings };
});
