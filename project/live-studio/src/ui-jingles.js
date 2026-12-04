(function (root) {
  "use strict";

  // Zuständigkeit: jingles. Zustand bleibt in dieser Programminstanz.
  function createJinglesPanel(dependencies) {
    let jingleNowPlaying, jinglePlayingTitle, activeJingleId, monitorMuted = false;
    function showJingleContextMenu(event, track) {
      event.preventDefault();
      document.querySelector(".jingle-context-menu")?.remove();
      const menu = document.createElement("div");
      menu.className = "jingle-context-menu";
      menu.setAttribute("role", "menu");
      menu.style.left = `${Math.min(event.clientX, window.innerWidth - 210)}px`;
      menu.style.top = `${Math.min(event.clientY, window.innerHeight - 105)}px`;
      const queueAction = document.createElement("button");
      queueAction.type = "button";
      queueAction.textContent = "In Warteschlange einreihen";
      queueAction.setAttribute("role", "menuitem");
      queueAction.addEventListener("click", (clickEvent) => {
        clickEvent.stopPropagation();
        menu.remove();
        dependencies.queue.addToQueue(track.id);
      });
      const playAction = document.createElement("button");
      playAction.type = "button";
      playAction.textContent = "Jingle direkt einspielen";
      playAction.setAttribute("role", "menuitem");
      playAction.addEventListener("click", (clickEvent) => {
        clickEvent.stopPropagation();
        menu.remove();
        void toggleJingle(track.id);
      });
      const previewAction = document.createElement("button");
      previewAction.type = "button";
      previewAction.textContent = "Vorhören";
      previewAction.setAttribute("role", "menuitem");
      previewAction.addEventListener("click", (clickEvent) => {
        clickEvent.stopPropagation();
        menu.remove();
        void dependencies.preview.togglePreview(track.id);
      });
      menu.append(queueAction, playAction, previewAction);
      document.body.append(menu);
      const dismiss = (clickEvent) => {
        if (menu.contains(clickEvent.target)) return;
        menu.remove();
        document.removeEventListener("click", dismiss);
      };
      document.addEventListener("click", dismiss);
      menu.addEventListener("keydown", (keyEvent) => {
        if (keyEvent.key === "Escape") menu.remove();
      });
      queueAction.focus();
    }

    async function toggleJingle(trackId) {
      if (dependencies.show.isManaged()) return;
      if (activeJingleId === trackId) {
        await window.mischwerk
          .audioCommand({ action: "jingle-stop" })
          .catch(() => {});
        activeJingleId = null;
        jingleNowPlaying.hidden = true;
        dependencies.library.renderLibrary();
        dependencies.show.refreshMetadata();
        return;
      }
      const jingle = dependencies.library.jingles.get(trackId);
      if (!jingle) return;
      try {
        const result = await window.mischwerk.audioCommand({
          action: "jingle-play",
          trackId,
        });
        dependencies.library.updateTrackLastPlayed(trackId, result.lastPlayed);
        activeJingleId = trackId;
        jinglePlayingTitle.textContent = `${jingle.title} · ${jingle.artist}`;
        jingleNowPlaying.hidden = false;
        dependencies.library.renderLibrary();
        dependencies.show.refreshMetadata();
      } catch (error) {
        dependencies.library.setLibraryStatus(
          error.message || "Der Jingle konnte nicht gestartet werden.",
        );
      }
    }

    function updateJingleStatus(status) {
      if (!status || !status.trackId || !status.playing) {
        const wasPlaying = activeJingleId !== null;
        activeJingleId = null;
        jingleNowPlaying.hidden = true;
        if (wasPlaying && dependencies.library.isCollectionActive("jingles"))
          dependencies.library.renderLibrary();
        if (wasPlaying)
          dependencies.show.refreshMetadata();
        return;
      }
      const changed = activeJingleId !== status.trackId;
      activeJingleId = status.trackId;
      const jingle = dependencies.library.jingles.get(status.trackId);
      jinglePlayingTitle.textContent = jingle
        ? `${jingle.title} · ${jingle.artist}`
        : "Jingle läuft";
      jingleNowPlaying.hidden = false;
      if (changed && dependencies.library.isCollectionActive("jingles"))
        dependencies.library.renderLibrary();
      if (changed) dependencies.show.refreshMetadata();
    }

    async function stopIfMissing(isAvailable) {
      if (!activeJingleId || isAvailable(activeJingleId)) return;
      await window.mischwerk
        .audioCommand({ action: "jingle-stop" })
        .catch(() => {});
      updateJingleStatus({ playing: false });
    }

    function prepare() {
      jingleNowPlaying = document.querySelector("#jingle-now-playing");
      jinglePlayingTitle = document.querySelector("#jingle-playing-title");
      activeJingleId = null;
    }
    function connect() {
      const events = dependencies.audioEvents;
      events.on("status", (message) => updateJingleStatus(message.jingle));
      events.on("jingle-ended", () => updateJingleStatus(null));
      events.on("engine-stopped", () => {
        activeJingleId = null;
        jingleNowPlaying.hidden = true;
      });
      const monitorButton = document.querySelector("#jingle-monitor-mute");
      monitorButton.addEventListener("click", async () => {
        monitorButton.disabled = true;
        try {
          const muted = !monitorMuted;
          await window.mischwerk.audioCommand({ action: "jingle-monitor", muted });
          monitorMuted = muted;
          monitorButton.setAttribute("aria-pressed", String(muted));
          monitorButton.classList.toggle("is-muted", muted);
          const label = muted ? "Jingles lokal hören" : "Jingles lokal stummschalten";
          monitorButton.title = label;
          monitorButton.setAttribute("aria-label", label);
        } catch (error) {
          dependencies.library.setLibraryStatus(error.message || "Die Jingle-Abhöre konnte nicht umgeschaltet werden.");
        } finally {
          monitorButton.disabled = false;
        }
      });
      document.querySelector("#jingle-stop").addEventListener("click", () => {
        if (dependencies.show.isManaged()) return;
        void window.mischwerk
          .audioCommand({ action: "jingle-stop" })
          .catch(() => {});
        activeJingleId = null;
        jingleNowPlaying.hidden = true;
        dependencies.library.renderLibrary();
        dependencies.show.refreshMetadata();
      });
    }
    return {
      prepare,
      connect,
      isAnyPlaying: () => activeJingleId !== null,
      isPlaying: (trackId) => activeJingleId === trackId,
      // Während Intro, Outro oder Übergabe bleibt das direkte Stoppen gesperrt.
      setHeld(held) {
        document.querySelector("#jingle-stop").disabled = held;
      },
      showJingleContextMenu,
      stopIfMissing,
      toggleJingle,
    };
  }
  root.MischwerkJinglesPanel = { createJinglesPanel };
})(window);
