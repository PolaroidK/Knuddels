(function (root) {
  "use strict";

  // Zuständigkeit: library. Zustand bleibt in dieser Programminstanz.
  function createLibraryPanel(dependencies) {
    let addFolderButton,
      locationLabel,
      libraryTotalLabel,
      libraryDurationLabel,
      collectionTitle,
      collectionCount,
      searchInput,
      genreFilter,
      searchRow,
      libraryPanel,
      libraryTableHead,
      trackList,
      libraryEmpty,
      libraryStatus,
      libraryIssuesButton,
      libraryIssuesDialog,
      libraryIssues,
      tracks,
      jingles,
      activeCollection,
      catalogFolderNames,
      collectionsReady,
      filteredLibraryTracks,
      librarySort,
      renderedLibraryWindow,
      libraryRenderFrame,
      libraryRowHeight,
      libraryVirtualizationThreshold,
      libraryOverscan,
      searchRenderScheduled;
    let loadGeneration = 0,
      loadingCollections = null;
    async function chooseMusicFolder() {
      setLibraryStatus("Ordner wird eingelesen …");
      try {
        const result = await window.mischwerk.chooseMusicFolder();
        if (!result) {
          libraryStatus.hidden = true;
          return;
        }
        locationLabel.textContent = result.folderName;
        catalogFolderNames.music = result.folderName;
        if (result.error) {
          setLibraryStatus(result.error);
          return;
        }

        tracks.clear();
        if (dependencies.preview.isPreviewing())
          await dependencies.preview.stopPreview();
        dependencies.queue.wishQueue.replace([]);
        for (const track of result.tracks) tracks.set(track.id, track);
        void dependencies.wishes.refreshWishLibrary();
        dependencies.queue.markReady(true);
        dependencies.queue.queueChanged();
        renderLibrary({ resetScroll: true });
        setLibraryIssues("music", result);
        libraryStatus.hidden = true;
        if (result.skipped)
          setLibraryStatus(
            `${result.skipped} Einträge übersprungen · Details verfügbar`,
          );
      } catch {
        setLibraryStatus("Der Ordner konnte nicht eingelesen werden.");
      }
    }

    async function chooseJingleFolder() {
      setLibraryStatus("Jingle-Ordner wird eingelesen …");
      try {
        const result = await window.mischwerk.chooseJingleFolder();
        if (!result) {
          libraryStatus.hidden = true;
          return;
        }
        if (result.error) {
          setLibraryStatus(result.error);
          return;
        }
        jingles.clear();
        for (const jingle of result.tracks) jingles.set(jingle.id, jingle);
        for (
          let index = dependencies.queue.queue.length - 1;
          index >= 0;
          index -= 1
        ) {
          if (!getTrackById(dependencies.queue.queue[index]))
            dependencies.queue.wishQueue.remove(index);
        }
        locationLabel.textContent = result.folderName;
        catalogFolderNames.jingles = result.folderName;
        dependencies.queue.markReady(true);
        renderLibrary({ resetScroll: true });
        dependencies.queue.queueChanged();
        setLibraryIssues("jingles", result);
        libraryStatus.hidden = true;
        if (result.skipped)
          setLibraryStatus(`${result.skipped} Jingle-Einträge übersprungen`);
      } catch (error) {
        setLibraryStatus(
          error.message || "Der Jingle-Ordner konnte nicht eingelesen werden.",
        );
      }
    }

    function getTrackById(trackId) {
      return tracks.get(trackId) || jingles.get(trackId);
    }

    function currentCatalog() {
      return activeCollection === "jingles" ? jingles : tracks;
    }

    function setCollection(name) {
      activeCollection = ["jingles", "playlists"].includes(name)
        ? name
        : "music";
      const isJingles = activeCollection === "jingles";
      const isPlaylists = activeCollection === "playlists";
      libraryPanel.classList.toggle("is-jingles", isJingles);
      libraryPanel.classList.toggle("is-playlists", isPlaylists);
      libraryTableHead.classList.toggle("is-jingles", isJingles);
      document.querySelectorAll("[data-collection]").forEach((tab) => {
        const active = tab.dataset.collection === activeCollection;
        tab.classList.toggle("is-active", active);
        tab.setAttribute("aria-selected", String(active));
      });
      collectionTitle.textContent = isPlaylists
        ? "Playlists"
        : isJingles
          ? "Jingles"
          : "Musikbibliothek";
      addFolderButton.textContent = isPlaylists
        ? "＋ Playlist erstellen"
        : isJingles
          ? "＋ Jingle-Ordner wählen"
          : "＋ Ordner hinzufügen";
      searchRow.hidden = isPlaylists;
      libraryTableHead.hidden = isPlaylists;
      trackList.hidden = isPlaylists;
      dependencies.playlists.setListVisible(isPlaylists);
      searchInput.placeholder = isJingles
        ? "Jingle suchen …"
        : "Titel, Interpret, Genre oder Album suchen …";
      libraryEmpty.querySelector(".empty-icon").textContent = isJingles
        ? "♫"
        : "♫";
      libraryEmpty.querySelector("strong").textContent = isPlaylists
        ? "Noch keine Playlists erstellt"
        : isJingles
          ? "Noch keine Jingles vorhanden"
          : "Deine Bibliothek ist noch leer";
      locationLabel.textContent = isPlaylists
        ? "Im aktiven Profil gespeichert"
        : catalogFolderNames[activeCollection] || "Noch kein Ordner ausgewählt";
      searchInput.value = "";
      renderLibrary({ resetScroll: true });
    }

    function renderLibrary({ resetScroll = false } = {}) {
      dependencies.playback.refreshRamps();
      if (activeCollection === "playlists") {
        renderPlaylistSummary(dependencies.playlists.renderPlaylists());
        return;
      }
      if (resetScroll) trackList.scrollTop = 0;
      const query = MischwerkLibrarySearch.normalizeQuery(searchInput.value);
      const catalog = currentCatalog();
      updateGenreFilterOptions(catalog);
      filteredLibraryTracks = [...catalog.values()].filter(
        (track) =>
          (!genreFilter.value || window.MischwerkPlaylistRules.matchesTrack(track, { type: "genre", value: genreFilter.value })) &&
          MischwerkLibrarySearch.matchesTrack(track, query),
      );
      if (librarySort.field) {
        const direction = librarySort.direction === "desc" ? -1 : 1;
        filteredLibraryTracks.sort(
          (left, right) =>
            String(left[librarySort.field] || "").localeCompare(
              String(right[librarySort.field] || ""),
              "de",
              { sensitivity: "base", numeric: true },
            ) * direction,
        );
      }
      const hasTracks = filteredLibraryTracks.length > 0;
      libraryEmpty.hidden = hasTracks;
      trackList.hidden = !hasTracks;
      trackList.setAttribute(
        "aria-label",
        activeCollection === "jingles"
          ? "Jingle-Bibliothek"
          : "Musikbibliothek",
      );
      renderedLibraryWindow = null;
      if (hasTracks) renderVisibleLibraryRows();
      else trackList.replaceChildren();
      collectionCount.textContent = `${catalog.size} Titel`;
      libraryTotalLabel.textContent = `${catalog.size} Titel in der ${activeCollection === "jingles" ? "Jingle-Bibliothek" : "Bibliothek"}`;
      const totalSeconds = [...catalog.values()].reduce(
        (total, track) =>
          total +
          (Number.isFinite(track.duration) && track.duration > 0
            ? track.duration
            : 0),
        0,
      );
      libraryDurationLabel.textContent = `Gesamtdauer: ${dependencies.shell.formatTotalDuration(totalSeconds)}`;
      libraryDurationLabel.hidden = false;
    }

    // Die Bibliothek bleibt Eigentümerin ihrer Kopf- und Fußzeile; Playlists liefern nur die Anzahl.
    function renderPlaylistSummary(count) {
      collectionCount.textContent = `${count} Playlists`;
      libraryTotalLabel.textContent = `${count} Playlists`;
      libraryDurationLabel.hidden = true;
      libraryTableHead.hidden = true;
      trackList.hidden = true;
      libraryEmpty.hidden = count > 0;
    }

    function updateGenreFilterOptions(catalog) {
      const selectedGenre = genreFilter.value;
      const genres = [
        ...new Set(
          [...catalog.values()].flatMap(track => window.MischwerkPlaylistRules.genreValues(track)),
        ),
      ].sort((left, right) =>
        left.localeCompare(right, "de", { sensitivity: "base" }),
      );
      // Hauptgruppen stehen zuerst und umfassen alle ihre Untergenres.
      const rules = window.MischwerkPlaylistRules;
      const groups = rules.mainGroups.filter(group => genres.some(value => rules.mainGroup(value) === group));
      const choices = [...new Set([...groups, ...genres])];
      if (selectedGenre && !choices.includes(selectedGenre))
        genreFilter.value = "";
      const nextOptions = ["", ...choices];
      const currentOptions = [...genreFilter.options].map(
        (option) => option.value,
      );
      if (
        nextOptions.length === currentOptions.length &&
        nextOptions.every((value, index) => value === currentOptions[index])
      )
        return;
      const selection = choices.includes(selectedGenre) ? selectedGenre : "";
      genreFilter.replaceChildren(
        new Option("Alle Titel", ""),
        ...choices.map((genre) => new Option(groups.includes(genre) ? `${genre} (Hauptgruppe)` : genre, genre)),
      );
      genreFilter.value = selection;
    }

    function createLibraryRow(track, index) {
      const row = document.createElement("div");
      row.className = `track-row${activeCollection === "jingles" ? " is-jingle" : ""}`;
      row.draggable = true;
      row.addEventListener("dragstart", (event) => {
        if (event.target.closest("button")) {
          event.preventDefault();
          return;
        }
        event.dataTransfer.setData(
          dependencies.queue.LIBRARY_TRACK_DRAG_TYPE,
          track.id,
        );
        event.dataTransfer.effectAllowed = "copy";
        row.classList.add("is-dragging");
      });
      row.addEventListener("dragend", () => {
        row.classList.remove("is-dragging");
        dependencies.queue.clearQueueDropTarget();
      });
      row.setAttribute("role", "listitem");
      row.setAttribute("aria-posinset", String(index + 1));
      row.setAttribute("aria-setsize", String(filteredLibraryTracks.length));
      row.setAttribute(
        "aria-description",
        activeCollection === "jingles"
          ? "Jingle vorhören, auf Deck A oder B laden, direkt einspielen oder in die Warteschlange ziehen"
          : "Titel vorhören, auf Deck A oder B laden oder in die Warteschlange ziehen",
      );

      const title = document.createElement("div");
      title.className = "track-title-cell";
      title.textContent = track.title;
      title.title = track.title;

      const artist = document.createElement("span");
      artist.className = "track-artist-cell";
      artist.textContent = track.artist;
      artist.title = track.artist;

      const year = document.createElement("span");
      year.className = "track-year-cell";
      year.textContent = track.year ? String(track.year) : "—";
      year.title = track.year ? String(track.year) : "Kein Jahr in den Dateimetadaten";

      const genre = document.createElement("span");
      genre.className = "track-genre-cell";
      genre.textContent = track.genre || "—";
      genre.title =
        track.genre && track.genre !== "—"
          ? track.genre
          : "Kein Genre in den Dateimetadaten";

      const duration = document.createElement("span");
      duration.className = "track-duration";
      duration.textContent = dependencies.shell.formatTrackDuration(
        track.duration,
      );
      duration.title = dependencies.shell.formatTime(track.duration);
      const actions = document.createElement("div");
      actions.className = "track-actions";
      const menuToggle = document.createElement("button");
      menuToggle.type = "button";
      menuToggle.className = "row-menu-toggle";
      menuToggle.setAttribute("aria-label", `Aktionen für ${track.title}`);
      menuToggle.setAttribute("aria-expanded", "false");
      menuToggle.innerHTML =
        '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="5" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="12" cy="19" r="1.6"/></svg>';
      const actionMenu = document.createElement("div");
      actionMenu.className = "row-action-menu";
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
        if (!actionMenu.hidden) positionRowActionMenu(actionMenu, menuToggle);
      });
      actions.addEventListener("click", (event) => {
        event.stopPropagation();
        if (event.target.closest(".row-action-menu button")) {
          actionMenu.hidden = true;
          menuToggle.setAttribute("aria-expanded", "false");
        }
      });
      const preview = document.createElement("button");
      preview.type = "button";
      preview.className = "preview-button";
      preview.dataset.previewId = track.id;
      preview.textContent = "▶ Vorhören";
      preview.addEventListener("click", () =>
        dependencies.preview.togglePreview(track.id),
      );
      const add = document.createElement("button");
      add.className = "queue-add-button";
      add.type = "button";
      add.textContent = "＋ Zur Warteschlange";
      add.setAttribute(
        "aria-label",
        `${track.title} zur Warteschlange hinzufügen`,
      );
      add.addEventListener("click", (event) => {
        event.stopPropagation();
        dependencies.queue.addToQueue(track.id);
      });
      const loadA = createDeckLoadButton(track, "A");
      const loadB = createDeckLoadButton(track, "B");
      if (activeCollection === "jingles") {
        const play = document.createElement("button");
        play.type = "button";
        const jinglePlaying = dependencies.jingles.isPlaying(track.id);
        play.className = `jingle-play-button${jinglePlaying ? " is-playing" : ""}`;
        play.textContent = jinglePlaying
          ? "■ Jingle beenden"
          : "▶ Direkt einspielen";
        play.setAttribute(
          "aria-label",
          jinglePlaying
            ? `${track.title} beenden`
            : `${track.title} direkt einspielen`,
        );
        play.addEventListener("click", () =>
          dependencies.jingles.toggleJingle(track.id),
        );
        row.addEventListener("contextmenu", (event) =>
          dependencies.jingles.showJingleContextMenu(event, track),
        );
        actionMenu.append(preview, loadA, loadB, play, add);
      } else {
        actionMenu.append(preview, loadA, loadB, add);
      }
      actions.append(menuToggle, actionMenu);
      row.append(title, artist, year, genre, duration, actions);
      return row;
    }

    function createDeckLoadButton(track, deckName) {
      const button = document.createElement("button");
      button.type = "button";
      button.className = `deck-load-button deck-load-${deckName.toLowerCase()}`;
      button.textContent = `Deck ${deckName} laden`;
      button.setAttribute(
        "aria-label",
        `${track.title} auf Deck ${deckName} laden`,
      );
      button.addEventListener("click", async (event) => {
        event.stopPropagation();
        if (
          dependencies.playback.isDeckPlaying(deckName) &&
          !(await dependencies.shell.confirmWithMischwerk({
            title: `Titel auf Deck ${deckName} ersetzen?`,
            message: `Deck ${deckName} spielt gerade. Soll der laufende Titel durch „${track.title}“ ersetzt werden?`,
            acceptLabel: "Titel ersetzen",
          }))
        )
          return;
        await dependencies.playback.loadTrack(deckName, track.id, false);
      });
      return button;
    }

    function positionRowActionMenu(menu, anchor) {
      const anchorRect = anchor.getBoundingClientRect();
      const menuRect = menu.getBoundingClientRect();
      const margin = 8;
      const gap = 4;
      const left = Math.max(
        margin,
        Math.min(
          anchorRect.right - menuRect.width,
          window.innerWidth - menuRect.width - margin,
        ),
      );
      const below = anchorRect.bottom + gap;
      const top =
        below + menuRect.height <= window.innerHeight - margin
          ? below
          : Math.max(margin, anchorRect.top - menuRect.height - gap);
      menu.style.left = `${left}px`;
      menu.style.top = `${top}px`;
    }

    function closeRowActionMenus() {
      document
        .querySelectorAll(".row-action-menu:not([hidden])")
        .forEach((menu) => {
          menu.hidden = true;
          menu.parentElement
            .querySelector(".row-menu-toggle")
            ?.setAttribute("aria-expanded", "false");
        });
    }

    function renderVisibleLibraryRows() {
      if (trackList.hidden || filteredLibraryTracks.length === 0) return;
      const range = window.MischwerkVirtualList.calculateVirtualRange(
        filteredLibraryTracks.length,
        trackList.scrollTop,
        trackList.clientHeight,
        libraryRowHeight,
        libraryOverscan,
        libraryVirtualizationThreshold,
      );
      if (
        renderedLibraryWindow &&
        renderedLibraryWindow.collection === activeCollection &&
        renderedLibraryWindow.start === range.start &&
        renderedLibraryWindow.end === range.end
      )
        return;

      const scrollTop = trackList.scrollTop;
      const fragment = document.createDocumentFragment();
      if (range.top > 0) {
        const spacer = document.createElement("div");
        spacer.className = "track-list-spacer";
        spacer.style.height = `${range.top}px`;
        spacer.setAttribute("aria-hidden", "true");
        fragment.append(spacer);
      }
      for (let index = range.start; index < range.end; index += 1)
        fragment.append(createLibraryRow(filteredLibraryTracks[index], index));
      if (range.bottom > 0) {
        const spacer = document.createElement("div");
        spacer.className = "track-list-spacer";
        spacer.style.height = `${range.bottom}px`;
        spacer.setAttribute("aria-hidden", "true");
        fragment.append(spacer);
      }
      trackList.replaceChildren(fragment);
      trackList.scrollTop = scrollTop;
      renderedLibraryWindow = {
        collection: activeCollection,
        start: range.start,
        end: range.end,
      };
      dependencies.preview.updatePreviewButtons();
    }

    function scheduleLibraryWindowRender() {
      if (libraryRenderFrame) return;
      libraryRenderFrame = window.requestAnimationFrame(() => {
        libraryRenderFrame = 0;
        renderVisibleLibraryRows();
      });
    }

    function restoreCollections() {
      // Ein erneuter Anmeldeversuch nutzt das bereits laufende Einlesen weiter.
      if (loadingCollections) return loadingCollections;
      const loading = loadCollections(loadGeneration).finally(() => {
        if (loadingCollections === loading) loadingCollections = null;
      });
      collectionsReady = loadingCollections = loading;
      return loading;
    }

    async function loadCollections(generation) {
      try {
        setLibraryStatus("Bibliothek wird eingelesen …");
        const [musicCatalog, jingleCatalog, savedPlaylists] = await Promise.all(
          [
            window.mischwerk.loadMusicLibrary(),
            window.mischwerk.loadJingleLibrary(),
            window.mischwerk.loadPlaylists(),
          ],
        );
        if (generation !== loadGeneration) return;
        dependencies.playlists.replaceAll(savedPlaylists);
        if (musicCatalog && !musicCatalog.error) {
          setLibraryIssues("music", musicCatalog);
          catalogFolderNames.music = musicCatalog.folderName;
          for (const track of musicCatalog.tracks) tracks.set(track.id, track);
          void dependencies.wishes.refreshWishLibrary();
          if (musicCatalog.skipped === 0)
            dependencies.playlists.retainTracks((id) => tracks.has(id));
        } else if (musicCatalog?.error) {
          setLibraryStatus(musicCatalog.error);
        }
        if (jingleCatalog && !jingleCatalog.error) {
          setLibraryIssues("jingles", jingleCatalog);
          catalogFolderNames.jingles = jingleCatalog.folderName;
          for (const jingle of jingleCatalog.tracks)
            jingles.set(jingle.id, jingle);
        } else if (jingleCatalog?.error) {
          setLibraryStatus(jingleCatalog.error);
        }
        const savedQueue = await window.mischwerk.loadQueue();
        const wishState = await window.mischwerk.loadWishQueueState?.();
        if (generation !== loadGeneration) return;
        dependencies.queue.wishQueue.restore(
          savedQueue.filter((id) => getTrackById(id)),
          wishState,
        );
        dependencies.queue.markReady(true);
        locationLabel.textContent =
          catalogFolderNames.music || "Noch kein Ordner ausgewählt";
        if (!musicCatalog?.error && !jingleCatalog?.error && /^(?:Bibliothek wird eingelesen|Prüfe Titel)/.test(libraryStatus.textContent))
          setLibraryStatus("Bibliothek bereit");
        renderLibrary();
        dependencies.queue.queueChanged();
      } catch {
        if (generation !== loadGeneration) return;
        dependencies.queue.markReady(false);
        dependencies.queue.queueChanged();
        setLibraryStatus(
          "Bibliothek und Warteschlange konnten nicht vollständig geladen werden. Der gespeicherte Stand bleibt erhalten.",
        );
      }
    }

    function setLibraryStatus(text) {
      if (libraryStatus.title === text && !libraryStatus.hidden) return;
      libraryStatus.lastChild.textContent = ` ${text}`;
      libraryStatus.title = text;
      libraryStatus.hidden = false;
    }

    function setLibraryIssues(kind, catalog = {}) {
      const key = kind === "jingle" || kind === "jingles" ? "jingles" : "music";
      const skipped =
        Number.isInteger(catalog.skipped) && catalog.skipped > 0
          ? catalog.skipped
          : 0;
      const issues = Array.isArray(catalog.issues)
        ? catalog.issues
            .filter(
              (issue) =>
                typeof issue?.name === "string" &&
                typeof issue?.reason === "string",
            )
            .slice(0, 200)
        : [];
      libraryIssues.set(key, { skipped, issues });
      libraryIssuesButton.hidden = ![...libraryIssues.values()].some(
        (entry) => entry.skipped > 0,
      );
    }

    function updateTrackLastPlayed(trackId, lastPlayed) {
      if (!trackId || !Number.isFinite(lastPlayed?.playedAt)) return;
      const track = getTrackById(trackId);
      if (!track) return;
      track.lastPlayedAt = lastPlayed.playedAt;
      if (!lastPlayed.saved)
        setLibraryStatus("Wiedergabezeit konnte nicht gespeichert werden.");
      if ((activeCollection === "jingles" ? jingles : tracks).has(trackId))
        renderLibrary();
    }

    // Leert Musik- und Jinglekatalog beim Abmelden; gespeicherte Ordner bleiben unverändert.
    function clear() {
      loadGeneration += 1;
      loadingCollections = null;
      tracks.clear();
      jingles.clear();
    }

    function prepare() {
      collectionsReady = Promise.resolve();
      addFolderButton = document.querySelector("#add-folder");
      locationLabel = document.querySelector("#library-location");
      libraryTotalLabel = document.querySelector("#library-total");
      libraryDurationLabel = document.querySelector("#library-duration");
      collectionTitle = document.querySelector("#collection-title");
      collectionCount = document.querySelector("#collection-count");
      searchInput = document.querySelector("#search");
      genreFilter = document.querySelector("#genre-filter");
      searchRow = document.querySelector(".search-row");
      libraryPanel = document.querySelector(".library-panel");
      libraryTableHead = document.querySelector(".table-head");
      trackList = document.querySelector("#track-list");
      libraryEmpty = document.querySelector("#library-empty");
      libraryStatus = document.querySelector("#library-status");
      libraryIssuesButton = document.querySelector("#library-issues-details");
      libraryIssuesDialog = document.querySelector("#library-issues-dialog");
      libraryIssues = new Map();
      tracks = new Map();
      jingles = new Map();
      activeCollection = "music";
      catalogFolderNames = { music: "", jingles: "" };
      filteredLibraryTracks = [];
      librarySort = { field: null, direction: "asc" };
      renderedLibraryWindow = null;
      libraryRenderFrame = 0;
      libraryRowHeight = 41;
      libraryVirtualizationThreshold = 80;
      libraryOverscan = 10;
      searchRenderScheduled = false;
    }
    function connect() {
      window.mischwerk.onLibraryProgress((progress) => {
        // Der automatische Abgleich läuft ruhig im Hintergrund; sichtbarer Fortschritt
        // gehört nur zum ausdrücklich gestarteten Einlesen eines Ordners.
        if (progress.watched) return;
        if (progress.phase === "searching") {
          return;
        }
        if (progress.phase === "reading") {
          const total = progress.total || 0;
          if (!total) setLibraryStatus("Keine MP3-Dateien gefunden");
          else
            setLibraryStatus(
              `Prüfe Titel ${progress.current || 0} von ${total}`,
            );
        }
      });
      window.mischwerk.onLibraryChanged(async ({ kind, catalog }) => {
        if (!catalog || !Array.isArray(catalog.tracks)) return;
        const isMusic = kind === "music";
        const target = isMusic ? tracks : jingles;
        const previousCount = target.size;
        const nextTracks = new Map(
          catalog.tracks.map((track) => [track.id, track]),
        );
        const addedCount = catalog.tracks.filter(
          (track) => !target.has(track.id),
        ).length;
        const changedTracks = catalog.tracks.some((track) => {
          const previous = target.get(track.id);
          return (
            !previous || JSON.stringify(previous.genres || null) !== JSON.stringify(track.genres || null) ||
            [
              "title",
              "artist",
              "album",
              "genre",
              "year",
              "duration",
              "lastPlayedAt",
            ].some(
              (field) => (previous[field] ?? null) !== (track[field] ?? null),
            )
          );
        });
        const issuesBefore = libraryIssues.get(isMusic ? "music" : "jingles");
        const issuesChanged =
          (issuesBefore?.skipped || 0) !== (catalog.skipped || 0) ||
          JSON.stringify(issuesBefore?.issues || []) !==
            JSON.stringify(catalog.issues || []);
        if (
          previousCount === nextTracks.size &&
          !changedTracks &&
          !issuesChanged &&
          catalogFolderNames[isMusic ? "music" : "jingles"] ===
            catalog.folderName
        ) {
          // Neue Analysewerte übernehmen, ohne dieselben Zeilen und ihren Fokus neu aufzubauen.
          for (const [id, track] of nextTracks)
            Object.assign(target.get(id), track);
          dependencies.playback.refreshRamps();
          return;
        }
        catalogFolderNames[isMusic ? "music" : "jingles"] = catalog.folderName;
        if (kind === "music") dependencies.queue.resetPrioritizedHead();
        const removedIds =
          catalog.skipped === 0
            ? [...target.keys()].filter((id) => !nextTracks.has(id))
            : [];
        if (catalog.skipped === 0) target.clear();
        for (const [trackId, track] of nextTracks) target.set(trackId, track);
        if (isMusic) dependencies.wishes.refreshWishLibrary();

        await dependencies.playback.handleRemovedTracks(removedIds);
        await dependencies.preview.stopIfMissing(
          (id) => tracks.has(id) || jingles.has(id),
        );
        await dependencies.jingles.stopIfMissing((id) => jingles.has(id));
        if (kind === "music" && catalog.skipped === 0)
          dependencies.playlists.retainTracks((id) => tracks.has(id));
        if (catalog.skipped === 0) {
          for (
            let index = dependencies.queue.queue.length - 1;
            index >= 0;
            index -= 1
          ) {
            if (!getTrackById(dependencies.queue.queue[index]))
              dependencies.queue.wishQueue.remove(index);
          }
        }
        if (kind === activeCollection)
          locationLabel.textContent = catalog.folderName;
        renderLibrary();
        dependencies.queue.queueChanged();
        setLibraryIssues(kind, catalog);
        if (catalog.skipped > 0)
          setLibraryStatus(
            `${catalog.skipped} Einträge übersprungen · Details verfügbar`,
          );
        else if (addedCount > 0)
          setLibraryStatus(
            `${addedCount} ${addedCount === 1 ? "neuer Titel" : "neue Titel"} übernommen`,
          );
        if (removedIds.length && dependencies.show.isAutoDjActive())
          void dependencies.show.prepareNextTrack();
      });
      dependencies.audioEvents.on("engine-stopped", () =>
        setLibraryStatus("Audiokomponente beendet"),
      );
      window.mischwerk.onLibraryWatchError(
        ({ kind, incomplete, skipped, issues } = {}) => {
          const label = kind === "jingles" ? "Jingle-Ordner" : "Musikordner";
          if (incomplete) setLibraryIssues(kind, { skipped, issues });
          setLibraryStatus(
            incomplete
              ? `${label}: ${skipped || 0} ${skipped === 1 ? "Eintrag" : "Einträge"} übersprungen`
              : `${label}: automatischer Abgleich läuft weiter`,
          );
        },
      );
      document.addEventListener("pointerdown", (event) => {
        if (event.target.closest(".track-actions, .queue-row-actions")) return;
        closeRowActionMenus();
      });
      document.addEventListener("keydown", (event) => {
        if (event.key !== "Escape") return;
        closeRowActionMenus();
      });
      document.addEventListener("scroll", closeRowActionMenus, true);
      libraryIssuesButton.addEventListener("click", () => {
        const list = document.querySelector("#library-issues-list");
        list.replaceChildren();
        let total = 0;
        for (const [kind, entry] of libraryIssues) {
          total += entry.skipped;
          for (const issue of entry.issues) {
            const item = document.createElement("li");
            const name = document.createElement("strong");
            name.textContent = `${kind === "jingles" ? "Jingles" : "Musik"} · ${issue.name}`;
            const reason = document.createElement("span");
            reason.textContent = `${issue.kind === "directory" ? "Ordner" : "Datei"}: ${issue.reason}`;
            item.append(name, reason);
            list.append(item);
          }
        }
        document.querySelector("#library-issues-summary").textContent =
          `${total} ${total === 1 ? "Eintrag wurde" : "Einträge wurden"} beim Einlesen übersprungen.`;
        if (!list.children.length) {
          const item = document.createElement("li");
          item.textContent =
            "Für diesen Abgleich sind keine weiteren Dateidetails verfügbar.";
          list.append(item);
        } else if (total > list.children.length) {
          const item = document.createElement("li");
          item.textContent =
            "Die Anzeige ist auf die ersten 200 Hinweise je Sammlung begrenzt.";
          list.append(item);
        }
        libraryIssuesDialog.showModal();
      });
      document
        .querySelector("#library-issues-close")
        .addEventListener("click", () => libraryIssuesDialog.close());
      libraryIssuesDialog.addEventListener("click", (event) => {
        if (event.target === libraryIssuesDialog) libraryIssuesDialog.close();
      });
      addFolderButton.addEventListener("click", () => {
        if (activeCollection === "playlists")
          dependencies.playlists.openPlaylistDialog();
        else if (activeCollection === "jingles") void chooseJingleFolder();
        else void chooseMusicFolder();
      });
      document.querySelectorAll("[data-collection]").forEach((tab) => {
        tab.addEventListener("click", () =>
          setCollection(tab.dataset.collection),
        );
      });
      document.querySelectorAll(".table-sort").forEach((button) => {
        button.addEventListener("click", () => {
          const field = button.dataset.sort;
          if (librarySort.field !== field)
            librarySort = { field, direction: "asc" };
          else if (librarySort.direction === "asc")
            librarySort = { field, direction: "desc" };
          else librarySort = { field: null, direction: "asc" };
          document.querySelectorAll(".table-sort").forEach((sortButton) => {
            const active = sortButton.dataset.sort === librarySort.field;
            sortButton.classList.toggle("is-sorted", active);
            if (active) sortButton.dataset.direction = librarySort.direction;
            else delete sortButton.dataset.direction;
            sortButton
              .closest("[role=columnheader]")
              .setAttribute(
                "aria-sort",
                active
                  ? librarySort.direction === "asc"
                    ? "ascending"
                    : "descending"
                  : "none",
              );
          });
          renderLibrary({ resetScroll: true });
        });
      });
      searchInput.addEventListener("input", () => {
        if (searchRenderScheduled) return;
        searchRenderScheduled = true;
        window.requestAnimationFrame(() => {
          searchRenderScheduled = false;
          renderLibrary({ resetScroll: true });
        });
      });
      genreFilter.addEventListener("change", () =>
        renderLibrary({ resetScroll: true }),
      );
      document.addEventListener("keydown", (event) => {
        if (
          (event.ctrlKey || event.metaKey) &&
          event.key.toLowerCase() === "k"
        ) {
          event.preventDefault();
          searchInput.focus();
          searchInput.select();
        }
      });
      trackList.addEventListener("scroll", scheduleLibraryWindowRender, {
        passive: true,
      });
      window.addEventListener("resize", scheduleLibraryWindowRender);
    }
    return {
      prepare,
      connect,
      clear,
      getTrackById,
      isCollectionActive: (name) => activeCollection === name,
      // Lesesicht auf die Kataloge; Änderungen erfolgen ausschließlich in dieser Komponente.
      get jingles() {
        return jingles;
      },
      get tracks() {
        return tracks;
      },
      positionRowActionMenu,
      renderLibrary,
      restoreCollections,
      setLibraryStatus,
      updateTrackLastPlayed,
      whenCollectionsReady: () => collectionsReady,
    };
  }
  root.MischwerkLibraryPanel = { createLibraryPanel };
})(window);
