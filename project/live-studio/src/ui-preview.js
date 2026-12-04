(function (root) {
  "use strict";

  // Zuständigkeit: preview. Zustand bleibt in dieser Programminstanz.
  function createPreviewPanel(dependencies) {
    let previewStrip, previewTitle, previewTime, activePreviewId;
    async function togglePreview(trackId) {
      if (activePreviewId === trackId) {
        await stopPreview();
        return;
      }
      const track = dependencies.library.getTrackById(trackId);
      if (!track) return;
      activePreviewId = trackId;
      previewTitle.textContent = `${track.title} · ${track.artist}`;
      previewTime.textContent = `00:00 / ${dependencies.shell.formatTime(track.duration)}`;
      previewStrip.hidden = false;
      updatePreviewButtons();
      try {
        await window.mischwerk.audioCommand({ action: "preview", trackId });
      } catch (error) {
        activePreviewId = null;
        previewStrip.hidden = true;
        dependencies.library.setLibraryStatus(
          error.message || "Vorhören nicht verfügbar",
        );
        updatePreviewButtons();
      }
    }

    async function stopPreview() {
      activePreviewId = null;
      previewStrip.hidden = true;
      updatePreviewButtons();
      await window.mischwerk
        .audioCommand({ action: "stop-preview" })
        .catch(() => {});
    }

    function updatePreviewStatus(status) {
      if (!status || !status.trackId || !status.playing) {
        if (activePreviewId) {
          activePreviewId = null;
          previewStrip.hidden = true;
          updatePreviewButtons();
        }
        return;
      }
      activePreviewId = status.trackId;
      const track = dependencies.library.getTrackById(status.trackId);
      previewTitle.textContent = track
        ? `${track.title} · ${track.artist}`
        : "Vorhören";
      previewTime.textContent = `${dependencies.shell.formatTime(status.position)} / ${dependencies.shell.formatTime(status.duration)}`;
      previewStrip.hidden = false;
      updatePreviewButtons();
    }

    function updatePreviewButtons() {
      document.querySelectorAll(".preview-button").forEach((button) => {
        const isActive = button.dataset.previewId === activePreviewId;
        button.textContent = isActive ? "■ Vorhören beenden" : "▶ Vorhören";
        const track = dependencies.library.getTrackById(
          button.dataset.previewId,
        );
        button.setAttribute(
          "aria-label",
          `${isActive ? "Vorhören beenden" : "Vorhören"}: ${track?.title || "Titel"}`,
        );
        button.classList.toggle("is-previewing", isActive);
      });
    }

    async function stopIfMissing(isAvailable) {
      if (activePreviewId && !isAvailable(activePreviewId)) await stopPreview();
    }

    function prepare() {
      previewStrip = document.querySelector("#preview-strip");
      previewTitle = document.querySelector("#preview-title");
      previewTime = document.querySelector("#preview-time");
      activePreviewId = null;
    }
    function connect() {
      document
        .querySelector("#preview-stop")
        .addEventListener("click", stopPreview);
      dependencies.audioEvents.on("status", (message) => updatePreviewStatus(message.preview));
      dependencies.audioEvents.on("engine-stopped", () => {
        activePreviewId = null;
        previewStrip.hidden = true;
        updatePreviewButtons();
      });
    }
    return {
      prepare,
      connect,
      isPreviewing: (trackId) =>
        trackId === undefined ? activePreviewId !== null : activePreviewId === trackId,
      stopIfMissing,
      stopPreview,
      togglePreview,
      updatePreviewButtons,
    };
  }
  root.MischwerkPreviewPanel = { createPreviewPanel };
})(window);
