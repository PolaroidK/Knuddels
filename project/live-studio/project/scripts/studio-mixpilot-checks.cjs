"use strict";
// Mixpilot und Abhöre: Übergangsvorgaben, Abhörstatus, lokale Pegel und Titelwechsel.
// Läuft im Hauptprozess der isolierten Studio-Simulation; ctx stammt aus studio-preview-session.cjs.
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const path = require("node:path");

// Dynamische Übergangsvorgaben und Abhörhinweis bei Mindestgröße.
async function checkCrossfadeAndMonitorStatus(ctx) {
  const { win, evaluate, snapshot, waitFor, waitForShow, delay, work, captureStudioPage } = ctx;
  assert.deepEqual(await evaluate("qa.checkCrossfadePreferences()"), { fresh: '3', oldDefault: '3', custom: '5', explicitEight: '8' });
  await evaluate("qa.monitorState(false)");
  assert.equal(await evaluate("document.querySelector('#monitor-status').hidden"), false);
  win.setSize(1454, 760);
  await delay(100);
  const headerGeometry = await evaluate("(() => { const brand = document.querySelector('.topbar-brand').getBoundingClientRect(); const controls = document.querySelector('.studio-controls').getBoundingClientRect(); return { brandRight: brand.right, controlsLeft: controls.left }; })()");
  assert.ok(headerGeometry.controlsLeft < headerGeometry.brandRight,
    `der Abhörhinweis bleibt auch bei kleinster Fenstergröße neben den Übergängen lesbar: ${JSON.stringify(headerGeometry)}`);
  await fs.writeFile(path.join(work, 'studio-monitor-reconnect-minimum.png'), (await captureStudioPage()).toPNG());
  win.setSize(1758, 920);
  await evaluate("qa.monitorState(true)");
  assert.equal(await evaluate("document.querySelector('#monitor-status').hidden"), true);
}

// Lokale Regler verändern den Sendepegel nicht.
async function checkLocalMonitorLevels(ctx) {
  const { win, evaluate, snapshot, waitFor, waitForShow, delay, work, captureStudioPage } = ctx;
  const localLevels = await evaluate("qa.setMonitor(.2, .8, false)");
  assert.deepEqual(localLevels.map(command => [command.value, command.streamValue]), [[.2, 1], [.8, 1]],
    "lokale Lautstärken verändern den Sendepegel nicht");
  const localMute = await evaluate("qa.setMonitor(.2, .8, true)");
  assert.deepEqual([localMute[0].value, localMute[0].streamValue], [0, 1], "lokales Stummschalten lässt den Sendestream unverändert");
  await evaluate("qa.setMonitor(1, 1, false)");
}

