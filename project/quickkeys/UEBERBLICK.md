<p align="center">
  <img src="src/KnuddelsHotkeys/assets/app-quickkeys-wpf.png" alt="Logo von Knuddels QuickKeys" width="160">
</p>

# Knuddels QuickKeys

<p align="center">
  <img src="https://img.shields.io/badge/Platform-Windows-0078D6?logo=windows&logoColor=white" alt="Windows">
  <img src="https://img.shields.io/badge/C%23%20%2F%20.NET%2010-512BD4?logo=dotnet&logoColor=white" alt="C# / .NET 10">
  <img src="https://img.shields.io/badge/UI-WPF-512BD4?logo=windows&logoColor=white" alt="WPF">
  <a href="https://github.com/PolaroidK/Knuddels/actions/workflows/quickkeys-windows.yml"><img src="https://github.com/PolaroidK/Knuddels/actions/workflows/quickkeys-windows.yml/badge.svg?branch=main" alt="Knuddels QuickKeys prüfen"></a>
</p>

Knuddels QuickKeys fügt wiederkehrende Texte über globale Tastenkombinationen
in das aktive Windows-Fenster ein. Die C#/WPF-Anwendung richtet sich besonders
an die Knuddels-Moderation und bringt bearbeitbare Hinweise, eine Merkhilfe und
ein Teamleiter-Menü mit. Sie ist der Bereich `quickkeys` im gemeinsamen
Repository [Knuddels](../../README.md); Quellen, Tests und Anleitungen liegen
in der Bereichswurzel.

## Vorschau

<p align="center">
  <img src="docs/screenshots/quickkeys-1.0.png" alt="Knuddels QuickKeys mit den integrierten Beispielbausteinen und Tastenkombinationen" width="820">
</p>

## Funktionen

- Zwölf feste QuickKeys: **Alt+0 bis Alt+9**, **Alt+Z** und **Alt+,**;
  eigene Textbausteine ergänzen und vorhandene bearbeiten.
- Gemeinsamen Modifier auf Alt, Strg, Shift oder Windows umstellen;
  Alt+Ziffer zusätzlich über den Ziffernblock auslösen.
- Text durch simulierte Tastatureingaben oder Einfügen aus der Zwischenablage
  ausgeben; optional Enter senden. Ein Fensterwechsel bricht die Ausgabe ab.
- Beim Halten des Modifiers bis zu 16 QuickKeys über dem aktiven fremden
  Fenster anzeigen. Die Merkhilfe übernimmt keinen Eingabefokus.
- Teamleiter-Vorlagen über die Kontextmenü-Taste im erkannten
  Knuddels-Java-Client einfügen, jeweils ohne abschließendes Enter.
- Textbausteine lokal sichern und wiederherstellen; Hotkeys im Tray pausieren.
- Eigene **Makrotaste** im Tastaturhelfer: kopierte `/macro …`-Befehle mit **Alt+Einfg**
  Zeichen für Zeichen tippen, mit frei wählbarem Hotkey und eigenem Tempo.
  Diese Aktion sendet niemals Enter; Escape bricht ab.

## Voraussetzungen und Installation

Benötigt wird **Windows x64**. Für Knuddels ist der Java-Desktopclient
mit einem als Knuddels erkennbaren Installationspfad Voraussetzung für das
Teamleiter-Menü. Die .NET-10-Laufzeit ist im Installer enthalten; zur Benutzung ist
kein SDK erforderlich. Installer und Programm benötigen Administratorrechte.

