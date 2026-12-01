(function exposeAudioEvents(root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.MischwerkAudioEvents = api;
})(globalThis, () => {
  "use strict";
  // Verteilt Meldungen der Audiokomponente an die zuständigen Oberflächenteile.
  // Jede Komponente abonniert nur die Ereignisse, die sie selbst darstellt; die
  // Zustellung erfolgt in der Reihenfolge der Anmeldung.
  const TRACK_ANALYSIS = "track-analysis";

  function createAudioEventBus({ api }) {
    const handlers = new Map();
    let started = false;

    function on(type, handler) {
      if (typeof type !== "string" || typeof handler !== "function")
        throw new TypeError("Ereignistyp und Empfänger sind erforderlich.");
      if (!handlers.has(type)) handlers.set(type, []);
      const list = handlers.get(type);
      list.push(handler);
      return () => {
        const index = list.indexOf(handler);
        if (index >= 0) list.splice(index, 1);
      };
    }

    function emit(type, message) {
      for (const handler of [...(handlers.get(type) || [])]) handler(message);
    }

    // Erst nach dem Verbinden aller Komponenten starten, damit keine frühe Meldung verloren geht.
    function start() {
      if (started) return;
      started = true;
      api.onAudioEvent((message) => {
        if (message && typeof message.type === "string") emit(message.type, message);
      });
      api.onTrackAnalysis?.((update) => emit(TRACK_ANALYSIS, update));
    }

    return Object.freeze({ on, start });
  }

  return { createAudioEventBus, TRACK_ANALYSIS };
});
