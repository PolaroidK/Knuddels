(function (root) {
  "use strict";

  // Zuständigkeit: Überblendungsregler im Kopfbereich. Werte liest und schreibt ausschließlich
  // MischwerkCrossfadeSettings; Änderungen werden an Abonnenten gemeldet.
  function createCrossfadePanel(dependencies) {
    let input, toggle, stateLabel, enabled, settings;
    const listeners = [];

    function render() {
      toggle.classList.toggle("is-on", enabled);
      toggle.setAttribute("aria-pressed", String(enabled));
      toggle.setAttribute("aria-label", enabled ? "Überblendung ausschalten" : "Überblendung einschalten");
      stateLabel.textContent = enabled ? "Aktiv" : "Aus";
      input.disabled = !enabled;
    }

    function notify() {
      for (const listener of listeners) listener();
    }

    function loadProfile() {
      const values = settings.loadProfile();
      input.value = values.seconds;
      enabled = values.enabled;
      render();
    }

    function applyCloudPreferences(preferences) {
      input.value = String(preferences.crossfadeSeconds);
      settings.writeSeconds(input.value);
      enabled = preferences.crossfadeEnabled !== false;
      settings.writeEnabled(enabled);
      render();
    }

    function prepare() {
      input = document.querySelector("#crossfade-duration");
      toggle = document.querySelector("#crossfade-toggle");
      stateLabel = document.querySelector("#crossfade-state");
      enabled = true;
      settings = root.MischwerkCrossfadeSettings.createCrossfadeSettings({
        storage: {
          getItem: (key) => localStorage.getItem(key),
          setItem: (key, value) => localStorage.setItem(key, value),
        },
        preferenceKey: (name) => dependencies.appearance.preferenceKey(name),
        isDefaultProfile: () => dependencies.accounts.profileId() === "default",
      });
    }

    function connect() {
      input.addEventListener("input", (event) => {
        if (!event.target.validity.valid || !event.target.value) return;
        render();
        settings.writeSeconds(event.target.value);
        notify();
      });
      input.addEventListener("change", () => {
        input.value = root.MischwerkCrossfadeSettings.normalizeInput(
          input.valueAsNumber,
          settings.storedSecondsOr(root.MischwerkCrossfadeSettings.DEFAULT_SECONDS),
        );
        input.dispatchEvent(new Event("input", { bubbles: true }));
      });
      toggle.addEventListener("click", () => {
        enabled = !enabled;
        render();
        settings.writeEnabled(enabled);
        notify();
      });
    }

    return {
      prepare,
      connect,
      isEnabled: () => enabled,
      // Beim Tippen gilt bis zur gültigen Eingabe der gespeicherte Wert.
      effectiveSeconds: () =>
        input.value && input.validity.valid ? input.value : settings.readSeconds(),
      loadProfile,
      applyCloudPreferences,
      cloudPreferences: () => ({
        crossfadeSeconds: settings.readSeconds(),
        crossfadeEnabled: settings.readEnabled(),
      }),
      onChange(listener) {
        listeners.push(listener);
      },
    };
  }
  root.MischwerkCrossfadePanel = { createCrossfadePanel };
})(window);
