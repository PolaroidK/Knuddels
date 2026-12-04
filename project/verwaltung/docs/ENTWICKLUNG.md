# MischWerk Verwaltung – Entwicklung

Alle Befehle in der Bereichswurzel `project/verwaltung` ausführen, soweit nicht ausdrücklich der Repository-Stamm genannt ist.

## Voraussetzungen

Windows x64, PowerShell 7 und das .NET-SDK aus [global.json](../global.json). Das WiX Toolset für den MSI-Installer wird als NuGet-SDK (`WixToolset.Sdk/6.0.2`) automatisch bezogen; lokal ist kein Installerwerkzeug zu installieren. Musikwerkzeuge, private Schlüssel oder benachbarte Repositories sind zum Bauen und Prüfen nicht erforderlich.

Ein frischer Stand benötigt keine private Signierung und keine Firebase-Verbindung zum Bauen und für synthetische Tests. Produktive Anmeldung und Verwaltung benötigen dagegen das bestehende Backend, die Clientverbindung und das berechtigte Inhaberkonto. Es gibt keine automatisierte produktive Kontenänderung als Test.

## Einrichtung

```powershell
git clone https://github.com/PolaroidK/Knuddels.git
cd Knuddels/project/verwaltung
dotnet build MischWerk.Verwaltung.slnx -c Release
dotnet run --project src/MischWerk.Verwaltung -c Release
```

### Clientverbindung

Die Anmeldung benötigt eine externe Clientdatei nach [dem Beispiel](../config/firebase-config.example.json). Die Felder `ApiKey`, `ProjectId`, `DatabaseId` und `StorageBucket` sind Firebase-Clientkonfiguration; sie erteilen allein keine Verwaltungsberechtigung. Keine Dienstkontoschlüssel, Passwörter oder Sitzungstoken ergänzen.

Für Entwicklung und Prüfinstallationen ohne eingebettete Verbindung die ausgefüllte Datei unter `%LOCALAPPDATA%\de.solvex.verwaltung\firebase-config.json` speichern. Kennung des Programms ist `de.solvex.verwaltung` (Hersteller Solvex, festgelegt in `ProductIdentity.ProductId`); ein bisheriger Ordner `%LOCALAPPDATA%\MischWerk\Verwaltung` wird beim ersten regulären Start in einem Schritt dorthin umbenannt, sofern der neue Ordner fehlt oder leer ist, und ein danach leerer Ordner `%LOCALAPPDATA%\MischWerk` entfällt. Ist der bisherige Ordner noch gesperrt, gilt er für diesen Start weiter. Die Fachprüfungen prüfen die Übernahme in einem Temp-Verzeichnis. Die Anwendung verwendet zuerst diese lokale Datei, andernfalls `Einrichtung/firebase-client.json` im Installationsordner. Dieses Projekt akzeptiert ausschließlich `radio-mischwerk` und `(default)`; eine Umstellung benötigt eine bewusst geprüfte Änderung.

Die nötigen Clientfelder müssen vom Firebase-Projektverantwortlichen bereitgestellt werden. Eine externe Clientdatei wird nicht eingecheckt. Eine Clientkonfiguration allein ermöglicht weder Zugriff auf fremde Konten noch das Umgehen der festen Inhaberschaft.

## Aufbau

- `src/MischWerk.Verwaltung.Core`: Kontenmodelle, Anmeldung, Sitzungstransport und `AdministrationClient`, ohne Abhängigkeit von WPF.
- `src/MischWerk.Verwaltung`: WPF-Anwendung mit Ansichten, Stilen und Ressourcen.
- `tests/MischWerk.Verwaltung.Tests`: xUnit-Tests des Core und der Bereichswerkzeuge mit dem synthetischen `FixtureBackend.cs`.
- `tests/MischWerk.Verwaltung.UiTests`: xUnit-Tests der echten WPF-Ansichten auf einem eigenen STA-Thread, einschließlich der Vorschauaufnahmen.
- `testplan.json`: Zuordnung der Pfade zu den Funktionstests (Stufe 3).
- `config`, `installer`, `tools`, `licenses`: Beispielkonfiguration, WiX-Projekt `installer/MischWerk.Verwaltung.Installer.wixproj` mit `Package.wxs`, die Bereichswerkzeuge `Set-FirebaseClient.ps1` und `Test-MusicPermissionsLive.ps1` sowie die unveränderten Lizenztexte der Laufzeit.

