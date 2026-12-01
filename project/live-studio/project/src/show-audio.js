(function exposeShowAudio(root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.MischwerkShowAudio = api;
})(globalThis, () => {
  function createShowAudio({ window }) {
    const pending = new Map();
    let sequence = 0;
    const finish = (id, error) => {
      const task = pending.get(id);
      if (!task) return;
      pending.delete(id);
      window.clearTimeout(task.timer);
      if (error) task.reject(error); else task.resolve();
    };
    window.mischwerk.onAudioEvent(message => {
      if (message.type === "jingle-ended" || message.type === "music-fade-ended") finish(message.playbackId || message.fadeId);
      else if (message.type === "ended") {
        for (const [id, task] of pending) if (task.deck === message.deck) finish(id);
      }
      else if (message.type === "error" && message.deck) {
        for (const [id, task] of pending) if (task.deck === message.deck)
          finish(id, new Error("Der laufende Titel konnte nicht vollständig ausgespielt werden."));
      }
      else if (message.type === "jingle-stopped") finish(message.playbackId, new Error("Der Sendejingle wurde vorzeitig beendet."));
      else if (message.type === "engine-stopped") cancel(new Error("Die Audiokomponente wurde beendet."));
    });
    async function execute(action, values, eventId, durationSeconds = 60) {
      let resolve, reject;
      const completed = new Promise((yes, no) => { resolve = yes; reject = no; });
      // Ein sehr kurzes Signal kann bereits während der Befehlsantwort enden.
      completed.catch(() => {});
      const task = { resolve, reject, timer: null };
      pending.set(eventId, task);
      try {
        const result = await window.mischwerk.audioCommand({ action, ...values });
        if (pending.has(eventId)) task.timer = window.setTimeout(() => finish(eventId,
          new Error("Das Ende des Sendejingles wurde nicht bestätigt. Du kannst die Sendung sofort beenden.")),
        Math.min(86400000, (Number(result?.duration) || durationSeconds) * 1000 + 10000));
        await completed;
        return result;
      } catch (error) {
        finish(eventId, error);
        throw error;
      }
    }
    function cancel(error = new Error("Der Sendeablauf wurde abgebrochen.")) {
      for (const id of [...pending.keys()]) finish(id, error);
    }
    return Object.freeze({
      waitForMusicEnd(decks) {
        return Promise.all(Object.entries(decks).filter(([, deck]) => deck.playing).map(([deck]) => {
          const id = `show-deck-${deck}-${++sequence}`;
          return new Promise((resolve, reject) => pending.set(id, { deck, resolve, reject, timer: null }));
        }));
      },
      prepareJingle: trackId => window.mischwerk.audioCommand({ action: "jingle-prepare", trackId }),
      playJingle(trackId) {
        const playbackId = `show-${Date.now()}-${++sequence}`;
        return execute("jingle-play", { trackId, playbackId }, playbackId);
      },
      fadeMusic() {
        const fadeId = `show-music-${Date.now()}-${++sequence}`;
        return execute("music-fade", { value: 0, durationMs: 350, fadeId }, fadeId, 1);
      },
      restoreMusic: () => window.mischwerk.audioCommand({ action: "music-fade", value: 1, durationMs: 0 }),
      cancel,
    });
  }
  return { createShowAudio };
});
