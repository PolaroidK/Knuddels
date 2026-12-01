(function (root) {
  "use strict";

  // Zuständigkeit: Koordination von Profilwechsel und Abmelden über die Befehle der
  // beteiligten Komponenten. Hält selbst keinen Fachzustand.
  function createStudioSession(dependencies) {
    // Lädt die profilbezogene Darstellung und startet das Einlesen der Sammlungen.
    function prepareProfile() {
      dependencies.appearance.loadProfilePreferences();
      dependencies.crossfade.loadProfile();
      dependencies.shell.updateClock();
      dependencies.playback.updateDeckPlaceholders();
      dependencies.queue.queueChanged();
      return dependencies.library.restoreCollections();
    }

    // Beendet Übergabe, Sendung, Mixpilot, Wiedergabe, Vorhören und Mikrofon.
    async function stopActivity() {
      await dependencies.show.stopForSignOut();
      await Promise.all([
        dependencies.playback.unloadAll(),
        dependencies.preview.stopPreview(),
        dependencies.microphone.stop(),
      ]);
    }

    // Verwirft nach dem Abmelden alle kontobezogenen Daten der Oberfläche.
    function clearAccount() {
      dependencies.wishes.wishController.setIdentity("");
      dependencies.queue.reset();
      dependencies.library.clear();
      dependencies.playlists.clear();
      void dependencies.wishes.refreshWishLibrary();
      dependencies.library.renderLibrary();
      dependencies.queue.queueChanged();
    }

    return {
      prepare() {},
      connect() {},
      prepareProfile,
      stopActivity,
      clearAccount,
    };
  }
  root.MischwerkStudioSession = { createStudioSession };
})(window);
