"use strict";

const assert = require("node:assert/strict");
const { test } = require("node:test");
const { once } = require("node:events");
const net = require("node:net");
const { parseAutoDjStatus, readAutoDjStatus, waitForAutoDjEnd, usesAutoDjStart } = require("../../../src/auto-dj-start");
const { registerBroadcastIpc } = require("../../../src/broadcast-ipc");
const { BroadcastSession } = require("../../../src/broadcast");

const epoch = 1800000000;
const fixture = () => ({
  spcast_autodj: { is_online: true, live: { is_live: false }, now_playing: {
    sh_id: 123, played_at: epoch, duration: 200, elapsed: 117, remaining: 83,
    song: { text: "Testinterpret - Grüße vom AutoDJ" },
  } },
  spcast_live: { mounts: { "/autodj": { status: "Active" } } },
});
const serverTime = (epoch + 112) * 1000;
const deferred = () => { let resolve; const promise = new Promise(yes => { resolve = yes; }); return { promise, resolve }; };

test("Restzeit aus Anbieterzeit; Titelkennungen und Umlaute bleiben erhalten", () => {
  const result = parseAutoDjStatus(fixture(), serverTime, 900);
  assert.equal(result.deadline, 83900);
  assert.equal(result.key, `123:${epoch}`);
  assert.match(result.title, /Grüße/);
  const profile = { id: "default", builtInPresetId: "mischwerk-spcast", host: "mischwerk.spcast.eu" };
  assert.equal(usesAutoDjStart(profile), true);
  assert.equal(usesAutoDjStart({ ...profile, id: "custom" }), false);
  assert.equal(usesAutoDjStart({ ...profile, host: "127.0.0.1" }), false);
});

test("Fehlende, alte und widersprüchliche Zeiten ergeben keine erfundene Restzeit", () => {
  for (const mutate of [
    d => { delete d.spcast_autodj.now_playing.duration; },
    d => { d.spcast_autodj.now_playing.duration = 0; },
    d => { d.spcast_autodj.now_playing.remaining = "83"; },
    d => { d.spcast_autodj.now_playing.remaining = 0; },
    d => { d.spcast_autodj.now_playing.played_at -= 100; },
    d => { d.spcast_autodj.is_online = false; },
    d => { delete d.spcast_live; },
  ]) {
    const data = fixture(); mutate(data);
    assert.throws(() => parseAutoDjStatus(data, serverTime, 0), error => error.isUserMessage === true);
  }
  assert.throws(() => parseAutoDjStatus(fixture(), NaN, 0), /Restlaufzeit/);
});

test("Eine aktive DJ- oder Nachrichtenquelle wird nicht automatisch übernommen", () => {
  for (const mount of ["/dj01", "/stream_live", "/news"]) {
    const data = fixture(); data.spcast_live.mounts[mount] = { status: "Active" };
    assert.throws(() => parseAutoDjStatus(data, serverTime, 0), /andere Quelle/);
  }
});

test("Öffentliche Statusabfrage ist begrenzt und zeigt keine fremden Rohfehler", async () => {
  const controller = new AbortController();
  const requests = [];
  const fetchImpl = async (url, options) => {
    requests.push({ url, options });
    const data = url.includes('/api/time') ? { timestamp: serverTime / 1000 }
      : url.includes('/api/nowplaying/') ? { ...fixture().spcast_autodj, station: { id: 2, shortcode: 'autodj' } } : fixture();
    return new Response(JSON.stringify(data), { headers: { date: new Date(serverTime).toUTCString() } });
  };
  const result = await readAutoDjStatus({ signal: controller.signal, fetchImpl, now: () => 42 });
  assert.equal(result.deadline, 83042);
  assert.equal(requests.length, 3);
  assert.ok(requests.some(request => request.url.startsWith('https://mischwerk.spcast.eu:9030/api/nowplaying/2?')));
  assert.ok(requests.some(request => request.url.startsWith('https://mischwerk.spcast.eu:9030/api/time?')));
  for (const request of requests) {
    assert.equal(request.options.redirect, "error");
    assert.equal(request.options.cache, "no-store");
    assert.equal(request.options.headers.Authorization, undefined);
  }
  for (const fetchImpl of [
    async () => new Response("secret", { status: 503 }),
    async () => new Response("<html>private-path</html>"),
    async () => new Response("x".repeat(262145)),
    async () => { throw new Error("English secret network error"); },
  ]) await assert.rejects(readAutoDjStatus({ signal: controller.signal, fetchImpl }),
    error => /Restlaufzeit/.test(error.message) && !/secret|private-path|English/.test(error.message));
  controller.abort();
  await assert.rejects(readAutoDjStatus({ signal: controller.signal, fetchImpl }));
});

