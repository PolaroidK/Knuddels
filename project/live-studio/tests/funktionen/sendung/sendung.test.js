"use strict";
const test = require("node:test");
const net = require("node:net");
const { once } = require("node:events");
const assert = require("node:assert/strict");
const { BroadcastSession, buildIcecastHandshake, formatIcecastConnectionError } = require("../../../src/broadcast");
const { formatBroadcastMetadata } = require("../../../src/broadcast-metadata");

const testPassword = "mischwerk-local-test-only";
const statuses = [];
const diagnostics = [];
const sessions = [];
let authenticationValid = true;
let firstSessionClosed = false;
let secondSessionBytes = 0;
let sourceSocket;
let sourceTimer;

function waitUntil(predicate, timeoutMs, message) {
  const startedAt = Date.now();
  return new Promise((resolve, reject) => {
    const timer = setInterval(() => {
      if (predicate()) {
        clearInterval(timer);
        resolve();
      } else if (Date.now() - startedAt >= timeoutMs) {
        clearInterval(timer);
        reject(new Error(message));
      }
    }, 25);
  });
}

function makePcmChunk() {
  return Buffer.alloc(441 * 2 * 4);
}

async function verifyRejectionAfterContinue() {
  let serverSocket;
  let request = Buffer.alloc(0);
  let requestAccepted = false;
  let rejectionSent = false;
  let requestHeadersValid = false;
  let audioBytesReceived = false;
  let audioAttached = false;
  let audioSocket;
  let audioTimer;
  const sessionStatuses = [];
  const server = net.createServer((socket) => {
    serverSocket = socket;
    socket.on("data", (chunk) => {
      if (!requestAccepted) {
        request = Buffer.concat([request, chunk]);
        const end = request.indexOf("\r\n\r\n");
        if (end < 0) return;
        const headers = request.subarray(0, end).toString("latin1");
        requestHeadersValid = headers.includes("PUT /test HTTP/1.1") && headers.includes("Expect: 100-continue");
        requestAccepted = true;
        socket.write("HTTP/1.1 100 Continue\r\n\r\n");
        return;
      }
      if (!rejectionSent) {
        audioBytesReceived ||= chunk.length > 0;
        rejectionSent = true;
        socket.write("HTTP/1.1 401 Unauthorized\r\nServer: local-test\r\nWWW-Authenticate: Basic realm=\"test\"\r\nContent-Length: 0\r\n\r\n");
      }
    });
  });

  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const session = new BroadcastSession({
    server: { host: "127.0.0.1", port: server.address().port, mountpoint: "/test", username: "source", tls: false, isPublic: false },
    password: "mischwerk-local-test-only",
    app: { isPackaged: false },
    attachAudio: async ({ port }) => {
      audioAttached = true;
      audioSocket = net.connect(port, "127.0.0.1");
      await once(audioSocket, "connect");
      audioTimer = setInterval(() => {
        if (audioSocket?.writable) audioSocket.write(makePcmChunk());
      }, 10);
    },
    detachAudio: async () => {
      clearInterval(audioTimer);
      audioSocket?.destroy();
      audioSocket = null;
    },
    onStatus: (status) => sessionStatuses.push(status),
  });

  try {
    await session.start();
    // Der Encoder-Anlauf gehört nicht zur Antwortzeit des Handshakes. Erst wenn
    // tatsächlich MP3-Daten eintreffen, sendet der Testserver seine Ablehnung.
    await waitUntil(() => rejectionSent, 10000,
      "Nach 100 Continue hat der Testserver keine MP3-Daten für die abschließende Ablehnung erhalten.");
    await waitUntil(() => sessionStatuses.some((status) => status.status === "error"), 1500,
      "Die spätere HTTP-401-Ablehnung wurde nach 100 Continue nicht gemeldet.");
    assert.match(sessionStatuses.findLast((status) => status.status === "error")?.text || "", /HTTP 401/);
    if (!requestAccepted || !requestHeadersValid || !rejectionSent || !audioAttached || !audioBytesReceived)
      throw new Error("Der Audiobody wurde nach 100 Continue nicht vor der endgültigen HTTP-401-Ablehnung gesendet.");
  } finally {
    await session.stop({ notify: false });
    clearInterval(audioTimer);
    audioSocket?.destroy();
    serverSocket?.destroy();
    await new Promise((resolve) => server.close(resolve));
  }
}

