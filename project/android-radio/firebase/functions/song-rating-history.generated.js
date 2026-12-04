// Generiert aus hosting/preview/history-data.mjs; nur dort bearbeiten.
// Gemeinsame Auswahl für Titelhistorie und bewertbare, zuletzt gespielte Songs.
function parseHistoryTracks(rows, nowMillis = Date.now()) {
  if (!Array.isArray(rows)) return null;
  const ignored = new Set(["mischwerk dein radio", "dein mix auf mischwerk"]);
  const seen = new Set();
  return rows.map(row => {
    const timestamp = row?.timestamp, song = row?.metadata?.song;
    return Number.isSafeInteger(timestamp) && timestamp > 0 && timestamp <= Math.floor(nowMillis / 1000) &&
      typeof song === "string" && song.trim() && song.length <= 2000 && !/[\u0000-\u001f\u007f]/.test(song)
      ? { timestamp, song: song.trim() } : null;
  }).filter(entry => {
    if (!entry) return false;
    const normalized = entry.song.replace(/\s+/g, " ").toLowerCase();
    const key = `${entry.timestamp}:${normalized}`;
    if (normalized === "unknown" || ignored.has(normalized) || seen.has(key)) return false;
    seen.add(key);
    return true;
  }).sort((a, b) => b.timestamp - a.timestamp).slice(0, 10).map(entry => {
    const separator = entry.song.indexOf(" - ");
    const split = separator > 0 && separator + 3 < entry.song.length;
    return { timestamp: entry.timestamp, title: split ? entry.song.slice(separator + 3).trim() : entry.song,
      artist: split ? entry.song.slice(0, separator).trim() : "Interpret unbekannt" };
  });
}

module.exports = { parseHistoryTracks };
