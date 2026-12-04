"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");
const { spawn } = require("node:child_process");
const { once } = require("node:events");
const { createSettingsStore } = require("../../../src/settings-store");

async function run() {
  const testDirectory = await fs.mkdtemp(path.join(os.tmpdir(), "mischwerk-queue-"));
  const settingsPath = path.join(testDirectory, "settings.json");
  const testQueue = ["music-erster-titel", "jingle-sendestart", "music-zweiter-titel"];

  try {
    const firstRun = createSettingsStore(settingsPath);
    assert.equal(Object.hasOwn(await firstRun.read(), "autoDjOnLive"), false, "für den festen Live-Auto-DJ gibt es keine gespeicherte Option");
    await firstRun.save({
      server: { host: "stream.example.test", passwordEncrypted: "geschuetzt-testwert" },
      library: { musicFolder: "C:\\Testmusik", jingleFolder: "C:\\Testjingles", queue: testQueue },
    });

    const legacySettings = JSON.parse(await fs.readFile(settingsPath, "utf8"));
    legacySettings.autoDjOnLive = false;
    await fs.writeFile(settingsPath, JSON.stringify(legacySettings));
    assert.equal(Object.hasOwn(await firstRun.read(), "autoDjOnLive"), false, "ein alter Aus-Schalter wird beim Laden verworfen");

    const reorderedQueue = [testQueue[1], testQueue[0], testQueue[2]];
    await Promise.all([
      firstRun.save({ library: { queue: reorderedQueue } }),
      firstRun.save({ microphone: { deviceId: "test-device", volume: 0.8, ducking: 0.45 } }),
      firstRun.saveTrackLastPlayed(testQueue[0], 1793475000000),
      firstRun.saveTrackLastPlayed(testQueue[1], 1793475001000),
    ]);

    const afterRestart = await createSettingsStore(settingsPath).read();
    assert.deepEqual(afterRestart.library.queue, reorderedQueue, "die geänderte Warteschlangenreihenfolge bleibt erhalten");
    assert.equal(afterRestart.library.musicFolder, "C:\\Testmusik", "andere Bibliothekseinstellungen bleiben erhalten");
    assert.equal(afterRestart.library.jingleFolder, "C:\\Testjingles", "der Jingle-Ordner bleibt erhalten");
    assert.equal(afterRestart.server.passwordEncrypted, "geschuetzt-testwert", "Servereinstellungen bleiben beim Speichern der Warteschlange erhalten");
    assert.equal(Object.hasOwn(afterRestart, "autoDjOnLive"), false, "die entfallene Option wird nicht erneut gespeichert");
    assert.equal(Object.hasOwn(JSON.parse(await fs.readFile(settingsPath, "utf8")), "autoDjOnLive"), false);
    assert.deepEqual(afterRestart.microphone, { deviceId: "test-device", volume: 0.8, ducking: 0.45 }, "parallele Einstellungsänderungen gehen nicht verloren");
    assert.deepEqual(afterRestart.library.lastPlayed, {
      [testQueue[0]]: 1793475000000,
      [testQueue[1]]: 1793475001000,
    }, "parallel gespeicherte Wiedergabezeitpunkte bleiben erhalten");

    if (process.platform === 'win32') {
      // Ein tatsächlicher Windows-Leser ohne Freigabe zum Ersetzen bildet eine
      // kurze Dateisperre ab; die nächste Warteschlange darf nicht verloren gehen.
      const reader = spawn('pwsh', ['-NoProfile', '-NonInteractive', '-Command',
        "$data=[Console]::ReadLine()|ConvertFrom-Json; $file=[IO.File]::Open($data.path,[IO.FileMode]::Open,[IO.FileAccess]::Read,[IO.FileShare]::Read); [Console]::WriteLine('ready'); [Console]::Out.Flush(); $null=[Console]::ReadLine(); $file.Dispose()"],
        { windowsHide:true, stdio:['pipe','pipe','pipe'] });
      const exited = once(reader, 'exit');
      const ready = new Promise((resolve, reject) => {
        const timeout = setTimeout(() => reject(new Error('Der isolierte Windows-Leser ist nicht bereit.')), 10000);
        reader.once('error', error => { clearTimeout(timeout); reject(error); });
        reader.stdout.on('data', data => { if (data.toString().includes('ready')) { clearTimeout(timeout); resolve(); } });
      });
      reader.stdin.write(JSON.stringify({path:settingsPath})+'\n');
      let release;
      try {
        await ready;
        release = setTimeout(() => reader.stdin.end('\n'), 200);
        await firstRun.save({library:{queue:testQueue}});
      } finally {
        clearTimeout(release);
        if (!reader.stdin.writableEnded) reader.stdin.end('\n');
        await exited;
      }
      assert.deepEqual((await firstRun.read()).library.queue, testQueue, 'nach kurzer echter Windows-Dateisperre wird die Änderung dauerhaft gespeichert');
    }

    const beforeFailure = await fs.readFile(settingsPath);
    const rename = fs.rename;
    let attempts = 0;
    fs.rename = async (from, to) => {
      if (to === settingsPath) {
        attempts++;
        throw Object.assign(new Error('Isolierte dauerhafte Dateisperre'), {code:'EBUSY'});
      }
      return rename(from, to);
    };
    try {
      await assert.rejects(firstRun.save({library:{queue:['darf-nicht-halbfertig-werden']}}), /Die Einstellungen konnten nicht gespeichert werden/);
      assert.ok(attempts > 1 && attempts < 10, 'eine dauerhafte Sperre wird begrenzt behandelt');
      assert.deepEqual(await fs.readFile(settingsPath), beforeFailure, 'ein dauerhafter Fehler erhält die bisherige Datei bytegleich');
    } finally { fs.rename = rename; }
    await firstRun.save({library:{queue:reorderedQueue}});
    assert.deepEqual((await firstRun.read()).library.queue, reorderedQueue, 'spätere Änderungen bleiben nach einem fehlgeschlagenen Speichervorgang möglich');

    const leftovers = (await fs.readdir(testDirectory)).filter((name) => name.endsWith(".tmp"));
    assert.deepEqual(leftovers, [], "nach atomarem Speichern bleiben keine temporären Dateien zurück");
    console.log(JSON.stringify({ restartRestoresQueueOrder: true, preservesOtherSettings: true, preservesParallelPlaybackTimes: true, transientWindowsSharingLockRecovered:process.platform === 'win32', permanentFailurePreservesOriginal:true, laterWriteRecovers:true, atomicWriteClean: true }, null, 2));
  } finally {
    await fs.rm(testDirectory, { recursive: true, force: true });
  }
}

test("Die Warteschlange bleibt nach Neustart mit stabilen Kennungen erhalten", run);