async function verifyArtistAndTitleMetadata() {
  let received;
  const requests = [];
  let responseStatus = 200;
  let responseBody = '<icestats><iceresponse><message>Metadata update successful</message><return>1</return></iceresponse></icestats>';
  let holdResponse = false;
  let pendingResponse;
  const server = require("node:http").createServer((request, response) => {
    received = { url: request.url, authorization: request.headers.authorization };
    requests.push(received);
    if (holdResponse) { pendingResponse = response; return; }
    response.writeHead(responseStatus, { 'Content-Type': 'text/xml; charset=utf-8' });
    response.end(responseBody);
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const session = new BroadcastSession({
    server: { host: "127.0.0.1", port: server.address().port, mountpoint: "/dj50", username: "source", tls: false },
    password: testPassword,
    app: { isPackaged: false },
    attachAudio: async () => {},
    detachAudio: async () => {},
    onStatus: () => {},
  });
  session.status = "live";

  try {
    const metadata = formatBroadcastMetadata({ title: "Über den Wolken", artist: "Reinhard Mey" });
    assert.equal(metadata, "Reinhard Mey - Über den Wolken");
    await session.updateMetadata(metadata);
    assert.equal(new URL(received.url, "http://localhost").searchParams.get("song"), "Reinhard Mey - Über den Wolken");
    assert.equal(received.authorization, `Basic ${Buffer.from(`source:${testPassword}`).toString("base64")}`);
    const endpoint = new URL(received.url, "http://localhost");
    assert.equal(endpoint.pathname, '/admin/metadata');
    assert.equal(endpoint.searchParams.get('mount'), '/dj50');
    assert.equal(endpoint.searchParams.get('mode'), 'updinfo');
    assert.equal(endpoint.searchParams.get('charset'), 'UTF-8');
    await session.updateMetadata(metadata);
    assert.equal(requests.length, 1, 'ein bestätigter unveränderter Titel wird nicht erneut gesendet');
    const special = 'Björk & Gäste - Grüße / Weiß + Schön? #1 🎵';
    await Promise.all([session.updateMetadata(special),session.updateMetadata(special)]);
    assert.equal(requests.length, 2, 'gleichzeitige doppelte Titel werden nur einmal übertragen');
    assert.equal(new URL(received.url, 'http://localhost').searchParams.get('song'), special);
    assert.equal(formatBroadcastMetadata({ title: "Sendejingle", artist: "Alex" }, true), "Radio MischWerk - Live bei Radio MischWerk");
    const jingle = formatBroadcastMetadata({title:"Privater Intro-Dateiname",artist:"Nicht veröffentlichen"},true,"Testmoderator");
    assert.equal(jingle,"Testmoderator - Live bei Radio MischWerk");
    await session.updateMetadata(jingle);
    assert.equal(new URL(received.url,"http://localhost").searchParams.get("song"),"Testmoderator - Live bei Radio MischWerk");
    assert.equal(formatBroadcastMetadata(null,false,"Testmoderator"),"Live mit Testmoderator");
    assert.equal(formatBroadcastMetadata({title:"Über den Wolken",artist:"Reinhard Mey"},false,"Testmoderator"),"Reinhard Mey - Über den Wolken");
    assert.equal(formatBroadcastMetadata(null,true,"DJ\r\nName"),"DJ  Name - Live bei Radio MischWerk");
    const namedJingle = formatBroadcastMetadata({title:"Vertraulicher Jingle",artist:"Fremder Interpret"},true,"DJ - Grüße 🎵");
    const split = namedJingle.indexOf(" - ");
    assert.equal(namedJingle.slice(0, split), "DJ – Grüße 🎵");
    assert.equal(namedJingle.slice(split + 3), "Live bei Radio MischWerk");
    assert.doesNotMatch(namedJingle, /Vertraulicher|Fremder|Intro|Outro/);
    assert.equal(formatBroadcastMetadata({ title: "Nur Titel", artist: "" }), "Nur Titel");
    assert.equal(formatBroadcastMetadata({ title: " ", artist: "" }, false, 'DJ'), 'Live mit DJ');
    assert.equal(formatBroadcastMetadata({ artist: 'Interpret' }), 'Interpret');
    assert.equal(formatBroadcastMetadata({ title: '\r\n', path: 'C:/privat/datei.mp3' }), 'MischWerk Radio');
    assert.equal(formatBroadcastMetadata({title:'x'.repeat(255)+'🎵'}), 'x'.repeat(255)+'🎵', 'Unicode-Zeichen werden beim Kürzen nicht geteilt');
    const beforeEmpty = requests.length;
    for (const invalid of ['', ' \r\n ', null, undefined, {}]) await assert.rejects(session.updateMetadata(invalid), /leer/);
    assert.equal(requests.length, beforeEmpty, 'ungültige Werte lösen keine Anfrage aus');

    for (const [status, body] of [[401,'secret-not-for-ui'],[200,'<iceresponse><return>0</return></iceresponse>'],
      [200,'<iceresponse><message>Mountpoint will not accept URL updates</message><return>1</return></iceresponse>'],
      [200,'<html>Login</html>'],[302,''],[200,''],[200,'x'.repeat(20000)]]) {
      responseStatus = status; responseBody = body;
      await assert.rejects(session.updateMetadata('Noch nicht bestätigt'), error => /Titelanzeige/.test(error.message) && !error.message.includes(body || 'secret-not-for-ui'));
    }
    holdResponse = true; pendingResponse = null;
    const timedOut = assert.rejects(session.updateMetadata('Zeitüberschreitung'), /nicht aktualisiert/);
    await waitUntil(() => pendingResponse, 2000, 'unbeantwortete Metadatenanfrage fehlt');
    await timedOut;
    pendingResponse.destroy(); holdResponse = false;
    responseStatus = 200; responseBody = '<iceresponse><return>1</return></iceresponse>';
    await session.updateMetadata('Noch nicht bestätigt');
    const confirmed = requests.length;
    await session.updateMetadata('Noch nicht bestätigt');
    assert.equal(requests.length, confirmed, 'erst eine bestätigte Übernahme zählt für die Duplikaterkennung');

    holdResponse = true; pendingResponse = null;
    const obsolete = session.updateMetadata('Veralteter Titel');
    const rejected = assert.rejects(obsolete, /Titelanzeige|Titelübertragung/);
    await waitUntil(() => pendingResponse, 2000, 'verzögerte Metadatenanfrage fehlt');
    session.resetMetadata();
    await rejected;
    pendingResponse.destroy();
    holdResponse = false;
    await session.updateMetadata('Noch nicht bestätigt');
    assert.equal(requests.length, confirmed + 2, 'nach einer neuen Source-Verbindung wird derselbe Titel erneut gesetzt');

    holdResponse = true; pendingResponse = null;
    const stopped = assert.rejects(session.updateMetadata('Abgebrochener Titel'), /Titelanzeige|Titelübertragung/);
    await waitUntil(() => pendingResponse, 2000, 'Metadatenanfrage vor Stopp fehlt');
    await session.stop({notify:false});
    await stopped;
    pendingResponse.destroy();
    await assert.rejects(session.updateMetadata('Nach dem Stopp'), /laufenden Sendung/);
  } finally {
    await session.stop({ notify: false });
    await new Promise((resolve) => server.close(resolve));
  }
}

async function verifyCancelledHandshake() {
  let remote, pcm, received = false;
  const server = net.createServer({allowHalfOpen:true}, socket => {
    remote = socket;
    socket.on("data",()=>{received=true;});
  });
  server.listen(0,"127.0.0.1");
  await once(server,"listening");
  const session = new BroadcastSession({
    server:{host:"127.0.0.1",port:server.address().port,mountpoint:"/cancel",username:"local"},
    password:"nur-lokaler-test",app:{isPackaged:false},onStatus:()=>{},
    attachAudio:async ({port})=>{pcm=net.connect(port,"127.0.0.1");await once(pcm,"connect");},
    detachAudio:async ()=>{pcm?.destroy();},
  });
  const starting=session.start();
  starting.catch(()=>{});
  try {
    await waitUntil(()=>received,2000,"Testserver empfängt keine Anmeldung");
    const before=Date.now();
    await session.stop();
    await assert.rejects(starting);
    assert.ok(Date.now()-before<1000,"Sofort beenden wartet nicht auf die ausbleibende Serverantwort");
  } finally {
    await session.stop();pcm?.destroy();remote?.destroy();
    await new Promise(resolve=>server.close(resolve));
  }
}

async function main() {
  const specialPassword = "Test-äöü-ß-€-!@#";
  const radioKingHandshake = buildIcecastHandshake({
    host: "live.radioking.com",
    port: 80,
    mountpoint: "/mischwerk",
    username: "test-source",
    tls: false,
    isPublic: false,
  }, specialPassword);
  const authorization = radioKingHandshake.match(/^Authorization: Basic ([A-Za-z0-9+/=]+)$/m)?.[1];
  assert.equal(Buffer.from(authorization, "base64").toString("utf8"), `test-source:${specialPassword}`);
  assert.match(radioKingHandshake, /^PUT \/mischwerk HTTP\/1\.1\r\nHost: live\.radioking\.com\r\n/m);
  assert.doesNotMatch(radioKingHandshake, /Host: live\.radioking\.com:80/);
  assert.match(radioKingHandshake, /ice-name: MischWerk Radio/);
  assert.match(radioKingHandshake, /ice-audio-info: ice-bitrate=128;ice-channels=2;ice-samplerate=44100/);
  const spcastHandshake = buildIcecastHandshake({ host: "stream.example", port: 80, mountpoint: "/dj02", username: "test-source", bitrateKbps: 320 }, testPassword);
  assert.match(spcastHandshake, /ice-bitrate: 320\r\n/);
  assert.match(spcastHandshake,/ice-description: MischWerk Radio\r\n/);
  assert.match(buildIcecastHandshake({host:"stream.example",port:80,mountpoint:"/dj02",username:"private-login",presenterName:"Öffentlicher DJ"},testPassword),/ice-description: Live mit Öffentlicher DJ\r\n/);
  assert.doesNotMatch(buildIcecastHandshake({host:"127.0.0.1",port:80,mountpoint:"/test",username:"DJ\r\nX-Test: bad"},testPassword),/\r\nX-Test:/);
  assert.match(spcastHandshake, /ice-audio-info: ice-bitrate=320;ice-channels=2;ice-samplerate=44100/);
  assert.match(buildIcecastHandshake({
    host: "radio.example",
    port: 8000,
    mountpoint: "/stream",
    username: "source",
    tls: false,
    isPublic: false,
  }, "test"), /Host: radio\.example:8000/);
  assert.match(formatIcecastConnectionError({ statusCode: 401 }), /Anmeldung abgelehnt/);
  assert.match(formatIcecastConnectionError({ statusCode: 401, responseStatuses: [100, 401] }), /Antwortfolge: 100 Continue → HTTP 401/);
  assert.match(formatIcecastConnectionError({ statusCode: 401, responseHeaders: { server: "local-test", "www-authenticate": "Basic realm=\"test\"" } }), /Server: local-test; Authentifizierung: Basic realm="test"/);
  assert.doesNotMatch(formatIcecastConnectionError({ statusCode: 401, responseHeaders: { server: "local\r\ntest", "www-authenticate": "Basic realm=\"test\"" } }), /\r|\n/);
  assert.match(formatIcecastConnectionError({ statusCode: 403 }), /Mountpoint und Senderstatus/);
  assert.match(formatIcecastConnectionError({ statusCode: 404 }), /Mountpoint wurde nicht gefunden/);
  assert.match(formatIcecastConnectionError({ statusCode: 409 }), /bereits belegt/);
  assert.match(formatIcecastConnectionError({ statusCode: 503 }), /keine neue Quelle/);
  assert.match(formatIcecastConnectionError({ code: "ENOTFOUND" }), /Serveradresse konnte nicht aufgelöst werden/);
  assert.match(formatIcecastConnectionError({ code: "ECONNREFUSED" }), /Verbindung abgewiesen/);
  assert.match(formatIcecastConnectionError({ code: "ETIMEDOUT" }), /Zeitüberschreitung/);
  assert.match(formatIcecastConnectionError({ code: "ERR_SSL_PROTOCOL_ERROR" }), /TLS/);
  await verifyArtistAndTitleMetadata();
  await verifyRejectionAfterContinue();
  await verifyCancelledHandshake();

  const server = net.createServer((socket) => {
    const index = sessions.length;
    const current = { socket, request: Buffer.alloc(0), bytes: 0, accepted: false, finalResponseSent: false };
    sessions.push(current);
    socket.on("data", (chunk) => {
      if (!current.accepted) {
        current.request = Buffer.concat([current.request, chunk]);
        const end = current.request.indexOf("\r\n\r\n");
        if (end < 0) return;
        const headers = current.request.subarray(0, end).toString("latin1");
        authenticationValid &&= headers.includes("PUT /test HTTP/1.1");
        authenticationValid &&= headers.includes(`Authorization: Basic ${Buffer.from(`source:${testPassword}`).toString("base64")}`);
        authenticationValid &&= headers.includes("Content-Type: audio/mpeg");
        authenticationValid &&= headers.includes("Expect: 100-continue");
        current.accepted = true;
        socket.write("HTTP/1.1 100 Continue\r\n\r\n");
        current.request = Buffer.alloc(0);
        return;
      }

      current.bytes += chunk.length;
      if (!current.finalResponseSent) {
        current.finalResponseSent = true;
        socket.write("HTTP/1.1 200 OK\r\n\r\n");
      }
      if (index === 1) secondSessionBytes += chunk.length;
      if (index === 0 && current.bytes >= 5000 && !firstSessionClosed) {
        firstSessionClosed = true;
        socket.destroy();
      }
    });
  });

  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const port = server.address().port;

  const session = new BroadcastSession({
    server: { host: "127.0.0.1", port, mountpoint: "/test", username: "source", tls: false, isPublic: false },
    password: testPassword,
    app: { isPackaged: false },
    attachAudio: async ({ port: audioPort }) => {
      sourceSocket = net.connect(audioPort, "127.0.0.1");
      await once(sourceSocket, "connect");
      sourceTimer = setInterval(() => {
        if (sourceSocket?.writable) sourceSocket.write(makePcmChunk());
      }, 10);
    },
    detachAudio: async () => {
      clearInterval(sourceTimer);
      sourceSocket?.destroy();
      sourceSocket = null;
    },
    onStatus: (status) => statuses.push(status),
    onDiagnostic: (stage) => diagnostics.push(stage),
  });

  try {
    await session.start();
    await waitUntil(
      () => sessions.length >= 2 && statuses.some((status) => status.status === "reconnecting") && secondSessionBytes > 5000,
      15000,
      "Der MP3-Datenstrom hat sich nach dem absichtlichen Verbindungsabbruch nicht wieder verbunden.",
    );

    if (!authenticationValid) throw new Error("Der Icecast-Testserver hat Protokollkopf oder Zugangsdaten abgewiesen.");
    if (sessions.some((entry) => !entry.accepted || entry.bytes === 0))
      throw new Error("Mindestens eine Icecast-Sitzung hat keine MP3-Audiodaten erhalten.");
    if (!statuses.some((status) => status.status === "live" && status.text.includes("wiederhergestellt")))
      throw new Error("Der Live-Status wurde nach der Wiederverbindung nicht wiederhergestellt.");
    assert.ok(diagnostics.includes("handshake-angenommen"), "der angenommene Handshake erhält einen Diagnosezeitstempel");
    assert.ok(diagnostics.includes("erstes-encoder-byte-gesendet"), "das erste Encoder-Byte erhält einen Diagnosezeitstempel");
    assert.ok(diagnostics.indexOf("handshake-angenommen") < diagnostics.indexOf("erstes-encoder-byte-gesendet"),
      "die Protokollreihenfolge von Handshake und Encoder-Audio bleibt unverändert");

    console.log(JSON.stringify({
      protocol: "PUT /test HTTP/1.1",
      rejectionAfterContinue: "Nach 100 Continue Audiomix gestartet, danach finale HTTP 401 erkannt",
      sessions: sessions.length,
      reconnectObserved: statuses.some((status) => status.status === "reconnecting"),
      bytesPerSession: sessions.map((entry) => entry.bytes),
      recoveredToLive: true,
      diagnostics: diagnostics.slice(0, 2),
    }, null, 2));
  } finally {
    clearInterval(sourceTimer);
    await session.stop({ notify: false });
    for (const entry of sessions) entry.socket.destroy();
    await new Promise((resolve) => server.close(resolve));
  }
}

test("Sendeverbindung, Bestätigung und Wiederverbindung folgen dem Sendungsvertrag", main);
