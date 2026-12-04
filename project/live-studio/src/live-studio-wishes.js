(function (root) {
  "use strict";
  const { normalize, createLibraryIndex: buildLibraryIndex, findRecordings } =
    typeof module === "object" && module.exports ? require("./wish-recording-match") : root.MischwerkWishRecordingMatch;
  const activeMatches = new WeakMap();

  function createLibraryIndex(tracks, index) {
    const next = buildLibraryIndex(tracks, index);
    activeMatches.delete(next);
    return next;
  }

  function projectWishes(wishes, index) {
    // Native Positionsmeldungen dürfen unveränderte Tippfehlersuchen nicht neu
    // ausführen. Nur aktuelle Wünsche behalten Ergebnisse; Musikänderungen verwerfen sie.
    const previous = activeMatches.get(index) || new Map(), current = new Map();
    const positions = new Map();
    for (const wish of wishes) if (wish.position != null)
      positions.set(wish.position, (positions.get(wish.position) || 0) + 1);
    const projected = wishes.filter(wish => !["done", "discarded"].includes(wish.state))
      .map(wish => {
        const match = current.get(wish.text) || previous.get(wish.text) || findRecordings(wish.text, index);
        current.set(wish.text, match);
        const { candidates, suggestions } = match;
        return { ...wish, match: !wish.text?.trim() ? "unknown" : candidates.length ? "available" : suggestions.length ? "suggested" : "missing",
          candidates, suggestions, orderUncertain: wish.position == null || positions.get(wish.position) > 1 };
      }).sort((a, b) => (a.position ?? Infinity) - (b.position ?? Infinity)
        || a.submissionId.localeCompare(b.submissionId));
    activeMatches.set(index, current);
    return projected;
  }

  function createWishController({ load, onChange, schedule = setTimeout, cancel = clearTimeout, interval = 5000 }) {
    let generation = 0, timer, inFlight = null, identity = "", wishes = [], status = "signed-out", message = "";
    const emit = () => onChange({ wishes, status, message });
    async function poll(current) {
      if (current !== generation || !identity) return false;
      if (inFlight) {
        const previous = await inFlight;
        if (current !== generation) return false;
        return previous.generation === current ? previous.loaded : poll(current);
      }
      const task = read(current);
      inFlight = task;
      try { return (await task).loaded; }
      finally { if (inFlight === task) inFlight = null; }
    }
    async function read(current) {
      let loaded = false;
      try {
        const next = await load();
        if (current !== generation) return { generation: current, loaded: false };
        if (next?.available === false) { wishes = []; status = next.backendUnavailable ? "unavailable" : "inactive"; message = next.message || ""; }
        else { wishes = next; status = "current"; message = ""; loaded = true; }
        emit();
      } catch {
        if (current !== generation) return { generation: current, loaded: false };
        status = "error"; emit();
      }
      if (current === generation) timer = schedule(() => void poll(current), status === "current" ? interval : status === "error" ? 5000 : 30000);
      return { generation: current, loaded };
    }
    return {
      setIdentity(uid) {
        if (identity === uid) return;
        identity = uid; generation++; cancel(timer); wishes = []; message = "";
        status = uid ? "loading" : "signed-out"; emit();
        if (uid) void poll(generation);
      },
      dispose() { identity = ""; generation++; cancel(timer); wishes = []; status = "signed-out"; message = ""; emit(); },
      deactivate() { generation++; cancel(timer); wishes = []; status = "inactive"; message = ""; emit();
        if (identity) timer = schedule(() => void poll(generation), interval); },
      refresh() { if (identity) { cancel(timer); return poll(++generation); } return Promise.resolve(false); },
    };
  }
  const api = { normalize, createLibraryIndex, projectWishes, createWishController };
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.MischwerkLiveStudioWishes = api;
})(typeof window === "object" ? window : globalThis);
