(function (root) {
  "use strict";
  const wishSteps = [
    {
      target: "#wishes-list",
      title: "Musikwünsche aus Firebase",
      description:
        "Hier stehen alle offenen Wünsche in der bestätigten Firebase-Reihenfolge. Knuddels, Web und Android liefern Hörerwünsche; ihre Bearbeitung erfolgt im Studio.",
    },
    {
      target: "#wishes-list .wish-add",
      fallbackTarget: "#wishes-list",
      title: "Einen Wunsch übernehmen",
      description:
        "„Annehmen“ übernimmt den Wunsch nach Bestätigung; bei mehreren Aufnahmen wählst du zuerst die passende aus. Ein angenommener Wunsch wird mit seiner Aufnahme in der Warteschlange automatisch vorbereitet. Aktive Wiedergabe auf Deck A oder B meldet ihn als gespielt und entfernt ihn nach Bestätigung aus der offenen Liste. Vorladen und Pause zählen nicht. Die beschrifteten Aktionen bleiben direkt erreichbar.",
    },
    {
      target: "#missing-wishes-list",
      title: "Fehlende Musik ergänzen",
      description:
        "Hier stehen zusätzlich die Wünsche ohne Bibliothekstreffer. Füge die besorgte Musik deinem Musikordner hinzu: MischWerk erkennt sie automatisch und entfernt den Eintrag unten. Oben bleibt der Wunsch stehen.",
    },
  ];
  const studioTourSteps = [
    {
      target: ".topbar",
      title: "Kopfzeile, Konto und Sendestatus",
      description:
        "Nach der Kontoanmeldung erscheinen deine Initialen in der Kopfzeile. Die Statusanzeige zeigt den Verbindungszustand des Senders. Ein Klick auf die Uhr öffnet ein separates Fenster mit Deutschlandwetter, Höchst- und Tiefstwerten sowie kurzen Nachrichten aus den Feeds von Tagesschau und Deutschlandfunk.",
    },
    {
      target: ".studio-controls",
      title: "Automatischer Crossfade",
      description:
        "Tippe die maximale Übergangsdauer in Sekunden ein. Der Schalter direkt darunter aktiviert den Crossfade. Der Mixpilot plant Übergänge passend zum Ausklang und Einstieg der Titel.",
    },
    {
      target: ".deck-grid",
      title: "Deck A und Deck B",
      description:
        "Ein Deck kann spielen, während du auf dem anderen den nächsten Titel vorbereitest. „Vorbereitung“, „Wiedergabe“ und „ON AIR“ zeigen den jeweiligen Zustand.",
    },
    {
      target: ".deck-a .playback-bar",
      title: "Wiedergabe steuern",
      description:
        "Mit Zurück, Wiedergabe, Weiter und Entladen steuerst du das Deck. Über die Zeitleiste springst du im Titel. Lautsprecher und Regler verändern ausschließlich deine lokale Deck-Abhöre; der Sendepegel bleibt unverändert.",
    },
    {
      target: "#jingle-monitor-mute",
      title: "Intro, Outro und Jingles lokal abhören",
      description:
        "Der Kopfhörer schaltet deine lokale Abhöre von Intro, Outro und direkt eingespielten Jingles ein oder aus. Im Stream bleiben sie hörbar und laufen mit unverändertem Pegel weiter. Wenn du dem Stream zuhörst, kannst du damit die doppelte Wiedergabe vermeiden. Die Lautsprecher der Decks regeln deren lokale Abhöre unabhängig davon.",
    },
    {
      target: ".collection-tabs",
      title: "Musik, Jingles und Playlists",
      description:
        "Die Bibliothek trennt Musik, Jingles und Playlists. Wechsle hier zwischen den Sammlungen, ohne dass Jingles in der Musikliste auftauchen.",
    },
    {
      target: "#add-folder",
      title: "Ordner für Musik und Jingles",
      description:
        "Füge Musik- und Jingle-Ordner getrennt hinzu. MischWerk liest die Titel aus den ausgewählten Ordnern und aktualisiert die Bibliothek im Hintergrund.",
    },
    {
      target: ".search-row",
      title: "Suchen und filtern",
      description:
        "Suche nach Titel, Interpret, Genre oder Album. Über den Filter grenzt du die sichtbaren Titel nach Genre ein. Ziehe die Trennlinien zwischen den Spaltenüberschriften, um ihre Breiten anzupassen. Ein Doppelklick stellt die Standardbreiten wieder her.",
    },
    {
      target: ".track-list .track-row .row-menu-toggle",
      fallbackTarget: ".library-panel .table-head",
      title: "Titel vorhören und laden",
      description:
        "Über das Drei-Punkte-Menü kannst du einen Titel vorhören, auf Deck A oder B laden oder in die Warteschlange legen. Bei Jingles gibt es zusätzlich das direkte Einspielen.",
    },
    {
      target: 'button[data-collection="playlists"]',
      title: "Playlists verwalten",
      description:
        "Im Playlist-Bereich kannst du eigene Playlists anlegen, Titel hinzufügen und deren Reihenfolge bearbeiten. Eine Playlist lässt sich wie eine Sammlung für die Sendung verwenden.",
    },
    {
      target: ".queue-panel",
      title: "Warteschlange",
      description:
        "Ziehe Titel aus der Bibliothek hierher. Aus der Warteschlange kannst du einen Titel auf ein pausiertes Deck ziehen; der Eintrag bleibt dabei erhalten. Laufende Decks nehmen keinen Titel an. Ordne gewöhnliche Einträge durch Ziehen neu an oder entferne einzelne Titel. „Liste leeren“ entfernt die gesamte Warteschlange.",
    },
    {
      target: "#autodj-status",
      title: "Mixpilot",
      description:
        "Der Mixpilot übernimmt die Warteschlange bei Sendungsstart und bereitet den nächsten Titel vor. Die Anzeige meldet, ob er bereit ist, arbeitet oder wartet.",
    },
    ...wishSteps,
    {
      target: ".mic-block",
      title: "Mikrofon und Sprechtaste",
      description:
        "„Sprechen“ öffnet das Mikrofon, solange du die Taste hältst. Beim Loslassen wird es wieder geschlossen; während du sprichst, senkt MischWerk die Musik ab.",
    },
    {
      target: "#settings-panel-microphone",
      settingsTab: "microphone",
      title: "Mikrofon einrichten",
      description:
        "Unter Einstellungen → Mikrofon wählst du das Gerät und stellst Pegel, Klangbearbeitung und Musikabsenkung ein. Die Änderungen wirken auf deinen Sendemix.",
    },
    {
      target: "#topic-edit",
      title: "Sendethema bearbeiten",
      description:
        "Mit dem Stift bearbeitest du das Sendethema direkt in seinem Panel. Übernehmen speichert den Text; während deiner Sendung wird die öffentliche Änderung bestätigt. Abbrechen lässt den bisherigen Text bestehen. Intro und Outro werden dadurch nicht verändert.",
    },
    {
      target: "#broadcast-button",
      title: "Sendung vorbereiten",
      description:
        "Wähle Intro und Outro unabhängig voneinander aus und übernimm die Vorbereitung. Danach kannst du die Sendung starten; bei leerer Warteschlange fragt MischWerk, wie du fortfahren möchtest. Das Sendethema bearbeitest du separat am Stift.",
    },
    {
      target: ".station-status",
      title: "Live-Status und Sendungsende",
      description:
        "Vor der Sendung bestimmst du am Wunschbox-Schalter, ob Wünsche ab Sendestart erlaubt sind. Während der Sendung kannst du umschalten. „Sendung beenden“ spielt ein gewähltes Outro vollständig aus; eine leere Warteschlange beendet die Sendung nicht.",
    },
    {
      target: ".mode-section",
      settingsTab: "appearance",
      title: "Darstellung und Farbwelt",
      description:
        "Wähle hier den hellen oder dunklen Modus und deine Themefarbe. Die Oberfläche übernimmt die Farben für Bedienelemente, Status und Hervorhebungen.",
    },
    {
      target: "#account-chip",
      title: "MischWerk-Konto und Initialen",
      description:
        "Über deine Initialen öffnest du die Kontoeinstellungen oder meldest dich ab. Hier kannst du Namen und Kontoprofil verwalten; anschließend kann sich ein anderer DJ anmelden.",
    },
    {
      target: "#server-settings-form",
      settingsTab: "server",
      title: "SPCast und Serverzugang",
      description:
        "Trage deine Moderator-ID, den Benutzernamen und das Passwort ein. MischWerk bildet den Mountpoint aus der ID und speichert das Passwort geschützt auf diesem Gerät.",
    },
  ];
  root.MischwerkHelpContent = { studioTourSteps };
})(window);
