(function (root) {
  "use strict";

  // Warteschlange und tatsächliche Deckwiedergabe nutzen die dauerhaften Wunschaufträge.
  function createWishAutomation({ getState, begin, schedule = queueMicrotask }) {
    const observed = new Set(), attempted = new Map(), selected = new Map();
    let queued = false, generation = 0;
    function update() {
      const state = getState();
      if (!state.enabled) { generation++; observed.clear(); attempted.clear(); selected.clear(); return; }
      const active = new Set(state.wishes.map(wish => wish.submissionId));
      for (const id of observed) if (!active.has(id)) observed.delete(id);
      for (const id of attempted.keys()) if (!active.has(id)) attempted.delete(id);
      const departed = new Set(state.departedWishIds || []);
      const prepared = new Set();
      for (const id of selected.keys()) if (!active.has(id) || !departed.has(id) && !state.entries.some(entry => entry.wishId === id)) selected.delete(id);
      for (const wish of state.wishes) {
        if (wish.orderUncertain || !["queued", "received", "preparing", "playing"].includes(wish.state)) continue;
        const linked = state.entries.filter(entry => entry.wishId === wish.submissionId).map(entry => entry.trackId);
        if (linked.length) selected.set(wish.submissionId, linked);
        const ids = new Set(selected.get(wish.submissionId) || (wish.candidates.length === 1 ? [wish.candidates[0].id] : []));
        if (wish.state === "received" && state.entries.some(entry => ids.has(entry.trackId)
            && (!entry.wishId || entry.wishId === wish.submissionId))) prepared.add(wish.submissionId);
        if (Object.values(state.decks).some(deck => deck.playing && !deck.isJingle && ids.has(deck.trackId)))
          observed.add(wish.submissionId);
      }
      if (queued || state.pending) return;
      const target = state.wishes.map(wish => ({ wish,
        action: observed.has(wish.submissionId) ? "done" : prepared.has(wish.submissionId) ? "prepare" : null,
      })).find(({ wish, action }) => action && !wish.orderUncertain
        && ["queued", "received", "preparing", "playing"].includes(wish.state)
        && attempted.get(wish.submissionId)?.[action] !== String(wish.wishRevision ?? wish.sourceUpdatedAt));
      if (!target) return;
      const { wish, action } = target;
      queued = true;
      const version = generation;
      schedule(async () => {
        queued = false;
        const current = getState();
        if (version !== generation || !current.enabled || current.pending) return;
        const fresh = current.wishes.find(item => item.submissionId === wish.submissionId);
        if (!fresh || fresh.orderUncertain || !["queued", "received", "preparing", "playing"].includes(fresh.state)) return;
        if (action === "done" && !observed.has(fresh.submissionId)) return;
        // Ein in der Zwischenzeit gestarteter Titel hat Vorrang vor Vorbereitung.
        if (action === "prepare" && (fresh.state !== "received" || observed.has(fresh.submissionId))) { update(); return; }
        if (action === "prepare") {
          const ids = new Set(selected.get(fresh.submissionId) || (fresh.candidates.length === 1 ? [fresh.candidates[0].id] : []));
          if (!current.entries.some(entry => ids.has(entry.trackId) && (!entry.wishId || entry.wishId === fresh.submissionId))) return;
        }
        attempted.set(fresh.submissionId, { ...attempted.get(fresh.submissionId), [action]: String(fresh.wishRevision ?? fresh.sourceUpdatedAt) });
        await begin(fresh.submissionId, action, null, fresh);
        update();
      });
    }
    return { update };
  }
  const api = { createWishAutomation };
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.MischwerkWishAutomation = api;
})(typeof window === "object" ? window : globalThis);
