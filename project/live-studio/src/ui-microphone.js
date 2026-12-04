(function (root) {
  "use strict";

  // Zuständigkeit: microphone. Zustand bleibt in dieser Programminstanz.
  function createMicrophonePanel(dependencies) {
    let microphoneDialog,
      microphoneSettingsForm,
      microphoneSettingsStatus,
      microphoneDeviceSelect,
      microphoneSettingsButton,
      microphoneTalkButton,
      microphoneDeviceStatus,
      microphoneVolumeInput,
      microphoneDuckingInput,
      microphoneVoiceProfileInput,
      microphoneNoiseReductionInput,
      microphoneVolumeValue,
      microphoneDuckingValue,
      microphoneInputMeter,
      microphoneOutputMeter,
      microphoneHotkeyRecord,
      microphoneHotkeyClear,
      microphoneHotkeyValue,
      microphoneHotkeyHint,
      microphoneUi;
    async function restoreMicrophoneSettings() {
      let settings;
      try {
        settings = await window.mischwerk.getMicrophoneSettings();
      } catch (error) {
        microphoneUi.showError(error, "Mikrofoneinstellungen prüfen");
        return;
      }
      microphoneUi.setSettings(settings);
      const actions = [];
      if (settings.deviceId) actions.push("microphone-prepare");
      if (settings.hotkey) actions.push("microphone-hotkey");
      let failed = false;
      for (const action of actions) {
        try {
          await window.mischwerk.audioCommand({ action });
        } catch (error) {
          failed = true;
          microphoneUi.showError(error, "Mikrofoneinstellungen prüfen");
        }
      }
      if (!failed) {
        microphoneUi.clearError();
        microphoneUi.updateUi();
      }
    }

    function prepare() {
      microphoneDialog = document.querySelector("#settings-dialog");
      microphoneSettingsForm = document.querySelector(
        "#microphone-settings-form",
      );
      microphoneSettingsStatus = document.querySelector(
        "#microphone-settings-status",
      );
      microphoneDeviceSelect = document.querySelector("#microphone-device");
      microphoneSettingsButton = document.querySelector("#microphone-settings");
      microphoneTalkButton = document.querySelector("#talk-button");
      microphoneDeviceStatus = document.querySelector(
        "#microphone-device-status",
      );
      microphoneVolumeInput = document.querySelector("#microphone-volume");
      microphoneDuckingInput = document.querySelector("#microphone-ducking");
      microphoneVoiceProfileInput = document.querySelector(
        "#microphone-voice-profile",
      );
      microphoneNoiseReductionInput = document.querySelector(
        "#microphone-noise-reduction",
      );
      microphoneVolumeValue = document.querySelector(
        "#microphone-volume-value",
      );
      microphoneDuckingValue = document.querySelector(
        "#microphone-ducking-value",
      );
      microphoneInputMeter = document.querySelector("#microphone-input-meter");
      microphoneOutputMeter = document.querySelector(
        "#microphone-output-meter",
      );
      microphoneHotkeyRecord = document.querySelector(
        "#microphone-hotkey-record",
      );
      microphoneHotkeyClear = document.querySelector(
        "#microphone-hotkey-clear",
      );
      microphoneHotkeyValue = document.querySelector(
        "#microphone-hotkey-value",
      );
      microphoneHotkeyHint = document.querySelector("#microphone-hotkey-hint");
      microphoneUi = window.MischwerkMicrophoneUi.createMicrophoneUi({
        window,
        document,
        elements: {
          dialog: microphoneDialog,
          settingsForm: microphoneSettingsForm,
          settingsStatus: microphoneSettingsStatus,
          deviceSelect: microphoneDeviceSelect,
          settingsButton: microphoneSettingsButton,
          talkButton: microphoneTalkButton,
          deviceStatus: microphoneDeviceStatus,
          volumeInput: microphoneVolumeInput,
          duckingInput: microphoneDuckingInput,
          voiceProfileInput: microphoneVoiceProfileInput,
          noiseReductionInput: microphoneNoiseReductionInput,
          volumeValue: microphoneVolumeValue,
          duckingValue: microphoneDuckingValue,
          inputMeter: microphoneInputMeter,
          outputMeter: microphoneOutputMeter,
          inputRms: document.querySelector("#microphone-input-rms"),
          outputLufs: document.querySelector("#microphone-output-lufs"),
          hotkeyRecord: microphoneHotkeyRecord,
          hotkeyClear: microphoneHotkeyClear,
          hotkeyValue: microphoneHotkeyValue,
          hotkeyHint: microphoneHotkeyHint,
          closeButton: document.querySelector("#settings-close"),
        },
      });
    }
    function connect() {
      dependencies.audioEvents.on("status", (message) => {
        if (message.microphone) microphoneUi.handleAudioStatus(message.microphone);
      });
      dependencies.audioEvents.on("engine-stopped", () => microphoneUi.handleEngineStopped());
    }
    return {
      prepare,
      connect,
      loadSettings: () => microphoneUi.loadSettings(),
      restoreMicrophoneSettings,
      stop: () =>
        window.mischwerk.audioCommand({ action: "microphone-stop" }).catch(() => {}),
    };
  }
  root.MischwerkMicrophonePanel = { createMicrophonePanel };
})(window);
