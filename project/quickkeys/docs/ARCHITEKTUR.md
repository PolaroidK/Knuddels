# Architektur

Knuddels QuickKeys ist eine C#/WPF-Anwendung für Windows und der Bereich
`project/quickkeys` des gemeinsamen Knuddels-Repositories. Der kanonische
Einstieg ist `src/KnuddelsHotkeys/KnuddelsHotkeys.csproj`;
`dotnet run --project src/KnuddelsHotkeys/KnuddelsHotkeys.csproj` startet ihn im Entwicklungsmodus.

```text
project/quickkeys/
  UEBERBLICK.md, CHANGELOG.md
  KnuddelsQuickKeys.slnx             Projektmappe aller .NET-Projekte
  Directory.Build.props              Leitet SDK-Ausgaben nach build/quickkeys/
  src/KnuddelsHotkeys/
    KnuddelsHotkeys.csproj           WPF-Projekt
    assets/                          PNG-Logoquelle und Windows-ICO
    Core/                            Fachlogik ohne Windows-Zugriffe
    Interop/NativeMethods.cs         Alle P/Invoke-Deklarationen
    Services/                        Windows-Integration und Eingabe
    *.xaml, *.xaml.cs                WPF-Oberfläche
  tests/KnuddelsHotkeys.Tests/       xUnit-Tests nach Teststufen
  tests/KnuddelsHotkeys.UiTests/     xUnit-Oberflächentests der passiven Ansicht
  testplan.json                      Funktionstest-Einheiten (Stufe 3)
  installer/                         WiX-Projekt der MSI und Autostart-Einrichtung
  tools/                             Symbolerzeugung (BrandAssets) und Vorschauaufnahme
  docs/                              Fachanleitungen und Vorschaubilder
```

Arbeitsverzeichnis für .NET-Befehle ist `project/quickkeys`. Pfade wie
`Core/` oder `Services/` beziehen sich auf `src/KnuddelsHotkeys/`, alle übrigen
auf die Bereichswurzel `project/quickkeys/`.

`TextSender` kennt weder Oberfläche noch globale Hotkeys. Tests ersetzen seine
Eingabe-, Zwischenablage- und Wartezeit-Abhängigkeiten und senden daher keine
echten Tasten. Alle P/Invoke-Deklarationen befinden sich in
`Interop/NativeMethods.cs`.

`GlobalHotkeyService`, Tray und WPF-Fenster laufen auf dem UI-Thread.
`OverlayController` und `TeamMenuController` erzeugen nicht aktivierende
Toolfenster (`WS_EX_NOACTIVATE`, `WS_EX_TOOLWINDOW`).

`ConfigurationStore` liest die bestehende JSON-Konfiguration kompatibel,
speichert atomar und bewahrt die vorige Version als `.bak`.
`SingleInstanceService` kombiniert Mutex und Named Pipe und hält zusätzlich die
bis Version 1.0 verwendete Sperre, damit alte und neue Version nie gleichzeitig
laufen; `RestartService`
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

`installer/KnuddelsQuickKeys.Installer.wixproj` baut die MSI; das WiX-Projekt
veröffentlicht dabei die selbständige `KnuddelsQuickKeys.exe` und verpackt sie.


## Ausgabe und Identitäten

Normale QuickKeys senden global in das aktive Fenster. Der Sender bricht bei
einem Fensterwechsel ab. Die Merkhilfe akzeptiert fremde aktive Fenster; nur
Teamleiter-Menü und Teamleiter-Vorlagen verlangen den Knuddels-Java-Client.

Die technischen Namen `KnuddelsHotkeys` für Namespaces und Projektdateien
bleiben. Programmkennung ist `de.solvex.quickkeys` (`Core/AppIdentity.cs`,
Hersteller Solvex) für Datenordner, Instanzsperre, Weckkanal, Autostart-Wert
und Anmeldeaufgabe; `DataDirectoryMigration` und
`WindowsAutostartService.MigrateLegacyRunValues` übernehmen die bisherigen
Kennungen beim ersten Start. Öffentlich heißt
das Produkt **Knuddels QuickKeys**; es liegt als Bereich `quickkeys` im
Repository **PolaroidK/Knuddels**.

`Directory.Build.props` lenkt SDK-Ausgaben aller Projekte in den
Repository-Stamm nach `build/quickkeys/bin` und `build/quickkeys/obj`; der Pfad
wird relativ zur Datei aufgelöst, nie relativ zum Aufrufverzeichnis. Tests
suchen die Bereichswurzel von der Testausgabe aus aufwärts über die
Verzeichnisstruktur, statt eine feste Ausgabetiefe vorauszusetzen. Die
Veröffentlichung für die MSI liegt unter
`build/quickkeys/obj/KnuddelsQuickKeys.Installer/publish`; temporäre MSI-Dateien liegen
unter `build/quickkeys/package`.
Releases-Ablage: Brieftaube ruft den veröffentlichten GitHub-Release nach `<Dokumente>\Releases\Windows\Knuddels QuickKeys\` ab; lokale Builds bleiben unter `build/quickkeys/`. Es gibt keine dauerhafte dist-Kopie.
Weitere Details stehen in [ENTWICKLUNG.md](ENTWICKLUNG.md).