test("Zwischengespeicherte Restzeit wird aus Titelbeginn und Serverzeit neu berechnet", () => {
  const data = fixture();
  assert.equal(parseAutoDjStatus(data, serverTime + 30000, 100).deadline, 53100);
  assert.equal(data.spcast_autodj.now_playing.remaining, 83, "die Anzeige-Restzeit ist keine laufende Uhr");
});

test("AzuraCast-Wiedergabeuhr berücksichtigt fünf Sekunden gegenüber played_at", () => {
  const result = parseAutoDjStatus(fixture(), (epoch + 117) * 1000, 0);
  assert.equal(result.deadline, 78000, "played_at + duration allein wäre fünf Sekunden zu spät");
});

test("Serverzeit pro Sendestart wiederverwenden; eindeutige Abfragen umgehen Browser-Caches", async () => {
  let clock = 0;
  const clockState = {}, urls = [];
  const fetchImpl = async url => {
    urls.push(url);
    const data = url.includes('/api/time') ? { timestamp: serverTime / 1000 + clock / 1000 }
      : url.includes('/api/nowplaying/') ? { ...fixture().spcast_autodj, station: { id: 2, shortcode: 'autodj' } } : fixture();
    return new Response(JSON.stringify(data), { headers: { date: new Date(serverTime + clock).toUTCString() } });
  };
  const options = { signal: new AbortController().signal, clockState, fetchImpl, now: () => clock };
  assert.equal((await readAutoDjStatus(options)).deadline, 83000);
  clock = 5000;
  assert.equal((await readAutoDjStatus(options)).deadline, 83000);
  assert.equal(urls.filter(url => url.includes('/api/time')).length, 1);
  assert.equal(new Set(urls).size, urls.length);
  clock = 60000;
  assert.equal((await readAutoDjStatus(options)).deadline, 83000);
  assert.equal(urls.filter(url => url.includes('/api/time')).length, 2);
});

test("Veraltete Serverzeit und eine falsche AutoDJ-Station werden nicht übernommen", async () => {
  for (const invalid of ['clock', 'station']) {
    const fetchImpl = async url => {
      const data = url.includes('/api/time') ? { timestamp: serverTime / 1000 - (invalid === 'clock' ? 30 : 0) }
        : url.includes('/api/nowplaying/') ? { ...fixture().spcast_autodj, station: { id: invalid === 'station' ? 99 : 2, shortcode: 'autodj' } } : fixture();
      return new Response(JSON.stringify(data), { headers: { date: new Date(serverTime).toUTCString() } });
    };
    await assert.rejects(readAutoDjStatus({ signal: new AbortController().signal, fetchImpl }),
      error => error.retryableAutoDjStatus === true);
  }
});

const temporaryStatusError = () => Object.assign(new Error('Veralteter AutoDJ-Status'), { retryableAutoDjStatus: true });

