<p align="center"><img src="assets/readme-header.png" alt="MischWerk Live Studio – Musik, Moderation und Liveübertragung" width="820" /></p>

# MischWerk Live Studio

![Windows x64](https://img.shields.io/badge/Windows-x64-4b6675) ![Version 1.1](https://img.shields.io/badge/Version-1.1-bc7546) ![Electron und .NET](https://img.shields.io/badge/Electron-%2B%20.NET-665b75)
[![MischWerk Live Studio prüfen](https://github.com/PolaroidK/Knuddels/actions/workflows/live-studio-check.yml/badge.svg?branch=main)](https://github.com/PolaroidK/Knuddels/actions/workflows/live-studio-check.yml)

Dein Radio-Studio für Windows: zwei Decks, Musikbibliothek, Warteschlange, Mikrofon und Hörerwünsche in einer gemeinsamen Oberfläche. Bereite deine Sendung vor, übernimm vom AutoDJ und sende mit persönlichen SPCast- oder Icecast-Zugängen. [Zurück zur gemeinsamen README](../../README.md)

**[Installer herunterladen](https://github.com/PolaroidK/Knuddels/releases/download/live-studio/v1.1/MischWerk-Live-Studio-Setup.exe)** · [Erste Schritte](#erste-schritte) · [Bedienung](docs/BEDIENUNG.md) · [Version 1.1](docs/RELEASE_NOTES.md)

## Vorschau

<p align="center"><img src="docs/screenshots/live-studio-beispielbibliothek.png" alt="MischWerk Live Studio mit zentriertem Radio-Logo, zwei Decks, Musikbibliothek, Warteschlange und Wunschbox" width="820"></p>

Echte Studiooberfläche mit synthetischen Beispieldaten aus der isolierten Funktionsvorschau. Die Anordnung passt sich an Fenstergröße und Zoom an; acht Farbwelten sowie Hell- und Dunkelmodus stehen zur Auswahl.

## Funktionen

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

## Voraussetzungen und Installation

Du benötigst **Windows x64 ab Build 19041**, ein bereitgestelltes Firebase-Konto und Internet für Anmeldung und Übertragung. Für Moderation und Abhöre sind passende Windows-Audiogeräte erforderlich. Electron, die .NET-Audiolaufzeit und FFmpeg werden mitgeliefert.

Das Repository ist privat. Für den Download benötigst du eine GitHub-Zugriffsberechtigung.

1. [MischWerk-Live-Studio-Setup.exe herunterladen](https://github.com/PolaroidK/Knuddels/releases/download/live-studio/v1.1/MischWerk-Live-Studio-Setup.exe).
2. Installer starten und die Administratorabfrage bestätigen. Ab Version 1.2 ist der Installer eine MSI (`MischWerk-Live-Studio-<Version>.msi`) mit dem festen Installationspfad **`C:\Program Files\Solvex\MischWerk Live Studio`** (Version 1.2 noch unter `C:\Program Files\Solvex\Live-Studio`; das Update entfernt diesen Ordner). Eine bisherige Installation mit der Setup-EXE (bis Version 1.1 unter `C:\Program Files\MischWerk`) entfernt die MSI dabei selbst und still; Profile bleiben erhalten, unter „Installierte Apps“ steht danach nur noch ein Eintrag.
3. Über Startmenü oder Desktop-Verknüpfung öffnen. Im normalen Betrieb sind keine Administratorrechte nötig.

Updates erfolgen mit dem neuen Installer. Persönliche Profile, Zugänge und Einstellungen bleiben erhalten. Auch die Deinstallation über die Windows-Einstellungen behält den Profilspeicher. Der Installer ist entsprechend der Projektentscheidung **nicht digital signiert**; ausgeliefert wird ausschließlich der Installer.

## Erste Schritte

1. Mit dem bereitgestellten **Firebase-Konto anmelden** und die Einrichtung öffnen.
2. Persönlichen Sendezugang prüfen. Host, Port, TLS, Moderator-ID und Mountpoint verwaltet die Kontoinhaberschaft zentral; jeder DJ verwendet seinen eigenen Benutzernamen und sein Sendepasswort.
3. Musikordner und optional einen getrennten Jingle-Ordner auswählen. Musik wird nicht mitgeliefert.
4. Titel in die Warteschlange übernehmen. Für eine lokale Probe auf ein Deck laden und abspielen.
5. **Sendethema über den Stift** bearbeiten. Unter **Sendung vorbereiten** optional Intro und Outro wählen und übernehmen.
6. **Sendung starten**. Beim eingebauten SPCast-Profil wartet der Start auf das AutoDJ-Titelende; danach beginnen Verbindung, Intro und Mixpilot automatisch. Der vorgemerkte Start bleibt abbrechbar.
7. **Sendung beenden** spielt das gewählte Outro aus und trennt danach. **Sofort beenden** bricht unmittelbar ab.

Die persönliche DJ-Übergabe besitzt einen eigenen Ablauf mit altem Outro und neuem Intro. Zusätzliche manuelle Serverprofile verbinden unmittelbar. Details stehen in der [Entwicklungsanleitung](docs/ENTWICKLUNG.md#sendeablauf).

## Konfiguration und Daten

- **Zahnrad:** Darstellung, Mikrofon, Sendereinstellungen und Programmende.
- **Initialen:** Kontoeinstellungen, Profilsicherung, Passwort zurücksetzen und Abmelden. Während einer Sendung fragt die Abmeldung vor dem sofortigen Trennen nach.
- **Lokaler Speicher:** `%APPDATA%\de.solvex.livestudio`; ein bisheriger Ordner `%APPDATA%\mischwerk` wird beim ersten Start übernommen. Musik bleibt in den gewählten Ordnern. Windows schützt lokal gespeicherte Geheimnisse. Zugangsdaten und persönliche Musik gehören nicht in Git oder Fehlerberichte.
- **Firebase:** Anmeldung, Cloudprofile, zentrale Sendezugänge und bestätigte Wunschregie. Öffentliche Sendungen setzen **Live Studio nutzen** und einen gültigen persönlichen DJ-Zugang voraus.
- **Liveinfos:** Öffentliche Abrufe nur bei geöffnetem Fenster. Wetter: DWD ICON über Open-Meteo. Nachrichten: Tagesschau und Deutschlandfunk, ausschließlich kurze Feedmeldungen.

Datenwege und Berechtigungen: [ENTWICKLUNG.md](docs/ENTWICKLUNG.md#daten-und-schnittstellen), [WUNSCHREGIE.md](docs/WUNSCHREGIE.md).

## Entwicklung

Einrichtung, Aufbau, Build, Prüfungen und Release beschreibt die [Entwicklungsanleitung](docs/ENTWICKLUNG.md).

Voraussetzungen: Windows x64, Git, PowerShell 7, Node.js 24, .NET SDK 10 und JDK 21.

```powershell
git clone https://github.com/PolaroidK/Knuddels.git
cd Knuddels/project/live-studio
npm ci
npm test
npm run preview
```

Die **Programmvorschau** nutzt ein isoliertes Profil, synthetische Titel und simuliertes Audio. Nur das separat geöffnete Liveinfo-Fenster greift auf öffentliche Quellen zu. Persönliche Profile und produktive Sendungen werden nicht verändert.

Vollständige lokale Prüfung und Installerbau:

```powershell
./build.ps1
```

Der Bau führt alle Teststufen einschließlich der Abnahme des tatsächlich gebauten Windows-Pakets und beide vollständigen Abhängigkeitsaudits aus. Die MSI selbst baut das WiX-Projekt `installer/MischWerkLiveStudio.Installer.wixproj` (`dotnet build … -p:Version=<Version>`). Die geprüfte MSI liegt unter `build/live-studio/installer/`. Releases-Ablage: Brieftaube ruft den veröffentlichten GitHub-Release nach `<Dokumente>\Releases\Windows\MischWerk Live Studio\` ab; lokale Builds bleiben unter `build/live-studio/`. Der Build veröffentlicht nichts und benötigt keine privaten Signierschlüssel oder GitHub-Secrets.

Version **1.1** verwendet den annotierten Tag **`live-studio/v1.1`**; der Release-Workflow dieses Bereichs wird manuell auf einem solchen Tag gestartet. Veröffentlichungen erfolgen nur auf ausdrücklichen Auftrag. Lokale Tests ersetzen keinen persönlichen Mikrofon- oder produktiven Sendetest.

| Dokumentation | Inhalt |
| --- | --- |
| [Entwicklung](docs/ENTWICKLUNG.md) | Einrichtung, Quellstart, Tests, Paketierung und Datenwege |
| [Version 1.1](docs/RELEASE_NOTES.md) | Aktuelle Änderungen und Auslieferungsumfang |
| [Vorschau](docs/VORSCHAU.md) | Interaktive Vorschau, Aufnahmen, Kopfbanner und Symbol |
| [Prüfgrenzen](docs/ENTWICKLUNG.md#grenzen-der-prüfungen) | Umfang und Grenzen der Prüfungen |
| [Audio und Metadaten](docs/AUDIO-PIPELINE.md) | Signalweg, Streamtitel und kontrollierte Anbieterprüfung |
| [Playlists](docs/PLAYLISTS.md) | Freie Genres und Regel-Playlists |
| [Ramp-Datenvertrag](../docs/RAMP-DATENVERTRAG.md) | Zeitbasis, Revisionen und Aufnahmebindung |
| [Ramp im Studio](docs/RAMP-STUDIO.md) | Leser und Deckanzeige |
| [Wunschregie](docs/WUNSCHREGIE.md) | Zustände, Bestätigungen und Synchronisierung |
| [Firebase-Zugriff](docs/FIREBASE-ZUGRIFF.md) | Zugriff des Live Studios auf das gemeinsame Backend |

## Hilfe und Mitwirken

Das **?** im Studio öffnet die interaktive Hilfe. Die [Bedienung](docs/BEDIENUNG.md) ist auch im Programmpaket enthalten.

[Probleme melden oder Änderungen vorschlagen](https://github.com/PolaroidK/Knuddels/issues): Version, Windows-Version, Schritte und erwartetes Verhalten angeben. Zugangsdaten und persönliche Dateipfade vorher entfernen. Änderungen mit dem Maintainer abstimmen; es gelten die [Repository-Regeln](../../AGENTS.md).

## Lizenz und Verantwortliche

Verantwortlich ist [PolaroidK](https://github.com/PolaroidK). Das Projekt wird als **UNLICENSED** geführt; eine eigene Projektlizenz ist nicht festgelegt. Drittkomponenten behalten ihre Lizenzen. FFmpeg, Electron/Chromium, NAudio, WebRTC und .NET werden mit den erforderlichen Hinweisen ausgeliefert. Details: [Drittanbieterhinweise](THIRD_PARTY_NOTICES.md).
