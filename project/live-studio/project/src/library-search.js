(function exposeLibrarySearch(root, factory) {
  const search = factory();
  if (typeof module === "object" && module.exports) module.exports = search;
  else root.MischwerkLibrarySearch = search;
})(globalThis, () => {
  const indexedText = new WeakMap();

  function normalizeQuery(value) {
    return String(value || "").trim().toLocaleLowerCase("de-DE");
  }

  function matchesTrack(track, query) {
    if (!query) return true;
    if (!track || typeof track !== "object") return false;

    let searchable = indexedText.get(track);
    if (searchable === undefined) {
      searchable = [track.title, track.artist, track.genre, track.album]
        .map((value) => String(value || ""))
        .join(" ")
        .toLocaleLowerCase("de-DE");
      indexedText.set(track, searchable);
    }
    return searchable.includes(query);
  }

  return Object.freeze({ normalizeQuery, matchesTrack });
});
