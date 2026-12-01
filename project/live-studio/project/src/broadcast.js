const { createUserError } = require("./user-errors");
const net = require("node:net");
const tls = require("node:tls");
const http = require("node:http");
const https = require("node:https");
const path = require("node:path");
const { spawn } = require("node:child_process");
const { formatPresenterMetadata, cleanMetadataText } = require("./broadcast-metadata");
const { shortVersion: appVersion } = require("../package.json");
const { BroadcastProgress, createSourceWriter } = require("./broadcast-progress");

function waitForEvent(target, event, milliseconds) {
  if (!target) return Promise.resolve(true);
  return new Promise(resolve => {
    const done = success => {
      clearTimeout(timer);
      target.removeListener(event, completed);
      target.removeListener("error", failed);
      resolve(success);
    };
    const completed = () => done(true), failed = () => done(false);
    const timer = setTimeout(() => done(false), milliseconds);
    timer.unref();
    target.once(event, completed);
    target.once("error", failed);
  });
}

function formatIcecastConnectionError(error) {
  const statusCode = Number(error?.statusCode);
  const responseStatuses = Array.isArray(error?.responseStatuses) ? error.responseStatuses : [];
  const responseSequence = responseStatuses.length > 1
    ? ` (Antwortfolge: ${responseStatuses.map((status) => status === 100 ? "100 Continue" : `HTTP ${status}`).join(" → ")})`
    : "";
  if (Number.isInteger(statusCode) && statusCode > 0) {
    if (statusCode === 401) {
      const details = [];
      const server = sanitizeResponseHeader(error?.responseHeaders?.server);
      const challenge = sanitizeResponseHeader(error?.responseHeaders?.["www-authenticate"]);
      if (server) details.push(`Server: ${server}`);
      if (challenge) details.push(`Authentifizierung: ${challenge}`);
      const responseDetails = details.length ? ` (${details.join("; ")})` : "";
      return `Der Sendeserver hat die Anmeldung abgelehnt (HTTP 401)${responseSequence}${responseDetails}. Prüfe die Live-Zugangsdaten.`;
    }
    if (statusCode === 403)
      return "Der Sendeserver hat den Sendestart abgelehnt (HTTP 403). Prüfe Mountpoint und Senderstatus.";
    if (statusCode === 404)
      return "Der Mountpoint wurde nicht gefunden (HTTP 404). Prüfe ihn in den Verbindungsdaten deines Sendezugangs.";
    if (statusCode === 409)
      return "Der Mountpoint ist bereits belegt (HTTP 409). Beende einen anderen Encoder, bevor du MischWerk startest.";
    if (statusCode === 503)
      return "Der Sendeserver nimmt derzeit keine neue Quelle an (HTTP 503). Prüfe, ob bereits ein Encoder verbunden ist.";
    return `Der Sendeserver hat die Verbindung mit HTTP ${statusCode} abgelehnt.`;
  }

  if (error?.code === "ENOTFOUND" || error?.code === "EAI_AGAIN")
    return "Die Serveradresse konnte nicht aufgelöst werden. Prüfe Adresse und Internetverbindung.";
  if (error?.code === "ECONNREFUSED")
    return "Der Sendeserver hat die Verbindung abgewiesen. Prüfe Serveradresse und Port.";
  if (error?.code === "ECONNRESET")
    return "Der Sendeserver hat die Verbindung vor Abschluss des Icecast-Handshakes geschlossen.";
  if (error?.code === "ETIMEDOUT")
    return "Beim Verbindungsaufbau ist eine Zeitüberschreitung aufgetreten. Prüfe die Internetverbindung.";
  if (typeof error?.code === "string" && /^(?:ERR_TLS|ERR_SSL)/.test(error.code))
    return "Die verschlüsselte Verbindung ist fehlgeschlagen. Prüfe TLS und den dafür vorgesehenen Port.";

  return "Die Verbindung zum Sendeserver konnte nicht hergestellt werden.";
}