test("Veralteter erster Abruf erholt sich automatisch und startet den ursprünglichen Countdown", async () => {
  let clock = 0, reads = 0;
  const updates = [];
  await waitForAutoDjEnd({ signal: new AbortController().signal, now: () => clock,
    readStatus: async ({ clockState }) => {
      if (++reads < 3) {
        if (reads === 2) assert.equal(clockState.serverTime, undefined, 'Wiederholung synchronisiert auch die Serveruhr neu');
        clockState.serverTime = -1; throw temporaryStatusError();
      }
      return { key: 'original', title: 'Aktueller Titel', deadline: 10000 };
    },
    sleep: async ms => { clock += ms; }, every: () => 1, clear() {}, onUpdate: value => updates.push(value),
  });
  assert.ok(updates.some(value => value.refreshing && value.retryRemainingSeconds === 20));
  assert.ok(updates.some(value => !value.refreshing && value.remainingSeconds === 6));
  assert.equal(clock, 10000);
});

test("Nach einem verpassten Titelende wird der Folgetitel automatisch sauber abgewartet", async () => {
  let clock = 0, reads = 0;
  const updates = [];
  await waitForAutoDjEnd({ signal: new AbortController().signal, now: () => clock,
    readStatus: async () => {
      if (++reads === 1) return { key: 'original', title: 'Titel A', deadline: 5000 };
      if (reads < 4) { clock += 2000; throw temporaryStatusError(); }
      return { key: 'next', title: 'Titel B', deadline: 200000 };
    }, sleep: async ms => { clock += ms; }, every: () => 1, clear() {}, onUpdate: value => updates.push(value),
  });
  assert.equal(clock, 200000);
  assert.ok(updates.some(value => value.refreshing));
  assert.ok(updates.some(value => value.title === 'Titel B' && value.remainingSeconds > 0));
  assert.equal(updates.at(-1).refreshing, false);
  assert.equal(updates.at(-1).remainingSeconds, 0);
});

test("Ein nach langer Verzögerung abgelaufener alter Titel löst keine verspätete Übernahme aus", async () => {
  let clock = 0, reads = 0;
  const updates = [];
  await waitForAutoDjEnd({ signal: new AbortController().signal, now: () => clock,
    readStatus: async () => (++reads <= 2 ? { key: 'original', title: 'Alter Titel', deadline: 5000 }
      : { key: 'next', title: 'Aktueller Titel', deadline: 20000 }),
    sleep: async ms => { clock += ms + (reads === 1 ? 4000 : 0); },
    every: () => 1, clear() {}, onUpdate: value => updates.push(value),
  });
  assert.equal(clock, 20000);
  assert.ok(updates.some(value => value.refreshing));
  assert.ok(updates.some(value => value.title === 'Aktueller Titel' && value.remainingSeconds > 0));
});

test("Dauerhaft alte Daten werden begrenzt erneut abgefragt; kein endloses Warten", async () => {
  let clock = 0, reads = 0, cleared = false;
  await assert.rejects(waitForAutoDjEnd({ signal: new AbortController().signal, now: () => clock,
    readStatus: async ({ timeoutMs }) => { reads++; clock += timeoutMs; throw temporaryStatusError(); },
    sleep: async ms => { clock += ms; }, every: () => 1, clear: () => { cleared = true; }, onUpdate() {},
  }), /mehreren Abfragen/);
  assert.equal(clock, 20000);
  assert.equal(reads, 3);
  assert.equal(cleared, true);
});

test("Abbrechen während der automatischen Wiederholung beendet sofort alle weiteren Versuche", async () => {
  const controller = new AbortController();
  let reads = 0;
  await assert.rejects(waitForAutoDjEnd({ signal: controller.signal, now: () => 0,
    readStatus: async () => { reads++; throw temporaryStatusError(); }, sleep: async () => { controller.abort(); },
    every: () => 1, clear() {}, onUpdate() {},
  }));
  assert.equal(reads, 1);
});

