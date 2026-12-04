"use strict";

const { setTimeout: delay } = require("node:timers/promises");
const { randomUUID } = require("node:crypto");
const { createUserError } = require("./user-errors");

const STATUS_URL = "https://mischwerk.sp.radio.fm/scripts/json/station_nowplaying.php";
const TRACK_URL = "https://mischwerk.spcast.eu:9030/api/nowplaying/2";
const TIME_URL = "https://mischwerk.spcast.eu:9030/api/time";
// AzuraCast CurrentSong::recalculate berücksichtigt SongHistory::PLAYBACK_DELAY_SECONDS.
// played_at allein liegt deshalb fünf Sekunden hinter der Wiedergabeuhr der API.
const PLAYBACK_DELAY_SECONDS = 5;
const START_TOLERANCE_MS = 250;
const statusError = () => Object.assign(createUserError("Die AutoDJ-Restlaufzeit konnte noch nicht zuverlässig gelesen werden."), { retryableAutoDjStatus: true });
const refreshError = () => createUserError("Der AutoDJ meldet auch nach mehreren Abfragen keine verlässlichen Zeitdaten. Der Sendestart wurde beendet. Bitte versuche es erneut.");

function usesAutoDjStart(server) {
  return server?.id === "default" && server.builtInPresetId === "mischwerk-spcast" && server.host === "mischwerk.spcast.eu";
}

function parseAutoDjStatus(data, serverTime, receivedAt) {
  const autoDj = data?.spcast_autodj;
  const mounts = data?.spcast_live?.mounts;
  if (!mounts || typeof mounts !== "object" || Array.isArray(mounts)) throw statusError();
  if (Object.entries(mounts).some(([mount, info]) => mount !== "/autodj" && info?.status === "Active")
      || autoDj?.live?.is_live === true) {
    throw createUserError("Auf dem Sender läuft inzwischen eine andere Quelle. Der automatische Sendestart wurde angehalten. Nutze bei einem anderen DJ die DJ-Übergabe.");
  }
  if (autoDj?.is_online !== true || autoDj?.live?.is_live !== false || mounts["/autodj"]?.status !== "Active")
    throw createUserError("Der AutoDJ ist derzeit nicht als aktive Quelle bestätigt. Der Sendestart wurde angehalten.");
  const track = autoDj.now_playing;
  const { played_at: startedAt, duration, elapsed, remaining, sh_id: id } = track || {};
  if (![startedAt, duration, elapsed, remaining, id].every(Number.isFinite)
      || startedAt <= 0 || duration <= 0 || duration > 86400 || elapsed < 0 || remaining < 0
      || Math.abs(duration - elapsed - remaining) > 2 || !Number.isFinite(serverTime)) throw statusError();
  const secondsLeft = startedAt + duration - PLAYBACK_DELAY_SECONDS - serverTime / 1000;
  if (secondsLeft < -10 || secondsLeft > duration + 2) throw statusError();
  const title = typeof track.song?.text === "string"
    ? track.song.text.replace(/[\u0000-\u001f\u007f]/g, " ").trim().slice(0, 200) : "Aktueller AutoDJ-Titel";
  return { key: `${id}:${startedAt}`, title, deadline: receivedAt + secondsLeft * 1000 };
}

async function readAutoDjStatus({ signal, fetchImpl = fetch, now = () => performance.now(), clockState = {}, timeoutMs = 5000 }) {
  const batch = new AbortController();
  try {
    signal.throwIfAborted();
    const requestSignal = AbortSignal.any([signal, batch.signal, AbortSignal.timeout(Math.max(1, Math.ceil(timeoutMs)))]);
    async function readJson(url) {
      const startedAt = now();
      const response = await fetchImpl(`${url}?t=${randomUUID()}`, {
        signal: requestSignal,
        headers: { Accept: "application/json", "Cache-Control": "no-cache, no-store", Pragma: "no-cache" },
        cache: "no-store", redirect: "error",
      });
      if (!response.ok) throw statusError();
      let size = 0;
      const chunks = [];
      for await (const chunk of response.body) {
        size += chunk.length;
        if (size > 262144) throw statusError();
        chunks.push(Buffer.from(chunk));
      }
      requestSignal.throwIfAborted();
      return { data: JSON.parse(Buffer.concat(chunks).toString("utf8")),
        serverDate: Date.parse(response.headers.get("date")), receivedAt: now(), startedAt };
    }
    const syncClock = !Number.isFinite(clockState.serverTime) || now() - clockState.receivedAt >= 60000;
    const [track, source, clock] = await Promise.all([
      readJson(TRACK_URL), readJson(STATUS_URL), syncClock ? readJson(TIME_URL) : null,
    ]);
    signal.throwIfAborted();
    if (clock) {
      const timestamp = clock.data?.timestamp;
      if (!Number.isFinite(timestamp) || timestamp <= 0 || !Number.isFinite(clock.serverDate)
          || Math.abs(clock.serverDate / 1000 - timestamp) > 2) throw statusError();
      const precise = Date.parse(clock.data.utc_json);
      const serverTime = Number.isFinite(precise) && Math.abs(precise - timestamp * 1000) < 1000 ? precise : timestamp * 1000;
      // Die halbe Rundlaufzeit gleicht den Transportweg der Serverzeit näherungsweise aus.
      Object.assign(clockState, { serverTime: serverTime + (clock.receivedAt - clock.startedAt) / 2, receivedAt: clock.receivedAt });
    }
    if (track.data?.station?.id !== 2 || track.data.station.shortcode !== "autodj") throw statusError();
    const receivedAt = now();
    // elapsed/remaining können laut Original-API zwischengespeichert sein.
    // Titelbeginn, Dauer, Anbieter-Versatz und synchronisierte Serverzeit bestimmen das Ende.
    return parseAutoDjStatus({ spcast_autodj: track.data, spcast_live: source.data?.spcast_live },
      clockState.serverTime + receivedAt - clockState.receivedAt, receivedAt);
  } catch (error) {
    signal.throwIfAborted();
    // Eigene Meldungen bleiben erhalten; fremde Netzwerkantworten nie anzeigen.
    if (error?.isUserMessage) throw error;
    throw statusError();
  } finally { batch.abort(); }
}

