(function (root) {
  "use strict";

  // Zuständigkeit: Sendeablauf, Mixpilot und DJ-Übergabe. Baut die zugehörigen Controller auf,
  // verbindet sie mit den Deckbefehlen der Wiedergabe und reagiert auf abonnierte Audioereignisse.
  function createShowControlPanel(dependencies) {
    let autoDjState,
      autoDjStatus,
      stationStatus,
      showAudio,
      broadcast,
      djHandover,
      autoDj;

    function currentBroadcastMetadata() {
      const username = broadcast.presenterName;
      if (dependencies.jingles.isAnyPlaying() || ["intro", "outro"].includes(broadcast.phase))
        return root.MischwerkBroadcastMetadata.formatBroadcastMetadata(null, true, username);
      const decks = dependencies.playback.decks;
      const activeDeck = decks[dependencies.playback.activeDeckName];
      const playingDeck = activeDeck.playing
        ? activeDeck
        : Object.values(decks).find((deck) => deck.playing);
      if (!playingDeck?.trackId)
        return root.MischwerkBroadcastMetadata.formatBroadcastMetadata(null, false, username);
      const track = dependencies.library.tracks.get(playingDeck.trackId);
      return root.MischwerkBroadcastMetadata.formatBroadcastMetadata(
        track,
        dependencies.library.jingles.has(playingDeck.trackId),
        username,
      );
    }

    async function pauseShowMusic() {
      await autoDj.stopAutoDj();
      for (const name of ["A", "B"])
        if (dependencies.playback.decks[name].playing) {
          if (!(await dependencies.playback.controlDeck(name, "pause", true)))
            throw new Error(`Deck ${name} konnte nicht angehalten werden.`);
        }
    }

    async function finishShowMusic({ waitForTrackEnd = true } = {}) {
      await autoDj.stopAutoDj();
      // Die vorhandene Mixpilot-Regel löst eine laufende Blende auf das führende Deck auf.
      // Dessen echtes Dateiende abwarten; keine vorzeitige Absenkung oder Pause vor dem Outro.
      if (waitForTrackEnd) await showAudio.waitForMusicEnd(dependencies.playback.decks);
      else {
        if (Object.values(dependencies.playback.decks).some((deck) => deck.playing))
          await showAudio.fadeMusic();
        await pauseShowMusic();
      }
      await showAudio.restoreMusic();
    }

    function setHeld(held) {
      autoDjState.suspended = held;
      dependencies.playback.setHeld(held);
      dependencies.jingles.setHeld(held);
      dependencies.queue.queueChanged();
      broadcast.refreshMetadata();
    }

    function observeDeckStatus(message) {
      for (const status of message.decks || []) {
        if (!dependencies.playback.decks[status.deck]) continue;
        if (autoDj.fadeState && Number.isFinite(status.fadeProgress))
          autoDj.fadeState.progress = status.fadeProgress;
        if (autoDjState.active && status.deck === dependencies.playback.activeDeckName)
          autoDj.maybeStartTransition(
            !status.playing && status.duration > 0 && status.position >= status.duration - 0.001,
          );
      }
      broadcast.refreshMetadata();
    }

    function observeDeckEnded(message) {
      if (autoDjState.active && message.deck === dependencies.playback.activeDeckName) {
        // Wie bisher zuerst die Statusauswertung des beendeten Decks, danach das ausdrückliche Ende.
        const deck = dependencies.playback.decks[message.deck];
        autoDj.maybeStartTransition(!deck.playing && deck.duration > 0 && deck.position >= deck.duration - 0.001);
        if (autoDjState.active && message.deck === dependencies.playback.activeDeckName)
          autoDj.maybeStartTransition(true);
      }
      broadcast.refreshMetadata();
    }

    function observeCrossfadeEnded(message) {
      const fade = autoDj.fadeState;
      if (fade?.id !== message.fadeId || fade.cancelled) return;
      console.info(
        "[Titelwechsel]",
        JSON.stringify({
          geplant: fade.plannedAtUtc,
          tatsächlicherStart: message.startedAtUtc || fade.actualStartedAtUtc,
          überblendungEnde: message.endedAtUtc || new Date().toISOString(),
          dauerMs: message.durationMs,
          ausgehend: message.outgoing,
          eingehend: message.incoming,
        }),
      );
      void autoDj.completeFade(fade);
    }

    function observeEngineStopped() {
      autoDj.resetFadeState();
      if (autoDjState.active)
        autoDj.setAutoDjState(false, "Mixpilot angehalten · Audiokomponente beendet");
    }

    async function stopForSignOut() {
      djHandover.stop();
      await broadcast.stopForSignOut();
      await autoDj.stopAutoDj();
    }

    function prepare() {
      autoDjState = root.MischwerkAutoDjState.createAutoDjState();
      autoDjStatus = document.querySelector("#autodj-status");
      stationStatus = document.querySelector(".station-status");
      showAudio = root.MischwerkShowAudio.createShowAudio({ window });
    }

    function connect() {
      broadcast = root.MischwerkBroadcastUi.createBroadcastUi({
        window,
        document,
        elements: {
          broadcastButton: document.querySelector("#broadcast-button"),
          broadcastStatus: document.querySelector("#broadcast-status"),
          broadcastDot: document.querySelector(".broadcast-dot"),
          stationStatus,
          stationStateLabel: document.querySelector("#station-state-label"),
        },
        getCurrentMetadata: currentBroadcastMetadata,
        prepareLiveStartTrack: () => dependencies.playback.prepareLiveStartTrack(),
        autoDjState,
        hasQueuedTracks: () => dependencies.queue.queue.length > 0,
        startAutoDj: (options) => autoDj.startAutoDj(options),
        getJingles: async () => {
          await dependencies.library.whenCollectionsReady();
          return [...dependencies.library.jingles.values()];
        },
        showAudio,
        pauseShowMusic,
        finishShowMusic,
        onPhaseChange: setHeld,
      });
      djHandover = root.MischwerkDjHandoverController.createDjHandoverController({
        window,
        document,
        broadcast,
      });
      const playback = dependencies.playback;
      autoDj = root.MischwerkAutoDjController.createAutoDjController({
        window,
        state: autoDjState,
        queue: dependencies.queue.queue,
        consumeQueueHead: () => dependencies.queue.wishQueue.consumeHead(),
        returnQueueHead: item => dependencies.queue.wishQueue.returnHead(item),
        decks: playback.decks,
        autoDjStatus,
        crossfadeInput: {
          get value() {
            return dependencies.crossfade.effectiveSeconds();
          },
        },
        smartCrossfade: root.MischwerkSmartCrossfade,
        scheduler: root.MischwerkAutoDjScheduler,
        getActiveDeckName: () => playback.activeDeckName,
        setActiveDeckName: (deckName) => playback.setActiveDeck(deckName),
        crossfadeEnabled: () => dependencies.crossfade.isEnabled(),
        getTrackById: dependencies.library.getTrackById,
        onStateChange: () => {
          playback.updateDeckPlaceholders();
          playback.updateDeckRoleLabels();
        },
        loadTrack: playback.loadTrack,
        controlDeck: playback.controlDeck,
        unloadDeck: playback.unloadDeck,
        applyDeckGain: playback.applyDeckGain,
        updateTrackLastPlayed: dependencies.library.updateTrackLastPlayed,
        updatePlayButton: playback.updatePlayButton,
        onQueueChanged: dependencies.queue.queueChanged,
        refreshBroadcastMetadata: () => broadcast.refreshMetadata(),
      });
      dependencies.crossfade.onChange(() => autoDj.maybeStartTransition());
      const events = dependencies.audioEvents;
      events.on("status", observeDeckStatus);
      events.on("ended", observeDeckEnded);
      events.on("crossfade-ended", observeCrossfadeEnded);
      events.on("engine-stopped", observeEngineStopped);
      events.on(root.MischwerkAudioEvents.TRACK_ANALYSIS, () => {
        if (autoDjState.active) autoDj.maybeStartTransition();
      });
      void broadcast.refreshAvailability();
    }

    return {
      prepare,
      connect,
      // Schmale Teilschnittstellen der Controller mit eigenem Vertrag.
      get broadcast() {
        return broadcast;
      },
      get djHandover() {
        return djHandover;
      },
      get autoDj() {
        return autoDj;
      },
      currentBroadcastMetadata,
      isAutoDjActive: () => autoDjState.active,
      isAutoDjStarting: () => autoDjState.starting,
      isHeld: () => autoDjState.suspended,
      isFadeIncoming: (deckName) => autoDj?.fadeState?.incoming === deckName,
      startAutoDj: (options) => autoDj.startAutoDj(options),
      stopAutoDj: () => autoDj.stopAutoDj(),
      prepareNextTrack: () => autoDj.prepareNextTrack(),
      refreshMetadata: () => broadcast.refreshMetadata(),
      refreshAvailability: (settings) => broadcast.refreshAvailability(settings),
      refreshPreparation: () => broadcast.refreshPreparation(),
      broadcastState: () => broadcast.state,
      isManaged: () => broadcast.managed,
      isBroadcastActive: () =>
        stationStatus.classList.contains("is-live") ||
        stationStatus.classList.contains("is-connecting"),
      setIdentity: (uid, displayName) => djHandover.setIdentity(uid, displayName),
      stopForSignOut,
    };
  }
  root.MischwerkShowControlPanel = { createShowControlPanel };
})(window);
