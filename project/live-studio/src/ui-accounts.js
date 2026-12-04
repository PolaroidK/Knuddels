(function (root) {
  "use strict";

  // Zuständigkeit: accounts. Zustand bleibt in dieser Programminstanz.
  function createAccountsPanel(dependencies) {
    let cloudAccountStatus,
      cloudAuthForm,
      cloudNameForm,
      cloudNameFirst,
      cloudNameLast,
      cloudProfileActions,
      cloudEmailInput,
      cloudPasswordInput,
      accountChip,
      accountMenu,
      accountDialog,
      accountSettingsButton,
      signOutButton,
      authGate,
      authGateForm,
      authGateStatus,
      authGateEmail,
      authGatePassword,
      authenticatedAppStarting,
      signingOut,
      activeProfileId;
    // Verspätete Bibliotheksabschlüsse eines früheren Kontos dürfen nichts mehr übernehmen.
    let profileStart = 0;
    async function initializeProfiles(status) {
      try {
        const appShell = document.querySelector("#app-shell");
        appShell.hidden = true;
        appShell.inert = true;
        const registry = await window.mischwerk.getProfiles();
        activeProfileId = registry.activeProfileId;
        const currentStart = ++profileStart;
        // Die Bibliothek liest im Hintergrund ein; die Anmeldung wartet nur auf das Kontoprofil.
        const collectionsReady = dependencies.session.prepareProfile();
        let accountProfile = await window.mischwerk.loadCloudProfile();
        if (!accountProfile) {
          await collectionsReady;
          await window.mischwerk.saveCloudProfile({
            preferences: dependencies.appearance.currentCloudPreferences(),
            queue: dependencies.queue.currentCloudQueue(),
          });
          accountProfile = await window.mischwerk.loadCloudProfile();
        }
        if (accountProfile) applyCloudPreferences(accountProfile);
        await Promise.all([
          dependencies.settings.loadServerSettings({ openSetupIfNeeded: false }),
          initializeCloudAccount({ required: true, status }),
        ]);
        // Warteschlange und Sendevorbereitung brauchen die eingelesenen Titel und Jingles.
        void collectionsReady.then(async () => {
          if (currentStart !== profileStart) return;
          if (accountProfile) applyCloudQueue(accountProfile);
          await dependencies.show.refreshPreparation();
        }).catch((error) => {
          if (currentStart === profileStart)
            dependencies.library.setLibraryStatus(error.message || "Warteschlange und Sendevorbereitung konnten nicht geladen werden.");
        });
        authGate.hidden = true;
        appShell.hidden = false;
        appShell.inert = false;
        window.dispatchEvent(new Event("resize"));
        document.querySelector("#account-chip").focus();
        dependencies.settings.openServerSetupIfNeeded();
        void dependencies.microphone.restoreMicrophoneSettings();
      } catch (error) {
        authGate.hidden = false;
        const appShell = document.querySelector("#app-shell");
        appShell.hidden = true;
        appShell.inert = true;
        for (const dialog of appShell.querySelectorAll("dialog[open]")) dialog.close();
        authGateForm.hidden = false;
        authGateStatus.textContent =
          error.message || "Das Sendemast-Profil konnte nicht geladen werden.";
        authGateStatus.dataset.error = "true";
        document.querySelector("#auth-gate-retry").hidden = false;
        authGateStatus.focus();
        authenticatedAppStarting = null;
      }
    }

    async function startAuthenticatedApp(status) {
      if (authenticatedAppStarting) return authenticatedAppStarting;
      authenticatedAppStarting = initializeProfiles(status);
      return authenticatedAppStarting;
    }

    async function checkInitialAuthentication() {
      const retry = document.querySelector("#auth-gate-retry");
      retry.hidden = true;
      authGateStatus.removeAttribute("data-error");
      try {
        const status = await window.mischwerk.getCloudStatus();
        if (!status.configured) {
          authGateForm.hidden = true;
          authGateStatus.textContent =
            "Die Firebase-Anmeldung ist in dieser Installation nicht eingerichtet. Bitte installiere eine aktuelle Version.";
          return;
        }
        if (!status.signedIn) {
          authGateForm.hidden = false;
          authGateStatus.textContent =
            "Melde dich mit deinem Firebase-Konto an, um den Sendemast zu verwenden.";
          authGateEmail.focus();
          return;
        }
        authGateStatus.textContent =
          "Firebase-Konto erkannt. Das zugehörige Profil wird geladen …";
        await startAuthenticatedApp(status);
      } catch (error) {
        authGateForm.hidden = false;
        authGateStatus.textContent =
          error.message ||
          "Die Firebase-Anmeldung konnte nicht geprüft werden.";
        authGateStatus.dataset.error = "true";
        retry.hidden = false;
        authGateStatus.focus();
      }
    }

    function applyCloudPreferences(result) {
      dependencies.appearance.setTheme(result.preferences.theme);
      dependencies.appearance.setMode(result.preferences.mode);
      dependencies.crossfade.applyCloudPreferences(result.preferences);
    }

    function applyCloudQueue(result) {
      if (Array.isArray(result.queueEntries)) {
        const localIdsByKey = new Map([
          ...dependencies.library.tracks.values(), ...dependencies.library.jingles.values(),
        ].filter(track => track.cloudKey).map(track => [track.cloudKey, track.id]));
        result = { ...result, ...root.MischwerkCloudQueueResolution.resolveCloudQueueIds(result.queueEntries, localIdsByKey) };
      }
      if (
        result.queueRestored &&
        !dependencies.queue.wishQueue.prefersLocalQueue &&
        !dependencies.queue.wishQueue.pending
      ) {
        dependencies.queue.wishQueue.replace(result.queue);
        dependencies.queue.queueChanged();
      }
      cloudAccountStatus.textContent = result.queueRestored
        ? "Profil geladen."
        : `Firebase-Profil geladen. ${result.unmatchedQueueCount} Warteschlangentitel fehlen in den ausgewählten Ordnern.`;
    }

    function setCloudAccountState(configured, signedIn) {
      cloudAuthForm.hidden = !configured || signedIn;
      cloudNameForm.hidden = !configured || !signedIn;
      cloudProfileActions.hidden = !configured || !signedIn;
      accountChip.disabled = !signedIn;
      if (!signedIn) closeAccountMenu();
      if (!signedIn) dependencies.wishes.setIdentity("");
    }

    function closeAccountMenu() {
      if (accountMenu.matches(":popover-open")) accountMenu.hidePopover();
    }

    function positionAccountMenu() {
      const anchor = accountChip.getBoundingClientRect();
      const width = Math.min(300, window.innerWidth - 32);
      accountMenu.style.width = `${width}px`;
      accountMenu.style.left = `${Math.max(16, Math.min(anchor.left, window.innerWidth - width - 16))}px`;
      const height = accountMenu.getBoundingClientRect().height;
      accountMenu.style.top = `${Math.max(16, Math.min(anchor.bottom + 8, window.innerHeight - height - 16))}px`;
    }

    function openAccountSettings() {
      closeAccountMenu();
      if (accountChip.disabled || signingOut) return;
      if (!accountDialog.open) accountDialog.showModal();
      (cloudNameForm.hidden
        ? document.querySelector("#account-close")
        : cloudNameFirst
      ).focus();
    }

    function splitAccountName(displayName, email = "") {
      const name = String(displayName || "")
        .trim()
        .replace(/\s+/g, " ");
      if (name) {
        const [firstName, ...lastNames] = name.split(" ");
        if (lastNames.length)
          return {
            firstName,
            lastName: lastNames.join(" "),
            initials:
              `${firstName[0] || ""}${lastNames.join(" ")[0] || ""}`.toLocaleUpperCase(
                "de-DE",
              ),
            displayName: name,
          };
      }
      const parts = String(email)
        .split("@")[0]
        .split(/[._-]+/)
        .filter(Boolean);
      const fallback = name || parts.join(" ") || "Konto";
      const words = fallback.split(/\s+/).filter(Boolean);
      const initials =
        `${words[0][0]}${words[1]?.[0] || words[0][1] || ""}`.toLocaleUpperCase(
          "de-DE",
        );
      return { firstName: name, lastName: "", initials, displayName: name };
    }

    async function initializeCloudAccount({ required = false, status: loadedStatus } = {}) {
      try {
        const status = loadedStatus || await window.mischwerk.getCloudStatus();
        if (required && (!status.configured || !status.signedIn))
          throw new Error("Die Firebase-Anmeldung ist nicht mehr gültig. Bitte melde dich erneut an.");
        dependencies.show.setIdentity(
          status.signedIn ? status.uid : "",
          status.displayName,
        );
        dependencies.wishes.setIdentity(status.signedIn ? status.uid : "");
        setCloudAccountState(status.configured, status.signedIn);
        const accountInitials = document.querySelector("#account-initials");
        const identity = splitAccountName(status.displayName, status.email);
        cloudEmailInput.value = status.signedIn ? status.email || "" : "";
        document.querySelector("#account-menu-name").textContent =
          status.signedIn ? identity.displayName || "MischWerk-Konto" : "";
        document.querySelector("#account-menu-email").textContent =
          status.signedIn ? status.email || "" : "";
        if (status.signedIn) {
          cloudNameFirst.value = identity.firstName;
          cloudNameLast.value = identity.lastName;
          accountInitials.textContent = identity.initials;
          accountChip.classList.remove("is-hidden");
          accountChip.setAttribute("aria-hidden", "false");
          accountChip.title = `Kontomenü öffnen · ${identity.displayName || status.email || "MischWerk-Konto"}`;
        } else {
          cloudNameFirst.value = "";
          cloudNameLast.value = "";
          accountInitials.textContent = "";
          accountChip.title = "Kontomenü öffnen";
          accountChip.classList.add("is-hidden");
          accountChip.setAttribute("aria-hidden", "true");
        }
        if (!status.configured) {
          cloudAccountStatus.textContent =
            "Die feste Mischwerk-Cloud ist in dieser Installation nicht verfügbar. Bitte installiere eine aktuelle Version.";
          return;
        }
        cloudAccountStatus.textContent = status.signedIn
          ? status.cloudEncryptionReady === false
            ? `Angemeldet als ${status.email || "Mischwerk-Konto"} · bitte einmal abmelden und erneut anmelden, um die verschlüsselte Serversynchronisierung einzurichten.`
            : `Angemeldet als ${status.email || "Mischwerk-Konto"}`
          : "Melde dich mit deinem Mischwerk-Konto an.";
      } catch (error) {
        setCloudAccountState(false, false);
        cloudNameFirst.value = "";
        cloudNameLast.value = "";
        document.querySelector("#account-chip").classList.add("is-hidden");
        document
          .querySelector("#account-chip")
          .setAttribute("aria-hidden", "true");
        cloudAccountStatus.textContent =
          error.message || "Cloudkonto konnte nicht geprüft werden.";
        if (required) throw error;
      }
    }

    async function runCloudAccountAction(message, operation) {
      if (signingOut) return null;
      const buttons = [
        ...cloudAuthForm.querySelectorAll("button"),
        ...cloudNameForm.querySelectorAll("button"),
        ...cloudProfileActions.querySelectorAll("button"),
        signOutButton,
      ];
      buttons.forEach((item) => {
        item.disabled = true;
      });
      cloudAccountStatus.textContent = message;
      try {
        const result = await operation();
        await initializeCloudAccount();
        return result;
      } catch (error) {
        cloudAccountStatus.textContent =
          error.message || "Die Cloudaktion ist fehlgeschlagen.";
        return null;
      } finally {
        buttons.forEach((item) => {
          item.disabled = false;
        });
      }
    }

    function prepare() {
      cloudAccountStatus = document.querySelector("#cloud-account-status");
      cloudAuthForm = document.querySelector("#cloud-auth-form");
      cloudNameForm = document.querySelector("#cloud-name-form");
      cloudNameFirst = document.querySelector("#cloud-first-name");
      cloudNameLast = document.querySelector("#cloud-last-name");
      cloudProfileActions = document.querySelector("#cloud-profile-actions");
      cloudEmailInput = document.querySelector("#cloud-email");
      cloudPasswordInput = document.querySelector("#cloud-password");
      accountChip = document.querySelector("#account-chip");
      accountMenu = document.querySelector("#account-menu");
      accountDialog = document.querySelector("#account-dialog");
      accountSettingsButton = document.querySelector("#account-settings-open");
      signOutButton = document.querySelector("#cloud-sign-out");
      authGate = document.querySelector("#auth-gate");
      authGateForm = document.querySelector("#auth-gate-form");
      authGateStatus = document.querySelector("#auth-gate-status");
      authGateEmail = document.querySelector("#auth-gate-email");
      authGatePassword = document.querySelector("#auth-gate-password");
      authenticatedAppStarting = null;
      signingOut = false;
      activeProfileId = "default";
    }
    function connect() {
      document.querySelector("#auth-gate-retry").addEventListener("click", () => {
        if (!authenticatedAppStarting) void checkInitialAuthentication();
      });
      accountMenu.addEventListener("beforetoggle", (event) => {
        accountChip.setAttribute(
          "aria-expanded",
          String(event.newState === "open"),
        );
        if (event.newState === "open") positionAccountMenu();
      });
      accountMenu.addEventListener("toggle", (event) => {
        accountChip.setAttribute(
          "aria-expanded",
          String(event.newState === "open"),
        );
        if (event.newState === "open") positionAccountMenu();
      });
      accountMenu.addEventListener("keydown", (event) => {
        const items = [
          ...accountMenu.querySelectorAll('[role="menuitem"]'),
        ].filter((item) => !item.disabled);
        const index = items.indexOf(document.activeElement);
        let next;
        if (event.key === "ArrowDown") next = (index + 1) % items.length;
        else if (event.key === "ArrowUp")
          next = (index - 1 + items.length) % items.length;
        else if (event.key === "Home") next = 0;
        else if (event.key === "End") next = items.length - 1;
        else if (event.key === "Escape") {
          event.preventDefault();
          closeAccountMenu();
          accountChip.focus();
          return;
        } else if (event.key === "Tab") {
          closeAccountMenu();
          return;
        } else return;
        event.preventDefault();
        items[next]?.focus();
      });
      accountChip.addEventListener("keydown", (event) => {
        if (accountChip.disabled) return;
        if (!["ArrowDown", "ArrowUp"].includes(event.key)) return;
        event.preventDefault();
        if (!accountMenu.matches(":popover-open"))
          accountMenu.showPopover({ source: accountChip });
        const items = [...accountMenu.querySelectorAll('[role="menuitem"]')];
        (event.key === "ArrowUp" ? items.at(-1) : items[0])?.focus();
      });
      window.addEventListener("resize", () => {
        if (accountMenu.matches(":popover-open")) positionAccountMenu();
      });
      accountSettingsButton.addEventListener("click", openAccountSettings);
      document
        .querySelector("#account-close")
        .addEventListener("click", () => accountDialog.close());
      accountDialog.addEventListener("click", (event) => {
        if (event.target === accountDialog && !signingOut)
          accountDialog.close();
      });
      accountDialog.addEventListener("cancel", (event) => {
        if (signingOut) event.preventDefault();
      });
      accountDialog.addEventListener("close", () => {
        cloudPasswordInput.value = "";
        if (!authGate.hidden || dependencies.help.isGuidedTourOpen()) return;
        accountChip.focus();
      });
      cloudAuthForm.addEventListener("submit", async (event) => {
        event.preventDefault();
        const result = await runCloudAccountAction("Anmeldung läuft …", () =>
          window.mischwerk.signInCloudAccount({
            email: cloudEmailInput.value,
            password: cloudPasswordInput.value,
          }),
        );
        if (result) cloudPasswordInput.value = "";
      });
      authGateForm.addEventListener("submit", async (event) => {
        event.preventDefault();
        if (!authGateForm.reportValidity()) return;
        const submitButton = document.querySelector("#auth-gate-sign-in");
        submitButton.disabled = true;
        authGateStatus.textContent = "Anmeldung läuft …";
        authGateStatus.removeAttribute("data-error");
        try {
          await window.mischwerk.signInCloudAccount({
            email: authGateEmail.value,
            password: authGatePassword.value,
          });
          authGatePassword.value = "";
          authGateStatus.textContent =
            "Anmeldung erfolgreich. Das Firebase-Profil wird geladen …";
          await startAuthenticatedApp();
        } catch (error) {
          authGateStatus.textContent =
            error.message || "Anmeldung fehlgeschlagen.";
          authGateStatus.dataset.error = "true";
        } finally {
          submitButton.disabled = false;
        }
      });
      document
        .querySelector("#auth-gate-password-reset")
        .addEventListener("click", async () => {
          if (!authGateEmail.value.trim()) {
            authGateStatus.textContent = "Gib zuerst deine E-Mail-Adresse ein.";
            authGateEmail.focus();
            return;
          }
          const resetButton = document.querySelector(
            "#auth-gate-password-reset",
          );
          resetButton.disabled = true;
          authGateStatus.textContent =
            "E-Mail zum Zurücksetzen wird angefordert …";
          try {
            await window.mischwerk.resetCloudPassword(authGateEmail.value);
            authGateStatus.textContent =
              "Wenn ein Konto existiert, wurde eine E-Mail zum Zurücksetzen angefordert.";
          } catch (error) {
            authGateStatus.textContent =
              error.message || "Die E-Mail konnte nicht angefordert werden.";
            authGateStatus.dataset.error = "true";
          } finally {
            resetButton.disabled = false;
          }
        });
      cloudNameForm.addEventListener("submit", async (event) => {
        event.preventDefault();
        const result = await runCloudAccountAction(
          "Name wird mit dem MischWerk-Konto synchronisiert …",
          () =>
            window.mischwerk.updateCloudAccountName({
              firstName: cloudNameFirst.value,
              lastName: cloudNameLast.value,
            }),
        );
        if (result)
          cloudAccountStatus.textContent =
            "Name und Initialen wurden im MischWerk-Konto gespeichert.";
      });
      document
        .querySelector("#cloud-password-reset")
        .addEventListener("click", async () => {
          const result = await runCloudAccountAction(
            "E-Mail zum Zurücksetzen wird angefordert …",
            async () => {
              await window.mischwerk.resetCloudPassword(cloudEmailInput.value);
              return true;
            },
          );
          if (result)
            cloudAccountStatus.textContent =
              "Wenn ein Konto existiert, wurde eine E-Mail zum Zurücksetzen angefordert.";
        });
      signOutButton.addEventListener("click", async () => {
        if (signingOut) return;
        signingOut = true;
        closeAccountMenu();
        const appShell = document.querySelector("#app-shell");
        const buttons = [
          ...accountDialog.querySelectorAll("button"),
          signOutButton,
        ];
        try {
          if (
            ["live", "connecting", "reconnecting"].includes(
              dependencies.show.broadcastState(),
            ) ||
            dependencies.show.isManaged()
          ) {
            const confirmed = await dependencies.shell.confirmWithMischwerk({
              title: "Während der Sendung abmelden?",
              message:
                "Beim Abmelden wird die Übertragung sofort beendet. Für ein vollständiges Ausspielen mit Outro wähle zuerst „Sendung beenden“. Möchtest du dich jetzt abmelden?",
              acceptLabel: "Abmelden und sofort beenden",
            });
            if (!confirmed) {
              accountChip.focus();
              return;
            }
          }
          buttons.forEach((button) => {
            button.disabled = true;
          });
          dependencies.wishes.wishActions.setIdentity("");
          appShell.inert = true;
          if (!accountDialog.open) accountDialog.showModal();
          cloudAccountStatus.textContent =
            "Kontoprofil wird gesichert und du wirst abgemeldet …";
          let logoutWarning = "";
          await dependencies.queue.whenSaved();
          try {
            await window.mischwerk.saveCloudProfile({
              preferences: dependencies.appearance.currentCloudPreferences(),
              queue: dependencies.queue.currentCloudQueue(),
            });
          } catch (error) {
            logoutWarning = `Das Firebase-Profil konnte nicht gesichert werden: ${error.message || "unbekannter Fehler"}.`;
          }
          await dependencies.session.stopActivity();
          await dependencies.queue.whenSaved();
          await window.mischwerk.signOutCloudAccount();
          dependencies.session.clearAccount();
          setCloudAccountState(true, false);
          cloudPasswordInput.value = "";
          cloudEmailInput.value = "";
          cloudNameFirst.value = "";
          cloudNameLast.value = "";
          document.querySelector("#account-initials").textContent = "";
          document.querySelector("#account-menu-name").textContent = "";
          document.querySelector("#account-menu-email").textContent = "";
          accountChip.classList.add("is-hidden");
          accountChip.setAttribute("aria-hidden", "true");
          if (accountDialog.open) accountDialog.close();
          dependencies.settings.close();
          appShell.hidden = true;
          authGate.hidden = false;
          authGateForm.hidden = false;
          authGatePassword.value = "";
          authGateEmail.value = "";
          authGateStatus.textContent = logoutWarning
            ? `Du wurdest abgemeldet. ${logoutWarning} Melde dich erneut an, um den Sendemast zu verwenden.`
            : "Du wurdest abgemeldet. Ein anderer DJ kann sich jetzt mit seinem eigenen Konto anmelden.";
          authenticatedAppStarting = null;
          profileStart += 1;
          authGateEmail.focus();
        } catch (error) {
          cloudAccountStatus.textContent =
            error.message ||
            "Abmeldung fehlgeschlagen. Bitte versuche es erneut.";
        } finally {
          appShell.inert = appShell.hidden;
          buttons.forEach((button) => {
            button.disabled = false;
          });
          signingOut = false;
        }
      });
      document
        .querySelector("#cloud-save-profile")
        .addEventListener("click", async () => {
          const result = await runCloudAccountAction(
            "Firebase-Profil wird gesichert …",
            () =>
              window.mischwerk.saveCloudProfile({
                preferences: dependencies.appearance.currentCloudPreferences(),
                queue: dependencies.queue.currentCloudQueue(),
              }),
          );
          if (result)
            cloudAccountStatus.textContent = `Firebase-Profil mit ${dependencies.queue.queue.length} Warteschlangentiteln wurde gesichert.`;
        });
    }
    return {
      prepare,
      connect,
      checkInitialAuthentication,
      initializeCloudAccount,
      isSigningOut: () => signingOut,
      profileId: () => activeProfileId,
    };
  }
  root.MischwerkAccountsPanel = { createAccountsPanel };
})(window);
