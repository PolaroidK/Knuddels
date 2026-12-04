(function (root) {
  "use strict";

  // Zuständigkeit: playlists. Zustand bleibt in dieser Programminstanz.
  function createPlaylistsPanel(dependencies) {
    let playlistList,
      playlistDialog,
      playlistForm,
      playlistNameInput,
      playlistTypeSelect,
      playlistValueSelect,
      playlistGenreInput,
      playlistValueLabel,
      playlistValueHint,
      playlistFormStatus,
      playlistSubmitButton,
      playlistTrackDialog,
      playlistTrackTitle,
      playlistTrackSearch,
      playlistTrackOptions,
      playlistTrackStatus,
      playlistTrackSave,
      playlists,
      editingPlaylistId,
      selectedPlaylistTrackIds;
    function decadeLabel(value) {
      const decade = Number(value);
      return decade < 2000 ? `${String(decade).slice(-2)}er` : `${decade}er`;
    }

    function playlistTracks(playlist) {
      if (playlist.type === "manual")
        return (playlist.trackIds || [])
          .map((id) => dependencies.library.tracks.get(id))
          .filter(Boolean);
      return [...dependencies.library.tracks.values()].filter((track) =>
        window.MischwerkPlaylistRules.matchesTrack(track, playlist),
      );
    }

    // Rendert die Playlistliste und liefert die Anzahl für die Kopfzeile der Bibliothek.
    function renderPlaylists() {
      playlistList.replaceChildren();
      playlistList.hidden = false;
      if (!playlists.length) return 0;

      const sortedPlaylists = [...playlists].sort((left, right) =>
        left.name.localeCompare(right.name, "de", {
          numeric: true,
          sensitivity: "base",
        }),
      );
      for (const playlist of sortedPlaylists) {
        const matchingTracks = playlistTracks(playlist);
        const row = document.createElement("div");
        row.className = `playlist-card${playlist.type === "manual" ? " is-manual" : ""}`;
        row.setAttribute("role", "listitem");
        const copy = document.createElement("div");
        copy.className = "playlist-card-copy";
        const title = document.createElement("strong");
        title.textContent = playlist.name;
        const detail = document.createElement("small");
        detail.textContent =
          playlist.type === "manual"
            ? "Eigene Titelauswahl"
            : playlist.type === "year" || playlist.type === "decade"
              ? `Jahrzehnt · ${decadeLabel(playlist.value)}`
              : window.MischwerkPlaylistRules.mainGroups.includes(playlist.value)
                ? `Hauptgruppe · ${playlist.value}`
                : `Genre · ${playlist.value}`;
        copy.append(title, detail);
        const count = document.createElement("span");
        count.className = "playlist-card-count";
        count.textContent = `${matchingTracks.length} Titel`;
        const play = document.createElement("button");
        play.className = "playlist-play-button";
        play.type = "button";
        play.textContent = "▶ Abspielen";
        play.disabled = matchingTracks.length === 0;
        play.setAttribute(
          "aria-label",
          `${playlist.name} mit ${matchingTracks.length} Titeln einreihen und abspielen`,
        );
        play.addEventListener("click", () => playPlaylist(playlist));
        if (playlist.type === "manual") {
          const edit = document.createElement("button");
          edit.className = "playlist-edit-button";
          edit.type = "button";
          edit.textContent = "Titel wählen";
          edit.setAttribute(
            "aria-label",
            `Titel für Playlist ${playlist.name} auswählen`,
          );
          edit.addEventListener("click", () =>
            openPlaylistTrackDialog(playlist),
          );
          row.append(copy, count, edit, play);
        }
        const remove = document.createElement("button");
        remove.className = "playlist-delete-button";
        remove.type = "button";
        remove.textContent = "×";
        remove.setAttribute("aria-label", `Playlist ${playlist.name} löschen`);
        remove.addEventListener("click", async () => {
          try {
            const saved = await window.mischwerk.deletePlaylist(playlist.id);
            playlists.splice(0, playlists.length, ...saved);
            dependencies.library.renderLibrary();
          } catch (error) {
            dependencies.library.setLibraryStatus(
              error.message || "Playlist konnte nicht gelöscht werden.",
            );
          }
        });
        if (playlist.type !== "manual") row.append(copy, count, play);
        row.append(remove);
        playlistList.append(row);
      }
      return playlists.length;
    }

    function playPlaylist(playlist) {
      const matchingTracks = playlistTracks(playlist);
      if (!matchingTracks.length) return;
      const remaining = 1000 - dependencies.queue.queue.length;
      if (remaining <= 0) {
        dependencies.library.setLibraryStatus(
          "Die Warteschlange enthält bereits 1.000 Titel.",
        );
        return;
      }
      dependencies.queue.wishQueue.insert(
        matchingTracks.slice(0, remaining).map((track) => track.id),
      );
      if (matchingTracks.length > remaining)
        dependencies.library.setLibraryStatus(
          "Die Warteschlange wurde bis zur Grenze von 1.000 Titeln ergänzt.",
        );
      dependencies.queue.queueChanged();
      if (!dependencies.show.isAutoDjActive())
        void dependencies.show.startAutoDj();
    }

    function updatePlaylistValueOptions() {
      const type = playlistTypeSelect.value;
      const valueField = playlistValueSelect.closest(".settings-field");
      const manual = type === "manual";
      const genre = type === "genre";
      valueField.hidden = manual;
      valueField.htmlFor = genre ? "playlist-genre-value" : "playlist-value";
      playlistValueSelect.hidden = genre;
      playlistValueSelect.disabled = type !== "decade";
      playlistValueSelect.required = type === "decade";
      playlistGenreInput.hidden = !genre;
      playlistGenreInput.disabled = !genre;
      playlistGenreInput.required = genre;
      playlistForm.querySelector(".playlist-auto-label").textContent = manual
        ? "Playlist-Typ"
        : "Automatisch zusammenstellen nach";
      playlistFormStatus.textContent = "";
      playlistValueHint.textContent = "";
      if (manual) {
        playlistSubmitButton.disabled = false;
        return;
      }
      if (genre) {
        const rules = window.MischwerkPlaylistRules;
        const genres = [...new Set([...dependencies.library.tracks.values()].flatMap(track => rules.genreValues(track)))].sort((a, b) => a.localeCompare(b, "de"));
        const groups = rules.mainGroups.filter(group => genres.some(value => rules.mainGroup(value) === group));
        const suggestions = [...new Set([...groups, ...genres])];
        const list = document.querySelector("#playlist-genre-values");
        list.replaceChildren(...suggestions.map(value => new Option(groups.includes(value) ? `${value} (Hauptgruppe)` : value, value)));
        playlistValueLabel.textContent = "Genre";
        playlistValueHint.textContent = "Eine Hauptgruppe wie „Rock“ enthält alle ihre Untergenres.";
        playlistSubmitButton.disabled = !window.MischwerkPlaylistRules.normalizeGenre(playlistGenreInput.value);
        return;
      }
      const values = window.MischwerkPlaylistRules.decades;
      playlistValueSelect.replaceChildren();
      for (const value of values) {
        const option = document.createElement("option");
        option.value = String(value);
        option.textContent =
          type === "decade" ? decadeLabel(value) : String(value);
        playlistValueSelect.append(option);
      }
      playlistValueLabel.textContent =
        type === "decade" ? "Jahrzehnt" : "Genre";
      playlistValueHint.textContent = "Beispiel: 90er = 1991–1999.";
      playlistSubmitButton.disabled = values.length === 0;
    }

    function renderPlaylistTrackOptions() {
      const query = MischwerkLibrarySearch.normalizeQuery(
        playlistTrackSearch.value,
      );
      const visibleTracks = [...dependencies.library.tracks.values()].filter(
        (track) => !query || MischwerkLibrarySearch.matchesTrack(track, query),
      );
      playlistTrackOptions.replaceChildren();
      if (!visibleTracks.length) {
        const empty = document.createElement("div");
        empty.className = "playlist-track-empty";
        empty.textContent = dependencies.library.tracks.size
          ? "Keine passenden Titel gefunden."
          : "Lies zuerst einen Musikordner ein.";
        playlistTrackOptions.append(empty);
        return;
      }
      for (const track of visibleTracks) {
        const label = document.createElement("label");
        label.className = "playlist-track-option";
        const checkbox = document.createElement("input");
        checkbox.type = "checkbox";
        checkbox.checked = selectedPlaylistTrackIds.has(track.id);
        checkbox.addEventListener("change", () => {
          if (checkbox.checked) selectedPlaylistTrackIds.add(track.id);
          else selectedPlaylistTrackIds.delete(track.id);
          playlistTrackStatus.textContent = `${selectedPlaylistTrackIds.size} Titel ausgewählt`;
        });
        const copy = document.createElement("span");
        const title = document.createElement("strong");
        title.textContent = track.title;
        const artist = document.createElement("small");
        artist.textContent = track.artist;
        copy.append(title, artist);
        label.append(checkbox, copy);
        playlistTrackOptions.append(label);
      }
    }

    function openPlaylistTrackDialog(playlist) {
      editingPlaylistId = playlist.id;
      selectedPlaylistTrackIds = new Set(
        (playlist.trackIds || []).filter((id) =>
          dependencies.library.tracks.has(id),
        ),
      );
      playlistTrackTitle.textContent = `Titel für „${playlist.name}“`;
      playlistTrackSearch.value = "";
      playlistTrackStatus.textContent = `${selectedPlaylistTrackIds.size} Titel ausgewählt`;
      renderPlaylistTrackOptions();
      playlistTrackDialog.showModal();
      playlistTrackSearch.focus();
    }

    function openPlaylistDialog() {
      playlistNameInput.value = "";
      playlistGenreInput.value = "";
      playlistTypeSelect.value = "genre";
      playlistFormStatus.textContent = "";
      updatePlaylistValueOptions();
      playlistDialog.showModal();
      playlistNameInput.focus();
    }

    function prepare() {
      playlistList = document.querySelector("#playlist-list");
      playlistDialog = document.querySelector("#playlist-dialog");
      playlistForm = document.querySelector("#playlist-form");
      playlistNameInput = document.querySelector("#playlist-name");
      playlistTypeSelect = document.querySelector("#playlist-type");
      playlistValueSelect = document.querySelector("#playlist-value");
      playlistGenreInput = document.querySelector("#playlist-genre-value");
      playlistGenreInput.maxLength = window.MischwerkPlaylistRules.maxGenreLength;
      playlistValueLabel = document.querySelector("#playlist-value-label");
      playlistValueHint = document.querySelector("#playlist-value-hint");
      playlistFormStatus = document.querySelector("#playlist-form-status");
      playlistSubmitButton = document.querySelector("#playlist-submit");
      playlistTrackDialog = document.querySelector("#playlist-track-dialog");
      playlistTrackTitle = document.querySelector("#playlist-track-title");
      playlistTrackSearch = document.querySelector("#playlist-track-search");
      playlistTrackOptions = document.querySelector("#playlist-track-options");
      playlistTrackStatus = document.querySelector("#playlist-track-status");
      playlistTrackSave = document.querySelector("#playlist-track-save");
      playlists = [];
      editingPlaylistId = null;
      selectedPlaylistTrackIds = new Set();
    }
    function connect() {
      playlistTypeSelect.addEventListener("change", updatePlaylistValueOptions);
      playlistGenreInput.addEventListener("input", () => {
        playlistSubmitButton.disabled = !window.MischwerkPlaylistRules.normalizeGenre(playlistGenreInput.value);
      });
      playlistTrackSearch.addEventListener("input", renderPlaylistTrackOptions);
      playlistForm.addEventListener("submit", async (event) => {
        event.preventDefault();
        const value =
          playlistTypeSelect.value === "decade"
            ? Number(playlistValueSelect.value)
            : playlistGenreInput.value;
        playlistSubmitButton.disabled = true;
        playlistFormStatus.textContent = "Playlist wird gespeichert …";
        try {
          const playlist = await window.mischwerk.createPlaylist({
            name: playlistNameInput.value,
            type: playlistTypeSelect.value,
            value,
          });
          playlists.push(playlist);
          playlistDialog.close();
          if (dependencies.library.isCollectionActive("playlists"))
            dependencies.library.renderLibrary();
          dependencies.library.setLibraryStatus(
            `Playlist „${playlist.name}“ erstellt`,
          );
        } catch (error) {
          playlistFormStatus.textContent =
            error.message || "Playlist konnte nicht gespeichert werden.";
        } finally {
          playlistSubmitButton.disabled = playlistTypeSelect.value === "genre"
            ? !window.MischwerkPlaylistRules.normalizeGenre(playlistGenreInput.value)
            : playlistTypeSelect.value === "decade" && playlistValueSelect.options.length === 0;
        }
      });
      document
        .querySelector("#playlist-dialog-close")
        .addEventListener("click", () => playlistDialog.close());
      document
        .querySelector("#playlist-cancel")
        .addEventListener("click", () => playlistDialog.close());
      playlistDialog.addEventListener("click", (event) => {
        if (event.target === playlistDialog) playlistDialog.close();
      });
      document
        .querySelector("#playlist-track-dialog-close")
        .addEventListener("click", () => playlistTrackDialog.close());
      document
        .querySelector("#playlist-track-cancel")
        .addEventListener("click", () => playlistTrackDialog.close());
      playlistTrackDialog.addEventListener("click", (event) => {
        if (event.target === playlistTrackDialog) playlistTrackDialog.close();
      });
      playlistTrackSave.addEventListener("click", async () => {
        if (!editingPlaylistId) return;
        playlistTrackSave.disabled = true;
        playlistTrackStatus.textContent = "Auswahl wird gespeichert …";
        try {
          const updated = await window.mischwerk.updatePlaylistTracks(
            editingPlaylistId,
            [...selectedPlaylistTrackIds],
          );
          const index = playlists.findIndex(
            (playlist) => playlist.id === updated.id,
          );
          if (index >= 0) playlists[index] = updated;
          playlistTrackDialog.close();
          dependencies.library.renderLibrary();
        } catch (error) {
          playlistTrackStatus.textContent =
            error.message || "Titelauswahl konnte nicht gespeichert werden.";
        } finally {
          playlistTrackSave.disabled = false;
        }
      });
    }
    return {
      prepare,
      connect,
      openPlaylistDialog,
      playPlaylist,
      playlistTracks,
      renderPlaylists,
      setListVisible(visible) {
        playlistList.hidden = !visible;
      },
      replaceAll(saved) {
        playlists.splice(0, playlists.length, ...saved);
      },
      // Entfernt aus eigenen Titelauswahlen Titel, die im vollständigen Katalog fehlen.
      retainTracks(isAvailable) {
        for (const playlist of playlists) {
          if (playlist.type === "manual")
            playlist.trackIds = (playlist.trackIds || []).filter(isAvailable);
        }
      },
      clear() {
        playlists.length = 0;
      },
      list: () => playlists.map((playlist) => ({ ...playlist })),
    };
  }
  root.MischwerkPlaylistsPanel = { createPlaylistsPanel };
})(window);