Einzelheiten stehen in der [Architektur](ARCHITEKTUR.md) und im [Schnittstellenvertrag](INTEGRATION.md).

## Bauen

Der Installer ist genau ein WiX-Projekt. Aus der Bereichswurzel erzeugt allein

```powershell
dotnet build installer/MischWerk.Verwaltung.Installer.wixproj -c Release -p:Version=<Version>
```

die vollständige, unsignierte MSI `MischWerk-Verwaltung-<Version>.msi` (Name aus `<ReleaseAsset>` in `Directory.Build.props`). Das WiX-Projekt veröffentlicht die Anwendung vorher selbstständig für `win-x64` mit Lockdateien, prüft Programm, Ressourcen und Lizenzbeigaben, verbietet Entwicklungs-/Sitzungsdateien und startet die tatsächliche EXE mit `--check-installation`. Dieser Prüfmodus erzeugt ausschließlich die Anmeldeansicht außerhalb des sichtbaren Desktops, prüft deren Ressourcen und beendet sich; er öffnet keine Verwaltung und besitzt keinen Authentisierungs-Bypass. Die Anwendung behält dabei ihre Version aus `Directory.Build.props`; `-p:Version` bestimmt nur die Paketversion.

Ohne weitere Vorbereitung entsteht ein Prüfpaket ohne Produktionsverbindung. Ein nutzbares Paket mit den vier Feldern der [Clientverbindung](#clientverbindung) entsteht, wenn vor dem Bau die Clientverbindung abgelegt wird:

```powershell
./tools/Set-FirebaseClient.ps1 -FirebaseConfigPath <externe-Clientdatei>
```

Das Skript übernimmt aus der Clientdatei ausschließlich die vier freigegebenen Clientfelder in die ignorierte Buildkopie `build/verwaltung/config/firebase-client.json` im Repository-Stamm; der Publish liefert sie als `Einrichtung/firebase-client.json` mit. Solange diese Buildkopie besteht, enthält jede gebaute MSI die Verbindung. Für einen neutralen Build sie mit `./tools/Set-FirebaseClient.ps1 -Remove` wieder entfernen. Bestehende Nutzerkonfiguration und Sitzungen anderer Programme werden nicht übernommen.

Alle temporären Ausgaben liegen unter `build/verwaltung/` im Repository-Stamm: Build und Zwischenstände unter `build/verwaltung/bin/` und `build/verwaltung/obj/`, die Publish-Ausgabe des WiX-Projekts unter `build/verwaltung/obj/MischWerk.Verwaltung.Installer/publish/`, die MSI ohne `-o` unter `build/verwaltung/bin/MischWerk.Verwaltung.Installer/`. Der Build nimmt keine Installation vor und veröffentlicht nichts.

## Prüfen

Vom Repository-Stamm über den gemeinsamen Baustein `dotnet-tests` (`project/tools/dotnet-tests/`):

```powershell
pwsh project/tools/dotnet-tests/Test-Stufen.ps1 -Bereich verwaltung -Stufe 1
pwsh project/tools/dotnet-tests/Test-Stufen.ps1 -Bereich verwaltung -Stufe 2
pwsh project/tools/dotnet-tests/Test-Stufen.ps1 -Bereich verwaltung -Stufe 3 -Alle
pwsh project/tools/dotnet-tests/Test-Stufen.ps1 -Bereich verwaltung -Stufe 4
```

Geprüft wird mit den xUnit-Projekten `tests/MischWerk.Verwaltung.Tests` und `tests/MischWerk.Verwaltung.UiTests`; jeder Test trägt genau eine Kategorie. Der Baustein baut beide Projekte in Release mit Warnungen als Fehlern. Beim Wiederherstellen prüft NuGet alle direkten und transitiven Pakete auf bekannte Sicherheitsprobleme; ein Fund bricht den Build ab. Auf GitHub-Runnern gelten dabei ausschließlich die Lockdateien (`RestoreLockedMode`).

- Stufe 1 (`Grundlagen`): Übernahme des Datenordners bis Version 1.1 an synthetischen Ordnern, keine Zugangs-, Sitzungs- oder Schlüsseldateien im Bereich, JSON ohne doppelte Schlüssel und syntaktisch gültige PowerShell-Werkzeuge.
- Stufe 2 (`Grundtest`): Im echten Hauptfenster wird einem Konto über die Rechtekarte ein Fachrecht vergeben und gespeichert; nach einem Neustart (neues Fenster und neuer Client am selben simulierten Backend) ist es weiterhin freigegeben.
- Stufe 3 (`Funktion:<einheit>`): die Einheiten aus `testplan.json`, ohne `-Alle` nur die seit `TEST_BASIS` beziehungsweise `origin/main` geänderten:
  - `rechte`: Rechteschema 3 mit dem vollständigen Katalog aus `ExpectedPermissionKeys`, Kontenliste, unabhängige Fachrechte, Rechte- und Namensrevisionen, konkurrierende Änderung, Verlauf, Kontoanlage mit deutscher Passwort-E-Mail, Ablehnung gewöhnlicher Konten und entzogener Inhaberschaft, fehlerhafte Antworten, fremde und frühere Kataloge, wiederholte Paginierung und unvollständige Kontoantworten.
  - `profilzuordnung`: vollständiges Laden, Revisionsschutz und unvollständige oder veraltete Bestätigungen.
  - `dj-zugaenge`: unveränderter DJ-Zugang, ungültige Eingaben und Kennungen, serverseitige Speicherbestätigung, Nicknormalisierung und -aufhebung.
  - `anmeldung`: Passwortanmeldung, Sitzungserneuerung nach 401 und Ablehnung einer abweichenden Token-UID.
  - `sitzung`: wiederverwendeter Anmeldestand, gebündelte Abrufe, unabhängiges Vorladen, Gültigkeitsablauf mit steuerbarer Uhr, ausdrückliches Neuladen, Verwerfen nach Schreibvorgängen, Abbruch und Ablehnung nach Entzug der Inhaberschaft.
  - `clientverbindung`: `tools/Set-FirebaseClient.ps1` übernimmt in einem eigenen Arbeitsordner ausschließlich die vier Clientfelder, entfernt sie mit `-Remove` und lehnt fremde Projekte ab.
  - `oberflaeche`: Fensterhülle, Typografie, kompakte Anmeldung, getrennter Musikvertrag, gesperrte Inhaberfreigaben einschließlich des festen Arbeitszugangs (abgewiesene Umschaltung über die WPF-Automatisierung, Verwerfen, ausschließlich `setName` beim Namensspeichern, Rückwechsel zu bearbeitbaren Fremdkonten), Profilzuordnung, gesperrte Konten, Rechtekonflikt und Verwerfen, Passwortauge, überlagerungsfreie Navigation, erreichbare Speicheraktionen bei Mindestgröße, Verlaufsformat, sofort bedienbare Rechteansicht, zulässige Screenshot-Ziele und die Vorschauaufnahmen.
- Stufe 4 (`Abnahme`): keine eigenen Abnahme-Tests; der Baustein führt die Installer-Abnahme aus (siehe unten).

Der simulierte Transport verlangt für Katalog, Kontenliste und Speicherung wie das Backend Rechteschema 3. Die Tests besitzen keinen Zugang zu produktiven Sitzungen und keinen Netzwerktransport; Arbeitsordner entstehen unter `build/verwaltung/tests/` und werden danach gelöscht. Ramp erscheint im vom Server gelieferten sichtbaren Namen von `musicMetadataEdit`; die Oberfläche überschreibt keine Rechtenamen.

Die persönliche Passwortanmeldung bleibt der normale Nutzerablauf. Für den produktiven Rechtevertrag gibt es zusätzlich einen getrennten schreibfreien Betreibercheck, der nur auf ausdrücklichen Auftrag läuft: `./tools/Test-MusicPermissionsLive.ps1 -UseExistingProtectedMusicSession` liest die vorhandene geschützte Inhabersitzung der Musikredaktion ausschließlich im Arbeitsspeicher, fordert Katalog, Kontenliste und eine unveränderte Speicherung mit Rechteschema 3 an, erwartet genau den Katalog aus `ExpectedPermissionKeys` und prüft Authpflicht, neuen Tag-Patch, unveränderte Titelwiederholung und unveränderte Rechteauswahl. Er speichert keine Zugangsdaten und verändert weder die Sitzung noch Rechte oder Musik; sein Nachweis liegt unter `build/verwaltung/music-permissions-live.json`. Die Verwaltung selbst übernimmt weiterhin keine fremden Sitzungen. Backend- und gemeinsame Integrationsnachweise beschreibt die Integrationsdokumentation.

### Installer-Abnahme

```powershell
pwsh ../tools/windows-release/Test-WindowsInstaller.ps1 -Bereich verwaltung
```

Der gemeinsame Baustein `windows-release` baut die MSI für die Version `0.0.1` und für die aktuelle Version aus `Directory.Build.props` unter `build/verwaltung/installer-abnahme/<Version>/`. Nur auf einem isolierten GitHub-Runner installiert er anschließend die ältere Version, aktualisiert auf die aktuelle (genau ein Uninstall-Eintrag „MischWerk Verwaltung“ mit der aktuellen Version) und deinstalliert vollständig. Lokal endet er nach dem Bauen mit dem Hinweis, dass nur auf einem GitHub-Runner installiert wird; den Inhalt einer gebauten MSI prüft eine administrative Entpackung (`msiexec /a <msi> /qn TARGETDIR=<Ordner unter build/verwaltung>`) ohne Installation.

### Abnahme

- [ ] Update einer installierten Version 1.2 unter `C:\Program Files\Solvex\Verwaltung`: danach genau ein Eintrag „MischWerk Verwaltung“ unter „Installierte Apps“, Programm unter `C:\Program Files\Solvex\MischWerk Verwaltung`, alter Ordner entfernt.
- [ ] Der Startmenüeintrag „MischWerk Verwaltung“ startet das Programm aus dem neuen Ordner; die Seitenleiste zeigt die neue Version.
- [ ] Die eigene Konfiguration unter `%LOCALAPPDATA%\de.solvex.verwaltung` ist nach dem Update unverändert vorhanden.
- [ ] Anmeldung mit dem Inhaberkonto gegen das echte Backend; Konten und Rechte werden geladen.
- [ ] Ohne Netz meldet die Anmeldung einen verständlichen Fehler statt eines Erfolgs.
- [ ] Deinstallation entfernt Programmordner, Startmenüeintrag und Uninstall-Eintrag; die eigene Konfiguration bleibt erhalten.

Die Anmelde-, Erneuerungs- und Passwort-E-Mail-Verträge sind außerdem in der offiziellen [Firebase-REST-Referenz](https://firebase.google.com/docs/reference/rest/auth) dokumentiert.

## Vorschau

Aufnahmebefehle und Ablagen beschreibt [VORSCHAU.md](VORSCHAU.md).

## Version und Release

Die Produktversion steht ausschließlich als `<Version>` in `Directory.Build.props` (Format X.Y; `AssemblyVersion` und `FileVersion` passend vierstellig), daneben `<Product>` (MischWerk Verwaltung) und `<ReleaseAsset>` (`MischWerk-Verwaltung-$(Version).msi`). Veröffentlichte Tags und Installer werden nur auf ausdrücklichen Auftrag verändert. Vollständige manuelle Bildschirmleser- und Mehrmonitorabnahme wird nicht aus den automatisierten Prüfungen abgeleitet.

### GitHub-Release und Forks

Der zugehörige annotierte Tag lautet `verwaltung/v<Version>`, für Version 1.2 also `verwaltung/v1.2`; unpräfixierte Tags wie `v1.0` werden nicht neu angelegt. Der Release-Weg wird in `.github/workflows/verwaltung-check.yml` manuell auf dem Tag gestartet (Use workflow from: Tag `verwaltung/v<Version>`, Eingabe `tag`, für die Veröffentlichung zusätzlich `publish`). Er prüft mit dem Baustein `release-stand`, dass der Lauf auf diesem Tag läuft, die Versionsstelle der Tag-Version entspricht und die erste Zeile von `docs/RELEASE_NOTES.md` „MischWerk Verwaltung <Version>“ lautet. Danach legt er die Clientverbindung aus dem Secret ab, baut und prüft die MSI mit der Installer-Abnahme und legt nur mit `publish` und grünem Prüfweg den GitHub-Release mit genau der MSI und den Release-Hinweisen an. Ein bereits vorhandener Release wird weder neu erstellt noch überschrieben.

Der Release-Weg benötigt das Repository-Secret `MISCHWERK_FIREBASE_CLIENT` mit ausschließlich den vier öffentlichen Clientfeldern aus dem [Konfigurationsbeispiel](../config/firebase-config.example.json). Keine Konten, Sitzungstoken oder privaten Dienstkontoschlüssel hinterlegen. Lokal ersetzt `./tools/Set-FirebaseClient.ps1 -FirebaseConfigPath <externe-Clientdatei>` dieses CI-Secret vollständig; private Signierschlüssel sind nicht eingerichtet. Der temporäre CI-Eingang wird auch bei Fehlern entfernt. Prüfweg und Pull Requests benötigen dieses Secret nicht.

In einem berechtigten Fork zuerst die eigene Clientkonfiguration bereitstellen, das genannte Secret dort setzen, einen passenden eigenen Versionstag `verwaltung/v<Version>` auf den geprüften Commit pushen und den Release-Weg auf diesem Tag starten. Repository und Uploadziel werden aus `GITHUB_REPOSITORY` abgeleitet. `GITHUB_TOKEN` erhält nur im Veröffentlichungsjob `contents: write`; alle anderen Jobs besitzen Leserechte. Checkout persistiert keine Anmeldedaten. Das geprüfte MSI wird nur für den Veröffentlichungsjob einen Tag lang als Actions-Artefakt bereitgestellt.

Ein lokaler Build veröffentlicht nichts und benötigt keine GitHub-Secrets. Die persönliche Programm-Installation bleibt bei einem Veröffentlichungsschritt erhalten.

## CI

`.github/workflows/verwaltung-check.yml` führt bei Push auf `main` und in Pull Requests den Prüfweg aus: die Teststufen 1 bis 3 über `project/tools/dotnet-tests/Test-Stufen.ps1` und die Installer-Abnahme mit einer MSI ohne Produktionsverbindung. Beim manuellen Start auf einem Bereichstag folgen Tag-Prüfung, Release-Build mit Clientverbindung samt Installer-Abnahme und auf Wunsch die Veröffentlichung.

## Feste Installation, Aktualisierung und Entfernung

Die MSI (WiX, `WixToolset.Sdk/6.0.2`) installiert für alle Benutzer (perMachine) unter `%ProgramFiles%\Solvex\MischWerk Verwaltung` (Ordnername gleich `<Product>`; bis Version 1.2 `%ProgramFiles%\Solvex\Verwaltung`); Hersteller ist Solvex, der Eintrag unter „Installierte Apps“ heißt „MischWerk Verwaltung“. Der feste UpgradeCode `F02467CD-42BA-473D-9224-E54585AE5C8A` führt jede neuere Version per MajorUpgrade zur bestehenden Installation; eine ältere Version lehnt das Paket ab. Das MajorUpgrade (`afterInstallValidate`) entfernt dabei eine Installation bis Version 1.2 unter `%ProgramFiles%\Solvex\Verwaltung` vollständig samt alter Startmenüverknüpfung, bevor die neue Version in ihren Ordner kopiert wird; die neue Verknüpfung zeigt auf den neuen Ort. Es erzeugt den Startmenüeintrag „MischWerk Verwaltung“ und registriert die Deinstallation; eine Desktopverknüpfung legt die MSI nicht an.

Übergang vom früheren Inno-Setup (AppId `{6F4EA9CC-1261-494E-A768-96AA4B4503CC}`): Ausgeliefert wurde es bis Version 1.1 benutzerbezogen unter `%LOCALAPPDATA%\Programs\MischWerk Verwaltung` mit dem Uninstall-Eintrag `HKCU\Software\Microsoft\Windows\CurrentVersion\Uninstall\{6F4EA9CC-1261-494E-A768-96AA4B4503CC}_is1`; lokal gebaute Vorabstände 1.2 registrierten denselben Schlüssel unter HKLM. Die MSI liest beide Stellen (HKLM 64 und 32 Bit, HKCU) und entfernt eine gefundene Altinstallation still mit deren eigenem Deinstallationsprogramm (`RemoveOldSetup`, `RemoveOldUserSetup`, Letztere unter dem installierenden Konto), bevor sie Dateien kopiert. Die eigene Konfiguration bleibt dabei erhalten.

Aktualisierungen ersetzen ausschließlich Programmdateien und die gebündelte Clientverbindung `Einrichtung/firebase-client.json`. Eine eigene Konfiguration unter `%LOCALAPPDATA%\de.solvex.verwaltung` sowie die zentralen Firebase-Daten werden weder bei Aktualisierung noch bei Deinstallation entfernt. Datenformate und Backend werden durch diese Paketänderung nicht migriert.

Releases werden nur auf GitHub gebaut und veröffentlicht. Das Ablage-Programm Brieftaube ruft den veröffentlichten GitHub-Release nach `<Dokumente>\Releases\Windows\MischWerk Verwaltung\` ab; kein Skript dieses Bereichs legt dort ab. Lokale Builds bleiben unter `build/verwaltung/`.
