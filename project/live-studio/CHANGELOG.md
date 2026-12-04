# Änderungen

## Noch nicht veröffentlicht

- Das installierte Programm enthält unter `resources/licenses/` die unveränderten Lizenztexte aller mitgelieferten fremden Bestandteile, darunter jetzt auch die der JavaScript-Laufzeitabhängigkeiten; `THIRD_PARTY_NOTICES.md` nennt Electron und diese Abhängigkeiten mit Version und Lizenz. Die Paketprüfung vergleicht die Texte mit dem, was im Programmpaket liegt.

## Version 1.3 – 4. Dezember 2026

- Neuer Installationsordner `C:\Program Files\Solvex\MischWerk Live Studio` (bisher `C:\Program Files\Solvex\Live-Studio`), benannt nach dem Produktnamen. Das Update über den unveränderten UpgradeCode entfernt die bisherige Installation samt altem Ordner; Start- und Desktopverknüpfung zeigen danach auf den neuen Ort, Profile bleiben erhalten.
- Die Lizenztexte von .NET, NAudio, SoundFlow/WebRTC und FFmpeg liegen unter `licenses/` statt verstreut unter `audio-engine/`; das Paket übernimmt sie von dort unter unveränderten Namen. Die .NET- und SoundFlow-Hinweise entsprechen jetzt wieder bytegenau den Originaltexten der Pakete (zuvor fehlten Leerzeichen am Zeilenende, das Byte-Order-Mark und eine Leerzeile am Ende). Publish der Audioengine und Paketprüfung sichern die Gleichheit der Texte mit den tatsächlich verwendeten Paketen ab.

- Lokale Altbestände werden beim Quellstart nach `.local/live-studio/` übernommen, ohne bestehende Ziele zu überschreiben.

## Version 1.2 – 4. Dezember 2026

- Solvex-Identität: Hersteller ist Solvex, die Kennung `de.solvex.livestudio` bestimmt jetzt auch die AppUserModelID des laufenden Programms und den Profilordner `%APPDATA%\de.solvex.livestudio`. Der bisherige Ordner `%APPDATA%\mischwerk` wird beim ersten Start in einem Schritt übernommen und verschwindet dabei; ist der neue Ordner bereits belegt, bleibt der alte unberührt.
- MSI statt Setup-EXE: Der Installer ist jetzt die unsignierte MSI `MischWerk-Live-Studio-<Version>.msi` aus dem WiX-Projekt `installer/MischWerkLiveStudio.Installer.wixproj` (WixToolset.Sdk 6.0.2); `dotnet build -p:Version=<Version>` baut allein die vollständige MSI. Sie installiert für alle Benutzer fest nach `C:\Program Files\Solvex\Live-Studio` (bisher `C:\Program Files\MischWerk`), Hersteller Solvex, Updates per MajorUpgrade. Die bisherige NSIS-Installation entfernt die MSI vor dem Kopieren still über deren Uninstall-Eintrag (feste GUID `06e1bc87-d9f8-5fb7-9d27-0682499685f5`, für alle Benutzer oder nur das Konto); unter „Installierte Apps“ bleibt genau ein Eintrag. Profil `%APPDATA%\de.solvex.livestudio` und Einstellungen bleiben erhalten, Start- und Desktopverknüpfung zeigen auf den neuen Ort und tragen die AppUserModelID `de.solvex.livestudio`.
- Versionsstelle ist `<Version>` in `Directory.Build.props` (daneben `<Product>` und `<ReleaseAsset>`); `package.json` führt denselben Wert. NSIS-Konfiguration, `installer/fixed-path.nsh` und `scripts/Test-Installer.ps1` sind entfernt; die Installationsprüfung auf dem GitHub-Runner übernimmt der Baustein `Test-WindowsInstaller.ps1`. Der Release-Workflow startet manuell auf dem Bereichstag und veröffentlicht nur auf Wunsch.
- Die Startdatei in der Bereichswurzel ist entfernt; der Quellstart steht als Befehl `npm start` in `docs/ENTWICKLUNG.md`.
- Die Kurzanleitung heißt jetzt `docs/BEDIENUNG.md` und ist in Abschnitte gegliedert. Im Programmpaket liegt sie unverändert als `Anleitung.txt`.
- Die Oberflächenprüfung wartet auf einen eingeschwungenen Zustand statt auf feste Verzögerungen. Das behebt sporadische Fehlschläge auf langsamen CI-Runnern.
- Dokumente, Überblick, Releaseverweise und bereichsbezogene Prüfungen sind an den gemeinsamen Standard angeglichen.
- Firebase- und Wunschregie-Dokumentation auf das Studio-spezifische Verhalten gekürzt und auf die führenden Dokumente im Bereich android-radio verwiesen; überholte Entwicklungsnotizen entfernt.
- `build.ps1` legt nichts mehr unter `<Dokumente>\Releases` ab; die MSI bleibt unter `build/live-studio/installer/`, `-OutputDirectory` entfällt. Releases entstehen nur auf GitHub; Brieftaube ruft sie in die Releases-Ablage ab.

## Version 1.1 – 1. Dezember 2026

Annotierter Tag `live-studio/v1.1`, Release „MischWerk Live Studio 1.1“ mit `MischWerk-Live-Studio-Setup.exe`. Ausführlich in [RELEASE_NOTES.md](docs/RELEASE_NOTES.md).

- Wünsche laufen ausschließlich über den zentralen Vertrag 2; Sendeablauf, Überblendung, Sitzung und DJ-Übergabe haben getrennte Zuständigkeiten.
- Das Programm öffnet sofort nach dem Kontoprofil; Bibliothek, Warteschlange und Sendevorbereitung folgen im Hintergrund.
- Genre-Playlists und Bibliotheksfilter kennen Hauptgruppen.
- Cloudprofile lesen den Sendezugang nur noch aus dem zentralen DJ-Zugang.
- Musikwünsche werden auch bei vertauschter Reihenfolge, Schreibvarianten und kleinen Tippfehlern erkannt und übersichtlicher dargestellt.
- Neu gestaltete Kopfzeile mit Crossfade, Mikrofon, Jingle-Abhöre, Uhr und Sendesteuerung; einheitliche Gestaltung in allen acht Farbwelten.
- Drag & Drop aus der Warteschlange auf freie oder pausierte Decks, ziehbare Tabellenspalten je Profil, interaktive Führung und Liveinfos mit Wetter und Nachrichten.
