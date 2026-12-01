(function (root) {
  "use strict";

  // Zuständigkeit: queue. Zustand bleibt in dieser Programminstanz.
  function createQueuePanel(dependencies) {
    let queueList,
      queueCount,
      queueSummaryLabel,
      clearQueueButton,
      wishQueue,
      queue,
      LIBRARY_TRACK_DRAG_TYPE,
      QUEUE_ITEM_DRAG_TYPE,
      queueReady,
      queueSaveChain,
      queueSaveRevision,
      prioritizedQueueHead;
    function prioritizeQueueHead() {
      const trackId = queue[0] || null;
      if (trackId === prioritizedQueueHead) return;
      prioritizedQueueHead = trackId;
      if (trackId) {
        void window.mischwerk
          .audioCommand({ action: "analysis-prioritize", trackId, waitMs: 0 })
          .catch(() => {});
      }
    }

    function addToQueue(trackId) {
      if (!dependencies.library.getTrackById(trackId)) return;
      if (queue.length >= 1000) {
        dependencies.library.setLibraryStatus(
          "Die Warteschlange enthält bereits 1.000 Titel.",
        );
        return;
      }
      wishQueue.insert([trackId]);
      if (dependencies.preview.isPreviewing(trackId))
        void dependencies.preview.stopPreview();
      queueChanged();
    }

    function moveQueueItem(fromIndex, toIndex) {
      if (
        toIndex < 0 ||
        toIndex >= queue.length ||
        fromIndex < 0 ||
        fromIndex >= queue.length
      )
        return;
      const entry = wishQueue.entries[fromIndex];
      if (entry?.wishId) return;
      wishQueue.move(fromIndex, toIndex);
      queueChanged();
    }

    function queueDropIndex(event) {
      const target = event.target.closest(".queue-row");
      if (!target) return queue.length;
      const index = Number(target.dataset.queueIndex);
      const bounds = target.getBoundingClientRect();
      return index + (event.clientY > bounds.top + bounds.height / 2 ? 1 : 0);
    }

    function clearQueueDropTarget() {
      queueList.classList.remove("is-drop-target");
      queueList
        .querySelectorAll(".is-drop-target")
        .forEach((row) => row.classList.remove("is-drop-target"));
    }

    function renderQueue() {
      dependencies.wishes.renderWishes();
      const scroll = [queueList.scrollLeft, queueList.scrollTop];
      queueList.replaceChildren();
      queueCount.textContent = `${queue.length} Titel`;
      const queuedTracks = queue
        .map((trackId) => dependencies.library.getTrackById(trackId))
        .filter(Boolean);
      const totalSeconds = queuedTracks.reduce(
        (total, track) =>
          total + (Number.isFinite(track.duration) ? track.duration : 0),
        0,
      );
      queueSummaryLabel.textContent = `${queue.length} Titel · Gesamtdauer: ${dependencies.shell.formatTotalDuration(totalSeconds)}`;
      clearQueueButton.disabled =
        queue.length === 0 || dependencies.wishes.actionState().pending;
      if (!queue.length) {
        const empty = document.createElement("div");
        empty.className = "queue-empty";
        empty.innerHTML =
          "<strong>Titel über die Musikbibliothek hinzufügen</strong>";
        queueList.append(empty);
        return;
      }

      queue.forEach((trackId, index) => {
        const track = dependencies.library.getTrackById(trackId);
        if (!track) return;
        const row = document.createElement("div");
        row.className = "queue-row";
        row.setAttribute(
          "aria-description",
          wishQueue.entries[index]?.wishId
            ? "Zum Laden auf ein pausiertes Deck ziehen; die Wunschreihenfolge bleibt erhalten"
            : "Auf ein pausiertes Deck oder an eine andere Warteschlangenposition ziehen",
        );
        row.dataset.queueIndex = String(index);
        if (wishQueue.entries[index]?.wishId)
          row.dataset.queueWishId = wishQueue.entries[index].wishId;
        row.draggable = true;
        row.addEventListener("dragstart", (event) => {
          if (!row.draggable || event.target.closest("button")) {
            event.preventDefault();
            return;
          }
          const entry = wishQueue.entries[index];
          event.dataTransfer.setData("application/x-mischwerk-queue-entry", entry.id);
          if (!entry.wishId)
            event.dataTransfer.setData(QUEUE_ITEM_DRAG_TYPE, String(index));
          event.dataTransfer.effectAllowed = "copyMove";
          row.classList.add("is-dragging");
        });
        row.addEventListener("dragend", () => {
          row.classList.remove("is-dragging");
          document.querySelectorAll(".deck.is-drop-target").forEach((deck) => deck.classList.remove("is-drop-target"));
          clearQueueDropTarget();
        });
        const number = document.createElement("span");
        number.textContent = String(index + 1).padStart(2, "0");
        const title = document.createElement("div");
        const strong = document.createElement("strong");
        strong.textContent = track.title;
        title.className = "queue-track-title";
        title.append(strong);
        const artist = document.createElement("span");
        artist.className = "queue-track-artist";
        artist.textContent = dependencies.library.jingles.has(trackId)
          ? `Jingle · ${track.artist}`
          : track.artist;
        const duration = document.createElement("span");
        duration.className = "queue-track-duration";
        duration.textContent = dependencies.shell.formatTrackDuration(
          track.duration,
        );
        const genre = document.createElement("span");
        genre.className = "queue-track-genre";
        genre.textContent = track.genre || "—";
        const actions = document.createElement("div");
        actions.className = "queue-row-actions";
        const menuToggle = document.createElement("button");
        menuToggle.type = "button";
        menuToggle.className = "row-menu-toggle";
        menuToggle.setAttribute(
          "aria-label",
          `Aktionen für ${track.title} in der Warteschlange`,
        );
        menuToggle.setAttribute("aria-expanded", "false");
        menuToggle.innerHTML =
          '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="5" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="12" cy="19" r="1.6"/></svg>';
        const actionMenu = document.createElement("div");
        actionMenu.className = "row-action-menu queue-row-menu";
        actionMenu.hidden = true;
        menuToggle.addEventListener("click", (event) => {
          event.stopPropagation();
          document
            .querySelectorAll(".row-action-menu:not([hidden])")
            .forEach((menu) => {
              if (menu !== actionMenu) {
                menu.hidden = true;
                menu.parentElement
                  .querySelector(".row-menu-toggle")
                  ?.setAttribute("aria-expanded", "false");
              }
            });
          actionMenu.hidden = !actionMenu.hidden;
          menuToggle.setAttribute("aria-expanded", String(!actionMenu.hidden));
          if (!actionMenu.hidden)
            dependencies.library.positionRowActionMenu(actionMenu, menuToggle);
        });
        actions.addEventListener("click", (event) => {
          event.stopPropagation();
          if (event.target.closest(".row-action-menu button")) {
            actionMenu.hidden = true;
            menuToggle.setAttribute("aria-expanded", "false");
          }
        });
        const moveUp = document.createElement("button");
        moveUp.type = "button";
        moveUp.dataset.queueMove = "up";
        moveUp.textContent = "↑ Nach oben";
        moveUp.disabled =
          index === 0 ||
          (wishQueue.entries[index]?.wishId &&
            (!dependencies.wishes.actionState().available ||
              dependencies.wishes.actionState().pending));
        moveUp.setAttribute(
          "aria-label",
          `${track.title} in der Warteschlange nach oben verschieben`,
        );
        moveUp.addEventListener("click", () => moveQueueItem(index, index - 1));
        const moveDown = document.createElement("button");
        moveDown.type = "button";
        moveDown.dataset.queueMove = "down";
        moveDown.textContent = "↓ Nach unten";
        moveDown.disabled =
          index === queue.length - 1 ||
          (wishQueue.entries[index]?.wishId &&
            (!dependencies.wishes.actionState().available ||
              dependencies.wishes.actionState().pending));
        moveDown.setAttribute(
          "aria-label",
          `${track.title} in der Warteschlange nach unten verschieben`,
        );
        moveDown.addEventListener("click", () =>
          moveQueueItem(index, index + 1),
        );
        const remove = document.createElement("button");
        remove.type = "button";
        remove.textContent = "× Aus Warteschlange entfernen";
        remove.setAttribute(
          "aria-label",
          `${track.title} aus der Warteschlange entfernen`,
        );
        remove.addEventListener("click", () => {
          wishQueue.remove(index);
          queueChanged();
        });
        if (!wishQueue.entries[index]?.wishId)
          actionMenu.append(moveUp, moveDown);
        actionMenu.append(remove);
        actions.append(menuToggle, actionMenu);
        row.append(number, title, artist, genre, duration, actions);
        queueList.append(row);
      });
      [queueList.scrollLeft, queueList.scrollTop] = scroll;
    }

    function queueChanged() {
      prioritizeQueueHead();
      renderQueue();
      dependencies.wishes.observePlayback();
      if (dependencies.show.isAutoDjActive())
        void dependencies.show.prepareNextTrack();
      return persistQueue();
    }

    function persistQueue() {
      if (!queueReady) return;
      const snapshot = [...queue];
      const wishState = wishQueue.snapshot();
      const revision = ++queueSaveRevision;
      queueSaveChain = queueSaveChain
        .catch(() => {})
        .then(() => window.mischwerk.saveQueue(snapshot, wishState))
        .then((result) => {
          if (result.saved !== snapshot.length)
            throw new Error(
              "Die Warteschlange wurde nicht vollständig gespeichert.",
            );
          return true;
        })
        .catch((error) => {
          if (revision === queueSaveRevision) {
            dependencies.library.setLibraryStatus(
              error.message ||
                "Die Warteschlange konnte nicht gespeichert werden.",
            );
          }
          return false;
        });
      return queueSaveChain;
    }

    function currentCloudQueue() {
      if (!queueReady) throw new Error("Die Warteschlange wird noch geladen.");
      return queue.map((trackId) => {
        const track = dependencies.library.getTrackById(trackId);
        if (!track?.cloudKey)
          throw new Error(
            "Ein Warteschlangentitel kann nicht sicher zugeordnet werden.",
          );
        return {
          key: track.cloudKey,
          kind: dependencies.library.jingles.has(trackId) ? "jingle" : "music",
          title: track.title,
          artist: track.artist,
        };
      });
    }

    // Während eines offenen Wunschauftrags bleiben Leeren und Ziehen von Wunscheinträgen gesperrt.
    function applyWishActionState(state) {
      clearQueueButton.disabled = !queue.length || state.pending;
      for (const row of queueList.querySelectorAll("[data-queue-wish-id]"))
        row.draggable = false;
    }

    // Abmelden: Warteschlange ohne Speichern leeren, bis das nächste Profil geladen ist.
    function reset() {
      queueReady = false;
      wishQueue.reset();
    }

    function prepare() {
      queueList = document.querySelector("#queue-list");
      queueCount = document.querySelector("#queue-count");
      queueSummaryLabel = document.querySelector("#queue-summary");
      clearQueueButton = document.querySelector("#clear-queue");
      wishQueue = window.MischwerkWishQueue.createWishQueue();
      queue = wishQueue.ids;
      LIBRARY_TRACK_DRAG_TYPE = "application/x-mischwerk-library-track";
      QUEUE_ITEM_DRAG_TYPE = "application/x-mischwerk-queue-index";
      queueReady = false;
      queueSaveChain = Promise.resolve();
      queueSaveRevision = 0;
      prioritizedQueueHead = null;
    }
    function connect() {
      queueList.addEventListener("scroll", () => {
        document.querySelector(".queue-header-scroll").scrollLeft = queueList.scrollLeft;
      });
      clearQueueButton.addEventListener("click", () => {
        wishQueue.replace([]);
        queueChanged();
      });
      queueList.addEventListener("dragover", (event) => {
        const types = Array.from(event.dataTransfer?.types || []);
        if (
          !types.includes(LIBRARY_TRACK_DRAG_TYPE) &&
          !types.includes(QUEUE_ITEM_DRAG_TYPE)
        )
          return;
        event.preventDefault();
        event.dataTransfer.dropEffect = types.includes(QUEUE_ITEM_DRAG_TYPE)
          ? "move"
          : "copy";
        clearQueueDropTarget();
        const target = event.target.closest(".queue-row");
        if (target) target.classList.add("is-drop-target");
        else queueList.classList.add("is-drop-target");
      });
      queueList.addEventListener("dragleave", (event) => {
        if (!queueList.contains(event.relatedTarget)) clearQueueDropTarget();
      });
      queueList.addEventListener("drop", (event) => {
        const libraryTrackId = event.dataTransfer.getData(
          LIBRARY_TRACK_DRAG_TYPE,
        );
        const queueIndex = event.dataTransfer.getData(QUEUE_ITEM_DRAG_TYPE);
        if (!libraryTrackId && queueIndex === "") return;
        event.preventDefault();
        const insertionIndex = queueDropIndex(event);
        if (
          libraryTrackId &&
          dependencies.library.getTrackById(libraryTrackId)
        ) {
          wishQueue.insert([libraryTrackId], insertionIndex);
          if (dependencies.preview.isPreviewing(libraryTrackId))
            void dependencies.preview.stopPreview();
        } else if (queueIndex !== "") {
          const fromIndex = Number(queueIndex);
          const toIndex = insertionIndex - (fromIndex < insertionIndex ? 1 : 0);
          moveQueueItem(fromIndex, toIndex);
          clearQueueDropTarget();
          return;
        }
        clearQueueDropTarget();
        queueChanged();
      });
    }
    return {
      prepare,
      connect,
      queueChanged,
      LIBRARY_TRACK_DRAG_TYPE: "application/x-mischwerk-library-track",
      addToQueue,
      applyWishActionState,
      clearQueueDropTarget,
      currentCloudQueue,
      isReady: () => queueReady,
      markReady(ready) {
        queueReady = ready === true;
      },
      persistQueue,
      // Lesesicht auf die Titelreihenfolge; Änderungen laufen über das Warteschlangenmodell.
      get queue() {
        return queue;
      },
      renderQueue,
      reset,
      resetPrioritizedHead() {
        prioritizedQueueHead = null;
      },
      whenSaved: () => queueSaveChain,
      // Warteschlangenmodell mit Wunschzuordnung (MischwerkWishQueue); Eigentümer ist diese Komponente.
      get wishQueue() {
        return wishQueue;
      },
    };
  }
  root.MischwerkQueuePanel = { createQueuePanel };
})(window);
