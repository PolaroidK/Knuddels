(function (root) {
  "use strict";

  // Zuständigkeit: Decks A und B (Laden, Steuern, Pegel, Anzeige). Sendeablauf und Mixpilot
  // liegen in ui-show-control.js; Audioereignisse kommen über den abonnierten Ereignisbus.
  function createPlaybackPanel(dependencies) {
    let rampUi;
    function refreshRamps() {
      for (const name of ["A", "B"]) rampUi?.update(name, decks[name]);
    }
    let decks, activeDeckName;
    const show = () => dependencies.show;

    async function prepareLiveStartTrack() {
      if (
        Object.values(decks).some((deck) => deck.playing) ||
        (!dependencies.queue.queue.length &&
          !Object.values(decks).some((deck) => deck.trackId))
      )
        return;

      let deckName = [activeDeckName, activeDeckName === "A" ? "B" : "A"].find(
        (name) => decks[name].trackId,
      );
      if (!deckName) {
        deckName = activeDeckName;
        if (
          !(await loadTrack(deckName, dependencies.queue.queue[0], false, true))
        ) {
          return;
        }
      }

      const deck = decks[deckName];
      deck.liveStartAnalysisChecked = true;
      const profile = dependencies.crossfade.isEnabled()
        ? MischwerkSmartCrossfade.profile(deck)
        : null;
      if (profile && deck.position <= 0.1 && profile.cueIn > 0.05) {
        await window.mischwerk.audioCommand({
          action: "seek",
          deck: deckName,
          seconds: profile.cueIn,
        });
        deck.position = profile.cueIn;
      }

      if (!deck.audioAnalysis) {
        const analysis = await window.mischwerk
          .audioCommand({
            action: "analysis-prioritize",
            trackId: deck.trackId,
            waitMs: 1500,
          })
          .catch(() => null);
        if (analysis?.audioAnalysis) {
          deck.audioAnalysis = analysis.audioAnalysis;
        }
      }

      activeDeckName = deckName;
    }

    async function loadTrack(deckName, trackId, play, internal = false, onlyIfIdle = false) {
      if (show().isHeld() && !internal) return false;
      if (onlyIfIdle && decks[deckName].playing) return false;
      const track = dependencies.library.getTrackById(trackId);
      if (!track) return false;
      if (show().isAutoDjActive() && !internal) await show().stopAutoDj();
      try {
        const result = await window.mischwerk.audioCommand({
          action: "load",
          deck: deckName,
          trackId,
          onlyIfIdle,
        });
        decks[deckName].trackId = trackId;
        decks[deckName].fileRemoved = false;
        decks[deckName].isJingle = dependencies.library.jingles.has(trackId);
        decks[deckName].playing = false;
        decks[deckName].autoDjManaged = show().isAutoDjActive() && internal;
        decks[deckName].autoDjPrepared = internal;
        decks[deckName].position = 0;
        decks[deckName].duration = result.duration || track.duration;
        decks[deckName].audioAnalysis =
          result.audioAnalysis || track.audioAnalysis || null;
        decks[deckName].liveStartAnalysisChecked = false;
        setDeckTrack(deckName, track);
        updateDeckPlaceholders();
        updatePlayButton(deckName);
        await applyDeckGain(deckName);
        if (play && !(await controlDeck(deckName, "play", internal)))
          return false;
        return true;
      } catch (error) {
        setDeckStatus(deckName, error.message || "Wiedergabe nicht verfügbar");
        return false;
      }
    }

    async function controlDeck(deckName, action, internal = false) {
      if (show().isHeld() && (action === "play" || !internal))
        return false;
      if (show().isAutoDjActive() && !internal) await show().stopAutoDj();
      const deck = decks[deckName];
      if (action === "play" && !deck.trackId) {
        const first = dependencies.library.tracks.values().next().value;
        if (!first) return false;
        if (!(await loadTrack(deckName, first.id, false, true))) return false;
      }
      try {
        const result = await window.mischwerk.audioCommand({
          action,
          deck: deckName,
        });
        deck.playing = action === "play";
        if (deck.playing) deck.autoDjPrepared = false;
        if (action === "play")
          dependencies.library.updateTrackLastPlayed(
            deck.trackId,
            result.lastPlayed,
          );
        if (!internal && action === "play") activeDeckName = deckName;
        if (!internal && action === "pause" && activeDeckName === deckName) {
          const otherDeckName = deckName === "A" ? "B" : "A";
          if (decks[otherDeckName].playing) activeDeckName = otherDeckName;
        }
        updateDeckRoleLabels();
        updatePlayButton(deckName);
        refreshRamps();
        if (!internal) show().refreshMetadata();
        return true;
      } catch (error) {
        setDeckStatus(
          deckName,
          error.message || "Audiokomponente nicht verfügbar",
        );
        return false;
      }
    }

    async function applyDeckGain(deckName) {
      const streamValue = 1; // Überblendung und Ducking laufen ausschließlich im Audioprozess.
      const value = decks[deckName].muted
        ? 0
        : Math.max(0, Math.min(1, decks[deckName].volume * streamValue));
      try {
        await window.mischwerk.audioCommand({
          action: "volume",
          deck: deckName,
          value,
          streamValue,
        });
      } catch {}
    }

    async function unloadDeck(deckName) {
      await window.mischwerk
        .audioCommand({ action: "unload", deck: deckName })
        .catch(() => {});
      const deck = decks[deckName];
      deck.trackId = null;
      deck.isJingle = false;
      deck.autoDjManaged = true;
      deck.autoDjPrepared = false;
      deck.playing = false;
      deck.position = 0;
      deck.duration = 0;
      deck.audioAnalysis = null;
      const key = deckName.toLowerCase();
      document.querySelector(`.deck-${key}`).classList.remove("is-playing");
      setTonearmAngle(deckName, -35);
      updateDeckPlaceholders();
      document.querySelector(`#deck-${key}-elapsed`).textContent = "--:--";
      document.querySelector(`#deck-${key}-remaining`).textContent = "--:--";
      document.querySelector(`#deck-${key}-seek`).value = "0";
      document.querySelector(`#deck-${key}-seek`).disabled = true;
      for (const button of ["play", "prev", "next", "eject"])
        document.querySelector(`#deck-${key}-${button}`).disabled = true;
      updatePlayButton(deckName);
      updateDeckRoleLabels();
      dependencies.wishes.renderWishes();
      refreshRamps();
    }

    async function requestDeckUnload(deckName) {
      if (show().isHeld()) return;
      const deck = decks[deckName];
      if (!deck.trackId) return;
      if (
        deck.playing &&
        !(await dependencies.shell.confirmWithMischwerk({
          title: `Titel aus Deck ${deckName} entladen?`,
          message: `Deck ${deckName} spielt gerade. Beim Entladen wird die Wiedergabe beendet und der Titel aus dem Sendemix entfernt.`,
          acceptLabel: "Titel entladen",
        }))
      )
        return;
      if (show().isAutoDjActive()) await show().stopAutoDj();
      if (!decks[deckName].trackId) return;
      const track = dependencies.library.getTrackById(decks[deckName].trackId);
      await unloadDeck(deckName);
      const otherDeck = deckName === "A" ? "B" : "A";
      if (activeDeckName === deckName && decks[otherDeck].playing)
        activeDeckName = otherDeck;
      show().refreshMetadata();
      dependencies.library.setLibraryStatus(
        track
          ? `„${track.title}“ aus Deck ${deckName} entladen`
          : `Deck ${deckName} entladen`,
      );
    }

    function setDeckTrack(deckName, track) {
      rampUi.bind(deckName, track);
      rampUi.update(deckName, decks[deckName]);
      setTonearmAngle(deckName, -35);
      document.querySelector(
        `#deck-${deckName.toLowerCase()}-title`,
      ).textContent = track.title;
      document.querySelector(
        `#deck-${deckName.toLowerCase()}-artist`,
      ).textContent = track.artist;
      const seek = document.querySelector(
        `#deck-${deckName.toLowerCase()}-seek`,
      );
      seek.disabled = show().isHeld();
      seek.value = "0";
      document.querySelector(
        `#deck-${deckName.toLowerCase()}-elapsed`,
      ).textContent = "00:00";
      document.querySelector(
        `#deck-${deckName.toLowerCase()}-remaining`,
      ).textContent = dependencies.shell.formatTime(track.duration);
      for (const button of ["play", "prev", "next", "eject"])
        document.querySelector(
          `#deck-${deckName.toLowerCase()}-${button}`,
        ).disabled = show().isHeld();
      updateDeckRoleLabels();
      dependencies.wishes.renderWishes();
      refreshRamps();
    }

    function setDeckStatus(deckName, text) {
      const status = document.querySelector(
        `#deck-${deckName.toLowerCase()}-status`,
      );
      status.innerHTML = `<i></i> ${dependencies.shell.escapeText(text)}`;
      status.classList.toggle("is-on-air", text === "ON AIR");
      status.classList.toggle("is-playing", text === "WIEDERGABE");
      status.classList.toggle("is-preparing", text === "VORBEREITUNG");
    }

    function setTonearmAngle(deckName, angle) {
      const tonearm = document.querySelector(
        `.deck-${deckName.toLowerCase()} .tonearm-moving`,
      );
      tonearm?.style.setProperty("--tonearm-angle", `${angle.toFixed(2)}deg`);
    }

    function updatePlayButton(deckName) {
      document
        .querySelector(`.deck-${deckName.toLowerCase()}`)
        .classList.toggle("is-playing", decks[deckName].playing);
      const button = document.querySelector(
        `#deck-${deckName.toLowerCase()}-play`,
      );
      button.innerHTML = decks[deckName].playing
        ? '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5.5" y="4.5" width="4" height="15" rx="1"></rect><rect x="14.5" y="4.5" width="4" height="15" rx="1"></rect></svg>'
        : '<svg viewBox="0 0 24 24" aria-hidden="true"><path transform="translate(-1 0)" d="M7 5.1v13.8c0 1.1 1.2 1.7 2.1 1.1l10.1-6.9a1.3 1.3 0 000-2.1L9.1 4C8.2 3.4 7 4 7 5.1z"></path></svg>';
      button.setAttribute(
        "aria-label",
        decks[deckName].playing ? "Wiedergabe pausieren" : "Wiedergabe starten",
      );
    }

    function updateDeckStatus(status) {
      if (!status || !decks[status.deck]) return;
      const deck = decks[status.deck];
      deck.position = status.position;
      deck.duration = status.duration;
      deck.playing = status.playing;
      document
        .querySelector(`.deck-${status.deck.toLowerCase()}`)
        .classList.toggle("is-playing", status.playing);
      const progress =
        status.duration > 0
          ? Math.max(0, Math.min(1, status.position / status.duration))
          : 0;
      const tonearmAngle = status.playing ? progress * 15 : -35;
      setTonearmAngle(status.deck, tonearmAngle);
      if (status.loaded && deck.trackId) {
        const prefix = status.playing
          ? "SPIELT"
          : status.position >= status.duration && status.duration
            ? "BEENDET"
            : "BEREIT";
        setDeckStatus(
          status.deck,
          deck.fileRemoved ? `DATEI ENTFERNT · ${prefix}` : prefix,
        );
        const key = status.deck.toLowerCase();
        const seek = document.querySelector(`#deck-${key}-seek`);
        if (!seek.matches(":active") && status.duration > 0)
          seek.value = String(
            Math.round((status.position / status.duration) * 1000),
          );
        document.querySelector(`#deck-${key}-elapsed`).textContent =
          dependencies.shell.formatTime(status.position);
        document.querySelector(`#deck-${key}-remaining`).textContent =
          `−${dependencies.shell.formatTime(Math.max(0, status.duration - status.position))}`;
        updatePlayButton(status.deck);
      }
      updateDeckRoleLabels();
      dependencies.wishes.renderWishes();
      refreshRamps();
    }

    function updateDeckRoleLabels() {
      const isLive = show().broadcastState() === "live";
      for (const name of ["A", "B"]) {
        const state = decks[name].playing
          ? isLive
            ? "ON AIR"
            : "WIEDERGABE"
          : "VORBEREITUNG";
        setDeckStatus(name, state);
      }
    }

    function updateDeckPlaceholders() {
      refreshRamps();
      const waitingForMixpilot = show().isAutoDjActive();
      for (const name of ["A", "B"]) {
        const key = name.toLowerCase();
        document
          .querySelector(`.deck-${key}`)
          .classList.toggle("is-empty", !decks[name].trackId);
        if (decks[name].trackId) continue;
        document.querySelector(`#deck-${key}-title`).textContent =
          waitingForMixpilot
            ? "Wartet auf nächsten Titel"
            : "Noch kein Titel geladen";
        document.querySelector(`#deck-${key}-artist`).textContent = "";
      }
    }

    function bindDeckControls(deckName) {
      const key = deckName.toLowerCase();
      const target = document.querySelector(`.deck-${key}`);
      const canDrop = (event) => !decks[deckName].playing && !show().isHeld() &&
        Array.from(event.dataTransfer?.types || []).includes("application/x-mischwerk-queue-entry");
      target.addEventListener("dragover", (event) => {
        target.classList.toggle("is-drop-target", canDrop(event));
        if (!canDrop(event)) return;
        event.preventDefault();
        event.dataTransfer.dropEffect = "copy";
      });
      target.addEventListener("dragleave", (event) => {
        if (!target.contains(event.relatedTarget)) target.classList.remove("is-drop-target");
      });
      target.addEventListener("drop", (event) => {
        target.classList.remove("is-drop-target");
        if (!canDrop(event)) return;
        event.preventDefault();
        const id = event.dataTransfer.getData("application/x-mischwerk-queue-entry");
        const entry = dependencies.queue.wishQueue.entries.find((item) => item.id === id);
        if (entry) void loadTrack(deckName, entry.trackId, false, false, true);
      });
      document
        .querySelector(`#deck-${key}-play`)
        .addEventListener("click", () =>
          controlDeck(deckName, decks[deckName].playing ? "pause" : "play"),
        );
      document
        .querySelector(`#deck-${key}-eject`)
        .addEventListener("click", () => requestDeckUnload(deckName));
      document
        .querySelector(`#deck-${key}-volume`)
        .addEventListener("input", (event) => {
          const value = Number(event.target.value) / 100;
          decks[deckName].volume = value;
          document.querySelector(`#deck-${key}-volume-value`).textContent =
            `${event.target.value}%`;
          void applyDeckGain(deckName);
        });
      document
        .querySelector(`#deck-${key}-mute`)
        .addEventListener("click", () => {
          decks[deckName].muted = !decks[deckName].muted;
          syncMuteButton(deckName);
          void applyDeckGain(deckName);
        });
      document
        .querySelector(`#deck-${key}-seek`)
        .addEventListener("change", (event) => {
          const seconds =
            (Number(event.target.value) / 1000) * decks[deckName].duration;
          window.mischwerk
            .audioCommand({ action: "seek", deck: deckName, seconds })
            .then(() => {
              decks[deckName].position = seconds;
              refreshRamps();
            })
            .catch(() => {});
        });
      for (const [button, step] of [
        ["prev", -1],
        ["next", 1],
      ]) {
        document
          .querySelector(`#deck-${key}-${button}`)
          .addEventListener("click", async () => {
            const list = [...dependencies.library.tracks.values()];
            const index = list.findIndex(
              (track) => track.id === decks[deckName].trackId,
            );
            const next = list[(index + step + list.length) % list.length];
            if (next)
              await loadTrack(deckName, next.id, decks[deckName].playing);
          });
      }
    }

    function syncMuteButton(deckName) {
      const button = document.querySelector(
        `#deck-${deckName.toLowerCase()}-mute`,
      );
      button.classList.toggle("is-muted", decks[deckName].muted);
      button.setAttribute("aria-pressed", String(decks[deckName].muted));
      button.setAttribute(
        "aria-label",
        decks[deckName].muted
          ? `Ton für Deck ${deckName} einschalten`
          : `Deck ${deckName} stummschalten`,
      );
    }

    // Hält die Decks während Intro, Outro oder Übergabe für Bedienung gesperrt.
    function setHeld(held) {
      updateDeckRoleLabels();
      for (const name of ["A", "B"]) {
        for (const action of ["play", "prev", "next", "eject", "seek"])
          document.querySelector(
            `#deck-${name.toLowerCase()}-${action}`,
          ).disabled = held || !decks[name].trackId;
      }
    }

    function setActiveDeck(deckName) {
      activeDeckName = deckName;
      updateDeckPlaceholders();
    }

    // Kennzeichnet Decks, deren Datei aus der Bibliothek verschwunden ist, oder entlädt nur
    // vom Mixpilot vorbereitete, noch nicht laufende Titel.
    async function handleRemovedTracks(removedIds) {
      for (const deckName of ["A", "B"]) {
        const deck = decks[deckName];
        if (!removedIds.includes(deck.trackId)) continue;
        if (deck.playing || !deck.autoDjPrepared) {
          deck.fileRemoved = true;
          setDeckStatus(
            deckName,
            deck.playing ? "DATEI ENTFERNT · SPIELT" : "DATEI ENTFERNT · GELADEN",
          );
        } else {
          await unloadDeck(deckName);
        }
      }
    }

    function observeStatus(message) {
      if (message.monitor)
        document.querySelector("#monitor-status").hidden =
          message.monitor.available !== false;
      message.decks.forEach(updateDeckStatus);
      dependencies.wishes.observePlayback();
    }

    function observeEnded(message) {
      const deck = decks[message.deck];
      updateDeckStatus({
        deck: message.deck,
        loaded: true,
        playing: false,
        position: deck.duration,
        duration: deck.duration,
      });
      dependencies.wishes.observePlayback();
    }

    function observeEngineStopped() {
      for (const deckName of ["A", "B"]) {
        decks[deckName].playing = false;
        updatePlayButton(deckName);
        setTonearmAngle(deckName, -35);
      }
    }

    function observeTrackAnalysis({ trackId, analysis }) {
      const track = dependencies.library.getTrackById(trackId);
      if (track) {
        track.audioAnalysis = analysis;
        if (!(track.duration > 0) && analysis.duration > 0) {
          track.duration = analysis.duration;
          dependencies.library.renderLibrary();
        }
      }
      for (const deckName of ["A", "B"]) {
        const deck = decks[deckName];
        if (
          deck.trackId !== trackId ||
          deck.playing ||
          show().isFadeIncoming(deckName) ||
          (show().isAutoDjActive() && activeDeckName === deckName)
        )
          continue;
        deck.audioAnalysis = analysis;
      }
    }

    function prepare() {
      decks = {
        A: {
          trackId: null,
          isJingle: false,
          playing: false,
          position: 0,
          duration: 0,
          volume: 1,
          muted: false,
        },
        B: {
          trackId: null,
          isJingle: false,
          playing: false,
          position: 0,
          duration: 0,
          volume: 1,
          muted: false,
        },
      };
      activeDeckName = "A";
    }
    function connect() {
      rampUi = window.MischwerkRampUi.createRampUi({
        document,
        getTrack: dependencies.library.getTrackById,
      });
      refreshRamps();
      bindDeckControls("A");
      bindDeckControls("B");
      const events = dependencies.audioEvents;
      events.on("status", observeStatus);
      events.on("ended", observeEnded);
      events.on("engine-stopped", observeEngineStopped);
      events.on(window.MischwerkAudioEvents.TRACK_ANALYSIS, observeTrackAnalysis);
    }
    return {
      prepare,
      connect,
      refreshRamps,
      // Gemeinsames Deckmodell für Mixpilot und Wunschabgleich; Änderungen nur über Deckbefehle.
      get decks() {
        return decks;
      },
      get activeDeckName() {
        return activeDeckName;
      },
      setActiveDeck,
      isDeckPlaying: (deckName) => decks[deckName].playing,
      applyDeckGain,
      controlDeck,
      handleRemovedTracks,
      loadTrack,
      prepareLiveStartTrack,
      setHeld,
      unloadDeck,
      unloadAll: () => Promise.all([unloadDeck("A"), unloadDeck("B")]),
      updateDeckPlaceholders,
      updateDeckRoleLabels,
      updatePlayButton,
    };
  }
  root.MischwerkPlaybackPanel = { createPlaybackPanel };
})(window);
