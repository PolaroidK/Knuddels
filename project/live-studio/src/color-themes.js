"use strict";

(function exposeColorThemes(root) {
  const themes = Object.freeze([
    { id: "blue", name: "Stahlblau", accent: "#648eae", deckB: "#82b6c1" },
    { id: "petrol", name: "Petrol", accent: "#428b92", deckB: "#8cae94" },
    { id: "forest", name: "Tannengrün", accent: "#4e896f", deckB: "#7fb2a5" },
    { id: "orange", name: "Dunkelorange", accent: "#bc7546", deckB: "#d0a16b" },
    { id: "copper", name: "Kupfer", accent: "#b17b5e", deckB: "#bfa47e" },
    { id: "red", name: "Rubinrot", accent: "#bd6673", deckB: "#ce976e" },
    { id: "purple", name: "Violett", accent: "#9075b0", deckB: "#b093bc" },
    { id: "graphite", name: "Graphit", accent: "#98989b", deckB: "#b9aca0" },
  ].map((theme) => Object.freeze(theme)));
  const byId = new Map(themes.map((theme) => [theme.id, theme]));
  // Altdaten-Lesekompatibilität: frühere Farbweltkennungen aus Profil- und Cloudeinstellungen.
  const legacyThemeAliases = Object.freeze({
    mint: "forest",
    navy: "blue",
    sage: "forest",
    olive: "forest",
    amber: "orange",
    burgundy: "red",
    plum: "purple",
    rose: "red",
    slate: "blue",
  });
  const defaultTheme = "orange";

  // Nur aktuelle Kennungen, etwa für Cloudprofile; lokale Altwerte übersetzt normalizeTheme.
  function isCurrentTheme(value) {
    return typeof value === "string" && byId.has(value);
  }

  function normalizeTheme(value) {
    if (typeof value !== "string") return defaultTheme;
    if (byId.has(value)) return value;
    return Object.hasOwn(legacyThemeAliases, value) ? legacyThemeAliases[value] : defaultTheme;
  }

  function getTheme(value) {
    return byId.get(normalizeTheme(value));
  }

  const api = Object.freeze({ themes, defaultTheme, isCurrentTheme, normalizeTheme, getTheme });
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.MischwerkColorThemes = api;
})(globalThis);
