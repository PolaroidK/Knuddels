(function exposeBroadcastFlow(root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.MischwerkBroadcastFlow = api;
})(globalThis, () => {
  "use strict";

  const PHASE_TEXT = Object.freeze({
    preparing: "Intro wird vorbereitet …",
    intro: "Intro läuft · danach beginnt die Musik",
    "handover-wait": "Übernahme bereit · wartet auf das Outro",
    "checking-outro": "Outro wird vorbereitet …",
    ending: "Aktueller Titel spielt zu Ende …",
    outro: "Outro läuft · Sendung endet danach",
    draining: "Letzte Audiodaten werden gesendet …",
  });

  // Entfernt technische IPC-Präfixe, damit nur die eigentliche deutsche Meldung erscheint.
  function messageOf(error) {
    return (error.message || "Der Sendeablauf konnte nicht abgeschlossen werden.")
      .replace(/^Error invoking remote method '[^']+':\s*(?:Error:\s*)?/, "");
  }

  const emptySelection = () => ({ introTrackId: null, outroTrackId: null, topic: "", wishboxOpen: true });

  /**
   * DOM-freier Sendeablauf: Phasen, Intro/Outro/Drain, Übergabeschritte, Metadaten-Retry,
   * Verfügbarkeit und Sendevorbereitung. Darstellung und Dialoge bleiben bei broadcast-ui.js.
   * Jede sichtbare Zustandsänderung meldet der Controller über onChange(); onPhaseChange(held)
   * erhält bei jedem Phasenwechsel, ob der Sendeablauf Decks und Mixpilot gerade hält.
   * editPreparation() ist die von der Oberfläche bereitgestellte Vorbereitungsbedienung und
   * liefert true, wenn die Vorbereitung übernommen wurde.
   */
  function createBroadcastFlowController({
    api, showAudio, autoDjState, getJingles, getCurrentMetadata, prepareLiveStartTrack,
    hasQueuedTracks, startAutoDj, pauseShowMusic, finishShowMusic,
    editPreparation = async () => false, onPhaseChange = () => {}, onChange = () => {},
    setTimer = (callback, delay) => setTimeout(callback, delay), clearTimer = (id) => clearTimeout(id),
  }) {
    let available = false;
    let publicTarget = false;
    let state = "offline";
    let networkText = "Bereit zum Verbinden";
    let phase = "idle";
    let desiredMetadata = "MischWerk Radio";
    let lastMetadata = null;
    let pendingMetadata = null;
    let metadataQueue = Promise.resolve();
    let metadataRetryTimer;
    let metadataGeneration = 0;
    let metadataWarning = "";
    let livePreparation = Promise.resolve();
    let startRequested = false;
    let liveStartSequence = 0;
    let prepared = false;
    let emptyQueueAcknowledged = false;
    let selection = emptySelection();
    let preparationLoaded = false, profileGeneration = 0, preparationRead = 0, wishboxSaving = false;
    let editing = false;
    let ending = false;
    let presenterName = "";
    let handoverMode = "";
    let autoDjWait = null;
    let startError = "";
    const managed = () => !["idle", "music"].includes(phase);

    function setStatus(nextState, text) {
      state = nextState;
      networkText = text;
      onChange();
    }
    const refresh = () => setStatus(state, networkText);

    function setPhase(value) {
      phase = value;
      onPhaseChange(managed());
      refresh();
    }

    function setEditing(value) { editing = value; }

    // Übernimmt eine geladene oder gespeicherte Vorbereitung als aktuelle Auswahl.
    function adoptSelection(value) {
      selection = value;
      preparationLoaded = true;
      refresh();
    }

    function markPrepared({ live, emptyQueue }) {
      prepared = true;
      if (!live) emptyQueueAcknowledged = emptyQueue;
    }

    function canPrepareWishbox() {
      return publicTarget && preparationLoaded && !editing && !startRequested && !managed() && !handoverMode
        && ["offline", "error"].includes(state);
    }

    function topicContext() {
      return { profile: profileGeneration, state, topic: selection.topic || "",
        canEdit: preparationLoaded && !wishboxSaving && !startRequested && !managed() && !["connecting", "reconnecting"].includes(state) };
    }

    async function saveTopic(topic, context) {
      const current = () => context.profile === profileGeneration && context.state === state && !managed();
      if (!current()) throw new Error("Die Sendung hat sich geändert. Öffne das Sendethema erneut.");
      if (state === "live" && publicTarget) await api.setBroadcastTopic(topic);
      if (!current()) throw new Error("Die Sendung hat sich inzwischen geändert.");
      const stored = await api.saveShowPreparation({ ...selection, topic });
      if (context.profile !== profileGeneration) return;
      selection = stored || { ...selection, topic };
      preparationLoaded = true;
      refresh();
    }

    async function setPreparedWishbox(open) {
      if (!publicTarget || !preparationLoaded || editing || startRequested || wishboxSaving || managed() || handoverMode
          || !["offline", "error"].includes(state)) return;
      const profile = profileGeneration;
      ++preparationRead;
      wishboxSaving = true;
      refresh();
      try {
        const saved = await api.saveShowPreparation({ ...selection, wishboxOpen: open });
        if (profile !== profileGeneration) return;
        selection = saved;
      } finally {
        if (profile === profileGeneration) { wishboxSaving = false; refresh(); }
      }
    }

    function canEditPreparation() {
      return !(editing || wishboxSaving || managed() || state === "connecting" || state === "reconnecting");
    }

    async function refreshPreparation() {
      const profile = profileGeneration, request = ++preparationRead;
      const saved = await api.loadShowPreparation();
      if (profile !== profileGeneration || request !== preparationRead) return;
      if (!prepared && state !== "live" && !editing) selection = saved;
      preparationLoaded = true;
      refresh();
    }

    function refreshMetadata(force = false) {
      const title = getCurrentMetadata();
      desiredMetadata = title;
      if (state !== "live") return;
      if (title === pendingMetadata?.title || (!force && title === lastMetadata && !pendingMetadata)) return;

      const generation = metadataGeneration;
      const pending = { title, generation };
      pendingMetadata = pending;
      metadataQueue = metadataQueue.catch(() => {}).then(async () => {
        if (generation !== metadataGeneration || state !== "live" || desiredMetadata !== title) return;
        const result = await api.updateBroadcastMetadata(title);
        if (generation !== metadataGeneration || state !== "live" || desiredMetadata !== title) return;
        if (!result?.updated) throw new Error("Der Sendeserver hat die Titelanzeige nicht bestätigt.");
        lastMetadata = title;
        metadataWarning = "";
        refresh();
        if (metadataRetryTimer) {
          clearTimer(metadataRetryTimer);
          metadataRetryTimer = undefined;
        }
      }).catch(() => {
        if (generation !== metadataGeneration || state !== "live" || desiredMetadata !== title) return;
        if (lastMetadata === title) lastMetadata = null;
        metadataWarning = "Titelanzeige nicht aktualisiert; erneuter Versuch folgt";
        refresh();
        if (!metadataRetryTimer) {
          metadataRetryTimer = setTimer(() => {
            metadataRetryTimer = undefined;
            if (generation === metadataGeneration && state === "live") refreshMetadata(true);
          }, 15000);
        }
      }).finally(() => {
        if (generation !== metadataGeneration) return;
        if (pendingMetadata === pending) pendingMetadata = null;
        if (desiredMetadata !== title) refreshMetadata();
      });
    }

    function resetMetadata() {
      ++metadataGeneration;
      lastMetadata = null;
      pendingMetadata = null;
      metadataQueue = Promise.resolve();
      metadataWarning = "";
      if (metadataRetryTimer) clearTimer(metadataRetryTimer);
      metadataRetryTimer = undefined;
    }

    async function refreshAvailability(settings) {
      try {
        const loaded = settings || await api.getServerSettings();
        const server = Array.isArray(loaded.profiles)
          ? loaded.profiles.find((profile) => profile.id === loaded.activeServerId) || {}
          : loaded;
        const hasMountpoint = server.isBuiltIn ? /^\/dj[0-9]+$/.test(server.mountpoint || "") : Boolean(server.mountpoint);
        publicTarget = server.id === "default" || server.isBuiltIn === true;
        available = Boolean(server.host && hasMountpoint && server.username && server.hasPassword);
        if (state !== "live" && state !== "connecting" && state !== "reconnecting") {
          setStatus("offline", available ? "Bereit zum Verbinden" : server.isBuiltIn
            ? "Moderatorenzugang in den Einstellungen eintragen" : "Sendeserver in den Einstellungen einrichten");
        }
      } catch {
        available = false;
        setStatus("offline", "Sendeserver in den Einstellungen einrichten");
      }
    }

    // Sofort beenden: erhöht die Ablaufkennung, damit verspätete Schritte keine Musik neu starten.
    async function stopImmediately() {
      ++liveStartSequence;
      autoDjWait = null;
      startError = "";
      showAudio.cancel();
      ending = true;
      try {
        await api.audioCommand({ action: "jingle-stop" }).catch(() => {});
        await api.stopBroadcast();
        prepared = false;
        setPhase("idle");
        await showAudio.restoreMusic();
        setStatus("offline", "Sendung beendet");
      } catch (error) { setPhase("idle"); setStatus("error", messageOf(error)); }
      finally { ending = false; }
    }

    async function stopForSignOut() {
      profileGeneration++; preparationRead++;
      await stopImmediately();
      prepared = false;
      emptyQueueAcknowledged = false;
      editing = false;
      wishboxSaving = false;
      handoverMode = "";
      selection = emptySelection();
      preparationLoaded = false;
    }

    // Reguläres Ende: nur hier spielt das Outro, danach werden die Puffer geleert (Drain).
    async function endShow({ waitForTrackEnd = true } = {}) {
      if (!selection.outroTrackId) return stopImmediately();
      const sequence = ++liveStartSequence;
      ending = true;
      let musicEnding = false;
      try {
        // Vor dem Beenden der Musik prüfen; eine fehlende Datei darf keine Sendepause erzwingen.
        setPhase("checking-outro");
        await showAudio.prepareJingle(selection.outroTrackId);
        if (sequence !== liveStartSequence) return;
        setPhase("ending");
        musicEnding = true;
        await finishShowMusic({ waitForTrackEnd });
        if (sequence !== liveStartSequence) return;
        setPhase("outro");
        await showAudio.playJingle(selection.outroTrackId);
        if (sequence !== liveStartSequence) return;
        setPhase("draining");
        const result = await api.stopBroadcast({ drain: true });
        if (sequence !== liveStartSequence) return;
        prepared = false;
        setPhase("idle");
        setStatus("offline", result?.drained === false ? "Sendung beendet · vollständige Übertragung konnte nicht bestätigt werden" : "Sendung beendet");
      } catch (error) {
        if (sequence !== liveStartSequence) return;
        if (musicEnding) await stopImmediately();
        else setPhase("music");
        setStatus(state, `Outro: ${messageOf(error)}`);
      } finally { if (sequence === liveStartSequence) ending = false; }
    }

    // Bedienung des Sendebuttons; die Oberfläche ruft nur diese Aktion auf.
    async function primaryAction() {
      if (managed() || state === "connecting") return stopImmediately();
      if (editing || wishboxSaving || startRequested || ending) return;
      if (state === "live" || state === "reconnecting") return endShow();
      if (!available) return;
      if (!prepared) return editPreparation();
      if (!hasQueuedTracks() && !emptyQueueAcknowledged) return editPreparation();
      startRequested = true;
      startError = "";
      const sequence = ++liveStartSequence;
      try {
        // Auch ein inzwischen entfernter Jingle muss vor dem Verbindungsaufbau auffallen.
        const catalog = await getJingles();
        if (sequence !== liveStartSequence) return;
        for (const id of [selection.introTrackId, selection.outroTrackId].filter(Boolean))
          if (!catalog.some(jingle => jingle.id === id)) { prepared = false; throw new Error("Ein vorbereiteter Jingle fehlt. Bitte die Sendung erneut vorbereiten."); }
        setStatus("connecting", "Verbinde mit Sendeserver …");
        if (selection.introTrackId) {
          setPhase("preparing");
          await pauseShowMusic();
          if (sequence !== liveStartSequence) return;
          await showAudio.prepareJingle(selection.introTrackId);
        }
        if (sequence !== liveStartSequence) return;
        // Titelladen und Analyse laufen parallel zum Handshake.
        livePreparation = Promise.resolve().then(prepareLiveStartTrack).catch(() => {});
        await api.startBroadcast();
      } catch (error) {
        if (sequence !== liveStartSequence) return;
        await api.audioCommand({ action: "jingle-stop" }).catch(() => {});
        autoDjWait = null;
        startError = messageOf(error);
        setPhase("idle");
        setStatus("error", messageOf(error));
      } finally { startRequested = false; refresh(); }
    }

    // Verarbeitet Statusmeldungen des Hauptprozesses; das Intro spielt vollständig vor der Musik.
    function handleBroadcastEvent(status) {
      if (!status || typeof status.status !== "string") return;
      if (typeof status.presenterName === "string" && ["live", "reconnecting"].includes(status.status)) presenterName = status.presenterName;
      if (status.status === "offline") presenterName = "";
      const previousStatus = state;
      if (status.status === "error" && autoDjWait) startError = status.text || "Der vorgemerkte Sendestart konnte nicht abgeschlossen werden.";
      if (["connecting", "live", "offline"].includes(status.status)) startError = "";
      autoDjWait = status.status === "connecting" && status.autoDjWait ? status.autoDjWait : null;
      if (status.status !== previousStatus) resetMetadata();
      if (status.status === "error" || (status.status === "offline" && !ending)) {
        ++liveStartSequence;
        showAudio.cancel();
        if (managed()) {
          void api.audioCommand({ action: "jingle-stop" }).catch(() => {});
          void showAudio.restoreMusic().catch(() => {});
        }
        ending = false;
        setPhase("idle");
        if (status.status === "offline") prepared = false;
      }
      setStatus(status.status, status.text || "");
      if (status.status !== "live") return;
      refreshMetadata(true);
      if (previousStatus === "connecting") {
        const sequence = liveStartSequence;
        if (handoverMode === "incoming-wait") {
          setPhase("handover-wait");
          return;
        }
        void (async () => {
          if (state !== "live" || sequence !== liveStartSequence) return;
          if (selection.introTrackId) {
            setPhase("intro");
            await showAudio.playJingle(selection.introTrackId);
          }
          await livePreparation;
          if (!["live", "reconnecting"].includes(state) || sequence !== liveStartSequence) return;
          setPhase("music");
          const decision = autoDjState.onLiveAccepted({ wasConnecting: true });
          if (decision === "start") await startAutoDj({ automatic: true });
        })().catch(async error => {
          if (sequence !== liveStartSequence) return;
          await stopImmediately();
          setStatus("error", `Sendestart: ${messageOf(error)}`);
        });
      } else if (previousStatus === "reconnecting") {
        autoDjState.reconnect();
      }
    }

    async function prepareIncomingHandover({ edit = false } = {}) {
      if (state !== "offline" || handoverMode) throw new Error("Dieser Sendemast ist gerade nicht für eine Übernahme verfügbar.");
      if (edit && !await editPreparation()) throw new Error("Die Übernahmevorbereitung wurde abgebrochen.");
      const sequence = ++liveStartSequence;
      handoverMode = "incoming-preparing";
      const check = () => {
        if (sequence !== liveStartSequence || !handoverMode.startsWith("incoming-"))
          throw new Error("Die Übernahme wurde abgebrochen.");
      };
      try {
        await pauseShowMusic(); check();
        await api.audioCommand({ action: "microphone-stop" }).catch(() => {}); check();
        const [saved, catalog] = await Promise.all([api.loadShowPreparation(), getJingles()]); check();
        if (saved.introTrackId && !catalog.some((jingle) => jingle.id === saved.introTrackId))
          throw new Error("Das vorbereitete Intro ist auf diesem Rechner nicht verfügbar. Bitte aktualisiere die Sendevorbereitung.");
        selection = saved;
        preparationLoaded = true;
        prepared = true;
        handoverMode = "incoming-wait";
        if (selection.introTrackId) { await showAudio.prepareJingle(selection.introTrackId); check(); }
        livePreparation = Promise.resolve().then(() => { check(); return prepareLiveStartTrack(); }).catch(() => {});
        setStatus(state, "Bereite stumme Übernahme vor …");
      } catch (error) {
        if (sequence === liveStartSequence) { handoverMode = ""; prepared = false; setPhase("idle"); }
        throw error;
      }
    }

    async function connectIncomingHandover() {
      if (handoverMode !== "incoming-wait" || state !== "offline") throw new Error("Die stumme Übernahme ist nicht vorbereitet.");
      const sequence = liveStartSequence;
      setStatus("connecting", "Verbinde stumm mit dem Sendeserver …");
      try {
        const result = await api.startBroadcast({ handover: true });
        if (sequence !== liveStartSequence || handoverMode !== "incoming-wait") throw new Error("Die Übernahme wurde abgebrochen.");
        if (result?.status !== "live") throw new Error("Die stumme Verbindung wurde nicht bestätigt.");
      } catch (error) {
        if (sequence !== liveStartSequence) throw error;
        handoverMode = "";
        prepared = false;
        setPhase("idle");
        setStatus("error", messageOf(error));
        throw error;
      }
    }

    async function finishOutgoingHandover() {
      if (state !== "live" || ending) throw new Error("Die laufende Sendung kann gerade nicht übergeben werden.");
      handoverMode = "outgoing";
      const sequence = liveStartSequence + 1;
      try {
        // Die separat befristete DJ-Übergabe behält ihren bisherigen Abschlussvertrag.
        await endShow({ waitForTrackEnd: false });
        if (sequence !== liveStartSequence || state !== "offline") throw new Error("Das Outro konnte nicht vollständig beendet werden.");
        return { status: "offline" };
      } finally { if (handoverMode === "outgoing") handoverMode = ""; }
    }

    // Das neue Intro entstummt erst, nachdem die Übergabe bestätigt wurde.
    async function startIncomingHandoverIntro() {
      if (handoverMode !== "incoming-wait" || state !== "live") throw new Error("Die stumme Übernahme ist nicht mehr verbunden.");
      const sequence = liveStartSequence;
      const check = () => {
        if (sequence !== liveStartSequence || handoverMode !== "incoming-wait" || state !== "live")
          throw new Error("Die Übernahme wurde abgebrochen.");
      };
      await api.audioCommand({ action: "broadcast-mute", muted: false });
      check();
      if (selection.introTrackId) {
        setPhase("intro");
        await showAudio.playJingle(selection.introTrackId);
        check();
      }
      await livePreparation;
      check();
      setPhase("music");
      const decision = autoDjState.onLiveAccepted({ wasConnecting: true });
      if (decision === "start") await startAutoDj({ automatic: true });
      check();
      handoverMode = "";
      prepared = true;
      setStatus("live", "Sendung läuft · Übergabe abgeschlossen");
    }

    async function abortIncomingHandover() {
      if (!handoverMode.startsWith("incoming-")) return;
      ++liveStartSequence;
      showAudio.cancel();
      handoverMode = "";
      if (state === "live" || state === "connecting" || state === "reconnecting") await stopImmediately();
      handoverMode = "";
      prepared = false;
      setPhase("idle");
    }

    return Object.freeze({
      setStatus,
      setEditing,
      adoptSelection,
      markPrepared,
      canEditPreparation,
      canPrepareWishbox,
      topicContext,
      saveTopic,
      setPreparedWishbox,
      refreshPreparation,
      refreshMetadata,
      refreshAvailability,
      primaryAction,
      handleBroadcastEvent,
      stopImmediately,
      stopForSignOut,
      endShow,
      prepareIncomingHandover,
      connectIncomingHandover,
      finishOutgoingHandover,
      startIncomingHandoverIntro,
      abortIncomingHandover,
      get state() { return state; },
      get networkText() { return networkText; },
      get phase() { return phase; },
      get phaseText() { return PHASE_TEXT[phase] || ""; },
      get managed() { return managed(); },
      get editing() { return editing; },
      get available() { return available; },
      get publicTarget() { return publicTarget; },
      get prepared() { return prepared; },
      get preparationLoaded() { return preparationLoaded; },
      get profileGeneration() { return profileGeneration; },
      get selection() { return selection; },
      get wishboxSaving() { return wishboxSaving; },
      get startRequested() { return startRequested; },
      get handoverMode() { return handoverMode; },
      get presenterName() { return presenterName; },
      get autoDjWait() { return autoDjWait; },
      get startError() { return startError; },
      get metadataWarning() { return metadataWarning; },
    });
  }

  return { createBroadcastFlowController, messageOf };
});
