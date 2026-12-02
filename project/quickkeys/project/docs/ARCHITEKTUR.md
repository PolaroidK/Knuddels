# Architektur

Knuddels QuickKeys ist eine C#/WPF-Anwendung für Windows und der Bereich
`project/quickkeys` des gemeinsamen Knuddels-Repositories. Der kanonische
Einstieg ist `project/KnuddelsHotkeys.csproj` unterhalb der Bereichswurzel;
`dotnet run --project project/KnuddelsHotkeys.csproj` startet ihn im Entwicklungsmodus.

```text
project/quickkeys/
  UEBERBLICK.md, CHANGELOG.md
  project/
    KnuddelsHotkeys.csproj           WPF-Projekt
    Directory.Build.props            Leitet SDK-Ausgaben nach build/quickkeys/
    src/knuddels_hotkeys/
      Core/                          Fachlogik ohne Windows-Zugriffe
      Interop/NativeMethods.cs       Alle P/Invoke-Deklarationen
      Services/                      Windows-Integration und Eingabe
      *.xaml, *.xaml.cs              WPF-Oberfläche
    tests/KnuddelsHotkeys.Tests/     MSTest-Regressionstests
    installer/                       Inno-Setup-Skript
    tools/                           Build, Prüfung, Release und Autostart-Einrichtung
```

Die innere `project/`-Ebene stammt aus dem früheren eigenständigen Repository
und bleibt vorerst als dokumentierte Abweichung bestehen; Arbeitsverzeichnis für
.NET-Befehle ist `project/quickkeys/project`. Alle weiteren Pfade in diesem
Dokument beziehen sich auf die Bereichswurzel `project/quickkeys/`.

`TextSender` kennt weder Oberfläche noch globale Hotkeys. Tests ersetzen seine
Eingabe-, Zwischenablage- und Wartezeit-Abhängigkeiten und senden daher keine
echten Tasten. Alle P/Invoke-Deklarationen befinden sich in
`Interop/NativeMethods.cs`.

`GlobalHotkeyService`, Tray und WPF-Fenster laufen auf dem UI-Thread.
`OverlayController` und `TeamMenuController` erzeugen nicht aktivierende
Toolfenster (`WS_EX_NOACTIVATE`, `WS_EX_TOOLWINDOW`).

`ConfigurationStore` liest die bestehende JSON-Konfiguration kompatibel,
speichert atomar und bewahrt die vorige Version als `.bak`.
`SingleInstanceService` kombiniert Mutex und Named Pipe; `RestartService`
startet die EXE erst nach Freigabe der Sperre neu.

`DesktopSession` besitzt die aktiven Windows-Anbindungen einer normalen
Fenstersitzung: Hotkeys, Textsender, Tray, Merkhilfe und Teamleiter-Menü.
Die passive WPF-Ansicht lädt ausschließlich übergebene synthetische Daten und
erzeugt diese Sitzung nicht. Aufnahmeargumente werden vor Elevation und
Instanzkommunikation behandelt. Details stehen in [VORSCHAU.md](VORSCHAU.md).
`MainWindow.Settings.cs` verwaltet Einstellungen sowie Sicherung und Import;
`MainWindow.Snippets.cs` verwaltet die Bausteinansichten. Der Fenstereinstieg
koordiniert die Sitzung und das Senden. Fachlogik und native Dienste bleiben
in ihren bisherigen zuständigen Komponenten.

`ClipboardTypingView` besitzt die eigene Oberfläche zur Hotkey- und
Tempoerfassung. `MainWindow.ClipboardTyping.cs` koordiniert Auslösung,
Abbruch und Status auf dem WPF-Thread. `ClipboardTypingSettings` prüft die
Belegung einschließlich Konflikten mit Ziffernblock-Aliassen;
`ClipboardTypingText` akzeptiert ausschließlich einzeilige `/macro …`-Befehle
mit gültigem Makronamen und prüft die Nutzlast vor jeder Eingabe.
`ClipboardTypingService` liest einmalig den Zwischenablagetext und gibt ihn
asynchron mit dem bestehenden `IInputSink` als Unicode-Tasten aus. Er kennt
weder WPF noch globale Hotkeys, schreibt nicht in die Zwischenablage und sendet
keine Navigation, Einfügetastenkombination oder Enter-Taste. Die bestehenden
Modifierfreigaben einschließlich neutraler Taste vor Alt bleiben erhalten.

Der Helfer hat eine eigene globale Hotkey-ID und ist von den normalen
Textbausteinen unabhängig. `GetGUIThreadInfo` ergänzt den erkannten nativen
Eingabefokus; der Ausgabe-Guard bindet jeden Schritt an Fenster, Prozess und
Fokus. Escape, neue Konfiguration, Pause und Schließen können die asynchrone
Ausgabe abbrechen. Der native Eingabesink meldet unvollständige `SendInput`-
Übernahmen als Fehler, ohne Text automatisch zu wiederholen. Tests ersetzen
Eingabesink, Zwischenablage, Modifierfreigabe und Wartezeiten vollständig.

`project/tools/build.ps1` prüft die Tests, veröffentlicht eine selbständige
`KnuddelsQuickKeys.exe` und baut daraus das Setup.


## Ausgabe und Identitäten

Normale QuickKeys senden global in das aktive Fenster. Der Sender bricht bei
einem Fensterwechsel ab. Die Merkhilfe akzeptiert fremde aktive Fenster; nur
Teamleiter-Menü und Teamleiter-Vorlagen verlangen den Knuddels-Java-Client.

Die technischen Namen `KnuddelsHotkeys` für Namespaces, Projektdateien,
Datenspeicher und Instanzkommunikation bleiben kompatibel. Öffentlich heißt
das Produkt **Knuddels QuickKeys**; es liegt als Bereich `quickkeys` im
Repository **PolaroidK/Knuddels**.

`Directory.Build.props` lenkt SDK-Ausgaben aller Projekte in den
Repository-Stamm nach `build/quickkeys/bin` und `build/quickkeys/obj`; der Pfad
wird relativ zur Datei aufgelöst, nie relativ zum Aufrufverzeichnis. Tests
suchen die Bereichswurzel von der Testausgabe aus aufwärts über die
Verzeichnisstruktur, statt eine feste Ausgabetiefe vorauszusetzen. Paketierung
erfolgt unter `build/quickkeys/installer-input-release`; temporäre Setups liegen
unter `build/quickkeys/package`.
Die einzige fertige lokale Auslieferungsablage ist
`<Dokumente>/Releases/Windows/Knuddels QuickKeys` ohne dauerhafte dist-Kopie.
Weitere Details stehen in [ENTWICKLUNG.md](ENTWICKLUNG.md).
