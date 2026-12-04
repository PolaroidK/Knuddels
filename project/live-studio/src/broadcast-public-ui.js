(function(root) {
  "use strict";
  function createPublicBroadcastUi({ window, document, setPreparedWishbox }) {
    const panel = document.querySelector("#public-broadcast"), status = document.querySelector("#public-broadcast-status");
    const notice = document.querySelector("#public-broadcast-notice");
    const topic = document.querySelector("#public-broadcast-topic"), box = document.querySelector("#public-wishbox-toggle");
    const boxState = document.querySelector("#public-wishbox-state"), boxNote = document.querySelector("#public-wishbox-note");
    const retry = document.querySelector("#public-broadcast-retry");
    const reserve = document.querySelector("#public-broadcast-reserve");
    let state = {}, busy = false, failure = "", expiry, stateVersion = 0, operationVersion = 0;
    const emptyContext = () => ({ publicTarget: false, preparationLoaded: false, topic: "", prepared: false,
      audioState: "offline", wishboxOpen: true, canPrepareWishbox: false });
    let context = emptyContext();
    function render() {
      panel.hidden = !context.publicTarget && !(state.enabled && ["connecting", "live", "reconnecting"].includes(context.audioState));
      status.textContent = failure || state.message || (state.canReserveAgain ? "Audiostream läuft · öffentliche Freigabe ist abgelaufen"
        : "");
      status.hidden = !status.textContent;
      status.dataset.error = String(Boolean(failure || state.message && !state.backendUnavailable));
      const text = state.confirmed ? state.topic : context.topic;
      topic.textContent = text || (context.preparationLoaded || state.confirmed ? "Noch kein Thema gewählt" : "Wird geladen …");
      topic.title = `${state.confirmed ? "Öffentlich bestätigtes Sendethema" : "Gespeicherte Sendevorbereitung"}: ${text || "ohne Thema"}`;
      panel.dataset.empty = String(!text);
      panel.dataset.confirmed = String(state.confirmed === true);
      const showPreparation = !state.confirmed && context.publicTarget && context.preparationLoaded
        && !["live", "reconnecting"].includes(context.audioState);
      const preparing = showPreparation && context.canPrepareWishbox;
      const open = showPreparation ? context.wishboxOpen !== false : state.confirmed === true && state.wishboxOpen === true;
      box.classList.toggle("is-on", open);
      box.setAttribute("aria-pressed", showPreparation || state.confirmed ? String(open) : "mixed");
      box.setAttribute("aria-label", showPreparation ? open ? "Nächste Sendung ohne Wunschbox vorbereiten" : "Nächste Sendung mit Wunschbox vorbereiten"
        : !state.confirmed ? "Wunschboxstatus nicht bestätigt" : open ? "Wunschbox schließen" : "Wunschbox öffnen");
      box.setAttribute("aria-busy", String(busy || state.pending === true));
      box.disabled = busy || !state.confirmed && !preparing;
      boxState.textContent = showPreparation ? open ? "Mit Wunschbox" : "Ohne Wunschbox" : !state.confirmed ? "Nicht bestätigt" : open ? "Offen" : "Geschlossen";
      boxNote.textContent = showPreparation ? "Deine Auswahl gilt ab dem nächsten Sendestart."
        : !state.confirmed ? state.backendUnavailable ? "Öffentliche Steuerung noch nicht verfügbar." : "Wunschbox wird mit dem Sendestart bestätigt."
        : state.wishboxOpen ? "Neue Wünsche werden angenommen." : "Annahme aus · offene Wünsche bleiben erhalten.";
      retry.hidden = !failure && !state.message && status.hidden;
      retry.disabled = busy;
      reserve.hidden = !state.canReserveAgain;
      reserve.disabled = busy || state.pending;
      notice.hidden = panel.hidden || status.hidden && retry.hidden && reserve.hidden;
      window.dispatchEvent(new Event("mischwerk-public-broadcast"));
    }
    async function run(action) {
      if (busy) return;
      const version = stateVersion, operation = ++operationVersion;
      busy = true; failure = ""; render();
      try { const next = await action(); if (next && operation === operationVersion && version === stateVersion) accept(next); }
      catch(error) { if (operation === operationVersion && version === stateVersion) failure = error.message || "Die öffentliche Bestätigung konnte nicht geladen werden."; }
      finally { if (operation === operationVersion) { busy = false; render(); } }
    }
    function accept(next) {
      window.clearTimeout(expiry);
      stateVersion++;
      state = next; failure = ""; render();
      if (state.confirmed) expiry = window.setTimeout(() => {
        stateVersion++;
        state = { ...state, confirmed: false, wishboxOpen: false, canReserveAgain: state.canReserveAfterExpiry };
        render();
      }, state.validForMs);
    }
    window.mischwerk.onBroadcastControl?.(accept);
    box.addEventListener("click", () => void run(() => context.canPrepareWishbox && !state.confirmed
      ? setPreparedWishbox(context.wishboxOpen === false)
      : window.mischwerk.setBroadcastWishbox(!state.wishboxOpen)));
    retry.addEventListener("click", () => void run(() => window.mischwerk.getBroadcastControl()));
    reserve.addEventListener("click", () => void run(() => window.mischwerk.reserveBroadcastAgain()));
    render();
    return { get confirmed() { return state.confirmed === true; },
      setContext(next) { context = { ...context, ...next }; render(); },
      reset() { window.clearTimeout(expiry); stateVersion++; operationVersion++; busy = false; state = {}; failure = "";
        context = emptyContext(); render(); } };
  }
  root.MischwerkPublicBroadcastUi = { createPublicBroadcastUi };
})(window);
