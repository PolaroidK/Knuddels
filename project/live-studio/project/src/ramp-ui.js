(function (root) {
  "use strict";
  function createRampUi({ document, getTrack }) {
    const bindings = new Map();
    function bind(name, track) {
      bindings.set(name, { trackId: track?.id, ramp: track?.ramp || null });
    }
    function update(name, deck) {
      const element = document.querySelector(
        `#deck-${name.toLowerCase()}-ramp`,
      );
      const track = deck.trackId ? getTrack(deck.trackId) : null;
      const binding = bindings.get(name);
      let ramp = null,
        issue = track?.rampIssue;
      if (track?.ramp && binding?.trackId === track.id) {
        if (!binding.ramp) issue = "reload";
        else {
          try {
            const selected = root.MischwerkRampContract.selectRampRevision(
              binding.ramp,
              track.ramp,
            );
            ramp = selected.ramp;
            issue = selected.issue;
            if (ramp) binding.ramp = ramp;
          } catch {
            issue = "invalid";
          }
        }
      }
      const state = track
        ? root.MischwerkRampContract.projectRamp(
            ramp,
            deck.position,
            deck.duration,
          )
        : { state: "empty", value: "—", description: "Kein Titel geladen" };
      if (issue) {
        state.state = "unknown"; state.value = "—";
        state.description =
          issue === "audio-changed"
            ? "Ramp gehört zu einer anderen Audiospur · Titel neu laden"
            : issue === "conflict"
              ? "Widersprüchliche Ramp-Angaben"
              : issue === "reload"
                ? "Neue Ramp-Angabe · Titel neu laden"
                : "Ramp-Angabe prüfen";
      }
      const key = JSON.stringify([state, deck.playing]);
      if (element.dataset.snapshot === key) return;
      element.dataset.snapshot = key;
      element.dataset.state = state.state;
      element.querySelector("output").textContent = state.value;
      element.querySelector(".deck-ramp-source").textContent =
        state.state === "empty"
          ? ""
          : ramp?.state === "estimated"
            ? "automatisch"
            : state.state === "unknown"
              ? "keine Angabe"
              : state.state === "uncertain"
                ? "prüfen"
                : "";
      element.title =
        state.description +
        (deck.trackId && !deck.playing ? " · pausiert / bereit" : "");
      element.setAttribute(
        "aria-label",
        `Ramp Deck ${name}: ${state.value}. ${state.description}`,
      );
    }
    return { bind, update };
  }
  root.MischwerkRampUi = { createRampUi };
})(window);
