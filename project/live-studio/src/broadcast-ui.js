(function exposeBroadcastUi(root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.MischwerkBroadcastUi = api;
})(globalThis, () => {
  // Darstellung und Bedienung der Sendung; der Ablauf liegt im DOM-freien Sendeablauf-Controller.
  function createBroadcastUi({
    window, document, elements, getCurrentMetadata, prepareLiveStartTrack,
    autoDjState, hasQueuedTracks, startAutoDj, getJingles, showAudio,
    pauseShowMusic, finishShowMusic, onPhaseChange,
  }) {
    const { createBroadcastFlowController, messageOf } = window.MischwerkBroadcastFlow;
    const flow = createBroadcastFlowController({
      api: window.mischwerk, showAudio, autoDjState, getJingles, getCurrentMetadata, prepareLiveStartTrack,
      hasQueuedTracks, startAutoDj, pauseShowMusic, finishShowMusic, onPhaseChange,
      editPreparation: () => editPreparation(),
      onChange: () => render(),
      setTimer: (callback, delay) => window.setTimeout(callback, delay),
      clearTimer: (id) => clearTimeout(id),
    });
    const updateUi = (nextState, text) => flow.setStatus(nextState, text);
    const publicUi = window.MischwerkPublicBroadcastUi?.createPublicBroadcastUi({ window, document,
      setPreparedWishbox: (open) => flow.setPreparedWishbox(open) });
    const startNotice = document.querySelector("#broadcast-start-notice");
    const startTitle = document.querySelector("#broadcast-start-track");
    const startCountdown = document.querySelector("#broadcast-start-countdown");
    const startDialog = document.querySelector("#broadcast-start-dialog");
    const introSelect = document.querySelector("#show-intro");
    const outroSelect = document.querySelector("#show-outro");
    const preparationStatus = document.querySelector("#show-preparation-status");
    const editButton = document.querySelector("#show-edit");
    const metadataNotice = document.querySelector("#broadcast-metadata-notice");
    const topicEditor = window.MischwerkTopicEditor?.createTopicEditor({ document,
      getContext: () => flow.topicContext(),
      onEditing(value) { flow.setEditing(value); updateUi(flow.state, flow.networkText); },
      save: (topic, context) => flow.saveTopic(topic, context),
    });

    startDialog.addEventListener("click", (event) => {
      if (event.target === startDialog) startDialog.close("cancel");
    });

    function fillChoices(select, title, id, catalog) {
      select.replaceChildren(new window.Option(title, ""));
      for (const jingle of catalog) select.add(new window.Option(`${jingle.title}${jingle.artist ? ` · ${jingle.artist}` : ""}`, jingle.id));
      if (id && !catalog.some(jingle => jingle.id === id)) {
        const unavailable = new window.Option("Bisheriger Jingle nicht verfügbar – bitte neu wählen", id);
        unavailable.disabled = true;
        select.add(unavailable);
      }
      select.value = id || "";
    }

    // Vorbereitungsdialog; liefert true, wenn die Vorbereitung übernommen wurde.
    async function editPreparation() {
      if (!flow.canEditPreparation()) return;
      flow.setEditing(true);
      const live = flow.state === "live";
      const profile = flow.profileGeneration;
      try {
        const [saved, catalog] = await Promise.all([
          flow.prepared || live ? flow.selection : window.mischwerk.loadShowPreparation(), getJingles(),
        ]);
        if (profile !== flow.profileGeneration) return false;
        if (!flow.prepared && !live) flow.adoptSelection(saved);
        fillChoices(introSelect, "Kein Intro", saved.introTrackId, catalog);
        fillChoices(outroSelect, "Kein Outro", saved.outroTrackId, catalog);
        document.querySelector("#show-intro-field").hidden = live;
        document.querySelector("#broadcast-start-title").textContent = live ? "Outro ändern" : "Sendung vorbereiten";
        const empty = !live && !hasQueuedTracks();
        document.querySelector("#show-empty-queue").hidden = !empty;
        const submit = startDialog.querySelector('[value="start"]');
        submit.textContent = live ? "Änderungen übernehmen" : empty ? "Ohne Warteschlange vorbereiten" : "Vorbereitung übernehmen";
        submit.disabled = false;
        preparationStatus.textContent = "";
        startDialog.returnValue = "cancel";
        const onSubmit = async event => {
          if (event.submitter?.value !== "start") return;
          event.preventDefault();
          if (live !== (flow.state === "live") || flow.managed) return;
          const selection = flow.selection;
          const next = { introTrackId: live ? catalog.some(jingle => jingle.id === selection.introTrackId) ? selection.introTrackId : null : introSelect.value || null,
            outroTrackId: outroSelect.value || null, topic: selection.topic || "", wishboxOpen: selection.wishboxOpen !== false };
          if ((!live && next.introTrackId && !catalog.some(jingle => jingle.id === next.introTrackId))
              || (next.outroTrackId && !catalog.some(jingle => jingle.id === next.outroTrackId))) {
            preparationStatus.textContent = "Ein ausgewählter Jingle fehlt. Wähle einen vorhandenen Jingle oder „Kein Intro“ / „Kein Outro“.";
            return;
          }
          submit.disabled = true;
          try {
            const stored = await window.mischwerk.saveShowPreparation(next);
            if (profile !== flow.profileGeneration) return;
            flow.adoptSelection(stored || next);
            if (!startDialog.open || live !== (flow.state === "live")) return;
            flow.markPrepared({ live, emptyQueue: empty });
            startDialog.close("start");
            updateUi(flow.state, live ? flow.networkText : "Vorbereitet · bereit zum Sendestart");
          } catch (error) { preparationStatus.textContent = messageOf(error); }
          finally { submit.disabled = false; }
        };
        startDialog.querySelector("form").addEventListener("submit", onSubmit);
        try {
          await new Promise(resolve => {
            startDialog.addEventListener("close", resolve, { once: true });
            startDialog.showModal();
          });
        } finally { startDialog.querySelector("form").removeEventListener("submit", onSubmit); }
        return startDialog.returnValue === "start";
      } catch (error) { updateUi(flow.state, messageOf(error)); }
      finally { if (profile === flow.profileGeneration) { flow.setEditing(false); updateUi(flow.state, flow.networkText); } }
    }

    function render() {
      const state = flow.state, autoDjWait = flow.autoDjWait, startError = flow.startError;
      const metadataWarning = flow.metadataWarning, managed = flow.managed, prepared = flow.prepared;
      topicEditor?.refresh();
      publicUi?.setContext({ publicTarget: flow.publicTarget, preparationLoaded: flow.preparationLoaded,
        topic: flow.selection.topic || "", prepared, audioState: state,
        wishboxOpen: flow.selection.wishboxOpen !== false, canPrepareWishbox: flow.canPrepareWishbox() });
      startNotice.hidden = !autoDjWait && !startError;
      startNotice.classList.toggle("is-error", Boolean(startError));
      startCountdown.hidden = Boolean(startError);
      if (startError && startTitle.textContent !== startError) startTitle.textContent = startError;
      if (autoDjWait) {
        const noticeTitle = autoDjWait.refreshing ? "AutoDJ-Status wird automatisch erneut abgefragt …"
          : autoDjWait.title ? `AutoDJ spielt „${autoDjWait.title}“ zu Ende.` : "AutoDJ-Titelende wird ermittelt …";
        if (startTitle.textContent !== noticeTitle) startTitle.textContent = noticeTitle;
        const seconds = autoDjWait.remainingSeconds;
        startCountdown.textContent = autoDjWait.refreshing
          ? `Statusabgleich · noch ${autoDjWait.retryRemainingSeconds} s`
          : Number.isFinite(seconds)
          ? seconds > 0 ? `Sendestart in ${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}` : "Titelende erreicht · Sendestart wird geprüft …"
          : "Sendestart vorgemerkt";
      }
      elements.broadcastStatus.textContent = flow.phaseText || flow.networkText;
      elements.broadcastStatus.title = elements.broadcastStatus.textContent;
      elements.stationStatus.title = elements.broadcastStatus.textContent;
      metadataNotice.hidden = state !== "live" || !metadataWarning;
      if (metadataNotice.textContent !== metadataWarning) metadataNotice.textContent = metadataWarning;
      elements.broadcastButton.classList.toggle("is-live", state === "live");
      elements.broadcastDot?.classList.toggle("is-live", state === "live");
      elements.stationStatus.classList.toggle("is-live", state === "live");
      const isConnecting = state === "connecting" || state === "reconnecting";
      elements.stationStatus.classList.toggle("is-connecting", isConnecting);
      elements.stationStatus.classList.toggle("is-error", state === "error");
      elements.stationStateLabel.textContent = state === "live" ? "ON AIR" : autoDjWait ? "WARTET …" : isConnecting ? "VERBINDET …" : state === "error" ? "FEHLER" : "OFFLINE";
      elements.broadcastButton.disabled = flow.wishboxSaving || !flow.available && state !== "live" && state !== "reconnecting" && state !== "connecting";
      editButton.hidden = !prepared && state !== "live";
      editButton.disabled = flow.wishboxSaving || managed || state === "connecting" || state === "reconnecting";
      editButton.textContent = state === "live" ? "Outro ändern" : "Vorbereitung ändern";
      const calendarIcon = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 10h18M8 14h3"/></svg>';
      const stopIcon = '<svg class="broadcast-stop-icon" viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="5" width="14" height="14" rx="1.5"/></svg>';
      const buttonContent = (icon, label) => `${icon}<span class="broadcast-button-label">${label}</span>`;
      if (autoDjWait) {
        elements.broadcastButton.innerHTML = buttonContent(stopIcon, "Sendestart abbrechen");
      } else if (managed || state === "connecting") {
        elements.broadcastButton.innerHTML = buttonContent(stopIcon, "Sofort beenden");
      } else if (state === "live" || state === "reconnecting") {
        elements.broadcastButton.innerHTML = buttonContent(stopIcon, "Sendung beenden");
      } else {
        elements.broadcastButton.innerHTML = buttonContent(calendarIcon, prepared ? "Sendung starten" : "Sendung vorbereiten");
      }
      elements.broadcastButton.title = elements.broadcastButton.textContent.trim();
      elements.broadcastButton.setAttribute("aria-label", elements.broadcastButton.title);
    }

    async function stopForSignOut() {
      await flow.stopForSignOut();
      if (startDialog.open) startDialog.close("cancel");
      publicUi?.reset();
      topicEditor?.reset();
    }

    elements.broadcastButton.addEventListener("click", () => flow.primaryAction());
    editButton.addEventListener("click", editPreparation);
    window.mischwerk.onBroadcastEvent((status) => flow.handleBroadcastEvent(status));

    return Object.freeze({
      updateUi,
      refreshMetadata: flow.refreshMetadata,
      refreshAvailability: flow.refreshAvailability,
      refreshPreparation: flow.refreshPreparation,
      stopForSignOut,
      get state() { return flow.state; },
      get phase() { return flow.phase; },
      get managed() { return flow.managed; },
      get editing() { return flow.editing; },
      get presenterName() { return flow.presenterName; },
      get canHandover() { return window.mischwerk.onBroadcastControl ? publicUi?.confirmed === true : flow.state === "live"; },
      prepareIncomingHandover: flow.prepareIncomingHandover,
      connectIncomingHandover: flow.connectIncomingHandover,
      finishOutgoingHandover: flow.finishOutgoingHandover,
      startIncomingHandoverIntro: flow.startIncomingHandoverIntro,
      abortIncomingHandover: flow.abortIncomingHandover,
    });
  }

  return { createBroadcastUi };
});