// Titelwechsel mit und ohne Überblendung, Nachschub, Startfehler und Cue-In.
async function checkTransitions(ctx) {
  const { win, evaluate, snapshot, waitFor, waitForShow, delay, work, captureStudioPage } = ctx;
  for (const fade of [false, true]) {
    await evaluate(`qa.seed(4, ${fade})`);
    await evaluate("qa.start()");
    for (let i = 1; i <= 3; i++) {
      await waitFor(state => !state.preparing && !state.fading, "Vorbereitung abgeschlossen");
      const previous = (await snapshot()).activeDeckName;
      await evaluate(fade ? `qa.nearEnd(${i === 3 ? .1 : .5})` : "qa.end()");
      if (fade) {
        const transition = await waitFor(state => state.fading && state.playOrder.length === i + 1, "Überblendung hat begonnen");
        assert.ok(transition.fadeDuration <= (i === 3 ? 101 : 501), "Überblendung passt in die verbleibende Titelzeit");
      }
      await waitFor(state => state.activeDeckName !== previous && !state.fading && !state.preparing, "Deckwechsel");
      const queueAfterTransition=await snapshot();
      assert.equal(queueAfterTransition.displayedQueueCount,`${queueAfterTransition.queue.length} Titel`,"die Warteschlange wird auch bei gleichbleibender kurzer Statusanzeige aktualisiert");
    }
    assert.deepEqual((await snapshot()).playOrder, ["track-1", "track-2", "track-3", "track-4"]);
    await evaluate("qa.end()");
    await waitFor(state => state.active && /wartet/.test(state.status), "Warten bei leerer Warteschlange");
    if (!fade) await fs.writeFile(path.join(work, "studio-autodj-waiting.png"), (await captureStudioPage()).toPNG());
    await evaluate("qa.loadDelay = 100");
    for (let i = 5; i <= 14; i++) {
      const previous = (await snapshot()).activeDeckName;
      await evaluate(`qa.refill('track-${i}'); qa.tick()`);
      await waitFor(state => state.activeDeckName !== previous && !state.fading && !state.preparing, "Verspäteter Nachschub startet");
      assert.equal((await snapshot()).native[(await snapshot()).activeDeckName].playing, true);
      await evaluate("qa.end()");
      await waitFor(state => state.active && /wartet/.test(state.status), "Auto-DJ bleibt aktiv");
    }
    assert.equal((await snapshot()).playOrder.length, 14);
    await evaluate("qa.stop(); qa.loadDelay = 0");
    assert.equal((await snapshot()).active, false, "explizites Beenden schaltet Auto-DJ aus");
  }

  await evaluate("(async () => { await qa.seed(1, false); await qa.start(); qa.loadDelay = 150; qa.refill('track-2'); qa.end(); })()");
  await waitFor(state => state.activeDeckName === "B" && !state.fading && !state.preparing,
    "Titelende während der Vorbereitung startet den Nachschub automatisch");
  assert.deepEqual((await snapshot()).playOrder, ["track-1", "track-2"]);
  await evaluate("qa.loadDelay = 0");

  await evaluate("(async () => { await qa.seed(2, false); qa.failPlay = 'B'; await qa.start(); })()");
  await evaluate("qa.end()");
  await waitFor(state => !state.active && /Deck B konnte nicht gestartet/.test(state.status), "Fehlgeschlagener Deckstart wird sichtbar");
  assert.deepEqual((await snapshot()).queue, ["track-2"], "Startfehler verliert keinen Warteschlangentitel");
  assert.deepEqual(await evaluate("wishQueue.entries.map(entry => entry.trackId)"), ["track-2"],
    "auch die führenden Warteschlangeneinträge enthalten den Titel nach einem Startfehler");
  await evaluate("wishQueue.reconcile([])");
  assert.deepEqual((await snapshot()).queue, ["track-2"], "der nächste Wunschabgleich verwirft den zurückgelegten Titel nicht");
  await evaluate("(async () => { await qa.seed(2, false); qa.failPlay = 'A'; await qa.start(); })()");
  assert.deepEqual((await snapshot()).queue, ["track-1", "track-2"], "auch ein fehlgeschlagener erster Start verliert keinen Titel");
  assert.equal((await snapshot()).active, false);

  await evaluate("(async () => { await qa.seed(2, true); for (const id of ['track-1','track-2']) qa.analyses[id] = {version:1,duration:10,cueIn:1,cueOut:9,introSeconds:2,outroSeconds:2,normalizationGain:1}; await qa.start(); })()");
  const cueStart = await evaluate("qa.commands.find(command => command.action === 'seek' && command.deck === 'A')");
  assert.equal(cueStart.seconds, 1, "der erste Auto-DJ-Titel beginnt am erkannten Cue-In");
  await evaluate("qa.native.A.position = 8; qa.tick()");
  await waitFor(state => state.fading && state.playOrder.length === 2, "analysierter Übergang vor Randstille");
  const nativeFade = await evaluate("qa.commands.findLast(command => command.action === 'crossfade')");
  assert.equal(nativeFade.cueIn, 1); assert.equal(nativeFade.durationMs, 1000);
  const levelsDuringFade = await evaluate("qa.setMonitor(.2, .8, true)");
  assert.deepEqual(levelsDuringFade.map(command => command.streamValue), [1, 1], "lokale Regler ändern auch während der nativen Überblendung keinen Sendefader");
  await waitFor(state => state.activeDeckName === 'B' && !state.fading, "nur das Ende-Ereignis des Audioprozesses schließt den Übergang ab");
  assert.ok(await evaluate("!qa.commands.some(command => command.action === 'volume' && command.streamValue !== 1)"), "der Renderer fährt keine Sendefader mehr");
  await evaluate("qa.stop()");
}

module.exports = { checkCrossfadeAndMonitorStatus, checkLocalMonitorLevels, checkTransitions };
