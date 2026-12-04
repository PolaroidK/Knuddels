(function exposeAutoDjState(root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.MischwerkAutoDjState = api;
})(globalThis, () => {
  function createAutoDjState() {
    const state = {
      active: false,
      starting: false,
      suspended: false,
      onLiveAccepted({ wasConnecting }) {
        if (!wasConnecting) return "unchanged";
        return this.active || this.starting ? "already-running" : "start";
      },
      beginStart() {
        if (this.suspended || this.starting || this.active) return false;
        this.starting = true;
        return true;
      },
      finishStart(success) {
        this.starting = false;
        this.active = success === true;
      },
      stop() {
        this.starting = false;
        this.active = false;
      },
      reconnect() {
        // Eine Wiederverbindung erhält den laufenden Auto-DJ und startet kein zweites Deck.
        return this.active;
      },
    };
    return state;
  }
  return { createAutoDjState };
});
