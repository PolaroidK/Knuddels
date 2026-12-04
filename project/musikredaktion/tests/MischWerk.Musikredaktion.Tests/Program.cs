using System.IO;
using System.Windows.Controls;
using Aufbereitung;
using MischWerk.Musikredaktion;

// Synthetisches Prüfprogramm der Musikredaktion. Die Prüfungen sind xUnit-Tests (Pruefungen/*.cs);
// als Programm startet jeder Schalter genau ein Werkzeug, eine Vorschau oder eine WPF-Prüfgruppe.
// Diagnosen mit persönlicher Anmeldung oder installiertem Programm gehören nicht
// hierher, sondern in das Betreiberwerkzeug MischWerk.Musikredaktion.Betrieb.
internal static partial class Program
{
    sealed record TestMode(string Switch, Func<string[], int> Run);

    static string Argument(string[] args, string key, string message)
    {
        int index = Array.IndexOf(args, key);
        return index >= 0 && index + 1 < args.Length ? args[index + 1] : throw new ArgumentException(message);
    }

    // Werkzeug-, Vorschau- und Diagnoseschalter sowie die WPF-Prüfgruppen, die die xUnit-Tests im eigenen
    // Kindprozess starten (WPF erlaubt nur eine Application je Prozess; die Abnahme braucht einen eigenen Desktop).
    static readonly TestMode[] Modes =
    [
        new("--ramp-probe", args => Run(() => RampProbeAsync(args))),
        new("--ramp-separated", args => Run(() => SeparatedRampAuditAsync(args))),
        new("--genre-packen", args => Run(() => Aufbereitung.DiscogsIndex.Pack(Argument(args, "--quelle", "Die Quelle fehlt."), Argument(args, "--ziel", "Das Ziel fehlt.")))),
        new("--genre-entpacken", args => Run(() => Aufbereitung.DiscogsIndex.Unpack(Argument(args, "--quelle", "Die Quelle fehlt."), Argument(args, "--ziel", "Das Ziel fehlt.")))),
        // Bauwerkzeug für den mitgelieferten Discogs-Auszug: Abzug, Ziel und Stand.
        new("--genre-auszug", args => Run(() => Console.WriteLine(Aufbereitung.DiscogsIndex.Build(Argument(args, "--abzug", "Der Discogs-Abzug fehlt."),
            Argument(args, "--ziel", "Das Ziel fehlt."), Argument(args, "--stand", "Der Stand fehlt."))))),
        new("--fingerprint-emulator", args => Run(() => FingerprintEmulatorAuditAsync(args))),
        new("--ramp-clock", args => Run(() => RampClockAuditAsync(args))),
        new("--speicher-gesamt", _ => WithWpfApp(ProcessMemoryAudit, "Gesamtspeicher gemessen.")),
        new("--shared-emulator", args => Run(() => SharedEmulatorAuditAsync(args))),
        new("--realtime-emulator", args => Run(() => EmulatorCatalogFeedAuditAsync(int.Parse(Argument(args, "--realtime-emulator", "Der Emulatorport fehlt."))))),
        // WPF-Prüfgruppen der xUnit-Tests (Kindprozess je Gruppe).
        new("--abnahme", _ => AcceptanceThreadAudit()),
        new("--fenster", _ => { SchnittSourceAsync().GetAwaiter().GetResult(); WindowsAndDrops(); return 0; }),
        new("--download-fenster", _ => { WindowsAndDownload(); return 0; }),
        new("--aufbereitung-fenster", _ => WithWpfApp(() => { BulkPreparationWindowAudit(); ManualMetadataWindowAudit(); PreparationSelectionAudit(); PreparationConfirmationWindowAudit(); },
            "Aufbereitungsprüfungen erfolgreich.")),
        new("--preparation-layout", _ => WithWpfApp(PreparationCompactLayoutAudit)),
        new("--bedienbarkeit-fenster", _ => WithWpfApp(ResponsivenessWindowAudit, "Bedienbarkeitsprüfungen erfolgreich.")),
        new("--standard-fenster", _ => WithWpfApp(() => { StandardsFolderWindowAudit(); SharedDownloadSelectionAudit(); }, "Standardprüfungen erfolgreich.")),
        new("--musik-ohne-verwaltung", _ => WithWpfApp(MusicOnlyWindowAudit, "gezielte Musikprüfungen erfolgreich.")),
        new("--realtime-idle", _ => WithWpfApp(RealtimeIdleAudit, "gezielte Musikprüfungen erfolgreich.")),
        new("--sync-retry-window", _ => WithWpfApp(RealtimeRetryWindowAudit, "gezielte Musikprüfungen erfolgreich.")),
        new("--music-automatic", _ => WithWpfApp(RealtimeMusicWindowAudit, "gezielte Musikprüfungen erfolgreich.")),
        new("--sync-controls", _ => WithWpfApp(SharedSyncControlsAudit, "gezielte Musikprüfungen erfolgreich.")),
        // Vorschau und Aufnahmen.
        new("--bedien-vorschau", _ => Run(BedienPreview)),
        new("--quality-preview", _ => Run(QualityPreview)),
        new("--download-vorschau", _ => Run(() => DownloadPreview(false))),
        new("--download-screenshots", _ => Run(CaptureScreenshots)),
        new("--screenshots", _ => Run(CaptureScreenshots)),
        new("--schnitt-vorschau", _ => Run(SchnittPreview)),
        new("--vorschau", _ => Run(InteractivePreview)),
        // Ausdrückliche Diagnosen mit Netz oder eigenem Link; keine Tests.
        new("--live-metadaten", _ => Run(LiveMetadataAuditAsync)),
        new("--download-online", args => Run(() => OnlineDownloadAuditAsync(Argument(args, "--url",
            "Der Online-Test benötigt einen ausdrücklich übergebenen eigenen oder freigegebenen Musiklink über --url.")))),
        new("--download-linkpruefung", args => Run(() => DownloadLinkInspectionAsync(Argument(args, "--url", "Die Linkprüfung benötigt einen ausdrücklich übergebenen Link.")))),
        new("--playlist-online", args => Run(() => OnlinePlaylistAuditAsync(Argument(args, "--url", "Die Online-Prüfung benötigt einen ausdrücklich übergebenen Link.")))),
    ];

