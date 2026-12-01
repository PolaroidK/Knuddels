(function (root) {
  "use strict";

  // Zuständigkeit: wishes. Zustand bleibt in dieser Programminstanz.
  function createWishesPanel(dependencies) {
    function actionButton(action, label) {
      const button = document.createElement("button");
      button.type = "button";
      button.title = label;
      button.className = "secondary-button wish-action";
      const icon = document.createElementNS("http://www.w3.org/2000/svg", "svg");
      icon.setAttribute("viewBox", "0 0 24 24"); icon.setAttribute("aria-hidden", "true");
      const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
      path.setAttribute("d", { accept: "M5 12l4 4L19 6", prepare: "M5 4h14v16H5zM9 8h6M9 12h6M9 16h3", done: "M9 5v14l11-7zM4 5v14" }[action]);
      icon.append(path); button.append(icon, document.createTextNode(label));
      return button;
    }
    let liveWishes,
      liveWishStatus,
      liveWishMessage,
      wishLibraryIndex,
      lastWishRender,
      wishController,
      wishLibraryGeneration,
      wishActionState,
      wishActions,
      playbackCompletion,
      controlled = false,
      plannedWish,
      wishPlanDialog;
    async function refreshWishLibrary() {
      const generation = ++wishLibraryGeneration,
        next = new Map();
      let batch = [];
      for (const track of dependencies.library.tracks.values()) {
        batch.push(track);
        if (batch.length === 200) {
          window.MischwerkLiveStudioWishes.createLibraryIndex(batch, next);
          batch = [];
          await new Promise((resolve) => setTimeout(resolve, 0));
          if (generation !== wishLibraryGeneration) return;
        }
      }
      window.MischwerkLiveStudioWishes.createLibraryIndex(batch, next);
      if (generation !== wishLibraryGeneration) return;
      wishLibraryIndex = next;
      renderWishes();
      observePlayback();
    }

    function renderWishes() {
      const wishes = window.MischwerkLiveStudioWishes.projectWishes(
        liveWishes,
        wishLibraryIndex,
      );
      const schedule = window.MischwerkWishSchedule.projectWishSchedule(
        wishes,
        dependencies.queue.wishQueue.entries,
        dependencies.playback.decks,
        dependencies.queue.wishQueue.snapshot().departedWishIds,
      );
      const key = JSON.stringify([
        [...schedule],
        liveWishStatus,
        liveWishMessage,
        wishActionState,
        dependencies.queue.wishQueue.entries,
        wishes.map((wish) => [
          wish.submissionId,
          wish.text,
          wish.state,
          wish.position,
          wish.match,
          wish.orderUncertain,
          wish.origin,
          wish.displayName,
          [...wish.candidates, ...wish.suggestions].map((track) => [
            track.id,
            track.artist,
            track.title,
            track.album,
          ]),
        ]),
      ]);
      if (key === lastWishRender) return;
      lastWishRender = key;
      const list = document.querySelector("#wishes-list"),
        missingList = document.querySelector("#missing-wishes-list");
      const scroll = [list.scrollTop, missingList.scrollTop];
      const focusedWish =
        document.activeElement?.closest("[data-wish-id]")?.dataset.wishId;
      const focusedControl = document.activeElement?.tagName.toLowerCase();
      list.replaceChildren();
      missingList.replaceChildren();
      const missing = wishes.filter((wish) => wish.match === "missing");
      document.querySelector("#wishes-count").textContent =
        liveWishStatus !== "current" && !wishes.length ? "—" : wishes.length;
      document.querySelector("#missing-wishes-count").textContent =
        missing.length;
      const status = document.querySelector("#wishes-status");
      status.dataset.error = String(liveWishStatus === "error");
      status.textContent =
        liveWishStatus === "error"
          ? "Verbindung unterbrochen · letzter Stand"
          : liveWishStatus === "loading"
            ? "Lade Wünsche …"
            : liveWishStatus === "unavailable"
              ? liveWishMessage || "Die neue Wunschsteuerung ist noch nicht verfügbar."
            : liveWishStatus === "inactive"
              ? "Wünsche sind während deiner bestätigten MischWerk-Sendung verfügbar."
            : wishes.some((wish) => wish.orderUncertain)
              ? "Reihenfolge noch unvollständig"
              : "";
      status.hidden = !status.textContent;
      const actionStatus = document.querySelector("#wish-actions-status");
      const feedbacks = new Map(
        (wishActionState.feedbacks || []).map((feedback) => [
          feedback.submissionId,
          feedback,
        ]),
      );
      const targetVisible = wishes.some(
        (wish) => wish.submissionId === wishActionState.submissionId,
      );
      const lastFeedback = feedbacks.get(wishActionState.submissionId);
      actionStatus.hidden = !wishActionState.error || !wishActionState.message || targetVisible;
      actionStatus.textContent =
        wishActionState.submissionId && lastFeedback?.text
          ? `„${lastFeedback.text}“: ${wishActionState.message}`
          : wishActionState.message || "";
      actionStatus.dataset.error = String(wishActionState.error);
      function row(wish, supplemental) {
        const entry = document.createElement("div");
        entry.className = "wish-row";
        entry.setAttribute("role", "listitem");
        entry.dataset.wishId = wish.submissionId;
        const heading = document.createElement("strong");
        heading.textContent = `${wish.position ?? "?"}. ${wish.text || "Titel noch unbekannt"}`;
        heading.title = wish.text || "Titel noch unbekannt";
        const detail = document.createElement("span");
        detail.className = "wish-detail";
        const origin =
          { web: "Web", android: "Android", knuddels: "Knuddels" }[
            wish.origin
          ] || "Herkunft unbekannt";
        const state =
          ["playing", "preparing"].includes(wish.state)
            ? "Vorbereitung"
              : wish.state === "received"
                ? "Angenommen"
                : "";
        const local = schedule.get(wish.submissionId);
        const recordings = wish.candidates.length ? wish.candidates : wish.suggestions;
        const canPlan =
          !wishActionState.available ||
          (!wish.orderUncertain &&
            ["queued", "received", "preparing"].includes(wish.state));
        const planLabel = wish.suggestions.length ? "Aufnahme prüfen"
          : wishActionState.available && wish.state === "queued" ? "Annehmen"
          : recordings.length > 1 ? "Aufnahme wählen" : "Einplanen";
        detail.textContent = [
          origin,
          wish.displayName ? `von ${wish.displayName}` : "Wunschsteller unbekannt",
        ]
          .filter(Boolean)
          .join(" · ");
        entry.append(heading);
        if (!supplemental && detail.textContent) entry.append(detail);
        const feedback = feedbacks.get(wish.submissionId);
        if (!supplemental && feedback?.error && feedback.message) {
          const note = document.createElement("p");
          note.className = "wish-feedback";
          note.setAttribute("role", "status");
          note.dataset.error = String(feedback.error);
          note.textContent = feedback.message;
          entry.append(note);
        }
        if (!supplemental) {
          if (state) {
            const status = document.createElement("span");
            status.className = "wish-state";
            status.textContent = state;
            entry.append(status);
          }
          if (wish.suggestions.length && !local.positions.length && !local.playing.length && !local.takenOver) {
            const hint = document.createElement("p");
            hint.className = "wish-match-hint";
            hint.textContent = "Ähnliche Schreibweise gefunden · Aufnahme bitte prüfen";
            entry.append(hint);
          }
          const position = document.createElement("p");
          position.className = "wish-local-position";
          position.dataset.state = local.playing.length
            ? "playing"
            : local.positions.length
              ? "queued"
              : local.completed
                ? "completed"
                : "open";
          position.textContent = local.playing.length
            ? `Läuft jetzt · Deck ${local.playing.join(" / ")}`
            : local.positions.length
              ? `${local.positions.length === 1 ? "Platz" : "Plätze"} ${local.positions.join(", ")}`
              : local.completed
                ? "Im Deck zu Ende gespielt"
                : local.takenOver
                  ? "Bereits übernommen · Wiedergabe bitte bestätigen"
                  : "Noch nicht eingeplant";
          // Die Positionsschaltfläche nennt denselben Platz bereits vollständig.
          position.hidden = !local.playing.length && local.positions.length > 0;
          entry.append(position);
          if (local.warnings.length) {
            const warning = document.createElement("p");
            warning.className = "wish-order-warning";
            warning.textContent = local.warnings.join(" ");
            entry.append(warning);
          }
          if (local.positions.length) {
            const jump = document.createElement("button");
            jump.type = "button";
            jump.className = "secondary-button wish-locate";
            jump.textContent = `${local.positions.length === 1 ? "Platz" : "Plätze"} ${local.positions.join(", ")} anzeigen`;
            jump.title = `${local.positions.length === 1 ? "Platz" : "Plätze"} ${local.positions.join(", ")} in der Warteschlange anzeigen`;
            jump.addEventListener("click", () => {
              const row = document.querySelector(
                `[data-queue-index="${local.positions[0] - 1}"]`,
              );
              if (!row) return;
              document.querySelectorAll(".queue-row.is-located").forEach((entry) => entry.classList.remove("is-located"));
              row.classList.add("is-located");
              row.tabIndex = -1;
              row.scrollIntoView({ block: "nearest" });
              row.focus({ preventScroll: true });
            });
            entry.append(jump);
          } else if (!local.playing.length && !local.takenOver && recordings.length) {
            const button = actionButton("accept", planLabel);
            button.classList.add("wish-add");
            if (wishActionState.available && wish.state === "queued" && !wish.suggestions.length) button.dataset.wishAction = "accept";
            button.setAttribute("aria-label", `${planLabel}: ${wish.text}`);
            button.disabled = wishActionState.pending || !canPlan;
            button.addEventListener("click", () => {
              if (recordings.length > 1 || wish.suggestions.length)
                openWishPlan(wish, recordings[0].id);
              else planRecording(wish, recordings[0].id);
            });
            entry.append(button);
          }
        }
        if (!supplemental && wishActionState.available) {
          const tools = document.createElement("div");
          tools.className = "wish-actions";
          const actions = window.MischwerkWishSchedule.nextWishActions(
            wish,
            local,
          );
          for (const [action, label] of actions) {
            if (action === "accept" && entry.querySelector(".wish-add")) continue;
            const button = actionButton(action, label);
            button.dataset.wishAction = action;
            button.setAttribute("aria-label", `${label}: ${wish.text || "Titel noch unbekannt"}`);
            button.disabled =
              wishActionState.pending ||
              wish.orderUncertain ||
              !["queued", "received", "preparing", "playing"].includes(
                wish.state,
              );
            button.addEventListener("click", () => void beginWishAction(wish.submissionId, action, null, wish));
            tools.append(button);
          }
          if (tools.children.length) entry.append(tools);
        }
        if (!supplemental) {
          const meta = document.createElement("div");
          meta.className = "wish-meta";
          const controls = document.createElement("div");
          controls.className = "wish-row-controls";
          for (const child of [...entry.children]) {
            if (child.matches(".wish-detail")) meta.append(child);
            else if (child.matches(".wish-state,.wish-local-position,.wish-add,.wish-locate,.wish-actions")) controls.append(child);
          }
          entry.append(meta, controls);
        }
        return entry;
      }
      const empty = (target, text) => {
        const hint = document.createElement("p");
        hint.className = "wish-hint";
        hint.textContent = text;
        target.append(hint);
      };
      wishes.forEach((wish) => list.append(row(wish, false)));
      missing.forEach((wish) => missingList.append(row(wish, true)));
      if (!wishes.length)
        empty(
          list,
          liveWishStatus === "current"
            ? "Keine offenen Wünsche."
            : "Noch keine Wünsche geladen.",
        );
      if (!missing.length) empty(missingList, "Keine Einträge.");
      list.scrollTop = scroll[0];
      missingList.scrollTop = scroll[1];
      if (focusedWish)
        [...list.children]
          .find((entry) => entry.dataset.wishId === focusedWish)
          ?.querySelector(focusedControl === "select" ? "select" : "button")
          ?.focus({ preventScroll: true });
      updateWishPlanAvailability();
    }

    function beginWishAction(...args) {
      return wishActions.begin(...args);
    }

    function observePlayback() { playbackCompletion?.update(); }

    function planRecording(wish, trackId) {
      if (!dependencies.library.getTrackById(trackId)) return;
      const current = window.MischwerkWishSchedule.projectWishSchedule(
        window.MischwerkLiveStudioWishes.projectWishes(
          liveWishes,
          wishLibraryIndex,
        ),
        dependencies.queue.wishQueue.entries,
        dependencies.playback.decks,
        dependencies.queue.wishQueue.snapshot().departedWishIds,
      ).get(wish.submissionId);
      if (!current || current.positions.length || current.playing.length || current.takenOver)
        return;
      if (wishActionState.available)
        void beginWishAction(wish.submissionId, "accept", trackId, wish);
      else dependencies.queue.addToQueue(trackId);
    }
    function openWishPlan(wish, selectedId) {
      plannedWish = { ...wish, shared: wishActionState.available };
      document.querySelector("#wish-plan-description").textContent = wish.text;
      const versions = document.querySelector("#wish-plan-version");
      versions.replaceChildren();
      for (const track of wish.candidates.length ? wish.candidates : wish.suggestions) {
        const option = document.createElement("option");
        option.value = track.id;
        option.textContent = `${track.artist || "Unbekannt"} – ${track.title}${track.album ? ` · ${track.album}` : ""}`;
        versions.append(option);
      }
      versions.value = selectedId;
      document.querySelector("#wish-plan-note").textContent =
        (wish.suggestions.length ? "Die Schreibweise weicht ab. Prüfe Titel und Interpret vor der Übernahme. " : "") + (wishActionState.available
          ? "Der Wunsch behält seinen Platz. Nach der Firebase-Bestätigung kommt die Aufnahme ans Ende der Musikwarteschlange."
          : "Die gemeinsame Wunschsteuerung ist noch nicht verbunden. Die Aufnahme kommt nur an das Ende der lokalen Musikwarteschlange.");
      document.querySelector("#wish-plan-confirm").textContent =
        wishActionState.available
          ? "Annehmen und übernehmen"
          : "Lokal übernehmen";
      document.querySelector("#wish-plan-confirm").disabled = false;
      wishPlanDialog.showModal();
      versions.focus();
    }

    function updateWishPlanAvailability() {
      if (!wishPlanDialog.open || !plannedWish) return;
      const gone =
        liveWishStatus === "current" &&
        !liveWishes.some(
          (wish) => wish.submissionId === plannedWish.submissionId,
        );
      const unavailable = plannedWish.shared && !wishActionState.available;
      const current = window.MischwerkLiveStudioWishes.projectWishes(
        liveWishes,
        wishLibraryIndex,
      ).find((wish) => wish.submissionId === plannedWish.submissionId);
      const versions = document.querySelector("#wish-plan-version");
      const selected = versions.value;
      const options = current ? (current.candidates.length ? current.candidates : current.suggestions) : [];
      const labels = options.map((track) => [
        track.id,
        `${track.artist || "Unbekannt"} – ${track.title}${track.album ? ` · ${track.album}` : ""}`,
      ]);
      if (
        JSON.stringify(labels) !==
        JSON.stringify(
          [...versions.options].map((option) => [
            option.value,
            option.textContent,
          ]),
        )
      ) {
        versions.replaceChildren(
          ...labels.map(([value, text]) => {
            const option = document.createElement("option");
            option.value = value;
            option.textContent = text;
            return option;
          }),
        );
        versions.value = options.some((track) => track.id === selected)
          ? selected
          : "";
      }
      document.querySelector("#wish-plan-confirm").disabled =
        gone || unavailable || !versions.value || wishActionState.pending;
      if (gone || unavailable)
        document.querySelector("#wish-plan-note").textContent = gone
          ? "Dieser Wunsch ist nicht mehr offen. Schließe die Planung und prüfe den aktuellen Stand."
          : "Die gemeinsame Wunschsteuerung ist gerade nicht verfügbar. Die Planung wurde nicht übernommen.";
    }

    function prepare() {
      liveWishes = [];
      liveWishStatus = "signed-out";
      liveWishMessage = "";
      wishLibraryIndex = window.MischwerkLiveStudioWishes.createLibraryIndex(
        [],
      );
      lastWishRender = "";
      wishLibraryGeneration = 0;
      wishActionState = {
        available: false,
        message: "",
        error: false,
        pending: false,
      };
      plannedWish = null;
      wishPlanDialog = document.querySelector("#wish-plan-dialog");
    }
    function connect() {
      wishController = window.MischwerkLiveStudioWishes.createWishController({
        load: () => window.mischwerk.loadLiveStudioWishes(),
        onChange({ wishes, status, message }) {
          liveWishes = wishes;
          liveWishStatus = status;
          liveWishMessage = message || "";
          if (status === "current" && !wishActionState.available) void wishActions?.refresh();
          if (
            status === "current" &&
            dependencies.queue.isReady() &&
            dependencies.queue.wishQueue.reconcile(wishes)
          )
            dependencies.queue.queueChanged();
          renderWishes();
          observePlayback();
        },
      });
      wishActions = window.MischwerkStudioWishActions.createStudioWishActions({
        api: window.mischwerk,
        queue: dependencies.queue.wishQueue,
        persist: () => dependencies.queue.persistQueue(),
        refreshWishes: () => wishController.refresh(),
        getWishes: () => liveWishes,
        getTrack: dependencies.library.getTrackById,
        onQueueChange: () => {
          dependencies.queue.queueChanged();
          renderWishes();
          observePlayback();
        },
        onChange(state) {
          wishActionState = state;
          dependencies.queue.applyWishActionState(state);
          renderWishes();
          observePlayback();
        },
      });
      playbackCompletion = window.MischwerkWishAutomation.createWishAutomation({
        getState: () => ({
          enabled: controlled && liveWishStatus === "current" && wishActionState.available
            && dependencies.show.broadcastState() === "live",
          pending: wishActionState.pending,
          wishes: window.MischwerkLiveStudioWishes.projectWishes(liveWishes, wishLibraryIndex),
          entries: dependencies.queue.wishQueue.entries,
          departedWishIds: dependencies.queue.wishQueue.snapshot().departedWishIds,
          decks: dependencies.playback.decks,
        }),
        begin: (...args) => beginWishAction(...args),
      });
      window.mischwerk.onBroadcastControl?.(state => {
        if (!state.confirmed) { controlled = false; wishController.deactivate(); void wishActions.refresh(); }
        else if (!controlled) { controlled = true; void wishController.refresh(); void wishActions.refresh(); }
        observePlayback();
      });
      for (const id of ["wish-plan-close", "wish-plan-cancel"])
        document
          .querySelector("#" + id)
          .addEventListener("click", () => wishPlanDialog.close());
      document
        .querySelector("#wish-plan-form")
        .addEventListener("submit", (event) => {
          event.preventDefault();
          const wish = plannedWish,
            trackId = document.querySelector("#wish-plan-version").value;
          if (!wish || !dependencies.library.getTrackById(trackId)) return;
          if (wish.shared && !wishActionState.available) {
            updateWishPlanAvailability();
            return;
          }
          wishPlanDialog.close();
          planRecording(wish, trackId);
        });
    }
    return {
      prepare,
      connect,
      actionState: () => wishActionState,
      refreshWishLibrary,
      renderWishes,
      observePlayback,
      setIdentity(uid) {
        wishController.setIdentity(uid);
        wishActions.setIdentity(uid);
      },
      // Teilschnittstellen von Wunschabgleich und Wunschaufträgen mit eigenem Vertrag.
      get wishActions() {
        return wishActions;
      },
      get wishController() {
        return wishController;
      },
    };
  }
  root.MischwerkWishesPanel = { createWishesPanel };
})(window);
