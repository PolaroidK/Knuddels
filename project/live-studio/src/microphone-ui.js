(function exposeMicrophoneUi(root, factory) {
  const api = factory(root);
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.MischwerkMicrophoneUi = api;
})(globalThis, (root) => {
  function createMicrophoneUi({ window, document, elements }) {
    let settings = { deviceId: "system-default", volume: 1, ducking: 0.45, voiceProfile: "radio", noiseReduction: "medium", hotkey: "" };
    let devices = [];
    let deviceListLoaded = false;
    let defaultDeviceId = "";
    let speaking = false;
    let talkRequested = false;
    let controlRequested = false;
    let hotkeyRequested = false;
    let commands = Promise.resolve();
    let message = "";
    let errorMessage = "";
    let recordingHotkey = false;
    let pendingModifier = null;
    let activeTab = "device";

    function activateTab(name, focus = false) {
      const tabs = [...elements.dialog.querySelectorAll("[data-microphone-tab]")];
      if (!tabs.some((tab) => tab.dataset.microphoneTab === name)) return;
      if (activeTab === "talk" && name !== "talk" && recordingHotkey) {
        recordingHotkey = false;
        elements.hotkeyHint.textContent = "";
        updateHotkeyUi();
      }
      activeTab = name;
      for (const tab of tabs) {
        const selected = tab.dataset.microphoneTab === name;
        tab.setAttribute("aria-selected", String(selected));
        tab.tabIndex = selected ? 0 : -1;
        document.getElementById(tab.getAttribute("aria-controls")).hidden = !selected;
        if (selected && focus) tab.focus();
      }
      elements.dialog.scrollTop = 0;
    }

    elements.dialog.querySelectorAll("[data-microphone-tab]").forEach((tab, index, tabs) => {
      tab.addEventListener("click", () => activateTab(tab.dataset.microphoneTab));
      tab.addEventListener("keydown", (event) => {
        let next;
        if (event.key === "ArrowRight") next = (index + 1) % tabs.length;
        else if (event.key === "ArrowLeft") next = (index - 1 + tabs.length) % tabs.length;
        else if (event.key === "Home") next = 0;
        else if (event.key === "End") next = tabs.length - 1;
        else return;
        event.preventDefault();
        activateTab(tabs[next].dataset.microphoneTab, true);
      });
    });

    function deviceName(deviceId = settings.deviceId) {
      if (deviceId === "system-default") {
        const current = devices.find((device) => device.id === defaultDeviceId);
        return current ? `Windows-Standardmikrofon · ${current.name}` : deviceListLoaded ? "" : "Windows-Standardmikrofon";
      }
      return devices.find((device) => device.id === deviceId)?.name || "";
    }

    function updateUi() {
      const name = deviceName();
      elements.talkButton.disabled = !settings.deviceId || (deviceListLoaded && !name);
      elements.talkButton.classList.toggle("is-speaking", speaking || talkRequested);
      elements.talkButton.setAttribute("aria-pressed", String(speaking || talkRequested));
      elements.deviceStatus.textContent = errorMessage || (speaking
        ? `Spricht · ${name || "Mikrofon"}`
        : message || (name || (settings.deviceId
          ? (deviceListLoaded ? "Mikrofon nicht verfügbar" : "Mikrofon eingerichtet")
          : "Kein Gerät ausgewählt")));
      elements.deviceStatus.title = errorMessage;
      elements.deviceStatus.closest(".mic-block").classList.toggle("has-error", Boolean(errorMessage));
      elements.deviceStatus.closest(".mic-block").dataset.ready = String(!errorMessage && !elements.talkButton.disabled);
      elements.deviceStatus.title = errorMessage || name;
      elements.talkButton.title = `${errorMessage || (elements.talkButton.disabled ? "Mikrofon nicht verfügbar" : "Mikrofon bereit")} · ${name || "Kein Gerät"} · Zum Sprechen gedrückt halten`;
      elements.talkButton.setAttribute("aria-label", `Sprechen · ${errorMessage || name || "Mikrofon"}`);
    }

    function setStatus(text, state = "") {
      elements.settingsStatus.textContent = text;
      elements.settingsStatus.dataset.state = state;
    }

    function clearError() {
      if (!errorMessage) return;
      errorMessage = "";
      setStatus("Mikrofon bereit.", "success");
    }

    function showError(error, fallback) {
      errorMessage = (error?.message || fallback)
        .replace(/^Error invoking remote method '[^']+':\s*(?:Error:\s*)?/, "");
      setStatus(errorMessage, "error");
      updateUi();
    }

    function updateMeters(microphone = {}) {
      const setMeter = (element, peak) => {
        const db = Number.isFinite(peak) && peak > 0 ? 20 * Math.log10(peak) : -60;
        const percent = Math.max(0, Math.min(100, ((db + 60) / 60) * 100));
        const meter = element.closest('[role="meter"]');
        element.style.width = `${percent}%`;
        meter.setAttribute("aria-valuenow", String(Math.round(percent)));
      };
      setMeter(elements.inputMeter, microphone.inputPeak || 0);
      setMeter(elements.outputMeter, microphone.outputPeak || 0);
      if (elements.inputRms) {
        elements.inputRms.textContent = Number.isFinite(microphone.inputRmsDb) && microphone.inputRmsDb > -85
          ? `${microphone.inputRmsDb.toFixed(1)} dBFS RMS` : "— dBFS RMS";
      }
      if (elements.outputLufs) {
        elements.outputLufs.textContent = microphone.speaking && Number.isFinite(microphone.shortTermLufs) && microphone.shortTermLufs > -85
          ? `${microphone.shortTermLufs.toFixed(1)} LUFS · kurzzeitig` : "— LUFS · kurzzeitig";
      }
    }

    function updateRangeLabels() {
      elements.volumeValue.value = `${elements.volumeInput.value} %`;
      elements.duckingValue.value = `−${elements.duckingInput.value} dB`;
    }

    function formatHotkey(hotkey) {
      return root.MischwerkMicrophoneHotkey.formatHotkey(hotkey);
    }

    function updateHotkeyUi() {
      elements.hotkeyValue.textContent = formatHotkey(settings.hotkey);
      elements.hotkeyRecord.textContent = recordingHotkey ? "Aufnahme abbrechen" : "Hotkey festlegen";
      elements.hotkeyRecord.setAttribute("aria-pressed", String(recordingHotkey));
    }

    async function loadSettings() {
      setStatus("Mikrofon und Einstellungen werden geladen …");
      try {
        settings = await window.mischwerk.getMicrophoneSettings();
        updateHotkeyUi();
        const result = await window.mischwerk.audioCommand({ action: "microphone-devices" });
        devices = result.devices || [];
        defaultDeviceId = result.defaultDeviceId || "";
        deviceListLoaded = true;
        elements.deviceSelect.replaceChildren();
        const placeholder = document.createElement("option");
        placeholder.value = "";
        placeholder.textContent = "Mikrofon deaktiviert";
        const defaultOption = document.createElement("option");
        defaultOption.value = "system-default";
        const defaultDevice = devices.find((device) => device.id === defaultDeviceId);
        defaultOption.textContent = defaultDevice ? `Windows-Standardmikrofon · ${defaultDevice.name}` : "Windows-Standardmikrofon nicht verfügbar";
        elements.deviceSelect.append(defaultOption);
        elements.deviceSelect.append(placeholder);
        for (const device of devices) {
          const option = document.createElement("option");
          option.value = device.id;
          option.textContent = device.name;
          elements.deviceSelect.append(option);
        }
        if (settings.deviceId && settings.deviceId !== "system-default" && !devices.some((device) => device.id === settings.deviceId)) {
          const unavailable = document.createElement("option");
          unavailable.value = settings.deviceId;
          unavailable.textContent = "Gespeichertes Mikrofon nicht verfügbar";
          elements.deviceSelect.append(unavailable);
        }
        elements.deviceSelect.value = settings.deviceId ?? "system-default";
        elements.volumeInput.value = String(Math.round(settings.volume * 100));
        elements.duckingInput.value = String(-root.MischwerkMicrophoneSettings.normalizeDuckingDb(settings));
        elements.voiceProfileInput.value = settings.voiceProfile || "radio";
        elements.noiseReductionInput.value = root.MischwerkMicrophoneSettings.normalizeNoiseReduction(settings.noiseReduction);
        updateRangeLabels();
        const savedDeviceAvailable = Boolean(deviceName());
        setStatus(errorMessage || (devices.length
          ? (savedDeviceAvailable ? settings.deviceId === "system-default" ? "Windows-Standardmikrofon ist bereit." : "Gespeichertes Mikrofon ist bereit." : "Wähle ein Mikrofon und speichere die Einstellungen.")
          : "Kein aktives Mikrofon erkannt. Prüfe den Geräteanschluss und die Windows-Einstellungen."),
        errorMessage || !devices.length ? "error" : "");
        message = "";
        updateUi();
      } catch (error) {
        devices = [];
        showError(error, "Mikrofone konnten nicht geladen werden.");
      }
    }

    function setTalkRequested(pressed, source = "control") {
      if (source === "hotkey") hotkeyRequested = pressed;
      else controlRequested = pressed;
      talkRequested = (controlRequested || hotkeyRequested) && !elements.talkButton.disabled;
      if (elements.dialog.open && source === "hotkey" && !errorMessage) {
        setStatus(pressed ? "Sprechtaste gedrückt · Mikrofon startet …" : "Sprechtaste losgelassen · Mikrofon wird beendet …");
      }
      updateUi();
      commands = commands.catch(() => {}).then(async () => {
        if (talkRequested) {
          if (speaking) return;
          message = "Mikrofon startet …";
          updateUi();
          try {
            await window.mischwerk.audioCommand({ action: "microphone-start" });
            speaking = true;
            message = "";
            clearError();
          } catch (error) {
            speaking = false;
            talkRequested = false;
            controlRequested = false;
            hotkeyRequested = false;
            message = "";
            showError(error, "Mikrofon konnte nicht gestartet werden.");
          }
          if (speaking && elements.dialog.open) setStatus("Mikrofon aktiv · Sprechtaste gedrückt.", "success");
          updateUi();
          return;
        }

        if (!speaking) {
          if (elements.dialog.open && source === "hotkey") {
            if (errorMessage) setStatus(errorMessage, "error");
            else setStatus("Sprechtaste erkannt · Mikrofon bereit.", "success");
          }
          return;
        }

        try {
          await window.mischwerk.audioCommand({ action: "microphone-stop" });
        } catch (error) {
          showError(error, "Mikrofon konnte nicht beendet werden.");
        }
        speaking = false;
        if (elements.dialog.open) {
          const text = source === "hotkey" ? "Sprechtaste erkannt · Mikrofon bereit." : "Mikrofon bereit.";
          setStatus(errorMessage || text, errorMessage ? "error" : "success");
        }
        updateUi();
      });
    }

    elements.hotkeyRecord.addEventListener("click", () => {
      recordingHotkey = !recordingHotkey;
      pendingModifier = null;
      updateHotkeyUi();
      elements.hotkeyHint.textContent = recordingHotkey ? "Taste oder Tastenkombination drücken." : "";
      elements.hotkeyRecord.focus();
    });
    function recordHotkey(hotkey) {
      if (!hotkey) return;
      settings.hotkey = hotkey;
      pendingModifier = null;
      recordingHotkey = false;
      elements.hotkeyHint.textContent = "";
      updateHotkeyUi();
    }
    elements.hotkeyRecord.addEventListener("keydown", (event) => {
      if (!recordingHotkey) return;
      event.preventDefault();
      event.stopPropagation();
      if (event.repeat) return;
      const hotkey = root.MischwerkMicrophoneHotkey.hotkeyFromEvent(event);
      if (!hotkey) {
        elements.hotkeyHint.textContent = "Diese Taste wurde von Windows nicht erkannt.";
        return;
      }
      if (root.MischwerkMicrophoneHotkey.isModifierEvent(event)) {
        pendingModifier = { code: event.code, hotkey };
        return;
      }
      recordHotkey(hotkey);
    });
    elements.hotkeyRecord.addEventListener("keyup", (event) => {
      if (!recordingHotkey) return;
      event.preventDefault();
      event.stopPropagation();
      if (pendingModifier?.code === event.code) recordHotkey(pendingModifier.hotkey);
    });
    elements.hotkeyRecord.addEventListener("blur", () => {
      recordingHotkey = false;
      pendingModifier = null;
      updateHotkeyUi();
    });
    elements.dialog.addEventListener("close", () => {
      recordingHotkey = false;
      pendingModifier = null;
      updateHotkeyUi();
    });
    elements.hotkeyClear.addEventListener("click", () => {
      settings.hotkey = "";
      recordingHotkey = false;
      updateHotkeyUi();
    });

    window.mischwerk.onMicrophoneHotkey(({ pressed }) => {
      if (pressed && recordingHotkey) return;
      setTalkRequested(pressed, "hotkey");
    });
    elements.settingsButton.addEventListener("click", () => {
      elements.dialog.showModal();
      activateTab(activeTab);
      if (!document.querySelector("#settings-panel-microphone")) void loadSettings();
    });
    elements.closeButton.addEventListener("click", () => elements.dialog.close());
    elements.dialog.addEventListener("click", (event) => {
      if (event.target === elements.dialog) elements.dialog.close();
    });
    elements.volumeInput.addEventListener("input", updateRangeLabels);
    elements.duckingInput.addEventListener("input", updateRangeLabels);
    elements.settingsForm.addEventListener("submit", async (event) => {
      event.preventDefault();
      const saveButton = elements.settingsForm.querySelector("button[type=submit]");
      saveButton.disabled = true;
      setStatus("Mikrofoneinstellungen werden gespeichert …");
      try {
        settings = await window.mischwerk.saveMicrophoneSettings({
          deviceId: elements.deviceSelect.value,
          volume: Number(elements.volumeInput.value) / 100,
          duckingDb: -Number(elements.duckingInput.value),
          voiceProfile: elements.voiceProfileInput.value,
          noiseReduction: elements.noiseReductionInput.value,
          hotkey: settings.hotkey,
        });
        await window.mischwerk.audioCommand({ action: "microphone-hotkey" });
        updateHotkeyUi();
        message = "";
        clearError();
        updateUi();
        setStatus("Mikrofoneinstellungen gespeichert.", "success");
        elements.dialog.close();
      } catch (error) {
        setStatus(error.message || "Mikrofoneinstellungen konnten nicht gespeichert werden.", "error");
      } finally {
        saveButton.disabled = false;
      }
    });
    elements.talkButton.addEventListener("pointerdown", (event) => {
      if (event.button !== 0) return;
      event.preventDefault();
      setTalkRequested(true);
    });
    window.addEventListener("pointerup", () => setTalkRequested(false));
    elements.talkButton.addEventListener("pointercancel", () => setTalkRequested(false));
    elements.talkButton.addEventListener("keydown", (event) => {
      if (event.code !== "Space" && event.code !== "Enter") return;
      event.preventDefault();
      setTalkRequested(true);
    });
    window.addEventListener("keyup", (event) => {
      if (event.code === "Space" || event.code === "Enter") setTalkRequested(false);
    });
    window.addEventListener("blur", () => setTalkRequested(false));

    function handleAudioStatus(microphone = {}) {
      speaking = microphone.speaking === true;
      updateMeters(microphone);
      if (!speaking && !talkRequested) message = "";
      if (speaking) clearError();
      updateUi();
    }

    function handleEngineStopped() {
      speaking = false;
      talkRequested = false;
      controlRequested = false;
      hotkeyRequested = false;
      message = "Audiokomponente beendet";
      showError(null, message);
      updateUi();
    }

    return Object.freeze({
      loadSettings,
      clearError,
      handleAudioStatus,
      handleEngineStopped,
      setSettings(nextSettings) {
        settings = nextSettings;
        updateHotkeyUi();
        updateUi();
      },
      showError,
      updateHotkeyUi,
      updateUi,
      updateMeters,
    });
  }

  return { createMicrophoneUi };
});