    /// <summary>Legt das isolierte Prüfverzeichnis unter build/musikredaktion an und lenkt die Programmdaten dorthin.</summary>
    internal static void PrepareRoot(string? root = null)
    {
        _root = root ?? TestPaths.BuildPath("musikredaktion-regression", Guid.NewGuid().ToString("N"));
        Directory.CreateDirectory(_root);
        AppPaths.UseDataRoot(Path.Combine(_root, "Aufbereitung"));
    }

    [STAThread]
    private static int Main(string[] args)
    {
        // Ausgaben an die xUnit-Tests (Kindprozess) bleiben mit Umlauten lesbar.
        if (Console.IsOutputRedirected) Console.OutputEncoding = System.Text.Encoding.UTF8;
        if (Console.IsErrorRedirected) Console.OutputEncoding = System.Text.Encoding.UTF8;
        try
        {
            PrepareRoot(args.Contains("--screenshots") || args.Contains("--download-screenshots")
                ? Path.GetFullPath(Argument(args, "--screenshot-root", "Screenshots bitte über scripts/Capture-Screenshots.ps1 mit neutralem Testlaufwerk aufnehmen."))
                : null);
            var mode = Modes.FirstOrDefault(candidate => args.Contains(candidate.Switch));
            if (mode is null)
            {
                Console.Error.WriteLine("Die Tests laufen über xUnit: pwsh project/tools/dotnet-tests/Test-Stufen.ps1 -Bereich musikredaktion -Stufe <1-4>. "
                    + "Schalter: " + string.Join(", ", Modes.Select(candidate => candidate.Switch)));
                return 2;
            }
            return mode.Run(args);
        }
        catch (Exception ex)
        {
            if (System.Windows.Application.Current is { } app && app.Dispatcher.CheckAccess())
                foreach (var window in app.Windows.OfType<MainWindow>())
                    Console.Error.WriteLine("Abgleichzustand: " + MusicSyncState(window));
            Console.Error.WriteLine(ex); return 1;
        }
    }

    static async Task DownloadLinkInspectionAsync(string url)
    {
        var music = await new MischWerk.MusikDownload.MusicService(Path.Combine(AppContext.BaseDirectory, "Download", "Werkzeuge"), Path.Combine(_root, "Linkprüfung"))
            .InspectAsync(url);
        Check(music.VideoId == MischWerk.MusikDownload.YouTubeUrl.Parse(url).Id,
            "Der ausdrücklich genannte Link wird mit dem tatsächlichen Download-Erkennungsweg angenommen");
        Console.WriteLine("Erkannt: " + music.DisplayTitle + " · keine Audioübertragung gestartet.");
    }

    static string MusicSyncState(MainWindow window) =>
        $"{Control<TextBlock>(window, "ConnectionBadgeText").Text} | {Control<TextBlock>(window, "FooterText").Text} | aktiv={window.MusicSync.IsBusy}, "
        + $"vorbereitet={window.MusicSync.IsCheckingChanges}, vorgemerkt={window.MusicSync.ScanPending}, Prüfung={window.MusicSync.AuditPending}, Wiederholung={window.MusicSync.RetryNeeded}";
}
