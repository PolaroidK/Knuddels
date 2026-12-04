import { usesFirebaseEmulator } from "./firebase-environment.js";

const endpoint = "https://mischwerk.sp.radio.fm/statistics?json=1";
let running = false;
let disposed = false;
let activeRequest;
let lastDisplay = "";

function parseTrack(data) {
  if (!data || Array.isArray(data) || data.error || data.status === "error" || !Array.isArray(data.streams) ||
      !Number.isSafeInteger(data.totalstreams) || data.totalstreams < data.streams.length ||
      !Number.isSafeInteger(data.activestreams) || data.activestreams < 0 || data.activestreams > data.totalstreams) {
    throw new Error("statistics_invalid");
  }
  const streams = data.streams;
  if (streams.some(stream => !stream || typeof stream !== "object" || Array.isArray(stream) ||
      ![0, 1].includes(stream.streamstatus) || ![0, 1].includes(stream.backupstatus)) ||
      streams.filter(stream => stream.streamstatus === 1 || stream.backupstatus === 1).length !== data.activestreams) {
    throw new Error("statistics_status");
  }
  const matches = streams.filter(stream => stream.id === 1);
  if (matches.length !== 1) throw new Error("statistics_identity");
  const stream = matches[0];
  if (stream.streampath !== "/stream" || stream.serverurl !== "https://mischwerk.spcast.eu" ||
      (stream.streamstatus !== 1 && stream.backupstatus !== 1)) throw new Error("statistics_inactive");
  const song = typeof stream.songtitle === "string" ? stream.songtitle.trim() : "";
  if (!song || song.length > 2000 || /[\u0000-\u001f\u007f]/.test(song) || song.toLowerCase() === "unknown" ||
      song.toLowerCase() === String(stream.servertitle || "").trim().toLowerCase() || /^[<{\[]/.test(song)) {
    throw new Error("statistics_song");
  }
  const divider = song.indexOf(" - ");
  const artist = divider > 0 ? song.slice(0, divider).trim() : "";
  const title = artist ? song.slice(divider + 3).trim() : "";
  return { title: title || song, artist: title ? artist : "" };
}

function publish(track) {
  if (disposed) return;
  const detail = { title: track?.title || "", artist: track?.artist || "", source: "statistics",
    origin: "unknown", available: !!track, observedAt: Date.now(), updatedAt: 0 };
  const key = JSON.stringify([detail.title, detail.artist, detail.available]);
  if (lastDisplay === key) return;
  lastDisplay = key;
  window.dispatchEvent(new CustomEvent("radio:current-track", { detail }));
}

async function refresh() {
  if (disposed || running || usesFirebaseEmulator ||
      (document.hidden && !document.querySelector(".play-button")?.classList.contains("is-playing"))) return;
  running = true;
  const controller = new AbortController();
  activeRequest = controller;
  const timeout = window.setTimeout(() => controller.abort(), 10_000);
  try {
    // Diesen bestätigten Pfad exakt verwenden: zusätzliche Queryparameter liefern beim Anbieter 404.
    const response = await fetch(endpoint, { cache: "no-store", credentials: "omit", signal: controller.signal });
    if (!response.ok || !/^application\/json(?:\s*;|$)/i.test(response.headers.get("content-type") || "")) {
      throw new Error("statistics_unavailable");
    }
    publish(parseTrack(await response.json()));
  } catch (_) {
    publish(null);
  } finally {
    window.clearTimeout(timeout);
    activeRequest = null;
    running = false;
  }
}

refresh();
const timer = window.setInterval(refresh, 1000);
document.addEventListener("visibilitychange", () => { if (!document.hidden) refresh(); });
window.addEventListener("pagehide", event => {
  if (event.persisted) return;
  disposed = true;
  window.clearInterval(timer);
  activeRequest?.abort();
});