function sanitizeResponseHeader(value) {
  if (typeof value !== "string") return "";
  return value.replace(/[\r\n\u0000-\u001f\u007f]/g, " ").trim().slice(0, 160);
}

function buildIcecastHandshake(server, password) {
  const bitrateKbps = broadcastBitrateKbps(server);
  const hostHeader = net.isIP(server.host) === 6 ? `[${server.host}]` : server.host;
  const defaultPort = server.tls ? 443 : 80;
  const hostValue = server.port === defaultPort ? hostHeader : `${hostHeader}:${server.port}`;
  const credentials = Buffer.from(`${server.username}:${password}`, "utf8").toString("base64");
  const mountpoint = encodeURI(server.mountpoint);
  return [
    // BUTT lässt den Standardport im Host-Header weg; manche Proxy-Frontends erwarten das.
    `PUT ${mountpoint} HTTP/1.1`,
    `Host: ${hostValue}`,
    `Authorization: Basic ${credentials}`,
    "Content-Type: audio/mpeg",
    `User-Agent: MischWerk/${appVersion}`,
    `ice-bitrate: ${bitrateKbps}`,
    "ice-name: MischWerk Radio",
    `ice-description: ${formatPresenterMetadata(server.presenterName)}`,
    `Ice-Public: ${server.isPublic ? "1" : "0"}`,
    `ice-audio-info: ice-bitrate=${bitrateKbps};ice-channels=2;ice-samplerate=44100`,
    "Expect: 100-continue",
    "",
    "",
  ].join("\r\n");
}

function broadcastBitrateKbps(server) {
  return [32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320].includes(server?.bitrateKbps) ? server.bitrateKbps : 128;
}

class BroadcastSession {
  constructor({ server, password, app, attachAudio, detachAudio, onStatus, onDiagnostic = () => {}, muted = false,
    beforeConnect = async () => {}, waitForReconnect = milliseconds => new Promise(resolve => setTimeout(resolve, milliseconds)) }) {
    this.serverSettings = { ...server };
    this.password = password;
    this.app = app;
    this.attachAudio = attachAudio;
    this.detachAudio = detachAudio;
    this.onStatus = onStatus;
    this.onDiagnostic = onDiagnostic;
    this.muted = muted === true;
    this.beforeConnect = beforeConnect;
    this.waitForReconnect = waitForReconnect;
    this.pcmServer = null;
    this.pcmSocket = null;
    this.icecastSocket = null;
    this.preparedConnection = null;
    this.encoderReady = false;
    this.encoder = null;
    this.stopping = false;
    this.status = "connecting";
    this.lastError = null;
    this.reconnectTask = null;
    this.stopTask = null;
    this.metadataQueue = Promise.resolve();
    this.metadataGeneration = 0;
    this.metadataRequest = null;
    this.lastMetadata = null;
    this.progress = new BroadcastProgress();
    this.sourceWriter = null;
  }

