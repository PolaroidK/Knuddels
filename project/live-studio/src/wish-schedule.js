(function (root) {
  "use strict";

  // Lesende Projektion: Die Musikreihenfolge und der bestätigte Quellstatus bleiben unverändert.
  function projectWishSchedule(wishes, entries, decks, departedWishIds = []) {
    const departed = new Set(departedWishIds);
    const result = new Map();
    for (const wish of wishes) {
      const candidates = new Set(wish.candidates.map((track) => track.id));
      const linked = entries.filter(
        (entry) => entry.wishId === wish.submissionId,
      );
      const positions = entries.flatMap((entry, index) =>
        entry.wishId === wish.submissionId ||
        (!entry.wishId && candidates.has(entry.trackId))
          ? [index + 1]
          : [],
      );
      const trackIds = new Set([
        ...candidates,
        ...linked.map((entry) => entry.trackId),
      ]);
      const playing = Object.entries(decks)
        .filter(([, deck]) => deck.playing && trackIds.has(deck.trackId))
        .map(([name]) => name);
      const completed = Object.values(decks).some(
        (deck) =>
          !deck.playing &&
          trackIds.has(deck.trackId) &&
          deck.duration > 0 &&
          deck.position >= deck.duration,
      );
      result.set(wish.submissionId, {
        positions,
        playing,
        completed,
        takenOver: departed.has(wish.submissionId),
        warnings: [],
      });
    }
    const ordered = wishes
      .filter(
        (wish) => Number.isSafeInteger(wish.position) && !wish.orderUncertain,
      )
      .sort((left, right) => left.position - right.position);
    for (let index = 0; index < ordered.length; index++) {
      const wish = ordered[index],
        local = result.get(wish.submissionId);
      if (!local.positions.length || local.playing.length) continue;
      const earlier = ordered.slice(0, index).find((other) => {
        const previous = result.get(other.submissionId);
        return (
          previous.positions.length &&
          !previous.playing.length &&
          previous.positions[0] > local.positions[0]
        );
      });
      if (earlier) {
        local.warnings.push(
          `Vor Wunsch ${earlier.position} eingeplant: „${earlier.text}“.`,
        );
        result
          .get(earlier.submissionId)
          .warnings.push(
            `Wunsch ${wish.position} „${wish.text}“ kommt hier früher.`,
          );
      }
    }
    return result;
  }

  function nextWishActions(wish, local) {
    const actions = [];
    if (wish.state === "queued") actions.push(["accept", "Annehmen"]);
    if (wish.state === "received") actions.push(["prepare", "Vorbereitung"]);
    if (["preparing", "playing"].includes(wish.state)
        || wish.state === "received" && (local.completed || local.takenOver && !local.playing.length && !local.positions.length))
      actions.push(["done", "Gespielt"]);
    return actions;
  }

  const api = { projectWishSchedule, nextWishActions };
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.MischwerkWishSchedule = api;
})(typeof window === "object" ? window : globalThis);
