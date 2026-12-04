(function (root, factory) {
  "use strict";
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.MischwerkWishRecordingMatch = api;
})(typeof window === "object" ? window : globalThis, () => {
  "use strict";
  // Nur Vergleichsschlüssel normalisieren; Wunschtexte und Musikmetadaten bleiben erhalten.
  const normalize = value => String(value || "").normalize("NFKD").toLocaleLowerCase("de-DE")
    .replace(/\p{M}/gu, "").replace(/ß/g, "ss")
    .replace(/['’‘ʼ`´]/g, "").replace(/&/g, " and ")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .replace(/\b(?:ft|featuring)\b/g, "feat").replace(/\s+/g, " ").trim();
  const suggestionIndexes = new WeakMap();
  const parts = text => [...String(text || "").matchAll(/\s+[-–—|]\s*|\s*[-–—|]\s+|[–—|]/gu)]
    .map(match => [normalize(text.slice(0, match.index)), normalize(text.slice(match.index + match[0].length))])
    .filter(pair => pair.every(Boolean));

  // Begrenzter Schreibabstand einschließlich Buchstabendrehern.
  // Unscharfe Treffer bleiben Vorschläge zur Aufnahmeauswahl.
  function similarSpelling(left, right) {
    const shorter = Math.min(left.length, right.length), limit = shorter >= 12 ? 2 : 1;
    if (shorter < 2 || Math.abs(left.length - right.length) > limit || left === right) return false;
    let previous = Array.from({ length: right.length + 1 }, (_, index) => index), beforePrevious;
    for (let row = 1; row <= left.length; row++) {
      const current = new Array(right.length + 1).fill(limit + 1);
      current[0] = row;
      let minimum = limit + 1;
      for (let column = Math.max(1, row - limit); column <= Math.min(right.length, row + limit); column++) {
        current[column] = Math.min(previous[column] + 1, current[column - 1] + 1,
          previous[column - 1] + (left[row - 1] === right[column - 1] ? 0 : 1));
        if (row > 1 && column > 1 && left[row - 1] === right[column - 2] && left[row - 2] === right[column - 1])
          current[column] = Math.min(current[column], beforePrevious[column - 2] + 1);
        minimum = Math.min(minimum, current[column]);
      }
      if (minimum > limit) return false;
      beforePrevious = previous; previous = current;
    }
    return previous[right.length] <= limit;
  }

  function findRecordings(text, index) {
    const candidates = new Map(index.get(normalize(text)) || []), fields = suggestionIndexes.get(index), pairs = parts(text);
    for (const [left, right] of pairs) {
      for (const [title, artist] of [[left, right], [right, left]])
        for (const track of fields?.byTitle.get(title)?.values() || [])
          if (normalize(track.artist).replace(/\s/g, "") === artist.replace(/\s/g, "")) candidates.set(track.id, track);
    }
    if (candidates.size) return { candidates: [...candidates.values()], suggestions: [] };
    const suggestions = new Map();
    for (const [left, right] of pairs) {
      for (const [fixed, approximate] of [[left, right], [right, left]]) {
        for (const [lookup, otherField] of [[fields?.byTitle, "artist"], [fields?.byArtist, "title"]]) {
          for (const track of lookup?.get(fixed)?.values() || [])
            if (similarSpelling(approximate, normalize(track[otherField]))) suggestions.set(track.id, track);
        }
      }
    }
    if (!suggestions.size && fields) {
      // Bei Fehlern in beiden Feldern begrenzt das seltenste unveränderte Wort
      // die Kandidaten. Kein vollständiger Bibliothekslauf beim Rendern.
      const buckets = normalize(text).split(" ").map(word => fields.byWord.get(word)).filter(Boolean);
      const smallest = buckets.sort((left, right) => left.size - right.size)[0];
      for (const track of smallest?.values() || []) {
        const title = normalize(track.title), artist = normalize(track.artist);
        for (const [left, right] of pairs) {
          if ((left === title || similarSpelling(left, title)) && (right === artist || similarSpelling(right, artist))
              || (right === title || similarSpelling(right, title)) && (left === artist || similarSpelling(left, artist)))
            suggestions.set(track.id, track);
        }
      }
    }
    return { candidates: [], suggestions: [...suggestions.values()] };
  }

  function createLibraryIndex(tracks, index = new Map()) {
    if (!suggestionIndexes.has(index)) suggestionIndexes.set(index, { byTitle: new Map(), byArtist: new Map(), byWord: new Map() });
    const fields = suggestionIndexes.get(index);
    const add = (key, track) => {
      if (!key) return;
      if (!index.has(key)) index.set(key, new Map());
      index.get(key).set(track.id, track);
    };
    for (const track of tracks) {
      if (!normalize(track.title)) continue;
      for (const [lookup, key] of [[fields.byTitle, normalize(track.title)], [fields.byArtist, normalize(track.artist)]]) {
        if (!key) continue;
        if (!lookup.has(key)) lookup.set(key, new Map());
        lookup.get(key).set(track.id, track);
      }
      for (const word of new Set(normalize(`${track.title} ${track.artist || ""}`).split(" "))) {
        if (word.length < 4 || word === "feat") continue;
        if (!fields.byWord.has(word)) fields.byWord.set(word, new Map());
        fields.byWord.get(word).set(track.id, track);
      }
      add(normalize(track.title), track);
      if (normalize(track.artist)) {
        add(normalize(`${track.artist} ${track.title}`), track);
        add(normalize(`${track.title} ${track.artist}`), track);
        // Bandnamen wie a-ha, AHA und Aha dürfen dieselbe Aufnahme treffen.
        // Wortgrenzen im eigentlichen Titel und Versionszusätze bleiben erhalten.
        const compactArtist = normalize(track.artist).replace(/\s+/g, "");
        add(`${compactArtist} ${normalize(track.title)}`, track);
        add(`${normalize(track.title)} ${compactArtist}`, track);
      }
    }
    return index;
  }

  return Object.freeze({ normalize, createLibraryIndex, findRecordings });
});
