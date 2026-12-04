"use strict";

(function exposeBroadcastMetadata(root) {
  function cleanMetadataText(value, limit = 256) {
    if (typeof value !== "string") return "";
    return Array.from(value.replace(/[\u0000-\u001f\u007f]/g, " ").trim()).slice(0, limit).join("");
  }

  function formatPresenterMetadata(username) {
    const name = cleanMetadataText(username, 128);
    return name ? `Live mit ${name}` : "MischWerk Radio";
  }

  function formatBroadcastMetadata(track, isJingle = false, username = "") {
    const fallback = formatPresenterMetadata(username);
    if (isJingle) {
      // Den gemeinsamen Streamtitel auch ohne Jingle-Dateinamen eindeutig aufteilen.
      const presenter = cleanMetadataText(username, 128).replace(/ - /g, " – ") || "Radio MischWerk";
      return `${presenter} - Live bei Radio MischWerk`;
    }
    if (!track || typeof track !== "object") return fallback;

    const title = cleanMetadataText(track.title);
    const artist = cleanMetadataText(track.artist);
    return cleanMetadataText(artist && title ? `${artist} - ${title}` : title || artist || fallback);
  }

  const api = { formatBroadcastMetadata, formatPresenterMetadata, cleanMetadataText };
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.MischwerkBroadcastMetadata = api;
})(globalThis);
