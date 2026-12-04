# Vorschau und Aufnahmen der Musikredaktion

Alle Befehle laufen in der Bereichswurzel `project/musikredaktion`. Einrichtung und Prüfung beschreibt [ENTWICKLUNG.md](ENTWICKLUNG.md).

## Interaktive Vorschauen

```powershell
# Musik und Übertragungen mit simuliertem Firebase-Dienst ausprobieren
dotnet run --project tests/MischWerk.Musikredaktion.Tests --configuration Release -- --vorschau

# Musikschnitt direkt mit künstlicher Randprobe öffnen
dotnet run --project tests/MischWerk.Musikredaktion.Tests --configuration Release -- --schnitt-vorschau

# Lokale Ansicht der App nach dem Build ohne Cloud-Anmeldung öffnen
dotnet run --project MischWerk.Musikredaktion --configuration Release --no-build -- --vorschau
```

Die interaktive Funktionsvorschau simuliert Musikprofile für Haupt- und Zweitkonto. Ihre Steuerung öffnet die beiden Konten und einen Ordner mit erzeugten
MP3-Testdateien. Die Vorschau verwendet einen eigenen In-Memory-Transport,
ein separates Datenprofil und eine simulierte Autostart-Registrierung. Auch
Kontoanlage, Passwort-E-Mails und Dateispeicher sind simuliert. Das Schließen
der Vorschau-Steuerung beendet alle Vorschaufenster.

## Aufnahmen wiederholen

```powershell
./scripts/Capture-Screenshots.ps1
```

Der Aufruf rendert echte WPF-Ansichten außerhalb des sichtbaren Desktops,
ohne Aktivierung, Tray-Registrierung oder echte Anmeldung. Er verwendet
synthetische Titel, einen eigenen Datenordner unter `build/musikredaktion/`, ein vorübergehend verbundenes neutrales Testlaufwerk und simulierte
Katalog- und Storage-Antworten. Die Aufbereitung verarbeitet tatsächlich eine
Kopie des versionierten Testtons. Der Musikschnitt analysiert einen eigens
erzeugten Sinuston mit stillen Rändern. Erst wenn alle Aufnahmen erfolgreich sind,
werden `docs/screenshots/musikredaktion-beispieltitel.png` und
`musikredaktion-aufbereitung.png`, `musikredaktion-musikschnitt.png`, `musikredaktion-download.png` und `musikredaktion-download-beispieltitel.png`, `musikredaktion-titelauswahl.png` und `musikredaktion-einstellungen.png` gemeinsam ersetzt. Sichtbare persönliche Profilpfade führen zum Abbruch. Die neutralen Pfade zeigen auf echte isolierte Testdateien; das Testlaufwerk wird auch bei Fehlern freigegeben. Nach sichtbaren Änderungen alle
Bilder erneut erzeugen und auf lesbare Inhalte sowie private Daten prüfen.
Der Renderweg erzeugt PNG-Dateien mit 96 DPI; Schrift und Darstellung hängen
von Windows ab. Ein interaktiver Zugriff auf den Desktop ist nicht nötig.

Die Vorschaukachel der Stamm-README wird aus den Bereichsaufnahmen mit `node project/tools/render-previews.mjs musikredaktion` im Repository-Stamm erzeugt und unter `docs/screenshots/readme-vorschau.jpg` abgelegt.