1. Die Datei [KnuddelsQuickKeys-1.1.msi](https://github.com/PolaroidK/Knuddels/releases/download/quickkeys/v1.1/KnuddelsQuickKeys-1.1.msi)
   aus dem Release **Knuddels QuickKeys 1.1** (Tag `quickkeys/v1.1`) herunterladen.
   Bis Version 1.0 hieß die Auslieferung `KnuddelsQuickKeys-Setup.exe`.
2. Den Installer ausführen und die Windows-Abfrage bestätigen. Er installiert für
   alle Benutzer nach `C:\Program Files\Solvex\Knuddels QuickKeys` (Version 1.1
   noch nach `C:\Program Files\Solvex\QuickKeys`; das nächste Update entfernt
   diesen Ordner und installiert am neuen Ort) und erstellt eine Verknüpfung im
   Startmenü. Eine Installation des früheren
   Setups unter `C:\Program Files\Knuddels QuickKeys` entfernt er dabei selbst;
   Einstellungen und Textbausteine bleiben erhalten.
3. **Knuddels QuickKeys** über eine Verknüpfung starten. Unter
   **Einstellungen → Allgemein** lässt sich der Autostart aktivieren.
   Bei einer neuen Installation ist er zunächst ausgeschaltet, bei einem Update
   bleibt die bisherige Wahl erhalten.

Das Repository ist privat; für den Download ist ein GitHub-Konto mit Zugriff
erforderlich. Zum Aktualisieren die neue MSI ausführen; zur Deinstallation
den Eintrag **Knuddels QuickKeys** in den installierten Windows-Apps verwenden.

## Erste Schritte

1. In **QuickKeys** die Belegungen und ihre Texte ansehen. Unter
   **Einstellungen → Textbausteine** einen Baustein mit **Bearbeiten…** ändern
   oder mit **Neu…** einen eigenen anlegen.
2. Unter **Einstellungen → Allgemein** **Speichern und übernehmen** wählen.
   **Hotkeys aktiv** muss eingeschaltet sein.
3. Für einen ersten Probelauf einen leeren Texteditor öffnen und das
   Eingabefeld anklicken. **Alt+1** fügt den Hinweis zum Umgangston ein.
   Danach den vorgesehenen Knuddels-Chat und dessen Eingabefeld aktivieren.
4. **Alt** gedrückt halten, um die Merkhilfe einzublenden. Wird der gemeinsame
   Modifier geändert, gilt die gewählte Taste auch für die festen QuickKeys.

Normale QuickKeys einschließlich der Ziffern funktionieren im jeweils aktiven
Programm. **Alt+Z** sendet standardmäßig `/admin ?time` samt Enter; die anderen
festen Vorlagen senden standardmäßig kein abschließendes Enter. Prüfe deshalb
Text, aktives Eingabefeld und Enter-Einstellung vor dem Auslösen.

Das Schließen des Fensters lässt die App im Tray weiterlaufen. Über das
Tray-Symbol lassen sich **Fenster öffnen**, **Hotkeys aktiv/pausiert**,
**Neu starten** und **Beenden** wählen. Weitere Bedienwege und die
[lokale Datenablage](docs/BEDIENUNG.md) sind separat beschrieben.

### Makros mit dem Tastaturhelfer tippen

Im Reiter **Tastaturhelfer** die eigene Tastenkombination festlegen und
**Speichern und übernehmen** wählen. Standard ist **Alt+Einfg**. Danach den
gewünschten einzeiligen `/macro …`-Befehl kopieren, ein leeres Eingabefeld anklicken und den
Hotkey drücken. QuickKeys tippt den Text ohne Strg+V und ohne abschließendes Enter.
Prüfen und Absenden bleiben manuell. **Escape**, Pausieren oder ein erkannter
Fenster-/Fokuswechsel stoppt die Ausgabe; bereits getippter Text bleibt stehen.

Die Makrotaste ist auf `/macro …` beschränkt. Normale Texte und andere
Chatbefehle werden nicht übernommen. Sie ergänzt insbesondere die
[BrowserScripts](../browser-scripts/UEBERBLICK.md) aus demselben Repository: Dort
**Eingaben übernehmen** beziehungsweise einen Makrobutton wählen, dann im
Knuddels-Eingabefeld **Alt+Einfg** oder die eigene Belegung drücken. Die
Zwischenablage ist die einzige Übergabe; beide Programme bleiben unabhängig.

<p align="center">
  <img src="docs/screenshots/quickkeys-tastaturhelfer.png" alt="Tastaturhelfer mit eigener Hotkey-Belegung und ohne automatisches Absenden" width="820">
</p>

Ob dieser Eingabeweg eine konkrete Knuddels-Fehlermeldung vermeidet, ist nicht
nachgewiesen; Längenbeschränkungen der Zielanwendung gelten weiterhin.

## Konfiguration und Daten

Textbausteine und Einstellungen liegen lokal unter `%LOCALAPPDATA%\de.solvex.quickkeys\snippets.json`; der bis Version 1.0 genutzte Ordner `%LOCALAPPDATA%\KnuddelsHotkeys` wird beim ersten Start übernommen. Die [Bedienungsanleitung](docs/BEDIENUNG.md) beschreibt Einstellungen und Sicherung.

## Entwicklung

Für einen Quellbuild werden **Windows x64**, das **.NET 10 SDK** und
**PowerShell 7** benötigt; der WiX-Installer kommt als NuGet-Paket. Die Teststufen
laufen vom Repository-Stamm aus, die übrigen .NET-Befehle im Arbeitsverzeichnis
`project/quickkeys`; die Werkzeuge unter `tools/` lösen ihre Pfade selbst auf.

```powershell
git clone https://github.com/PolaroidK/Knuddels.git
cd Knuddels
pwsh project/tools/dotnet-tests/Test-Stufen.ps1 -Bereich quickkeys -Stufe 2
```

Für einen festgelegten Stand `git clone --branch quickkeys/v1.0 https://github.com/PolaroidK/Knuddels.git`
verwenden. Die Teststufen laufen über den gemeinsamen Baustein `dotnet-tests`
([Entwicklung](docs/ENTWICKLUNG.md)); Stufe 4 baut die MSI, prüft das tatsächliche
Paket ohne Installation und führt die Installer-Abnahme aus.
Releases-Ablage: Brieftaube ruft den veröffentlichten GitHub-Release nach `<Dokumente>\Releases\Windows\Knuddels QuickKeys\` ab; lokale Builds bleiben unter `build/quickkeys/`.


Die Anwendung liegt unter `src/KnuddelsHotkeys/`, die Tests unter `tests/`, das WiX-Projekt
unter `installer/`; `KnuddelsQuickKeys.slnx` fasst die Projekte zusammen. Sämtliche temporären SDK-
und Paketierungsdateien im Repository-Stamm unter `build/quickkeys/`. Ein
dauerhafter `dist/`-Ordner entfällt; der Installer ist ausschließlich ein
Release-Asset. Der Quellstart mit SDK lautet
`dotnet run --project src/KnuddelsHotkeys/KnuddelsHotkeys.csproj`. Die MSI allein entsteht mit
`dotnet build installer/KnuddelsQuickKeys.Installer.wixproj -c Release -p:Version=<Version>`.
Der Workflow `quickkeys-windows.yml` prüft jede Änderung des Bereichs mit den Teststufen 1
bis 3 und veröffentlicht, auf dem Tag `quickkeys/v<Version>` gestartet, nach Stufe 4 mit
Installation, Update und Deinstallation auf einem GitHub-Runner die dabei abgenommene MSI.
[Architektur](docs/ARCHITEKTUR.md),
[Entwicklung und Auslieferung](docs/ENTWICKLUNG.md) sowie der
[Änderungsverlauf](CHANGELOG.md) enthalten die Einzelheiten.
Die [Vorschau-Anleitung](docs/VORSCHAU.md) beschreibt die sichere Neuerzeugung des Bilds.
Logoquelle und Symbolgrößen stehen unter [Logo und Branding](docs/BRANDING.md).

## Hilfe und Mitwirken

Bei Problemen zuerst die Statuszeile prüfen, etwa bei bereits belegten Hotkeys.
Fehler mit Windows-Version, App-Version, Tastenkombination und nachvollziehbaren
Schritten im [Issue-Tracker](https://github.com/PolaroidK/Knuddels/issues)
melden und dabei den Bereich QuickKeys nennen. Persönliche Textbausteine und
Chatinhalte dabei weglassen.

Änderungsvorschläge können im Repository als Issue oder Pull Request
eingereicht werden. Tests dürfen keine echten Tasten senden oder
Windows-Einstellungen verändern.

## Lizenz und Verantwortliche

Repository-Inhaber ist [PolaroidK](https://github.com/PolaroidK);
die Anwendung nennt **Solvex** als Hersteller. Eine Projektlizenz wurde bisher
nicht festgelegt. Die Bedingungen für Weitergabe und Wiederverwendung sind offen.
Die mitgelieferte .NET-Laufzeit behält ihre eigenen Lizenzen; siehe
[Drittanbieterhinweise](THIRD_PARTY_NOTICES.md).
