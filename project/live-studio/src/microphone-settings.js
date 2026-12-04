(function exposeMicrophoneSettings(root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.MischwerkMicrophoneSettings = api;
})(globalThis, () => {
function normalizeDuckingDb(settings = {}) {
  if (Number.isFinite(settings.duckingDb)) return Math.max(-30, Math.min(0, settings.duckingDb));
  // Altdaten-Migration: Ohne duckingDb gilt die alte Reglerposition ducking (0–1); 45 % werden zur
  // neuen Radiovorgabe von −14 dB.
  return Number.isFinite(settings.ducking) ? -Math.round(Math.max(0, Math.min(1, settings.ducking)) * 30) : -14;
}
function normalizeNoiseReduction(value) {
  return ["off", "medium", "strong"].includes(value) ? value : "medium";
}
return { normalizeDuckingDb, normalizeNoiseReduction };
});
