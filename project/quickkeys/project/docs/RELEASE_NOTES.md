# Knuddels QuickKeys 1.0 – Starter-Release

Vollständiger bisheriger C#/WPF-Funktionsstand als einheitlicher Starter 1.0:
globale QuickKeys, bearbeitbare Textbausteine, Merkhilfe, Teamleiter-Menü,
Tray, Sicherungen und Fokuswechselschutz. Die Funktionen früherer lokaler
Arbeitsversionen bis 1.4 bleiben enthalten.

Das neue PNG-Q-Logo verwendet die bestehende Indigo-/Blaupalette und erscheint
in Oberfläche, Fenstern, Merkhilfe, Teamleiter-Menü, Tray, Setup und Überblick.
Passende Windows-Symbolgrößen werden aus derselben PNG-Quelle erzeugt.
Einstellungen und Windows-Upgrade-Identitäten bleiben kompatibel.

## Installation

**KnuddelsQuickKeys-Setup.exe** herunterladen und ausführen. Windows x64 und
Administratorrechte sind erforderlich. Die .NET-10-Laufzeit ist enthalten.
Das Setup installiert nach `C:\Program Files\Knuddels QuickKeys` und erstellt
Desktop- und Startmenü-Verknüpfungen. Den Autostart bei Bedarf in der App
aktivieren. Normale QuickKeys senden in das aktive Programm; Alt+Z sendet
standardmäßig `/admin ?time` mit Enter.

Zusätzliche Manifest- und Prüfsummendateien werden nicht erzeugt.
Die Ausgabe wurde mit den vorhandenen automatisierten Tests gebaut. Der
Installer wurde zur Paketprüfung entpackt; eine echte Installation, globale
Tasteneingaben und Änderungen an Benutzeraufgaben sind kein Teil dieser Tests.
Die enthaltene Anwendung prüft die passive WPF-Ansicht ohne Windows-Integration.
Die lokale Releaseablage ist `<Dokumente>\Releases\Windows\Knuddels QuickKeys`.
Der tatsächlich veröffentlichte Download wird erneut geladen und bytegleich
mit dem geprüften Bau sowie der lokalen Ablage verglichen.

Eine Projektlizenz ist weiterhin offen. Der Download setzt Zugriff auf das
private Repository `PolaroidK/Knuddels` voraus; der Release gehört zum Tag
`quickkeys/v1.0` des Bereichs `project/quickkeys`.
