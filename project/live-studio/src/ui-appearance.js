(function (root) {
  "use strict";

  // Zuständigkeit: appearance. Zustand bleibt in dieser Programminstanz.
  function createAppearancePanel(dependencies) {
    let colorThemes, tableColumns;
    function preferenceKey(name) {
      return `mischwerk-${dependencies.accounts.profileId()}-${name}`;
    }

    function renderThemeOptions() {
      const options = document.querySelector("#theme-options");
      const buttons = colorThemes.themes.map((theme) => {
        const button = document.createElement("button");
        button.className = "theme-option";
        button.type = "button";
        button.dataset.themeChoice = theme.id;
        button.setAttribute(
          "aria-pressed",
          String(theme.id === colorThemes.defaultTheme),
        );
        const swatch = document.createElement("span");
        swatch.className = "theme-swatch";
        swatch.style.backgroundColor = theme.accent;
        swatch.setAttribute("aria-hidden", "true");
        const name = document.createElement("span");
        name.textContent = theme.name;
        const check = document.createElement("span");
        check.className = "theme-check";
        check.textContent = "✓";
        check.setAttribute("aria-hidden", "true");
        button.append(swatch, name, check);
        return button;
      });
      options.replaceChildren(...buttons);
    }

    function setTheme(theme) {
      const selected = colorThemes.getTheme(theme);
      const selectedTheme = selected.id;
      const root = document.documentElement;
      root.dataset.theme = selectedTheme;
      root.style.setProperty("--theme-color", selected.accent);
      root.style.setProperty("--theme-deck-b", selected.deckB);
      try {
        localStorage.setItem(preferenceKey("theme"), selectedTheme);
      } catch {}
      document.querySelectorAll("[data-theme-choice]").forEach((option) => {
        option.setAttribute(
          "aria-pressed",
          String(option.dataset.themeChoice === selectedTheme),
        );
      });
    }

    function setMode(mode) {
      const selectedMode = mode === "light" ? "light" : "dark";
      document.documentElement.dataset.mode = selectedMode;
      try {
        localStorage.setItem(preferenceKey("mode"), selectedMode);
      } catch {}
      document.querySelectorAll("[data-mode-choice]").forEach((option) => {
        option.setAttribute(
          "aria-pressed",
          String(option.dataset.modeChoice === selectedMode),
        );
      });
    }

    // Altdaten-Migration (localStorage): Das Standardprofil übernimmt Darstellung aus den früheren
    // profillosen Schlüsseln mischwerk-theme und mischwerk-mode, solange der Profilschlüssel fehlt.
    function oldPreference(name, fallback) {
      try {
        return localStorage.getItem(`mischwerk-${name}`) || fallback;
      } catch {
        return fallback;
      }
    }

    function loadProfilePreferences() {
      let theme = colorThemes.defaultTheme;
      let mode = "dark";
      const isDefaultProfile = dependencies.accounts.profileId() === "default";
      try {
        theme =
          localStorage.getItem(preferenceKey("theme")) ||
          (isDefaultProfile
            ? oldPreference("theme", colorThemes.defaultTheme)
            : colorThemes.defaultTheme);
        mode =
          localStorage.getItem(preferenceKey("mode")) ||
          (isDefaultProfile ? oldPreference("mode", "dark") : "dark");
      } catch {}
      setTheme(theme);
      setMode(mode);
      tableColumns.restore();
    }

    function currentCloudPreferences() {
      const read = (name, fallback) => {
        try {
          return localStorage.getItem(preferenceKey(name)) || fallback;
        } catch {
          return fallback;
        }
      };
      return {
        theme: read("theme", colorThemes.defaultTheme),
        mode: read("mode", "dark"),
        ...dependencies.crossfade.cloudPreferences(),
      };
    }

    function prepare() {
      colorThemes = window.MischwerkColorThemes;
      tableColumns = window.MischwerkTableColumns.createTableColumns({ preferenceKey });
    }
    function connect() {}
    return {
      prepare,
      connect,
      currentCloudPreferences,
      loadProfilePreferences,
      preferenceKey,
      renderThemeOptions,
      setMode,
      setTheme,
    };
  }
  root.MischwerkAppearancePanel = { createAppearancePanel };
})(window);
