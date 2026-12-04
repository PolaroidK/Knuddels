(function (root) {
  "use strict";

  // Zuständigkeit: settings. Zustand bleibt in dieser Programminstanz.
  function createSettingsPanel(dependencies) {
    let themeSettingsButton,
      settingsDialog,
      serverSettingsForm,
      serverSettingsStatus,
      serverPasswordInput,
      serverPasswordVisibility,
      serverPasswordRequestGeneration,
      serverPasswordLoadedFromStore,
      activeSettingsTab,
      clearServerPasswordInput,
      serverProfileSelect,
      serverProfileSummary,
      serverProfileSummaryMain,
      serverProfileSummaryMeta,
      serverProfileAction,
      serverFields,
      serverSettingsFooter,
      serverProfiles,
      activeServerId,
      serverSettingsEditing,
      serverSettingsExpanded;
    function setServerSettingsStatus(message, state = "") {
      serverSettingsStatus.textContent = message;
      serverSettingsStatus.dataset.state = state;
    }

    function hasModeratorAccess(settings) {
      return Boolean(
        settings.username &&
          settings.hasPassword &&
          window.MischwerkSpcastAccess.moderatorIdFromMountpoint(
            settings.mountpoint,
          ),
      );
    }

    async function loadServerSettings({ openSetupIfNeeded = false } = {}) {
      setServerSettingsStatus("Serverdaten werden geladen …");
      try {
        const result = await window.mischwerk.getServerSettings();
        serverProfiles = result.profiles || [];
        activeServerId = result.activeServerId || "";
        renderServerProfileOptions();
        const settings =
          serverProfiles.find((profile) => profile.id === activeServerId) || {};
        fillServerSettings(settings);
        if (openSetupIfNeeded) openServerSetupIfNeeded();
        setServerSettingsStatus(
          settings.isBuiltIn
            ? hasModeratorAccess(settings)
              ? "Persönlicher Moderatorenzugang geschützt gespeichert."
              : "Bitte richte deinen persönlichen Moderatorenzugang ein."
            : settings.hasPassword
              ? "Serverdaten geladen · Passwort geschützt gespeichert"
              : "Serverdaten geladen · noch kein Passwort gespeichert",
        );
        await dependencies.show.refreshAvailability(
          settings,
        );
      } catch (error) {
        setServerSettingsStatus(
          error.message || "Serverdaten konnten nicht geladen werden.",
          "error",
        );
      }
    }

    function openServerSetupIfNeeded() {
      if (document.querySelector("#app-shell").hidden) return;
      const settings = serverProfiles.find(profile => profile.id === activeServerId) || {};
      if (settings.id !== "default" || hasModeratorAccess(settings)) return;
      activateSettingsTab("server");
      if (!settingsDialog.open) settingsDialog.showModal();
      themeSettingsButton.setAttribute("aria-expanded", "true");
      dependencies.help.markInactive();
      document.querySelector("#server-moderator-id").focus();
    }

    function renderServerProfileOptions() {
      serverProfileSelect.replaceChildren();
      if (!activeServerId) {
        const option = document.createElement("option");
        option.value = "";
        option.textContent = "Neuer Sendeserver";
        serverProfileSelect.append(option);
      }
      for (const profile of serverProfiles) {
        const option = document.createElement("option");
        option.value = profile.id;
        option.textContent = profile.name;
        option.selected = profile.id === activeServerId;
        serverProfileSelect.append(option);
      }
    }

    function fillServerSettings(settings, options = {}) {
      const savedProfile =
        typeof settings.id === "string" && settings.id.length > 0;
      const moderatorId =
        window.MischwerkSpcastAccess.moderatorIdFromMountpoint(
          settings.mountpoint,
        );
      const editing =
        options.editing ??
        (!savedProfile ||
          (settings.isBuiltIn && !hasModeratorAccess(settings)));
      const expanded = options.expanded ?? editing;
      const builtIn = settings.isBuiltIn === true;
      serverSettingsEditing = editing;
      serverSettingsExpanded = expanded;
      serverSettingsForm.dataset.builtIn = String(builtIn);
      document.querySelector("#server-name").value = settings.name || "";
      document.querySelector("#server-host").value = settings.host || "";
      document.querySelector("#server-port").value = String(
        settings.port || 8000,
      );
      document.querySelector("#server-mount").value =
        settings.mountpoint ?? "/stream";
      const moderatorIdInput = document.querySelector("#server-moderator-id");
      moderatorIdInput.value = builtIn ? moderatorId : "";
      moderatorIdInput.readOnly = builtIn;
      moderatorIdInput.required = builtIn;
      document.querySelector(".field-moderator-id").hidden = !builtIn;
      document.querySelector("#server-username").value =
        settings.username ?? "source";
      document.querySelector("#server-tls").checked = settings.tls === true;
      document.querySelector("#server-public").checked =
        settings.isPublic === true;
      resetServerPasswordVisibility(true);
      serverPasswordInput.placeholder = settings.hasPassword
        ? "Passwort gespeichert"
        : builtIn
          ? "Dein Moderator-Passwort"
          : "Noch kein Passwort gespeichert";
      serverPasswordInput.required = builtIn && !settings.hasPassword;
      clearServerPasswordInput.checked = false;
      document.querySelector(".field-clear-password").hidden =
        !settings.hasPassword;
      serverSettingsForm.querySelectorAll("input, select").forEach((field) => {
        if (field !== serverProfileSelect) field.disabled = !editing;
      });
      serverProfileSelect.disabled = false;
      serverPasswordInput.disabled = !editing;
      clearServerPasswordInput.disabled = !editing;
      serverPasswordVisibility.disabled = !editing;
      moderatorIdInput.disabled = !builtIn || !editing;
      document.querySelector("#server-mount").required = !builtIn;
      document.querySelector("#server-mount").disabled = builtIn || !editing;
      serverSettingsForm.querySelector(".settings-save").disabled = !editing;
      serverProfileSummary.hidden = !savedProfile;
      serverProfileSummaryMain.textContent = savedProfile
        ? `${settings.host || "Serveradresse fehlt"}${settings.port ? `:${settings.port}` : ""}`
        : "";
      serverProfileSummaryMeta.textContent = builtIn
        ? `${settings.mountpoint || "Mountpoint aus Moderator-ID"} · ${hasModeratorAccess(settings) ? "Persönlicher Zugang gespeichert" : "Moderatorenzugang einrichten"}`
        : `${settings.mountpoint || "/stream"} · ${settings.hasPassword ? "Passwort geschützt gespeichert" : "Kein Passwort gespeichert"}`;
      serverProfileAction.hidden = !savedProfile;
      serverProfileAction.textContent = editing
        ? "Abbrechen"
        : builtIn
          ? "Zugang bearbeiten"
          : "Bearbeiten";
      serverProfileAction.setAttribute("aria-expanded", String(expanded));
      serverFields.hidden = !expanded;
      serverSettingsFooter.hidden = !expanded;
      document.querySelector("#saved-password-hint").textContent =
        settings.hasPassword
          ? "Passwort gespeichert. Leer lassen, um es beizubehalten."
          : builtIn
            ? "Verwende dein persönliches SPCast-Sendepasswort."
            : "Noch kein Passwort gespeichert.";
      document.querySelector("#server-connection-toggle").hidden = !builtIn;
      setServerConnectionExpanded(!builtIn);
      updateModeratorMountpoint();
    }

    function setServerPasswordVisible(visible) {
      serverPasswordInput.type = visible ? "text" : "password";
      serverPasswordVisibility.setAttribute("aria-pressed", String(visible));
      const label = visible ? "Passwort verbergen" : "Passwort anzeigen";
      serverPasswordVisibility.setAttribute("aria-label", label);
      serverPasswordVisibility.title = label;
      document
        .querySelector("#server-password-eye-slash")
        .toggleAttribute("hidden", !visible);
    }

    function resetServerPasswordVisibility(clearValue = false) {
      serverPasswordRequestGeneration += 1;
      setServerPasswordVisible(false);
      if (clearValue) {
        serverPasswordInput.value = "";
        serverPasswordLoadedFromStore = false;
      }
      serverPasswordVisibility.disabled =
        !serverSettingsEditing || clearServerPasswordInput.checked;
    }

    function updateModeratorMountpoint() {
      const input = document.querySelector("#server-moderator-id");
      if (serverSettingsForm.dataset.builtIn !== "true") return;
      const preview = document.querySelector("#server-mount-preview");
      try {
        const mountpoint =
          window.MischwerkSpcastAccess.mountpointForModeratorId(input.value);
        document.querySelector("#server-mount").value = mountpoint;
        preview.textContent = `Dein Mountpoint: ${mountpoint}`;
        input.setCustomValidity("");
      } catch (error) {
        document.querySelector("#server-mount").value = "";
        preview.textContent = input.value
          ? error.message
          : "Der Mountpoint wird automatisch aus deiner Moderator-ID gebildet.";
        input.setCustomValidity(
          input.value ? error.message : "Bitte gib deine Moderator-ID ein.",
        );
      }
    }

    function setServerConnectionExpanded(expanded) {
      const toggle = document.querySelector("#server-connection-toggle");
      toggle.setAttribute("aria-expanded", String(expanded));
      toggle.textContent = expanded
        ? "Verbindungsdaten einklappen"
        : "Verbindungsdaten anpassen";
      serverFields
        .querySelectorAll(
          ".field-server-name, .field-host, .field-port, .field-tls, .field-public",
        )
        .forEach((field) => {
          field.hidden = !expanded;
        });
      document.querySelector(".field-mount").hidden =
        serverSettingsForm.dataset.builtIn === "true" || !expanded;
    }

    function activateSettingsTab(name, focus = false) {
      const tabs = [...document.querySelectorAll("[data-settings-tab]")];
      if (!tabs.some((tab) => tab.dataset.settingsTab === name)) return;
      if (activeSettingsTab === "server" && name !== "server")
        resetServerPasswordVisibility(serverPasswordLoadedFromStore);
      activeSettingsTab = name;
      for (const tab of tabs) {
        const selected = tab.dataset.settingsTab === name;
        tab.setAttribute("aria-selected", String(selected));
        tab.tabIndex = selected ? 0 : -1;
        document.getElementById(tab.getAttribute("aria-controls")).hidden =
          !selected;
        if (selected && focus) tab.focus();
      }
      if (name === "microphone") void dependencies.microphone?.loadSettings();
      settingsDialog.scrollTop = 0;
    }

    // Öffnet die Einstellungen für die Führung auf einem bestimmten Reiter.
    function openOnTab(name) {
      settingsDialog.showModal();
      themeSettingsButton.setAttribute("aria-expanded", "true");
      activateSettingsTab(name);
      if (name === "server") void loadServerSettings();
    }

    function prepare() {
      themeSettingsButton = document.querySelector("#theme-settings");
      settingsDialog = document.querySelector("#settings-dialog");
      serverSettingsForm = document.querySelector("#server-settings-form");
      serverSettingsStatus = document.querySelector("#server-settings-status");
      serverPasswordInput = document.querySelector("#server-password");
      serverPasswordVisibility = document.querySelector(
        "#server-password-visibility",
      );
      serverPasswordRequestGeneration = 0;
      serverPasswordLoadedFromStore = false;
      activeSettingsTab = "appearance";
      clearServerPasswordInput = document.querySelector(
        "#server-clear-password",
      );
      serverProfileSelect = document.querySelector("#server-profile-select");
      serverProfileSummary = document.querySelector("#server-profile-summary");
      serverProfileSummaryMain = document.querySelector(
        "#server-profile-summary-main",
      );
      serverProfileSummaryMeta = document.querySelector(
        "#server-profile-summary-meta",
      );
      serverProfileAction = document.querySelector("#server-profile-action");
      serverFields = document.querySelector("#server-fields");
      serverSettingsFooter = document.querySelector("#server-settings-footer");
      serverProfiles = [];
      activeServerId = "";
      serverSettingsEditing = false;
      serverSettingsExpanded = false;
    }
    function connect() {
      serverPasswordInput.addEventListener("input", () => {
        serverPasswordLoadedFromStore = false;
        serverPasswordRequestGeneration += 1;
        serverPasswordVisibility.disabled =
          !serverSettingsEditing || clearServerPasswordInput.checked;
      });
      serverPasswordVisibility.addEventListener("click", async () => {
        if (!serverSettingsEditing || clearServerPasswordInput.checked) return;
        if (serverPasswordInput.type === "text") {
          resetServerPasswordVisibility();
          return;
        }
        const generation = ++serverPasswordRequestGeneration;
        const id = activeServerId;
        try {
          if (
            !serverPasswordInput.value &&
            serverProfiles.find((profile) => profile.id === id)?.hasPassword
          ) {
            serverPasswordVisibility.disabled = true;
            const revealed = await window.mischwerk.revealServerPassword(id);
            if (
              generation !== serverPasswordRequestGeneration ||
              id !== activeServerId ||
              !settingsDialog.open ||
              !serverSettingsEditing ||
              clearServerPasswordInput.checked
            )
              return;
            serverPasswordInput.value =
              typeof revealed?.password === "string" ? revealed.password : "";
            serverPasswordLoadedFromStore = true;
          }
          if (generation === serverPasswordRequestGeneration)
            setServerPasswordVisible(true);
        } catch {
          if (generation === serverPasswordRequestGeneration)
            setServerSettingsStatus(
              "Das gespeicherte Passwort kann nicht angezeigt werden. Bitte trage es erneut ein.",
              "error",
            );
        } finally {
          if (generation === serverPasswordRequestGeneration)
            serverPasswordVisibility.disabled =
              !serverSettingsEditing || clearServerPasswordInput.checked;
        }
      });
      document
        .querySelector("#server-moderator-id")
        .addEventListener("input", updateModeratorMountpoint);
      document
        .querySelector("#server-connection-toggle")
        .addEventListener("click", () => {
          const expanded =
            document
              .querySelector("#server-connection-toggle")
              .getAttribute("aria-expanded") === "true";
          setServerConnectionExpanded(!expanded);
        });
      document
        .querySelectorAll("[data-settings-tab]")
        .forEach((tab, index, tabs) => {
          tab.addEventListener("click", () =>
            activateSettingsTab(tab.dataset.settingsTab),
          );
          tab.addEventListener("keydown", (event) => {
            let nextIndex;
            if (event.key === "ArrowRight")
              nextIndex = (index + 1) % tabs.length;
            else if (event.key === "ArrowLeft")
              nextIndex = (index - 1 + tabs.length) % tabs.length;
            else if (event.key === "Home") nextIndex = 0;
            else if (event.key === "End") nextIndex = tabs.length - 1;
            else return;
            event.preventDefault();
            activateSettingsTab(tabs[nextIndex].dataset.settingsTab, true);
          });
        });
      themeSettingsButton.addEventListener("click", () => {
        settingsDialog.showModal();
        activateSettingsTab(activeSettingsTab);
        themeSettingsButton.setAttribute("aria-expanded", "true");
        dependencies.help.markInactive();
        void loadServerSettings();
      });
      serverProfileSelect.addEventListener("change", async () => {
        const id = serverProfileSelect.value;
        if (!id) return;
        try {
          const result = await window.mischwerk.selectServerSettings(id);
          serverProfiles = result.profiles || [];
          activeServerId = result.activeServerId || "";
          renderServerProfileOptions();
          const selected =
            serverProfiles.find((profile) => profile.id === activeServerId) ||
            {};
          fillServerSettings(selected);
          await dependencies.show.refreshAvailability(
            selected,
          );
          setServerSettingsStatus(
            selected.isBuiltIn
              ? hasModeratorAccess(selected)
                ? "Persönlicher Moderatorenzugang geschützt gespeichert."
                : "Bitte richte deinen persönlichen Moderatorenzugang ein."
              : `„${selected.name}“ ausgewählt.`,
          );
        } catch (error) {
          setServerSettingsStatus(
            error.message || "Der Sendeserver konnte nicht ausgewählt werden.",
            "error",
          );
        }
      });
      document
        .querySelector("#server-profile-new")
        .addEventListener("click", () => {
          activeServerId = "";
          renderServerProfileOptions();
          fillServerSettings(
            { port: 8000, mountpoint: "/stream", username: "source" },
            { editing: true, expanded: true },
          );
          document.querySelector("#server-name").focus();
          setServerSettingsStatus(
            "Neues Serverprofil: Daten eintragen und speichern.",
          );
        });
      serverProfileAction.addEventListener("click", () => {
        const selected = serverProfiles.find(
          (profile) => profile.id === activeServerId,
        );
        if (!selected) return;
        if (serverSettingsEditing) {
          fillServerSettings(selected, { editing: false, expanded: false });
          setServerSettingsStatus("Änderungen verworfen.");
          return;
        }
        fillServerSettings(selected, { editing: true, expanded: true });
        setServerSettingsStatus(
          selected.isBuiltIn
            ? "Persönlichen SPCast-Moderatorenzugang bearbeiten."
            : `„${selected.name}“ wird bearbeitet.`,
        );
      });
      document
        .querySelector("#settings-close")
        .addEventListener("click", () => settingsDialog.close());
      settingsDialog.addEventListener("close", () => {
        themeSettingsButton.setAttribute("aria-expanded", "false");
        dependencies.help.markInactive();
        resetServerPasswordVisibility(true);
      });
      settingsDialog.addEventListener("click", (event) => {
        if (event.target === settingsDialog) settingsDialog.close();
      });
      dependencies.appearance.renderThemeOptions();
      document.querySelectorAll("[data-theme-choice]").forEach((option) => {
        option.addEventListener("click", () => {
          dependencies.appearance.setTheme(option.dataset.themeChoice);
        });
      });
      document.querySelectorAll("[data-mode-choice]").forEach((option) => {
        option.addEventListener("click", () =>
          dependencies.appearance.setMode(option.dataset.modeChoice),
        );
      });
      clearServerPasswordInput.addEventListener("change", () => {
        resetServerPasswordVisibility();
        serverPasswordInput.disabled = clearServerPasswordInput.checked;
        serverPasswordInput.required =
          !clearServerPasswordInput.checked &&
          serverSettingsForm.dataset.builtIn === "true" &&
          !serverProfiles.find((profile) => profile.id === activeServerId)
            ?.hasPassword;
        if (clearServerPasswordInput.checked) serverPasswordInput.value = "";
        document.querySelector("#saved-password-hint").textContent =
          clearServerPasswordInput.checked
            ? "Das gespeicherte Passwort wird beim Speichern entfernt."
            : "Ein leeres Feld lässt ein gespeichertes Passwort bestehen.";
      });
      serverSettingsForm.addEventListener("submit", async (event) => {
        event.preventDefault();
        if (!serverSettingsEditing) {
          setServerSettingsStatus(
            "Wähle zuerst „Bearbeiten“, um Serverdaten zu ändern.",
            "error",
          );
          return;
        }
        const saveButton = serverSettingsForm.querySelector(".settings-save");
        if (activeServerId === "default" && !document.querySelector("#server-moderator-id").value) {
          setServerSettingsStatus("Der Inhaber muss zuerst dein MischWerk-Sendeziel in der Verwaltung einrichten.", "error");
          return;
        }
        saveButton.disabled = true;
        setServerSettingsStatus("Serverdaten werden gespeichert …");
        try {
          const settings = await window.mischwerk.saveServerSettings({
            id: activeServerId,
            name: document.querySelector("#server-name").value,
            host: document.querySelector("#server-host").value,
            port: document.querySelector("#server-port").value,
            mountpoint: document.querySelector("#server-mount").value,
            moderatorId: document.querySelector("#server-moderator-id").value,
            username: document.querySelector("#server-username").value,
            password: serverPasswordInput.value,
            clearPassword: clearServerPasswordInput.checked,
            tls: document.querySelector("#server-tls").checked,
            isPublic: document.querySelector("#server-public").checked,
          });
          let cloudSaveError = "";
          try {
            await window.mischwerk.saveCloudProfile({
              preferences: dependencies.appearance.currentCloudPreferences(),
              queue: dependencies.queue.currentCloudQueue(),
            });
          } catch (error) {
            cloudSaveError =
              error.message || "Unbekannter Fehler beim Firebase-Abgleich.";
          }
          serverProfiles = settings.profiles || [];
          activeServerId = settings.activeServerId || "";
          renderServerProfileOptions();
          const activeSettings =
            serverProfiles.find((profile) => profile.id === activeServerId) ||
            {};
          fillServerSettings(activeSettings);
          serverPasswordInput.placeholder = activeSettings.hasPassword
            ? "Passwort gespeichert"
            : "Noch kein Passwort gespeichert";
          document.querySelector("#saved-password-hint").textContent =
            activeSettings.hasPassword
              ? "Passwort gespeichert. Leer lassen, um es beizubehalten."
              : "Noch kein Passwort gespeichert.";
          setServerSettingsStatus(
            cloudSaveError
              ? `Lokal gespeichert. Firebase-Abgleich fehlgeschlagen: ${cloudSaveError}`
              : "Serverdaten und Passwort wurden im Firebase-Profil gespeichert.",
            cloudSaveError ? "error" : "success",
          );
          await dependencies.show.refreshAvailability(
            settings,
          );
        } catch (error) {
          setServerSettingsStatus(
            error.message || "Serverdaten konnten nicht gespeichert werden.",
            "error",
          );
        } finally {
          saveButton.disabled = !serverSettingsEditing;
        }
      });
    }
    return {
      prepare,
      connect,
      activateSettingsTab,
      close() {
        if (settingsDialog.open) settingsDialog.close();
      },
      isOpen: () => settingsDialog.open,
      loadServerSettings,
      markInactive() {
        themeSettingsButton.setAttribute("aria-expanded", "false");
      },
      openOnTab,
      openServerSetupIfNeeded,
    };
  }
  root.MischwerkSettingsPanel = { createSettingsPanel };
})(window);
