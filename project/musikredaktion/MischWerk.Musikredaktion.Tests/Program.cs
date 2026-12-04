using System.IO;
using System.Windows.Controls;
using Aufbereitung;
using MischWerk.Musikredaktion;

// Synthetisches Prüfprogramm der Musikredaktion. Ohne Schalter läuft der vollständige
// Fachlauf; jeder Schalter startet genau eine gezielte Prüfung oder Vorschau.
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

    static readonly TestMode[] Modes =
    [
        new("--ramp-probe", args => Run(() => RampProbeAsync(args))),
        new("--ramp-separated", args => Run(() => SeparatedRampAuditAsync(args))),
        new("--fingerprint", _ => Run(FingerprintLookupAuditAsync)),
        new("--file-commit", _ => Run(MusicFileCommitAuditAsync)),
        new("--tag-audio", _ => Run(MetadataAudioEnvelopeAudit)),
        new("--shared-protocol", _ => Run(SharedMp3ProtocolAuditAsync)),
        new("--preparation-recovery", _ => Run(PreparationRecoveryAuditAsync)),
        new("--ramp-queue", _ => Run(RampQueueAuditAsync)),
        new("--audio-candidates", _ => Run(AudioCandidateAudit)),
        new("--angleichung", _ => Run(MetadataUnificationAuditAsync)),
        new("--genre-packen", args => Run(() => Aufbereitung.DiscogsIndex.Pack(Argument(args, "--quelle", "Die Quelle fehlt."), Argument(args, "--ziel", "Das Ziel fehlt.")))),
        new("--genre-entpacken", args => Run(() => Aufbereitung.DiscogsIndex.Unpack(Argument(args, "--quelle", "Die Quelle fehlt."), Argument(args, "--ziel", "Das Ziel fehlt.")))),
        // Bauwerkzeug für den mitgelieferten Discogs-Auszug: Abzug, Ziel und Stand.
        new("--genre-auszug", args => Run(() => Console.WriteLine(Aufbereitung.DiscogsIndex.Build(Argument(args, "--abzug", "Der Discogs-Abzug fehlt."),
            Argument(args, "--ziel", "Das Ziel fehlt."), Argument(args, "--stand", "Der Stand fehlt."))))),
        new("--library-review", _ => Run(LibraryReviewAuditAsync)),
        new("--fingerprint-emulator", args => Run(() => FingerprintEmulatorAuditAsync(args))),
        new("--ramp-clock", args => Run(() => RampClockAuditAsync(args))),
        new("--ramp", _ => Run(async () => { RampPolicyAudit(); RampContractAudit(); await RampDecoderAuditAsync(); })),
        new("--ramp-transfer", _ => Run(async () => { await SharedRampTransferAuditAsync(); await SharedRightsTransferAuditAsync(); })),
        new("--shared-client", _ => Run(async () =>
        {
            await ExistingLibraryRefreshAuditAsync(); await SharedAccessAuditAsync();
            await SharedTagsAuditAsync(); await SharedRampTransferAuditAsync();
        })),
        new("--music-restore", _ => Run(async () => { await SharedRestoreAuditAsync(); await SharedRemovalAuditAsync(); })),
        new("--sync-improvements", _ => Run(SharedSyncImprovementsAuditAsync)),
        new("--sync-incremental", _ => Run(IncrementalSyncAuditAsync)),
        new("--sync-kosten", _ => Run(CatalogCostAuditAsync)),
        new("--katalog-messung", _ => Run(CatalogMemoryAuditAsync)),
        new("--speicher-gesamt", _ => WithWpfApp(ProcessMemoryAudit, "Gesamtspeicher gemessen.")),
        new("--audio-identity", _ => Run(AudioIdentityTransitionAuditAsync)),
        new("--music-rebuild", _ => Run(MusicRebuildAuditAsync)),
        new("--music-transfers", _ => Run(MusicTransferAuditAsync)),
        new("--music-duplicates", _ => Run(MusicDuplicateAuditAsync)),
        new("--shared-emulator", args => Run(() => SharedEmulatorAuditAsync(args))),
        new("--shared-regression", _ => Run(async () => { await SharedMusicAuditAsync(); await SharedQualityAuditAsync(); })),
        new("--abnahme", _ => AcceptanceThreadAudit()),
        new("--kennung", _ => Run(() => { IdentityMigrationAudit(); Console.WriteLine($"{_checks} Prüfungen der Kennungsübernahme erfolgreich."); })),
        new("--standardabweichungen", _ =>
        {
            StandardsStorageAuditAsync().GetAwaiter().GetResult();
            return WithWpfApp(() => { StandardsFolderWindowAudit(); SharedDownloadSelectionAudit(); }, "Standardprüfungen erfolgreich.");
        }),
        new("--bedienbarkeit", _ =>
        {
            ProcessingPersistenceAuditAsync().GetAwaiter().GetResult();
            return WithWpfApp(ResponsivenessWindowAudit, "Bedienbarkeitsprüfungen erfolgreich.");
        }),
        new("--metadaten", _ => Run(async () => { await ActiveMetadataAuditAsync(); AudioCandidateAudit(); })),
        new("--preparation-layout", _ => WithWpfApp(PreparationCompactLayoutAudit)),
        new("--aufbereitung", _ => PreparationSuite()),

        new("--realtime-emulator", args => Run(() => EmulatorCatalogFeedAuditAsync(int.Parse(Argument(args, "--realtime-emulator", "Der Emulatorport fehlt."))))),
        new("--musik-ohne-verwaltung", _ => WithWpfApp(MusicOnlyWindowAudit, "gezielte Musikprüfungen erfolgreich.")),
        new("--realtime-idle", _ => WithWpfApp(RealtimeIdleAudit, "gezielte Musikprüfungen erfolgreich.")),
        new("--sync-retry-window", _ => WithWpfApp(RealtimeRetryWindowAudit, "gezielte Musikprüfungen erfolgreich.")),
        new("--music-automatic", _ => WithWpfApp(RealtimeMusicWindowAudit, "gezielte Musikprüfungen erfolgreich.")),
        new("--sync-controls", _ => WithWpfApp(SharedSyncControlsAudit, "gezielte Musikprüfungen erfolgreich.")),
        new("--bedien-vorschau", _ => Run(BedienPreview)),
        new("--quality-preview", _ => Run(QualityPreview)),
        new("--download-online", args => Run(() => OnlineDownloadAuditAsync(Argument(args, "--url",
            "Der Online-Test benötigt einen ausdrücklich übergebenen eigenen oder freigegebenen Musiklink über --url.")))),
        new("--download-linkpruefung", args => Run(() => DownloadLinkInspectionAsync(Argument(args, "--url", "Die Linkprüfung benötigt einen ausdrücklich übergebenen Link.")))),
        new("--playlist-online", args => Run(() => OnlinePlaylistAuditAsync(Argument(args, "--url", "Die Online-Prüfung benötigt einen ausdrücklich übergebenen Link.")))),
        new("--download-vorschau", _ => Run(() => DownloadPreview(false))),
        new("--download-screenshots", _ => Run(CaptureScreenshots)),
        new("--screenshots", _ => Run(CaptureScreenshots)),
        new("--schnitt-vorschau", _ => Run(SchnittPreview)),
        new("--vorschau", _ => Run(InteractivePreview)),
        new("--live-metadaten", _ => Run(LiveMetadataAuditAsync)),
        new("--schnitt", _ => Run(async () => { await SchnittAuditAsync(); Console.WriteLine($"Schnittprüfung erfolgreich: {_root}"); })),
        new("--download", _ => Run(async () => { await DownloadEngineAuditAsync(); WindowsAndDownload(); })),
    ];

    [STAThread]
    private static int Main(string[] args)
    {
        try
        {
            _root = TestPaths.BuildPath("musikredaktion-regression", Guid.NewGuid().ToString("N"));
            if (args.Contains("--screenshots") || args.Contains("--download-screenshots"))
                _root = Path.GetFullPath(Argument(args, "--screenshot-root",
                    "Screenshots bitte über scripts/Capture-Screenshots.ps1 mit neutralem Testlaufwerk aufnehmen."));
            Directory.CreateDirectory(_root);
            AppPaths.UseDataRoot(Path.Combine(_root, "Aufbereitung"));
            var mode = Modes.FirstOrDefault(candidate => args.Contains(candidate.Switch));
            return mode is null ? FullSuite() : mode.Run(args);
        }
        catch (Exception ex)
        {
            if (System.Windows.Application.Current is { } app && app.Dispatcher.CheckAccess())
                foreach (var window in app.Windows.OfType<MainWindow>())
                    Console.Error.WriteLine("Abgleichzustand: " + MusicSyncState(window));
            Console.Error.WriteLine(ex); return 1;
        }
    }

    // Vollständiger synthetischer Fachlauf des gemeinsamen Prüfwegs.
    static int FullSuite()
    {
        DownloadEngineAuditAsync().GetAwaiter().GetResult();
        BulkPreparationFailureAuditAsync().GetAwaiter().GetResult();
        PreparationRecoveryAuditAsync().GetAwaiter().GetResult();
        SharedMp3ProtocolAuditAsync().GetAwaiter().GetResult();
        ManualMetadataAuditAsync().GetAwaiter().GetResult(); MetadataAudioEnvelopeAudit();
        PreparationConfirmationAuditAsync().GetAwaiter().GetResult();
        ClientConfigurationAudit();
        MusicFileCommitAuditAsync().GetAwaiter().GetResult();
        RampQueueAuditAsync().GetAwaiter().GetResult();
        AudioCandidateAudit();
        MetadataUnificationAuditAsync().GetAwaiter().GetResult();
        LibraryReviewAuditAsync().GetAwaiter().GetResult();
        FingerprintLookupAuditAsync().GetAwaiter().GetResult();
        RampPolicyAudit();
        RampContractAudit();
        RampDecoderAuditAsync().GetAwaiter().GetResult();
        SchnittAuditAsync().GetAwaiter().GetResult();
        SharedMusicAuditAsync().GetAwaiter().GetResult();
        IncrementalSyncAuditAsync().GetAwaiter().GetResult();
        CatalogCostAuditAsync().GetAwaiter().GetResult();
        CatalogMemoryAuditAsync().GetAwaiter().GetResult();
        AudioIdentityTransitionAuditAsync().GetAwaiter().GetResult();
        MusicRebuildAuditAsync().GetAwaiter().GetResult();
        MusicDuplicateAuditAsync().GetAwaiter().GetResult();
        MusicTransferAuditAsync().GetAwaiter().GetResult();
        SharedQualityAuditAsync().GetAwaiter().GetResult();
        RealtimeReplicaAuditAsync().GetAwaiter().GetResult();
        SharedAccessAuditAsync().GetAwaiter().GetResult();
        SharedRampTransferAuditAsync().GetAwaiter().GetResult();
        SharedRightsTransferAuditAsync().GetAwaiter().GetResult();
        SharedTagsAuditAsync().GetAwaiter().GetResult();
        ExistingLibraryRefreshAuditAsync().GetAwaiter().GetResult();
        SharedRestoreAuditAsync().GetAwaiter().GetResult();
        SharedSyncImprovementsAuditAsync().GetAwaiter().GetResult();
        SessionAsync().GetAwaiter().GetResult();
        MetadataAsync().GetAwaiter().GetResult();
        ActiveMetadataAuditAsync().GetAwaiter().GetResult();
        FullServiceAuditAsync().GetAwaiter().GetResult();
        StartupAudit();
        IdentityMigrationAudit();
        ProcessingPersistenceAuditAsync().GetAwaiter().GetResult();
        StandardsStorageAuditAsync().GetAwaiter().GetResult();
        WindowsAndDrops();
        File.WriteAllText(Path.Combine(_root, "Ergebnis.txt"), $"{_checks} Prüfungen erfolgreich.\nCloud-Antworten simuliert; Live-Firebase und Windows-Neustart nicht geprüft.\n");
        Console.WriteLine($"{_checks} Prüfungen erfolgreich. Ausgaben: {_root}");
        return 0;
    }

    static int PreparationSuite()
    {
        BulkPreparationFailureAuditAsync().GetAwaiter().GetResult();
        ManualMetadataAuditAsync().GetAwaiter().GetResult(); MetadataAudioEnvelopeAudit();
        PreparationConfirmationAuditAsync().GetAwaiter().GetResult();
        WorkspaceAuditAsync(AudioFixture, Path.Combine(_root, "Aufbereitungsprüfung")).GetAwaiter().GetResult();
        CleanMetadataAuditAsync(AudioFixture, Path.Combine(_root, "Korrekturstatus")).GetAwaiter().GetResult();
        return WithWpfApp(() => { BulkPreparationWindowAudit(); ManualMetadataWindowAudit(); PreparationSelectionAudit(); PreparationConfirmationWindowAudit(); },
            "Aufbereitungsprüfungen erfolgreich.");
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
