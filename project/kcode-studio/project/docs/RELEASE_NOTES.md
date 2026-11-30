# KCode Studio 1.0 – Starter-Release

Der Starter enthält den lokalen KCode-Editor mit Live-Vorschau, neun
Zielprofilen, automatischem Import, Auswahlformatierung, mehrzeiligen
MyChannel-Feldern, Zeichenzähler, Channelverweisen, Kopieren und PNG-Export.

- Der Regenbogen-Umlauf färbt die gesamte Markierung Zeichen für Zeichen.
  Fett, Kursiv, Farbe und Schriftgröße lassen sich kombinieren.
- Das Menü fügt Links, Bausteine, Trennlinien und gepunktete Umbrüche als
  Roh-KCode ein.
- Der Import erkennt gepaarte Fett- und Kursivmarkierungen und erhält die
  Ausrichtung beim erneuten Einfügen des erzeugten KCodes.
- Importierte Bausteine folgen den Zielprofilen. In Wildspace gilt dieselbe
  Größenbegrenzung für Vorschau und Ausgabe.

**KCode-Studio-Setup.exe** herunterladen und ausführen. Benötigt werden Windows
x64 und Administratorrechte für die Installation; die .NET-10-Laufzeit ist
enthalten. Das Setup erstellt einen Startmenü-Eintrag und auf Wunsch eine
Desktop-Verknüpfung. Offline-Kurzanleitung und MIT-Lizenz werden mitinstalliert.

Vor dem Schließen den KCode kopieren und bei Bedarf extern speichern;
Arbeitsstände werden nicht automatisch gesichert. Der Editor sendet selbst
nichts an Knuddels und prüft die tatsächliche Zielanzeige nicht live.

Die vorhandenen Fach- und Oberflächenprüfungen laufen im Windows-Build mit.
Ausgeliefert wird ausschließlich der Installer, ohne zusätzliche Beilagen.
Der tatsächlich gebaute Installer wird in einem eigenen Prüfverzeichnis
installiert und deinstalliert; die installierte WPF-Anwendung wird ohne sichtbares
Fenster geprüft. Produktive UAC-, Zwischenablage- und Knuddels-Abnahmen bleiben
davon getrennt. Die veröffentlichte Datei wird erneut heruntergeladen und
bytegleich geprüft. Die lokale Releaseablage liegt unter
`<Dokumente>\Releases\Windows\KCode Studio`.

Private Veröffentlichung: GitHub-Zugriff auf das Repository ist erforderlich.
MIT, Copyright 2026 KCode Studio contributors.
