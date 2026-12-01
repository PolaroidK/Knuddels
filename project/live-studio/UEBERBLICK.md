<p align="center"><img src="project/assets/readme-header.png" alt="MischWerk Live Studio – Musik, Moderation und Liveübertragung" width="100%" /></p>

<p align="center">
  <img src="https://img.shields.io/badge/Windows-x64-4b6675" alt="Windows x64" />
  <img src="https://img.shields.io/badge/Version-1.1-bc7546" alt="Version 1.1" />
  <img src="https://img.shields.io/badge/Electron-%2B%20.NET-665b75" alt="Electron und .NET" />
</p>

# MischWerk Live Studio

Dein Radio-Studio für Windows: zwei Decks, Musikbibliothek, Warteschlange, Mikrofon und Hörerwünsche in einer gemeinsamen Oberfläche. Bereite deine Sendung vor, übernimm vom AutoDJ und sende mit persönlichen SPCast- oder Icecast-Zugängen.

**[Installer herunterladen](https://github.com/PolaroidK/Windows-Web-App-MischWerk/releases/download/live-studio/v1.1/MischWerk-Live-Studio-Setup.exe)** · [Schnellstart](#schnellstart) · [Kurzanleitung](project/docs/ANLEITUNG.txt) · [Version 1.1](project/docs/RELEASE.md)

Das Repository ist privat. Für den Download benötigst du eine GitHub-Zugriffsberechtigung.

## Ein Blick ins Studio

![MischWerk Live Studio mit zentriertem Radio-Logo, zwei Decks, Musikbibliothek, Warteschlange und Wunschbox](project/docs/screenshots/live-studio-beispielbibliothek.png)

Echte Studiooberfläche mit synthetischen Beispieldaten aus der isolierten Funktionsvorschau. Die Anordnung passt sich an Fenstergröße und Zoom an; acht Farbwelten sowie Hell- und Dunkelmodus stehen zur Auswahl.

## Was das Studio bietet

| Bereich | Bedienung und Verhalten |
| --- | --- |
| **Zwei Decks** | Titel laden, abspielen, pausieren und im Titel springen. Titel aus Bibliothek oder Warteschlange auf freie oder pausierte Decks ziehen. Laufende Decks bleiben geschützt. |
| **Mixpilot und Crossfade** | Automatische Übergänge passend zum Einstieg und Ausklang. Maximale Dauer direkt eintippen und über den Schalter darunter aktivieren. Standard: höchstens drei Sekunden. |
| **Mikrofon** | Sprechtaste, Sprachverarbeitung und Musikabsenkung. Frei belegbare Taste, auch mit Umlauten, Sonderzeichen und Tastenkombinationen. |
| **Jingles** | Optionales Intro vor der Musik und Outro beim regulären Sendungsende. „Jingles“ schaltet nur deine lokale Jingle-Abhöre stumm; rote durchgestrichene Kopfhörer zeigen diesen Zustand. Der Stream bleibt hörbar. |
| **Musikbibliothek** | Musik und Jingles getrennt verwalten, suchen und nach freien Genres filtern. Ordnerüberwachung sowie eigene und regelbasierte Playlists. Spaltenbreiten per Maus ändern; Doppelklick setzt sie zurück. |
| **Sendesteuerung** | Sendung vorbereiten, vom AutoDJ übernehmen, live senden und an einen anderen DJ übergeben. Eine leere Warteschlange beendet keine Sendung. |
| **Thema und Wünsche** | Sendethema über den Stift direkt in der Card ändern. Wünsche aus Knuddels, Homepage und Android annehmen, vorbereiten und als gespielt bestätigen. Wunschbox vor und während der Sendung umschalten. |
| **Liveinfos** | Uhr anklicken: Deutschlandwetter mit Höchst-/Tiefstwerten für acht Städte, Heute/Morgen und kurze Nachrichten mit Quelle und Link. Zwischen Deutschland und Welt wechseln. |
| **Ramp-Anzeige** | Aufnahmegebundene Anmoderationszeit aus geprüften Redaktionsdaten. Folgt der tatsächlichen Dateiposition; unbekannte und unsichere Angaben bleiben erkennbar. |
| **Konten und Hilfe** | Initialen öffnen das Kontomenü. Eine gemeinsame interaktive Führung erklärt das Studio. Profile, Einstellungen und Warteschlangen bleiben nach Konto getrennt. |

Die lokale Deck- und Jingle-Abhöre verändert den Sendepegel nicht. Der Sendemix läuft auch ohne lokales Abhörgerät weiter. Ein Mikrofonfehler verhindert die Anmeldung nicht.

Wünsche behalten ihre bestätigte Ankunftsreihenfolge. Titel, Herkunft mit Wunschsteller und Bedienung stehen in getrennten Zeilen. Das Studio erkennt vertauschte Titel-/Interpretenreihenfolgen und übliche Schreibvarianten; bei Tippfehlern bietet es ähnliche Aufnahmen zur Prüfung an. Bereits eingeplante Aufnahmen zeigen Platz oder Deck, mehrere mögliche Fassungen eine Auswahl. Gemeinsame Änderungen werden erst nach Firebase-Bestätigung angezeigt.

## Installation

Du benötigst **Windows x64 ab Build 19041**, ein bereitgestelltes Firebase-Konto und Internet für Anmeldung und Übertragung. Für Moderation und Abhöre sind passende Windows-Audiogeräte erforderlich. Electron, die .NET-Audiolaufzeit und FFmpeg werden mitgeliefert.

1. [MischWerk-Live-Studio-Setup.exe herunterladen](https://github.com/PolaroidK/Windows-Web-App-MischWerk/releases/download/live-studio/v1.1/MischWerk-Live-Studio-Setup.exe).
2. Installer starten und die Administratorabfrage bestätigen. Der feste Installationspfad lautet **`C:\Program Files\MischWerk`**.
3. Über Startmenü oder Desktop-Verknüpfung öffnen. Im normalen Betrieb sind keine Administratorrechte nötig.

Updates erfolgen mit dem neuen Installer. Persönliche Profile, Zugänge und Einstellungen bleiben erhalten. Auch die Deinstallation über die Windows-Einstellungen behält den Profilspeicher. Der Installer ist entsprechend der Projektentscheidung **nicht digital signiert**; ausgeliefert wird ausschließlich die Setup-EXE.

## Schnellstart

1. Mit dem bereitgestellten **Firebase-Konto anmelden** und die Einrichtung öffnen.
2. Persönlichen Sendezugang prüfen. Host, Port, TLS, Moderator-ID und Mountpoint verwaltet die Kontoinhaberschaft zentral; jeder DJ verwendet seinen eigenen Benutzernamen und sein Sendepasswort.
3. Musikordner und optional einen getrennten Jingle-Ordner auswählen. Musik wird nicht mitgeliefert.
4. Titel in die Warteschlange übernehmen. Für eine lokale Probe auf ein Deck laden und abspielen.
5. **Sendethema über den Stift** bearbeiten. Unter **Sendung vorbereiten** optional Intro und Outro wählen und übernehmen.
6. **Sendung starten**. Beim eingebauten SPCast-Profil wartet der Start auf das AutoDJ-Titelende; danach beginnen Verbindung, Intro und Mixpilot automatisch. Der vorgemerkte Start bleibt abbrechbar.
7. **Sendung beenden** spielt das gewählte Outro aus und trennt danach. **Sofort beenden** bricht unmittelbar ab.

Die persönliche DJ-Übergabe besitzt einen eigenen Ablauf mit altem Outro und neuem Intro. Zusätzliche manuelle Serverprofile verbinden unmittelbar. Details stehen in der [Entwicklungsanleitung](project/docs/BUILD.md).

## Einstellungen und Daten

- **Zahnrad:** Darstellung, Mikrofon, Sendereinstellungen und Programmende.
- **Initialen:** Kontoeinstellungen, Profilsicherung, Passwort zurücksetzen und Abmelden. Während einer Sendung fragt die Abmeldung vor dem sofortigen Trennen nach.
- **Lokaler Speicher:** `%APPDATA%\mischwerk`. Musik bleibt in den gewählten Ordnern. Windows schützt lokal gespeicherte Geheimnisse. Zugangsdaten und persönliche Musik gehören nicht in Git oder Fehlerberichte.
- **Firebase:** Anmeldung, Cloudprofile, zentrale Sendezugänge und bestätigte Wunschregie. Öffentliche Sendungen setzen **Live Studio nutzen** und einen gültigen persönlichen DJ-Zugang voraus.
- **Liveinfos:** Öffentliche Abrufe nur bei geöffnetem Fenster. Wetter: DWD ICON über Open-Meteo. Nachrichten: Tagesschau und Deutschlandfunk, ausschließlich kurze Feedmeldungen.

Datenwege und Berechtigungen: [BUILD.md](project/docs/BUILD.md#daten-und-schnittstellen), [WISH_SYNC.md](project/docs/WISH_SYNC.md).

## Entwicklung und Prüfung

Voraussetzungen: Windows x64, Git, PowerShell 7, Node.js 24, .NET SDK 10 und JDK 21.

```powershell
git clone https://github.com/PolaroidK/Knuddels.git
cd Knuddels/project/live-studio
npm --prefix project ci
npm --prefix project run check:repository
npm --prefix project run preview
```

Die **Programmvorschau** nutzt ein isoliertes Profil, synthetische Titel und simuliertes Audio. Nur das separat geöffnete Liveinfo-Fenster greift auf öffentliche Quellen zu. Persönliche Profile und produktive Sendungen werden nicht verändert.

```powershell
# Vollständige lokale Prüfung und Installerbau
./project/build.ps1
```

Der Bau führt alle eingerichteten Fachsuiten, beide vollständigen Abhängigkeitsaudits und einen Funktionstest des tatsächlich gebauten Windows-Pakets aus. Die geprüfte Setup-EXE liegt unter `<Dokumente>\Releases\Windows\MischWerk Live Studio`. `-OutputDirectory` ermöglicht einen eigenen Ausgabeordner. Der Build veröffentlicht nichts und benötigt keine privaten Signierschlüssel oder GitHub-Secrets.

Version **1.1** verwendet den annotierten Tag **`live-studio/v1.1`**; ein solcher Tag startet den Release-Workflow dieses Bereichs. Veröffentlichungen erfolgen nur auf ausdrücklichen Auftrag. Lokale Tests ersetzen keinen persönlichen Mikrofon- oder produktiven Sendetest.

| Dokumentation | Inhalt |
| --- | --- |
| [Build und Entwicklung](project/docs/BUILD.md) | Einrichtung, Quellstart, Tests, Paketierung und Datenwege |
| [Version 1.1](project/docs/RELEASE.md) | Aktuelle Änderungen und Auslieferungsumfang |
| [Technischer Stand](project/docs/PROJECT_STATUS.md) | Aktueller Prüfstand und Grenzen |
| [Audio und Metadaten](project/docs/AUDIO_PIPELINE.md) | Signalweg, Streamtitel und kontrollierte Anbieterprüfung |
| [Playlists](project/docs/PLAYLISTS.md) | Freie Genres und Regel-Playlists |
| [Ramp-Datenvertrag](../docs/RAMP-DATENVERTRAG.md) | Zeitbasis, Revisionen und Aufnahmebindung |
| [Wunschregie](project/docs/WISH_SYNC.md) | Zustände, Bestätigungen und Synchronisierung |
| [Gemeinsames Firebase](project/docs/FIREBASE_SHARED_PROJECT.md) | Zuständigkeiten und gemeinsam genutzte Dienste |

Der README-Header wird mit `pwsh -File project/scripts/New-ReadmeHeader.ps1` aus dem bestehenden Radio-Emblem erzeugt. Das versionierte Windows-Symbol `project/assets/radio.ico` entsteht zur Ressourcenpflege mit `python project/scripts/prepare-app-icon.py` (Pillow 12.3.0) aus demselben Emblem; reguläre Builds verwenden die versionierte Datei. Die [Screenshot-Anleitung](project/docs/BUILD.md#readme-vorschau-erneuern) beschreibt die echte Studioaufnahme.

## Hilfe und Mitwirken

Das **?** im Studio öffnet die interaktive Hilfe. Die [Kurzanleitung](project/docs/ANLEITUNG.txt) ist auch im Programmpaket enthalten.

[Probleme melden oder Änderungen vorschlagen](https://github.com/PolaroidK/Knuddels/issues): Version, Windows-Version, Schritte und erwartetes Verhalten angeben. Zugangsdaten und persönliche Dateipfade vorher entfernen. Änderungen mit dem Maintainer abstimmen; es gelten die [Repository-Regeln](../../AGENTS.md).

## Lizenz und Verantwortung

Verantwortlich ist [PolaroidK](https://github.com/PolaroidK). Das Projekt wird als **UNLICENSED** geführt; eine eigene Projektlizenz ist nicht festgelegt. Drittkomponenten behalten ihre Lizenzen. FFmpeg, Electron/Chromium, NAudio, WebRTC und .NET werden mit den erforderlichen Hinweisen ausgeliefert. Details: [Drittanbieterhinweise](project/docs/THIRD_PARTY_NOTICES.md).

[Zurück zur gemeinsamen README](../../README.md)