test("Schnelle veraltete Antworten bekommen ein volles begrenztes Wiederholungsfenster", async () => {
  let clock = 0, reads = 0;
  await assert.rejects(waitForAutoDjEnd({ signal: new AbortController().signal, now: () => clock,
    readStatus: async () => { reads++; throw temporaryStatusError(); }, sleep: async ms => { clock += ms; },
    every: () => 1, clear() {}, onUpdate() {},
  }), /mehreren Abfragen/);
  assert.equal(clock, 20000);
  assert.equal(reads, 10);
});

test("Eine bereits abgelaufene erste Titelmeldung führt erst nach neuem Abruf zum Countdown", async () => {
  let clock = 0, reads = 0;
  const updates = [];
  await waitForAutoDjEnd({ signal: new AbortController().signal, now: () => clock,
    readStatus: async () => ({ key: ++reads === 1 ? 'old' : 'new', deadline: reads === 1 ? -500 : 10000 }),
    sleep: async ms => { clock += ms; }, every: () => 1, clear() {}, onUpdate: value => updates.push(value),
  });
  assert.equal(updates[0].refreshing, true);
  assert.equal(clock, 10000);
});

test("Countdown bis zum ursprünglichen Titelende; früher Folgetitel verlängert ihn nicht", async () => {
  let clock = 0, tick, cleared = false, requests = 0;
  const updates = [];
  await waitForAutoDjEnd({ signal: new AbortController().signal, now: () => clock,
    readStatus: async () => ({ key: ++requests < 3 ? "original" : "next", title: "Testtitel", deadline: requests < 3 ? 83000 : 200000 }),
    onUpdate: value => updates.push(value.remainingSeconds), every: fn => { tick = fn; return 17; },
    clear: id => { assert.equal(id, 17); cleared = true; },
    sleep: async ms => { for (let i = 0; i < ms; i += 100) { clock += Math.min(100, ms - i); tick(); } },
  });
  assert.equal(updates[0], 83);
  assert.equal(updates.at(-1), 0);
  assert.equal(clock, 83000);
  assert.ok(requests > 1);
  assert.equal(cleared, true);
});

test("Korrigiertes Titelende wird übernommen, Abbruch räumt den Timer auf", async () => {
  let clock = 0, reads = 0, cleared = 0;
  await waitForAutoDjEnd({ signal: new AbortController().signal, now: () => clock,
    readStatus: async () => ({ key: "same", title: "Test", deadline: ++reads === 1 ? 10000 : 12000 }),
    sleep: async ms => { clock += ms; }, onUpdate() {}, every: () => 1, clear: () => cleared++,
  });
  assert.equal(clock, 12000);
  const controller = new AbortController();
  await assert.rejects(waitForAutoDjEnd({ signal: controller.signal, now: () => 0,
    readStatus: async () => ({ key: "same", deadline: 10000 }), onUpdate() {}, every: () => 1, clear: () => cleared++,
    sleep: async () => { controller.abort(); },
  }));
  assert.equal(cleared, 2);
});

test("Verspätete Statusantwort nach Abbruch veröffentlicht keinen Countdown", async () => {
  const controller = new AbortController(), late = deferred();
  let updates = 0;
  const waiting = waitForAutoDjEnd({ signal: controller.signal, readStatus: () => late.promise, onUpdate: () => updates++ });
  controller.abort(); late.resolve({ key: "old", deadline: 10000 });
  await assert.rejects(waiting);
  assert.equal(updates, 0);
});

test("Statusausfall im Countdown gibt den Sendestart nicht frei", async () => {
  let reads = 0, cleared = false;
  await assert.rejects(waitForAutoDjEnd({ signal: new AbortController().signal, now: () => 0,
    readStatus: async () => { if (++reads > 1) throw new Error("Status nicht erreichbar"); return { key: "same", deadline: 10000 }; },
    sleep: async () => {}, onUpdate() {}, every: () => 1, clear: () => { cleared = true; },
  }), /nicht erreichbar/);
  assert.equal(cleared, true);
});