  async start() {
    const ffmpegPath = this.app.isPackaged
      ? path.join(process.resourcesPath, "audio-engine", "ffmpeg", "ffmpeg.exe")
      : path.join(__dirname, "..", "..", "../../build/live-studio", "ffmpeg-runtime", "ffmpeg.exe");
    const args = [
      "-hide_banner", "-loglevel", "error",
      "-f", "f32le", "-ar", "44100", "-ac", "2", "-i", "pipe:0",
      "-vn", "-map", "0:a:0", "-ar", "44100", "-ac", "2",
      "-af", "alimiter=limit=0.89125094:attack=5:release=250:level=0:latency=1",
      "-c:a", "libmp3lame", "-b:a", `${broadcastBitrateKbps(this.serverSettings)}k`,
      "-f", "mp3", "-flush_packets", "1", "pipe:1",
    ];

    this.encoder = spawn(ffmpegPath, args, { windowsHide: true, stdio: ["pipe", "pipe", "ignore"] });
    this.encoder.once("error", () => this.fail("Der MP3-Encoder konnte nicht gestartet werden."));
    this.encoder.stdin.on("error", () => this.fail("Der Encoder-Eingang wurde unterbrochen."));
    this.encoder.once("exit", () => {
      if (!this.stopping) this.fail("Der MP3-Encoder wurde beendet.");
    });

    this.pcmServer = net.createServer((socket) => {
      if (this.pcmSocket || this.stopping) {
        socket.destroy();
        return;
      }
      this.pcmSocket = socket;
      socket.on("data", chunk => this.progress.pcm(chunk.length));
      socket.on("error", () => this.fail("Der Audioeingang wurde unterbrochen."));
      socket.on("close", () => {
        this.pcmSocket = null;
        if (!this.stopping) this.fail("Der Audioeingang wurde unterbrochen.");
      });
      socket.pipe(this.encoder.stdin);
    });
    this.pcmServer.on("error", () => this.fail("Der lokale Sendeeingang konnte nicht geöffnet werden."));
    await new Promise((resolve, reject) => {
      this.pcmServer.listen(0, "127.0.0.1", resolve);
      this.pcmServer.once("error", reject);
    });

    this.encoder.stdout.on("error", () => this.fail("Der MP3-Datenstrom wurde unterbrochen."));
    let frameTail = Buffer.alloc(0);
    const detectFrame = chunk => {
      const bytes = Buffer.concat([frameTail, chunk]);
      for (let i = 0; i + 3 < bytes.length; i++) {
        if (bytes[i] === 0xff && (bytes[i + 1] & 0xfe) === 0xfa
            && (bytes[i + 2] & 0xf0) !== 0 && (bytes[i + 2] & 0xf0) !== 0xf0
            && (bytes[i + 2] & 0x0c) !== 0x0c) {
          this.encoderReady = true;
          this.encoder.stdout.removeListener("data", detectFrame);
          this.onDiagnostic("encoder-bereit");
          return;
        }
      }
      frameTail = bytes.subarray(Math.max(0, bytes.length - 3));
    };
    this.encoder.stdout.on("data", detectFrame);
    const port = this.pcmServer.address().port;
    // Audiogerät und Encoder werden vor der Anmeldung gestartet; der MP3-Ausgang wird bis zum
    // angenommenen Handshake verworfen, damit ein Titel ohne Encoder-Anlaufzeit beginnen kann.
    this.encoder.stdout.resume();
    await this.attachAudio({ action: "broadcast-attach", host: "127.0.0.1", port, muted: this.muted });
    if (this.stopping || this.status === "error")
      throw this.lastError || createUserError("Der Audioeingang konnte nicht gestartet werden.");
    this.onStatus({ status: "connecting", text: "Verbinde mit Sendeserver …" });
    const readiness = await this.beforeConnect({
      warmup: () => this.waitForEncoderReady(),
      prepare: () => this.prepareConnection(),
      discard: () => this.discardPreparedConnection(),
    });
    if (this.stopping || this.status === "error") throw createUserError("Der Sendestart wurde abgebrochen.");
    readiness?.assertReady();
    const connection = await this.connectToIcecast();
    this.icecastSocket = connection.socket;
    if (this.stopping || this.status === "error") throw createUserError("Die Verbindung zum Sendeserver ist fehlgeschlagen.");
    this.encoder.stdout.pause();
    this.attachSourceWriter(this.icecastSocket);
    this.encoder.stdout.resume();
    // Icecast kann den HTTP-Request während des offenen Audiostreams dauerhaft
    // ohne abschließende Antwort halten. Eine spätere Ablehnung bleibt am Socket
    // angebunden und setzt den Status dann auf Fehler.
    this.status = "live";
    connection.monitor();
    this.onStatus({ status: "live", text: "Sendung läuft" });
    return { status: this.status };
  }

