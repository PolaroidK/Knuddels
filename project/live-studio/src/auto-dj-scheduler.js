(function exposeAutoDjScheduler(root, factory) {
  const scheduler = factory();
  if (typeof module === "object" && module.exports) module.exports = scheduler;
  else root.MischwerkAutoDjScheduler = scheduler;
})(globalThis, () => {
  function decideAutoDjStep({
    active,
    fading,
    preparing = false,
    queue,
    activeDeckName,
    decks,
    crossfadeSeconds,
    transitionPlan,
    ended = false,
    trackExists = true,
  }) {
    if (!active || fading || preparing) return { action: "idle" };
    const incoming = activeDeckName === "A" ? "B" : "A";
    const queuedTrackId = queue[0];
    const incomingDeck = decks[incoming];
    const deckTrackReady = !incomingDeck.playing && Boolean(incomingDeck.trackId)
      && (incomingDeck.autoDjPrepared === true || incomingDeck.position <= 0.1);
    const manualTrackId = deckTrackReady && incomingDeck.autoDjManaged === false ? incomingDeck.trackId : null;
    const queuedTrackReady = deckTrackReady && incomingDeck.trackId === queuedTrackId ? queuedTrackId : null;
    const trackId = manualTrackId || queuedTrackReady || queuedTrackId;
    if (!trackId) return ended ? { action: "wait" } : { action: "idle" };
    if (!manualTrackId && !queuedTrackReady) return { action: "prepare", deck: incoming, trackId };

    const current = decks[activeDeckName];
    const remaining = Math.max(0, current.duration - current.position);
    const shouldTransition = ended || (transitionPlan?.schedule
      ? current.playing && current.position >= Math.max(0, transitionPlan.startAt - .5)
      : !current.isJingle && crossfadeSeconds > 0
        && (transitionPlan ? current.position >= transitionPlan.startAt : remaining <= crossfadeSeconds));
    if (!shouldTransition || !trackExists) return { action: "idle" };

    return { action: "transition", outgoing: activeDeckName, incoming, trackId, ...(transitionPlan ? { plan: transitionPlan } : {}) };
  }

  return { decideAutoDjStep };
});