test("Vorbereitung und letzter Statusabruf liegen vor null; Übernahme braucht dann keine Abfrage", async () => {
  let clock = 0, preparedAt, reads = [];
  const readiness = await waitForAutoDjEnd({ signal: new AbortController().signal, now: () => clock,
    readStatus: async () => { reads.push(clock); clock += 120; return { key: 'original', deadline: 10000 }; },
    prepare: async () => { preparedAt = clock; clock += 600; },
    sleep: async ms => { clock += ms; }, onUpdate() {}, every: () => 1, clear() {},
  });
  assert.equal(clock, 10000);
  assert.ok(preparedAt >= 7000 && preparedAt < 10000);
  assert.ok(reads.at(-1) >= 9000 && reads.at(-1) < 10000);
  readiness.assertReady();
  clock += 300;
  assert.throws(() => readiness.assertReady(), /Zeitfenster/);
});

test("Langsame erste Vorbereitung überspringt das verpasste Fenster und wartet automatisch den nächsten Titel ab", async () => {
  let clock = 0, preparations = 0, discarded = 0;
  const updates = [];
  await waitForAutoDjEnd({ signal: new AbortController().signal, now: () => clock,
    readStatus: async () => clock < 10000 ? { key: 'first', title: 'Titel A', deadline: 10000 }
      : { key: 'second', title: 'Titel B', deadline: 30000 },
    prepare: async () => { if (++preparations === 1) clock += 5000; }, discard: () => discarded++,
    sleep: async ms => { clock += ms; }, onUpdate: value => updates.push(value), every: () => 1, clear() {},
  });
  assert.equal(clock, 30000, 'keine verspätete Freigabe nach dem Ende von Titel A');
  assert.equal(preparations, 2);
  assert.ok(discarded > 0);
  assert.ok(updates.some(value => value.title === 'Titel B' && value.remainingSeconds > 0));
});

for (const outcome of ['start', 'cancel', 'loss']) {
  test(`Vorbereiteter Transport bleibt ohne Anmeldung und Audio bis zur Freigabe: ${outcome}`, async () => {
    const sockets = new Set(), prepared = deferred(), release = deferred();
    let bytes = 0, targetSocket;
    const source = net.createServer(socket => {
      targetSocket = socket; sockets.add(socket); socket.on('error', () => {});
      socket.on('close', () => sockets.delete(socket));
      socket.on('data', chunk => { bytes += chunk.length; socket.write('HTTP/1.1 200 OK\r\n\r\n'); });
    });
    source.listen(0, '127.0.0.1'); await once(source, 'listening');
    const session = new BroadcastSession({ server: { host: '127.0.0.1', port: source.address().port, username: 'local', mountpoint: '/test' },
      password: 'local', app: {}, attachAudio: async () => {}, detachAudio: async () => {}, onStatus() {},
    });
    try {
      await session.prepareConnection(); prepared.resolve();
      await new Promise(resolve => setTimeout(resolve, 30));
      assert.equal(bytes, 0, 'weder PUT, Passwort noch Audio vor dem Titelende');
      if (outcome === 'cancel') await session.stop({ notify: false });
      if (outcome === 'loss') { targetSocket.destroy(); await once(session.preparedConnection.socket, 'close'); }
      if (outcome === 'start') { const connection = await session.connectToIcecast(); await connection.accepted; assert.ok(bytes > 0); }
      else if (outcome === 'loss') await assert.rejects(session.connectToIcecast(), /vorbereitete Sendeverbindung/);
      else assert.equal(session.preparedConnection, null);
      if (outcome !== 'start') assert.equal(bytes, 0);
    } finally {
      await session.stop({ notify: false });
      for (const socket of sockets) socket.destroy();
      await new Promise(resolve => source.close(resolve));
    }
  });
}