  async updateMetadata(title) {
    if (this.stopping || this.status !== "live")
      throw createUserError("Die Titelanzeige kann nur während einer laufenden Sendung aktualisiert werden.");

    const song = cleanMetadataText(title);
    if (!song) throw createUserError("Der Titel für die Streamanzeige ist leer.");

    const generation = this.metadataGeneration;
    const task = this.metadataQueue.catch(() => {}).then(async () => {
      if (this.stopping || this.status !== "live" || generation !== this.metadataGeneration)
        throw createUserError("Die Titelübertragung gehört nicht mehr zur aktiven Sendung.");
      if (song === this.lastMetadata) return { updated: true, changed: false };
      await this.sendMetadata(song, generation);
      if (this.stopping || this.status !== "live" || generation !== this.metadataGeneration)
        throw createUserError("Die Titelübertragung gehört nicht mehr zur aktiven Sendung.");
      this.lastMetadata = song;
      return { updated: true, changed: true };
    });
    this.metadataQueue = task;
    return task;
  }

  attachSourceWriter(socket) {
    const generation = this.progress.begin();
    let first = true;
    const writer = createSourceWriter(socket, bytes => {
      this.progress.source(bytes, generation);
      if (first && this.progress.connectionGeneration === generation) {
        first = false;
        this.onDiagnostic("erstes-encoder-byte-gesendet");
      }
    });
    writer.on("error", () => this.handleConnectionLoss(socket));
    this.sourceWriter = writer;
    this.encoder.stdout.pipe(writer, { end: false });
  }

  sampleConnectionEvidence() {
    if (this.stopping || this.status !== "live" || !this.icecastSocket?.writable
        || this.icecastSocket.destroyed || !this.encoderReady || this.encoder?.exitCode !== null) return null;
    return this.progress.sample();
  }

  resetMetadata() {
    ++this.metadataGeneration;
    this.lastMetadata = null;
    this.metadataRequest?.destroy();
    this.metadataRequest = null;
  }

