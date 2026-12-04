// Verbindet die zuständigen Oberflächenkomponenten; Fachzustand liegt bei deren Instanzen.
const studio = {};
// Meldungen der Audiokomponente werden über einen gemeinsamen Ereignisbus abonniert.
const audioEvents = window.MischwerkAudioEvents.createAudioEventBus({ api: window.mischwerk });

// Jede Komponente erhält nur die benannten Nachbarn; sie werden wegen gegenseitiger
// Verweise erst beim Zugriff aufgelöst.
function neighbours(...names) {
  const view = { audioEvents };
  for (const name of names)
    Object.defineProperty(view, name, { enumerable: true, get: () => studio[name] });
  return Object.freeze(view);
}

// Die Reihenfolge bestimmt prepare/connect und damit auch die Zustellreihenfolge der Audioereignisse.
studio.shell = window.MischwerkShellPanel.createShellPanel(neighbours("show"));
studio.library = window.MischwerkLibraryPanel.createLibraryPanel(
  neighbours("jingles", "playback", "playlists", "preview", "queue", "shell", "show", "wishes"),
);
studio.playlists = window.MischwerkPlaylistsPanel.createPlaylistsPanel(
  neighbours("library", "queue", "show"),
);
studio.queue = window.MischwerkQueuePanel.createQueuePanel(
  neighbours("library", "preview", "shell", "show", "wishes"),
);
studio.preview = window.MischwerkPreviewPanel.createPreviewPanel(neighbours("library", "shell"));
studio.jingles = window.MischwerkJinglesPanel.createJinglesPanel(
  neighbours("library", "preview", "queue", "show"),
);
studio.playback = window.MischwerkPlaybackPanel.createPlaybackPanel(
  neighbours("crossfade", "library", "queue", "shell", "show", "wishes"),
);
studio.microphone = window.MischwerkMicrophonePanel.createMicrophonePanel(neighbours());
studio.crossfade = window.MischwerkCrossfadePanel.createCrossfadePanel(
  neighbours("accounts", "appearance"),
);
studio.show = window.MischwerkShowControlPanel.createShowControlPanel(
  neighbours("crossfade", "jingles", "library", "playback", "queue"),
);
studio.appearance = window.MischwerkAppearancePanel.createAppearancePanel(
  neighbours("accounts", "crossfade"),
);
studio.settings = window.MischwerkSettingsPanel.createSettingsPanel(
  neighbours("appearance", "help", "microphone", "queue", "show"),
);
studio.help = window.MischwerkHelpPanel.createHelpPanel(neighbours("settings"));
studio.wishes = window.MischwerkWishesPanel.createWishesPanel(
  neighbours("library", "playback", "queue", "show"),
);
studio.accounts = window.MischwerkAccountsPanel.createAccountsPanel(
  neighbours("appearance", "crossfade", "help", "library", "microphone", "queue", "session", "settings", "shell", "show", "wishes"),
);
// Koordiniert Profilwechsel und Abmelden über die Befehle der beteiligten Komponenten.
studio.session = window.MischwerkStudioSession.createStudioSession(
  neighbours("appearance", "crossfade", "library", "microphone", "playback", "playlists", "preview", "queue", "shell", "show", "wishes"),
);
for (const component of Object.values(studio)) component.prepare();
for (const component of Object.values(studio)) component.connect();
audioEvents.start();
void studio.accounts.checkInitialAuthentication();