// Wirklicher Encoder und Broadcast-IPC, aber ausschließlich ein Loopback-Sendeziel.
for (const scenario of ["start", "cancel", "settings", "permission", "handover"]) {
  test(`Sendeverbindung vor Titelende gesperrt: ${scenario}`, async () => {
    const sockets = new Set(), gateEntered = deferred(), release = deferred();
    let connections = 0, session, pcm, audioTimer, checks = 0, gateCalls = 0;
    const source = net.createServer(socket => {
      connections++; sockets.add(socket); socket.on("close", () => sockets.delete(socket)); socket.on("error", () => {});
      let header = "";
      socket.on("data", chunk => { if (header.includes("\r\n\r\n")) return; header += chunk.toString();
        if (header.includes("\r\n\r\n")) socket.write("HTTP/1.1 200 OK\r\n\r\n"); });
    });
    source.listen(0, "127.0.0.1"); await once(source, "listening");
    const profile = { id: "default", builtInPresetId: "mischwerk-spcast", host: "mischwerk.spcast.eu", passwordEncrypted: "dGVzdA==" };
    const handlers = new Map(), statuses = [];
    registerBroadcastIpc({ ipcMain: { handle: (key, fn) => handlers.set(key, fn) },
      BrowserWindow: { getAllWindows: () => [{ webContents: { isDestroyed: () => false, send: (_key, value) => statuses.push(value) } }] },
      diagnostics: {}, app: { isPackaged: false }, safeStorage: { isAsyncEncryptionAvailable: async () => true, decryptStringAsync: async () => "local" },
      getSession: () => session, setSession: value => { session = value; }, readStoredSettings: async () => ({}),
      ensureServerProfiles: async () => ({ activeServerId: "default", profiles: [{ ...profile }] }),
      validateServerProfile: () => ({ host: "127.0.0.1", port: source.address().port, username: "local", mountpoint: "/test" }),
      authorizeBroadcast: async () => { if (++checks > 1 && scenario === "permission") throw new Error("Berechtigung entzogen"); },
      startAudioEngine: async () => {}, audioEngineAvailable: () => true,
      sendAudioCommand: async command => {
        if (command.action === "broadcast-detach") { clearInterval(audioTimer); pcm?.destroy(); return; }
        pcm = net.connect(command.port, "127.0.0.1"); pcm.on("error", () => {}); await once(pcm, "connect");
        audioTimer = setInterval(() => pcm?.writable && pcm.write(Buffer.alloc(3528)), 10);
      },
      waitForAutoDjEnd: async ({ signal, onUpdate, prepare }) => {
        gateCalls++; onUpdate({ remainingSeconds: 83, title: "Lokaler Test" }); gateEntered.resolve();
        await Promise.race([release.promise, new Promise((_, reject) => signal.addEventListener("abort", () => reject(signal.reason), { once: true }))]);
        signal.throwIfAborted();
        await prepare();
      },
    });
    const starting = handlers.get("broadcast:start")({}, { handover: scenario === "handover" });
    starting.catch(() => {});
    try {
      if (scenario !== "handover") {
        await gateEntered.promise;
        assert.equal(connections, 0, "noch kein TCP-Zugriff auf den Sendeserver");
        assert.equal(statuses.at(-1).autoDjWait.remainingSeconds, 83);
        assert.equal(statuses.some(value => value.status === "live"), false);
        if (scenario === "cancel") await handlers.get("broadcast:stop")();
        if (scenario === "settings") profile.username = "changed";
        release.resolve();
      }
      if (["settings", "permission"].includes(scenario)) await assert.rejects(starting);
      else assert.equal((await starting).status, scenario === "cancel" ? "offline" : "live");
      assert.equal(connections, ["start", "handover"].includes(scenario) ? 1 : 0);
      assert.equal(gateCalls, scenario === "handover" ? 0 : 1, "DJ-Übergabe wartet niemals auf den AutoDJ");
    } finally {
      await handlers.get("broadcast:stop")(); clearInterval(audioTimer); pcm?.destroy();
      for (const socket of sockets) socket.destroy();
      await new Promise(resolve => source.close(resolve));
    }
  });
}