  async sendMetadata(song, generation) {
    const host = this.serverSettings.host;
    const hostname = net.isIP(host) === 6 ? `[${host}]` : host;
    const endpoint = new URL(`${this.serverSettings.tls ? "https" : "http"}://${hostname}:${this.serverSettings.port}/admin/metadata`);
    endpoint.searchParams.set("mount", this.serverSettings.mountpoint);
    endpoint.searchParams.set("mode", "updinfo");
    endpoint.searchParams.set("song", song);
    // MP3-Metadaten werden sonst von Icecast gegebenenfalls als Latin-1 interpretiert.
    endpoint.searchParams.set("charset", "UTF-8");
    const transport = this.serverSettings.tls ? https : http;

    await new Promise((resolve, reject) => {
      let settled = false;
      let timer;
      const finish = (error) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        if (this.metadataRequest === request) this.metadataRequest = null;
        if (error) reject(error); else resolve();
      };
      const failed = () => finish(createUserError("Die Titelanzeige konnte nicht aktualisiert werden."));
      const request = transport.get(endpoint, {
        headers: {
          Authorization: `Basic ${Buffer.from(`${this.serverSettings.username}:${this.password}`, "utf8").toString("base64")}`,
          "User-Agent": `MischWerk/${appVersion}`,
        },
      }, (response) => {
        let size = 0;
        const chunks = [];
        response.on("data", chunk => {
          size += chunk.length;
          if (size > 16384) { failed(); response.destroy(); return; }
          chunks.push(chunk);
        });
        response.once("error", failed);
        response.once("aborted", failed);
        response.once("end", () => {
          if (this.stopping || this.status !== "live" || generation !== this.metadataGeneration) return failed();
          if (!(response.statusCode >= 200 && response.statusCode < 300))
            return finish(createUserError("Der Sendeserver hat die Titelanzeige abgewiesen."));
          const body = Buffer.concat(chunks).toString("utf8").trim();
          // Auch HTTP 200 kann einen Icecast-Fehler oder eine Proxy-Anmeldeseite enthalten.
          const message = body.match(/<message>([\s\S]*?)<\/message>/i)?.[1];
          // Icecast 2.5 meldet auch „Mountpoint will not accept URL updates“ mit return=1.
          const confirmed = /<return>\s*1\s*<\/return>/i.test(body)
            && (!message || /metadata update successful/i.test(message));
          if (!confirmed && !/^OK$/i.test(body))
            return finish(createUserError("Der Sendeserver hat die Titelanzeige nicht bestätigt."));
          finish();
        });
      });
      this.metadataRequest = request;
      // Gesamte Anfrage begrenzen, auch bei einer nur tröpfelnden Antwort.
      timer = setTimeout(() => { failed(); request.destroy(); }, 6000);
      timer.unref();
      request.once("error", failed);
    });
  }

  async waitForEncoderReady() {
    const expires = performance.now() + 10000;
    while (!this.encoderReady) {
      if (this.stopping || this.status === "error") throw createUserError("Die Audiovorbereitung wurde abgebrochen.");
      if (performance.now() >= expires) throw createUserError("Der Encoder liefert noch kein Audio. Bitte prüfe die Audioverbindung und starte erneut.");
      await new Promise(resolve => setTimeout(resolve, 25));
    }
  }

  createSourceSocket() {
    const { host, port, tls: secure } = this.serverSettings;
    return secure ? tls.connect({ host, port, servername: net.isIP(host) ? undefined : host }) : net.connect({ host, port });
  }

  prepareConnection() {
    this.discardPreparedConnection();
    return new Promise((resolve, reject) => {
      const socket = this.createSourceSocket();
      const prepared = { socket, error: null, cleanup: null };
      this.preparedConnection = prepared;
      let connected = false;
      const onError = error => {
        prepared.error = error;
        if (!connected) { clearTimeout(timer); reject(createUserError(formatIcecastConnectionError(error))); }
      };
      const onClose = () => onError(Object.assign(new Error("closed"), { code: "ECONNRESET" }));
      const onConnect = () => {
        clearTimeout(timer);
        connected = true;
        socket.setNoDelay(true);
        this.onDiagnostic("sendetransport-vorbereitet");
        resolve();
      };
      const event = this.serverSettings.tls ? "secureConnect" : "connect";
      const timer = setTimeout(() => { onError(Object.assign(new Error("timeout"), { code: "ETIMEDOUT" })); socket.destroy(); }, 12000);
      timer.unref();
      socket.on("error", onError);
      socket.on("close", onClose);
      socket.once(event, onConnect);
      prepared.cleanup = () => {
        clearTimeout(timer);
        socket.removeListener("error", onError);
        socket.removeListener("close", onClose);
        socket.removeListener(event, onConnect);
        if (!connected) reject(createUserError("Die Verbindungsvorbereitung wurde abgebrochen."));
      };
      // Erst connectToIcecast sendet PUT, Zugangsdaten und Audio. Ein offener
      // TCP-/TLS-Transport meldet noch keine Quelle beim Sender an.
    });
  }

  discardPreparedConnection() {
    const prepared = this.preparedConnection;
    this.preparedConnection = null;
    if (prepared) { prepared.cleanup(); prepared.socket.destroy(); }
  }

  connectToIcecast() {
    return new Promise((resolve, reject) => {
      const secure = this.serverSettings.tls;
      const prepared = this.preparedConnection;
      this.preparedConnection = null;
      prepared?.cleanup();
      if (prepared && (prepared.error || prepared.socket.destroyed)) {
        prepared.socket.destroy();
        reject(createUserError("Die vorbereitete Sendeverbindung wurde unterbrochen. Bitte starte die Sendung erneut."));
        return;
      }
      const socket = prepared?.socket || this.createSourceSocket();
      this.icecastSocket = socket;
      let response = Buffer.alloc(0);
      const responseStatuses = [];
      let readySettled = false;
      let acceptedSettled = false;
      let acceptedDiagnosticLogged = false;
      let connectionHandlersAttached = false;
      let handshakeFailed = false;
      let timeout;
      let resolveReady;
      let rejectReady;
      let resolveAccepted;
      let rejectAccepted;
      const accepted = new Promise((acceptResolve, acceptReject) => {
        resolveAccepted = acceptResolve;
        rejectAccepted = acceptReject;
      });
      accepted.catch(() => {});

      const finishConnection = (error) => {
        clearTimeout(timeout);
        socket.removeListener("data", onHandshakeData);
        socket.removeListener("error", onError);
        if (error) {
          const serverGrantedBody = readySettled;
          handshakeFailed = true;
          socket.destroy();
          if (serverGrantedBody) this.fail(formatIcecastConnectionError(error));
          if (!readySettled) {
            readySettled = true;
            rejectReady(createUserError(formatIcecastConnectionError(error)));
          }
          if (!acceptedSettled) {
            acceptedSettled = true;
            rejectAccepted(createUserError(formatIcecastConnectionError(error)));
          }
          return;
        }
        attachConnectionHandlers();
      };

      const attachConnectionHandlers = () => {
        if (connectionHandlersAttached) return;
        connectionHandlersAttached = true;
        socket.removeListener("error", onError);
        socket.removeListener("close", onSocketClose);
        socket.setNoDelay(true);
        socket.on("error", () => this.handleConnectionLoss(socket));
        socket.on("close", () => this.handleConnectionLoss(socket));
      };

      const onError = (error) => finishConnection(error);
      const onSocketClose = () => {
        if (handshakeFailed) return;
        if (!acceptedSettled) {
          finishConnection(Object.assign(new Error("closed"), { code: "ECONNRESET" }));
          return;
        }
        this.handleConnectionLoss(socket);
      };
      socket.on("close", onSocketClose);
      const onHandshakeData = (chunk) => {
        response = Buffer.concat([response, chunk]);
        if (response.length > 16384) return finishConnection(new Error("response"));
        while (true) {
          const boundary = response.indexOf("\r\n\r\n");
          if (boundary < 0) return;
          const header = response.subarray(0, boundary).toString("latin1");
          const status = Number(header.match(/^HTTP\/\d(?:\.\d)?\s+(\d{3})/)?.[1]);
          response = response.subarray(boundary + 4);
          if (Number.isInteger(status)) responseStatuses.push(status);

          if (status === 100) {
            if (!acceptedDiagnosticLogged) {
              acceptedDiagnosticLogged = true;
              this.onDiagnostic("handshake-angenommen");
            }
            if (!readySettled) {
              readySettled = true;
              clearTimeout(timeout);
              resolveReady({ socket, accepted, monitor: attachConnectionHandlers });
            }
            continue;
          }

          if (status === 200 || status === 201) {
            if (!readySettled) {
              readySettled = true;
              resolveReady({ socket, accepted, monitor: attachConnectionHandlers });
            }
            if (!acceptedSettled) {
              acceptedSettled = true;
              if (!acceptedDiagnosticLogged) {
                acceptedDiagnosticLogged = true;
                this.onDiagnostic("handshake-angenommen");
              }
              resolveAccepted();
            }
            attachConnectionHandlers();
            finishConnection();
            return;
          }

          const responseHeaders = {};
          for (const line of header.split("\r\n").slice(1)) {
            const separator = line.indexOf(":");
            if (separator < 1) continue;
            const name = line.slice(0, separator).trim().toLowerCase();
            if (name === "server" || name === "www-authenticate")
              responseHeaders[name] = sanitizeResponseHeader(line.slice(separator + 1));
          }
          finishConnection(Object.assign(new Error("rejected"), { statusCode: status, responseStatuses, responseHeaders }));
          return;
        }
      };

      const ready = new Promise((readyResolve, readyReject) => {
        resolveReady = readyResolve;
        rejectReady = readyReject;
      });
      timeout = setTimeout(() => finishConnection(Object.assign(new Error("timeout"), { code: "ETIMEDOUT" })), 12000);
      timeout.unref();

      socket.once("error", onError);
      const sendHandshake = () => {
        socket.on("data", onHandshakeData);
        socket.write(buildIcecastHandshake(this.serverSettings, this.password));
      };
      if (prepared) sendHandshake();
      else socket.once(secure ? "secureConnect" : "connect", sendHandshake);
      ready.then(resolve, reject);
    });
  }

  handleConnectionLoss(socket) {
    if (this.stopping || this.icecastSocket !== socket) return;
    this.resetMetadata();
    if (this.status !== "live" && this.status !== "reconnecting") {
      this.fail("Die Verbindung zum Sendeserver wurde getrennt.");
      return;
    }
    this.progress.invalidate();
    this.encoder?.stdout.unpipe(this.sourceWriter);
    this.sourceWriter?.destroy();
    this.sourceWriter = null;
    this.encoder?.stdout.pause();
    this.icecastSocket = null;
    if (!this.reconnectTask) this.reconnectTask = this.reconnect().finally(() => { this.reconnectTask = null; });
  }

  async reconnect() {
    const delays = [1000, 2000, 5000, 10000, 20000, 30000];
    for (let index = 0; !this.stopping; index += 1) {
      this.status = "reconnecting";
      this.onStatus({ status: "reconnecting", text: `Verbindung unterbrochen · neuer Versuch ${index + 1}` });
      await this.waitForReconnect(delays[Math.min(index, delays.length - 1)]);
      if (this.stopping) return;
      try {
        const connection = await this.connectToIcecast();
        const socket = connection.socket;
        if (this.stopping) {
          socket.destroy();
          return;
        }
        this.icecastSocket = socket;
        this.attachSourceWriter(socket);
        this.encoder.stdout.resume();
        if (this.stopping || this.status === "error") return;
        connection.monitor();
        this.status = "live";
        this.onStatus({ status: "live", text: "Sendung läuft · Verbindung wiederhergestellt" });
        return;
      } catch {
        // Der nächste Versuch verwendet dieselben gespeicherten Zugangsdaten.
      }
    }
  }

  stop(options = {}) {
    if (this.stopTask) return this.stopTask;
    this.stopping = true;
    this.progress.invalidate();
    this.discardPreparedConnection();
    this.resetMetadata();
    this.stopTask = this.finishStop(options);
    return this.stopTask;
  }

  async finishStop({ notify = true, drain = false } = {}) {
    let drained = !drain;
    if (drain) {
      const pcm = this.pcmSocket;
      const pcmEnded = pcm && !pcm.readableEnded ? waitForEvent(pcm, "end", 2500) : Promise.resolve(true);
      const encoded = this.encoder && this.encoder.exitCode === null ? waitForEvent(this.encoder, "close", 4000) : Promise.resolve(false);
      await this.detachAudio({ drain: true }).catch(() => {});
      const sourceFinished = await pcmEnded;
      pcm?.unpipe();
      this.encoder?.stdin.end();
      // Der MP3-Ausgang bleibt verbunden, bis auch die letzten Encoderframes angekommen sind.
      const encoderFinished = await encoded;
      const writer = this.sourceWriter;
      const written = writer ? waitForEvent(writer, "finish", 2500) : Promise.resolve(false);
      writer?.end();
      const writerFinished = await written;
      const socket = this.icecastSocket;
      let socketFinished = false;
      if (socket && !socket.destroyed) {
        const flushed = waitForEvent(socket, "finish", 2500);
        socket.end();
        socketFinished = await flushed;
      }
      drained = sourceFinished && encoderFinished && writerFinished && socketFinished;
    } else {
      await this.detachAudio().catch(() => {});
    }
    this.pcmSocket?.unpipe();
    this.pcmSocket?.destroy();
    this.encoder?.stdout.unpipe();
    this.sourceWriter?.destroy();
    this.sourceWriter = null;
    this.encoder?.stdin.end();
    this.icecastSocket?.end();
    if (!drain) this.icecastSocket?.destroy();
    this.pcmServer?.close();
    if (this.encoder && this.encoder.exitCode === null) {
      const timer = setTimeout(() => this.encoder?.kill(), 1500);
      timer.unref();
    }
    this.password = "";
    if (notify) {
      this.status = "offline";
      this.onStatus({ status: "offline", text: "Bereit zum Verbinden" });
    }
    return { drained };
  }

  fail(message) {
    if (this.stopping || this.status === "error") return;
    this.lastError = message;
    this.status = "error";
    this.onStatus({ status: "error", text: message });
    this.stop({ notify: false });
  }
}

module.exports = { BroadcastSession, buildIcecastHandshake, formatIcecastConnectionError };