async function waitForAutoDjEnd({ signal, onUpdate, readStatus = readAutoDjStatus,
  now = () => performance.now(), sleep = (ms, signal) => delay(ms, undefined, { signal }),
  every = setInterval, clear = clearInterval, prepare = async () => {}, discard = () => {} }) {
  let target = null, deadline = 0, refreshDeadline = null, lastDisplay = "";
  let prepared = false, verifiedAt = -Infinity;
  const clockState = {};
  const update = () => {
    if (signal.aborted) return;
    if (!target && refreshDeadline === null) return;
    const refreshing = refreshDeadline !== null;
    const remainingSeconds = refreshing ? null : Math.max(0, Math.ceil((deadline - now()) / 1000));
    const retryRemainingSeconds = refreshing ? Math.max(0, Math.ceil((refreshDeadline - now()) / 1000)) : null;
    const display = `${refreshing}:${remainingSeconds}:${retryRemainingSeconds}`;
    if (display !== lastDisplay) {
      lastDisplay = display;
      onUpdate({ remainingSeconds, title: target?.title || "", refreshing, retryRemainingSeconds });
    }
  };
  async function readFreshStatus() {
    const expiresAt = now() + 20000;
    for (;;) {
      signal.throwIfAborted();
      try {
        const current = await readStatus({ signal, clockState, timeoutMs: Math.min(5000, expiresAt - now()) });
        signal.throwIfAborted();
        if (now() > expiresAt) throw refreshError();
        if (!Number.isFinite(current?.deadline)) throw statusError();
        const sameTarget = target && current.key === target.key;
        if (current.deadline <= now() && (!sameTarget || now() - current.deadline > START_TOLERANCE_MS)) throw statusError();
        refreshDeadline = null;
        return current;
      } catch (error) {
        signal.throwIfAborted();
        if (error?.retryableAutoDjStatus !== true) throw error;
        if (now() >= expiresAt) throw refreshError();
        // Nach unstimmigen Daten auch die Serveruhr erneut synchronisieren.
        delete clockState.serverTime;
        delete clockState.receivedAt;
        refreshDeadline = expiresAt;
        update();
        await sleep(Math.min(2000, expiresAt - now()), signal);
        if (now() >= expiresAt) throw refreshError();
      }
    }
  }
  signal.throwIfAborted();
  const timer = every(update, 200);
  try {
    target = await readFreshStatus();
    deadline = target.deadline;
    verifiedAt = now();
    update();
    for (;;) {
      signal.throwIfAborted();
      const remaining = deadline - now();
      if (remaining <= 0 && prepared && now() - deadline <= START_TOLERANCE_MS && now() - verifiedAt <= 3000) {
        update();
        return { assertReady() {
          signal.throwIfAborted();
          if (now() - deadline > START_TOLERANCE_MS)
            throw createUserError("Das Zeitfenster für die AutoDJ-Übernahme wurde verpasst. Bitte starte die Sendung erneut.");
        } };
      }
      if (remaining <= 0) {
        // Keine verspätete Anmeldung mitten im Folgetitel, auch bei kaltem Erststart.
        discard();
        prepared = false;
        target = null;
      } else if (!prepared && remaining <= 3000) {
        await prepare();
        signal.throwIfAborted();
        prepared = true;
        // Nach langsamer Vorbereitung erst neu prüfen, niemals nachträglich aufschalten.
        if (now() >= deadline) continue;
      } else if (prepared && remaining <= 1000) {
        // Im eigentlichen Umschaltzeitpunkt keine HTTP-, Konto- oder Datei-Abfragen.
        await sleep(remaining, signal);
        continue;
      } else {
        const nextStep = prepared ? remaining - 1000 : Math.max(0, remaining - 3000);
        await sleep(Math.min(5000, nextStep), signal);
      }
      signal.throwIfAborted();
      const current = await readFreshStatus();
      signal.throwIfAborted();
      // Vorab veröffentlichte Folgetitel kürzen den ursprünglichen Titel nicht.
      // Nach einem verpassten Startfenster dagegen den inzwischen laufenden Titel
      // neu abwarten, damit auch eine spätere Erholung keine Musik abschneidet.
      if (!target || (current.key !== target.key && now() - deadline > START_TOLERANCE_MS)) {
        discard();
        prepared = false;
        target = current;
        deadline = current.deadline;
      } else if (current.key === target.key) deadline = current.deadline;
      verifiedAt = now();
      update();
    }
  } finally { clear(timer); }
}

module.exports = { usesAutoDjStart, parseAutoDjStatus, readAutoDjStatus, waitForAutoDjEnd };
