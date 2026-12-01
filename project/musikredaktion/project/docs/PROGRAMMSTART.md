# Anmeldung, Tray und Windows-Start

Der aktuelle Installer enthält die öffentlichen Client-Verbindungsdaten des bestehenden MischWerk-Firebase-Projekts. Auch auf einem neuen PC erscheint die Anmeldung direkt im Programm, ohne manuelle Konfigurationsdatei. Nutzer melden sich mit ihrem freigeschalteten Konto und Passwort an; neue Mitglieder werden in **MischWerk Verwaltung** angelegt. Passwort-Zurücksetzen ist im Anmeldefenster verfügbar. Konten, Passwörter und Sitzungen werden niemals mit dem Installer verteilt. Vorhandene lokale Verbindungseinstellungen behalten bei Updates Vorrang.

Nach der ersten erfolgreichen Anmeldung bleibt die Sitzung auf diesem
Windows-Konto gespeichert. Die App schützt das Refresh-Token mit der
Windows-Benutzerverschlüsselung. Dein Passwort wird nicht gespeichert.
Beim nächsten Start erneuert die App die Anmeldung und lädt deine aktuelle
Rolle vom Server. Ein vorübergehender Verbindungsfehler löscht die Sitzung nicht.

**X** blendet das Hauptfenster aus. Die App arbeitet im Infobereich der
Windows-Taskleiste weiter; gegebenenfalls liegt ihr Symbol unter dem Pfeil
für ausgeblendete Symbole. Ein Doppelklick oder **Öffnen** im Kontextmenü
bringt das Fenster zurück. **Beenden** beendet die App vollständig und
erhält die Anmeldung. **Abmelden** im Hauptfenster entfernt die gespeicherte
Sitzung und öffnet die Anmeldung.

Nach der Anmeldung ist **Mit Windows starten** automatisch eingeschaltet.
Im Tray-Kontextmenü lässt sich der Autostart aus- und wieder einschalten.
Beim Windows-Start läuft die App zunächst im Hintergrund. Ein erneuter
Programmstart öffnet die laufende Instanz.

Die Anwendung wird über den Windows-Installer eingerichtet. Nach der Anmeldung öffnet sich für alle Musikrollen **Frisch hinzugefügt**. Der gemeinsame Musikordner ist standardmäßig `%USERPROFILE%\Music`; eine andere Auswahl bleibt unter **Einstellungen → Musikordner** gespeichert. Frühere Desktop-Ablagen werden nicht automatisch übernommen. [Gemeinsamer Musikordner](GEMEINSAME-MUSIK.md).

## Prüfungen

```powershell
dotnet run --project project/MischWerk.Musikredaktion.Tests/MischWerk.Musikredaktion.Tests.csproj --configuration Release
```

Die Tests erzeugen eigene Audiodaten, simulieren die Serverantworten und
verwenden ein eigenes Profil unter `build/musikredaktion-regression`.
Sie benötigen keine Firebase-Zugangsdaten und ändern keine persönlichen
Musikdateien. Der tatsächliche Abgleich mit dem freigegebenen Live-Bestand
muss mit einem angemeldeten Konto separat geprüft werden.

Die interaktive Funktionsvorschau mit simulierten Musikprofilen für Haupt- und Zweitkonto
startet so:

```powershell
dotnet run --project project/MischWerk.Musikredaktion.Tests/MischWerk.Musikredaktion.Tests.csproj --configuration Release -- --vorschau
```

Ihre Steuerung öffnet die beiden Konten und einen Ordner mit erzeugten
MP3-Testdateien. Die Vorschau verwendet einen eigenen In-Memory-Transport,
ein separates Datenprofil und eine simulierte Autostart-Registrierung. Auch
Kontoanlage, Passwort-E-Mails und Dateispeicher sind simuliert. Das Schließen
der Vorschau-Steuerung beendet alle Vorschaufenster.

Der gesonderte Live-Metadatentest verwendet ausschließlich öffentliche
Beispielangaben, keine persönlichen Musikdateien:

```powershell
dotnet run --project project/MischWerk.Musikredaktion.Tests/MischWerk.Musikredaktion.Tests.csproj --configuration Release -- --live-metadaten
```

Gezielte simulierte Prüfungen für Namen, Genre und Jahr laufen mit
`--metadaten`. Der zusätzliche Online-Test `--katalog-online` prüft die öffentlich
benannten Duett- und Diamant-Beispiele gegen MusicBrainz, Apple Music/iTunes und
Deezer. Auch dieser Test liest und verändert keine persönlichen Musikdateien.

Die Testton-Prüfungen für Gain und unveränderte MP3-Nutzdaten verwenden eine
isolierte Kopie des versionierten synthetischen Testtons unter
`project/MischWerk.Musikredaktion.Tests/Fixtures/testton.mp3`. Eine fehlende
Fixture lässt den Lauf fehlschlagen. Persönliche lokale Prüfdateien werden
nicht benötigt. Den gemeinsamen Build- und Prüfweg sowie die Aufnahme der
README-Bilder beschreibt [Aufbau und Entwicklung](ENTWICKLUNG.md).
Umfang und Grenzen stehen unter [Prüfungen](ENTWICKLUNG.md#prüfungen).
