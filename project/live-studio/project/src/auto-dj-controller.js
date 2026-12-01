(function exposeAutoDjController(root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.MischwerkAutoDjController = api;
})(globalThis, () => {
  function createAutoDjController(runtime) {
    let fadeState = null;
    let fadeSequence = 0;
    let preparingTrackId = null;

    function setAutoDjState(active, statusText, { refreshQueue = false } = {}) {
      if (runtime.state.active === active && runtime.autoDjStatus.textContent === statusText) {
        if (refreshQueue) runtime.onQueueChanged();
        return;
      }
      runtime.state.active = active;
      runtime.autoDjStatus.textContent = statusText;
      runtime.autoDjStatus.classList.toggle("is-active", active);
      runtime.onStateChange?.(active);
      runtime.onQueueChanged();
    }

    async function prepareNextTrack() {
      if (runtime.state.suspended || !runtime.state.active || fadeState || !runtime.queue.length || preparingTrackId !== null) return;
      const trackId = runtime.queue[0];
      const activeDeckName = runtime.getActiveDeckName();
      const preparedDeck = activeDeckName === "A" ? "B" : "A";
      const prepared = runtime.decks[preparedDeck];
      if (prepared.trackId && !prepared.playing && (prepared.autoDjPrepared || prepared.position <= 0.1)
          && (prepared.autoDjManaged === false || prepared.trackId === trackId)) {
        maybeStartTransition();
        return;
      }
      preparingTrackId = trackId;
      if (prepared.trackId) await runtime.unloadDeck(preparedDeck);
      const loaded = await runtime.loadTrack(preparedDeck, trackId, false, true);
      if (preparingTrackId === trackId) preparingTrackId = null;
      if (!runtime.state.active) return;
      if (!loaded) {
        setAutoDjState(false, `Mixpilot angehalten · Titel für Deck ${preparedDeck} konnte nicht geladen werden`);
        return;
      }
      if (runtime.queue[0] !== trackId) {
        void prepareNextTrack();
      } else if (runtime.decks[preparedDeck].trackId === trackId) {
        await runtime.applyDeckGain(preparedDeck);
        maybeStartTransition();
      }
    }

    async function startAutoDj({ automatic = false } = {}) {
      if (runtime.state.suspended || runtime.state.starting) return;
      if (runtime.state.active) {
        if (!automatic) await stopAutoDj();
        return;
      }
      const readyDeck = [runtime.getActiveDeckName(), runtime.getActiveDeckName() === "A" ? "B" : "A"].find((name) => runtime.decks[name].trackId);
      if (!runtime.queue.length && !readyDeck && !automatic) return;
      if (!runtime.state.beginStart()) return;
      runtime.onQueueChanged();
      try {
        if (!runtime.queue.length && !readyDeck) {
          setAutoDjState(true, "Mixpilot wartet");
          return;
        }
        const playingDeck = ["A", "B"].find((name) => runtime.decks[name].playing);
        if (playingDeck) {
          runtime.setActiveDeckName(playingDeck);
        } else {
          runtime.setActiveDeckName(readyDeck || "A");
          if (!readyDeck) {
            const firstTrack = runtime.queue[0];
            const loaded = await runtime.loadTrack(runtime.getActiveDeckName(), firstTrack, false, true);
            if (!loaded) {
              setAutoDjState(false, "Mixpilot angehalten · Erster Titel konnte nicht geladen werden");
              return;
            }
          }
          const activeDeckName = runtime.getActiveDeckName();
          if (automatic && !runtime.decks[activeDeckName].audioAnalysis
              && !runtime.decks[activeDeckName].liveStartAnalysisChecked) {
            runtime.decks[activeDeckName].liveStartAnalysisChecked = true;
            const analysisResult = await runtime.window.mischwerk.audioCommand({
              action: "analysis-prioritize",
              trackId: runtime.decks[activeDeckName].trackId,
              waitMs: 1500,
            }).catch(() => null);
            if (analysisResult?.audioAnalysis) {
              runtime.decks[activeDeckName].audioAnalysis = analysisResult.audioAnalysis;
              await runtime.window.mischwerk.audioCommand({ action: "normalization", deck: activeDeckName,
                value: analysisResult.audioAnalysis.normalizationGain }).catch(() => {});
            }
          }
          const profile = runtime.crossfadeEnabled() ? runtime.smartCrossfade.profile(runtime.decks[activeDeckName]) : null;
          if (profile && runtime.decks[activeDeckName].position <= .1 && profile.cueIn > .05) {
            await runtime.window.mischwerk.audioCommand({ action: "seek", deck: activeDeckName, seconds: profile.cueIn }).catch(() => {});
          }
          if (!await runtime.controlDeck(activeDeckName, "play", true)) {
            setAutoDjState(false, `Mixpilot angehalten · Deck ${activeDeckName} konnte nicht gestartet werden`);
            return;
          }
        }

        if (runtime.queue[0] === runtime.decks[runtime.getActiveDeckName()].trackId) {
          if (runtime.consumeQueueHead) runtime.consumeQueueHead(); else runtime.queue.shift();
        }

        setAutoDjState(true, "Mixpilot aktiv");
        await prepareNextTrack();
      } finally {
        runtime.state.finishStart(runtime.state.active);
        runtime.onQueueChanged();
      }
    }

    async function stopAutoDj() {
      if (!runtime.state.active) return;
      runtime.state.stop();
      setAutoDjState(false, "Mixpilot bereit");
      if (fadeState) await settleFade();
      for (const deckName of ["A", "B"]) void runtime.applyDeckGain(deckName);
    }

    function currentTransitionPlan() {
      const outgoing = runtime.getActiveDeckName();
      const incoming = outgoing === "A" ? "B" : "A";
      return runtime.smartCrossfade.createTransitionPlan(runtime.decks[outgoing], runtime.decks[incoming],
        runtime.crossfadeEnabled() ? Number(runtime.crossfadeInput.value) : 0);
    }

    function takeQueueHead(state) {
      state.queueItem = runtime.consumeQueueHead ? runtime.consumeQueueHead() : runtime.queue.shift();
      state.queueTaken = true;
    }

    // Der Titel kommt in die führende Warteschlange zurück, nicht nur in deren abgeleitete Kennungsliste.
    function returnToQueue(state) {
      if (!state.queueTaken) return;
      state.queueTaken = false;
      if (runtime.returnQueueHead) runtime.returnQueueHead(state.queueItem); else runtime.queue.unshift(state.trackId);
    }

    async function beginTransition(trackId, immediate = false, plan = currentTransitionPlan()) {
      if (runtime.state.suspended || !runtime.state.active || fadeState || !trackId) return;
      const outgoing = runtime.getActiveDeckName();
      const incoming = outgoing === "A" ? "B" : "A";
      if (runtime.decks[incoming].trackId !== trackId || !runtime.getTrackById(trackId)) return;

      const state = fadeState = {
        outgoing,
        incoming,
        trackId,
        progress: 0,
        durationMs: immediate ? 10 : Math.max(10, Math.min(plan.seconds * 1000,
          Math.max(0, plan.endAt - runtime.decks[outgoing].position) * 1000)),
        id: String(++fadeSequence),
        queueTaken: false,
        plannedAtUtc: new Date().toISOString(),
        actualStartedAtUtc: null,
      };
      if (runtime.queue[0] === trackId) takeQueueHead(state);
      setAutoDjState(true, "Mixpilot aktiv", { refreshQueue: true });
      try {
        await runtime.applyDeckGain(incoming);
        if (fadeState !== state || state.cancelled) return;
        const result = await runtime.window.mischwerk.audioCommand({
          action: "crossfade", outgoing, incoming, durationMs: state.durationMs,
          cueIn: plan.cueIn, cueOut: plan.endAt, fadeId: state.id,
          ...(!immediate && plan.schedule ? { startAt: plan.startAt } : {}),
          naturalOutgoing: plan.naturalOutgoing === true, naturalIncoming: plan.naturalIncoming === true,
        });
        if (fadeState !== state || state.cancelled) return;
        if (Number.isFinite(result.durationMs)) state.durationMs = result.durationMs;
        state.actualStartedAtUtc = result.startedAtUtc || new Date().toISOString();
        runtime.decks[incoming].playing = true;
        runtime.decks[incoming].autoDjPrepared = false;
        runtime.updateTrackLastPlayed(trackId, result.lastPlayed);
        runtime.updatePlayButton(incoming);
        setAutoDjState(true, "Mixpilot aktiv");
      } catch {
        if (fadeState !== state || state.cancelled) return;
        returnToQueue(state);
        fadeState = null;
        setAutoDjState(false, `Mixpilot angehalten · Deck ${incoming} konnte nicht gestartet werden`);
      }
    }

    function maybeStartTransition(ended = false) {
      if (runtime.state.suspended) return;
      const plan = currentTransitionPlan();
      const activeDeckName = runtime.getActiveDeckName();
      ended ||= !runtime.decks[activeDeckName].trackId || runtime.decks[activeDeckName].duration > 0 && ((runtime.crossfadeEnabled() && runtime.decks[activeDeckName].position >= plan.endAt)
        || (!runtime.decks[activeDeckName].playing && runtime.decks[activeDeckName].position >= runtime.decks[activeDeckName].duration - .001));
      const step = runtime.scheduler.decideAutoDjStep({
        active: runtime.state.active,
        fading: Boolean(fadeState),
        preparing: preparingTrackId !== null,
        queue: runtime.queue,
        activeDeckName,
        decks: runtime.decks,
        crossfadeSeconds: runtime.crossfadeEnabled() ? Number(runtime.crossfadeInput.value) : 0,
        transitionPlan: plan,
        ended,
        trackExists: true,
      });
      if (step.action === "wait") setAutoDjState(true, "Mixpilot wartet");
      else if (step.action === "prepare") void prepareNextTrack();
      else if (step.action === "transition" && runtime.getTrackById(step.trackId)) {
        void beginTransition(step.trackId, ended || !runtime.decks[activeDeckName].playing, step.plan);
      }
    }

    async function completeFade(state) {
      if (fadeState !== state || state.cancelled || state.completing) return;
      state.completing = true;
      await runtime.unloadDeck(state.outgoing);
      if (fadeState !== state || state.cancelled) return;
      runtime.setActiveDeckName(state.incoming);
      fadeState = null;
      runtime.refreshBroadcastMetadata();
      await runtime.applyDeckGain(runtime.getActiveDeckName());
      if (runtime.state.active) {
        setAutoDjState(true, "Mixpilot aktiv");
        await prepareNextTrack();
      } else {
        runtime.onQueueChanged();
      }
    }

    async function settleFade() {
      const state = fadeState;
      if (!state) return;
      state.cancelled = true;
      const result = await runtime.window.mischwerk.audioCommand({ action: "crossfade-cancel" }).catch(() => ({}));
      if (result.keptDeck === state.incoming || (!result.keptDeck && state.progress >= 0.5)) {
        runtime.setActiveDeckName(state.incoming);
        await runtime.window.mischwerk.audioCommand({ action: "pause", deck: state.outgoing }).catch(() => {});
        await runtime.unloadDeck(state.outgoing);
      } else {
        returnToQueue(state);
        await runtime.window.mischwerk.audioCommand({ action: "pause", deck: state.incoming }).catch(() => {});
        await runtime.unloadDeck(state.incoming);
      }
      fadeState = null;
      await runtime.applyDeckGain(runtime.getActiveDeckName());
      runtime.onQueueChanged();
    }

    return Object.freeze({
      setAutoDjState,
      prepareNextTrack,
      startAutoDj,
      stopAutoDj,
      currentTransitionPlan,
      beginTransition,
      maybeStartTransition,
      completeFade,
      settleFade,
      resetFadeState() {
        fadeState = null;
        preparingTrackId = null;
      },
      get fadeState() { return fadeState; },
      get preparingTrackId() { return preparingTrackId; },
    });
  }

  return { createAutoDjController };
});
