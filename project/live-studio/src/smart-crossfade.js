(function exposeSmartCrossfade(root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.MischwerkSmartCrossfade = api;
})(globalThis, () => {
  function profile(deck) {
    const value = deck?.audioAnalysis;
    // Altdaten-Lesekompatibilität: Version 1 stammt aus älteren Bibliothekszwischenspeichern.
    if (![1, 2].includes(value?.version) || value.silent || !Number.isFinite(value.duration) || value.duration <= 0
      || Math.abs(value.duration - deck.duration) > Math.max(1, deck.duration * .01)
      || !Number.isFinite(value.cueIn) || !Number.isFinite(value.cueOut)
      || value.cueIn < 0 || value.cueOut <= value.cueIn || value.cueOut > value.duration + .1) return null;
    return { ...value, cueOut: Math.min(deck.duration, value.cueOut) };
  }
  function createTransitionPlan(outgoing, incoming, maximumSeconds) {
    const maximum = Math.max(0, Math.min(20, Number(maximumSeconds) || 0));
    const duration = outgoing?.duration || 0;
    if (!maximum || outgoing?.isJingle || incoming?.isJingle)
      return { startAt: duration, endAt: duration, seconds: 0, cueIn: 0, analyzed: false, schedule: true };
    const previous = profile(outgoing), next = profile(incoming);
    const endAt = previous?.cueOut ?? duration;
    const atStart = incoming?.position <= .1 || incoming?.autoDjPrepared;
    const cueIn = atStart ? next?.cueIn ?? 0 : incoming?.position || 0;
    const outro = previous?.version === 2 ? previous.outroFadeSeconds || 0 : previous?.outroSeconds || 0;
    const intro = atStart ? next?.version === 2 ? next.introFadeSeconds || 0 : next?.introSeconds || 0 : 0;
    // Ein harter Schluss bleibt vollständig erhalten. Nur der erkannte Ausklang erlaubt ein früheres Mischen.
    let seconds = 0;
    if (outro >= .3) {
      seconds = intro >= .3 ? Math.min(outro, intro) : Math.min(outro, 1.5);
      seconds = Math.min(maximum, seconds, Math.max(0, (endAt - (previous?.cueIn || 0)) / 4),
        incoming?.duration > 0 ? Math.max(0, ((next?.cueOut ?? incoming.duration) - cueIn) / 4) : maximum);
    } else if (!previous) {
      // Ohne Analyse wird kein unbekannter Titel mehrere Sekunden vor seinem Ende abgeschnitten.
      seconds = Math.min(.2, maximum);
    }
    return { startAt: Math.max(0, endAt - seconds), endAt, seconds, cueIn, analyzed: Boolean(previous && next), schedule: true,
      naturalOutgoing: previous?.version === 2 && outro >= .3,
      naturalIncoming: next?.version === 2 && intro >= .3 };
  }
  return { createTransitionPlan, profile };
});
