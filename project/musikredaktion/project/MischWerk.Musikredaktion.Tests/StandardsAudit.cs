using System.IO;
using System.Windows.Controls;
using Aufbereitung;
using MischWerk.Musikredaktion;
using MischWerk.Musikredaktion.Models;
using MischWerk.Musikredaktion.Services;
using MischWerk.Musikredaktion.Views;
using MischWerk.MusikSchnitt;

internal static partial class Program
{
    static async Task StandardsStorageAuditAsync()
    {
        string root = Path.Combine(_root, "Standardabweichungen"); Directory.CreateDirectory(root);
        string path = Path.Combine(root, "music-folders.json");
        Check(MusicFolderSettings.Load(path).IsUsable, "Eine fehlende Erstkonfiguration bleibt von beschädigten Einstellungen unterscheidbar");
        foreach (string invalid in new[] { "{", "null", "{\"MusicFolderPath\":\"\\u0000\"}" })
        {
            await File.WriteAllTextAsync(path, invalid);
            var settings = MusicFolderSettings.Load(path);
            Check(!settings.IsUsable && settings.LoadError is not null && await File.ReadAllTextAsync(path) == invalid,
                "Ungültige Ordnereinstellungen bleiben erhalten und sperren die automatische Nutzung eines Ersatzpfads");
        }
        var corrected = await MusicFolderChange.PersistAsync(MusicFolderSettings.Load(path), Path.Combine(root, "Musik"), CancellationToken.None);
        Check(corrected.IsUsable && MusicFolderSettings.Load(path).MusicDirectory == corrected.MusicDirectory
            && await File.ReadAllTextAsync(Directory.GetFiles(root, "*.unlesbar-*").Single()) == "{\"MusicFolderPath\":\"\\u0000\"}",
            "Bewusste Ordnerwahl korrigiert die Konfiguration und erhält die unlesbare Originaldatei");
        using (var locked = new FileStream(path, FileMode.Open, FileAccess.ReadWrite, FileShare.None))
            Check(!MusicFolderSettings.Load(path).IsUsable, "Auch eine unlesbare gesperrte Konfiguration löst keinen stillen Standardpfad aus");

        string traceRoot = Path.Combine(root, "Diagnoseprüfung");
        Directory.CreateDirectory(Path.Combine(traceRoot, "Diagnose"));
        string legacy = Path.Combine(traceRoot, "Diagnose", "Laufzeiten-bisher.jsonl");
        await File.WriteAllTextAsync(legacy, "Persönlicher Altbericht");
        var log = new PerformanceLog(pendingLimit: 32, fileLimit: 1024, retainedFiles: 3);
        var measurement = new PerformanceTrace.Measurement(DateTime.UtcNow, "Einlesen", @"C:\Persönlich\Musik\Geheimer Titel.mp3", 12, 1);
        Parallel.For(0, 1000, _ => log.Enqueue(traceRoot, measurement));
        Check(log.PendingCount == 32 && log.Dropped == 968, "Die parallele Diagnosewarteschlange hält ihr festes Mengenbudget ein");
        log.Flush();
        for (int index = 0; index < 12; index++) { for (int entry = 0; entry < 32; entry++) log.Enqueue(traceRoot, measurement); log.Flush(); }
        var files = new DirectoryInfo(Path.Combine(traceRoot, "Diagnose", "Laufzeiten-v2")).GetFiles("*.jsonl");
        string text = string.Join("\n", files.Select(file => File.ReadAllText(file.FullName)));
        Check(files.Length == 3 && files.All(file => file.Length <= 1024), "Diagnoserotation begrenzt Dateianzahl und Einzelgröße auch über viele Schreibläufe");
        Check(!text.Contains("Persönlich") && !text.Contains("Geheimer") && !text.Contains("C:\\")
            && await File.ReadAllTextAsync(legacy) == "Persönlicher Altbericht", "Neue Messprotokolle enthalten keine Musikpfade; persönliche Altberichte bleiben bytegleich");
        string blocked = Path.Combine(root, "Keine-Diagnose"); await File.WriteAllTextAsync(blocked, "Datei statt Ordner");
        log.Enqueue(blocked, measurement); log.Flush();
        Check(log.PendingCount == 0, "Nicht beschreibbare Diagnoseablage stoppt weder Bearbeitung noch Warteschlange");
        string savedDataRoot = AppPaths.DataRoot, errorRoot = Path.Combine(root, "Fehlerprotokolle"), errorFolder = Path.Combine(errorRoot, "Diagnose");
        Directory.CreateDirectory(errorFolder);
        string[] foreign = ["Fehler-bericht.json", "Fehler-20260101-000000-ABCDEFGH.json", "MusicBrainz.json"];
        foreach (string name in foreign) await File.WriteAllTextAsync(Path.Combine(errorFolder, name), "Fremde Datei");
        for (int index = 0; index < 120; index++)
            await File.WriteAllTextAsync(Path.Combine(errorFolder, $"Fehler-20260101-{index / 60:00}{index % 60:00}00-{index:x8}.json"), "{}");
        try
        {
            AppPaths.UseDataRoot(errorRoot);
            var run = new RunDiagnostics();
            Parallel.For(0, 1000, index => run.Add($"Titel {index}.mp3", "Prüfung", "Grund " + index % 300));
            await RunDiagnostics.PruningCompleted;
            string own = Path.Combine(errorFolder, "Fehler-" + run.Id + ".json");
            using (var report = System.Text.Json.JsonDocument.Parse(await File.ReadAllTextAsync(own)))
                Check(report.RootElement.GetProperty("Files").GetArrayLength() == RunDiagnostics.EntryLimit
                    && report.RootElement.GetProperty("Omitted").GetInt32() == 1000 - RunDiagnostics.EntryLimit
                    && report.RootElement.GetProperty("Reasons").GetArrayLength() == RunDiagnostics.ReasonLimit + 1
                    && report.RootElement.GetProperty("Reasons").EnumerateArray().Sum(entry => entry.GetProperty("Value").GetInt32()) == 1000,
                    "Ein Fehlerprotokoll bleibt auch bei tausend Meldungen begrenzt und zählt trotzdem jede Meldung");
            var kept = Directory.GetFiles(errorFolder, "Fehler-2026*.json").Select(path => Path.GetFileName(path)).ToArray();
            Check(Directory.GetFiles(errorFolder, "Fehler-*.json").Length == RunDiagnostics.RetainedRuns + 2
                && kept.Contains("Fehler-20260101-015900-00000077.json") && !kept.Contains("Fehler-20260101-000000-00000000.json"),
                "Nur die neuesten fünfzig Läufe bleiben erhalten; ältere eigene Fehlerprotokolle werden entfernt");
            Check(foreign.All(name => File.Exists(Path.Combine(errorFolder, name))), "Fremde Dateien im Diagnoseordner bleiben unberührt");
            string lockedOld = Path.Combine(errorFolder, "Fehler-20250101-000000-00000001.json"); await File.WriteAllTextAsync(lockedOld, "{}");
            using (new FileStream(lockedOld, FileMode.Open, FileAccess.Read, FileShare.None))
            { new RunDiagnostics().Add("Titel.mp3", "Prüfung", "Gesperrt"); await RunDiagnostics.PruningCompleted; }
            Check(File.Exists(lockedOld), "Ein gesperrtes altes Protokoll hält den Lauf nicht auf");
            new RunDiagnostics().Add("Titel.mp3", "Prüfung", "Frei"); await RunDiagnostics.PruningCompleted;
            Check(!File.Exists(lockedOld), "Der nächste Lauf räumt ein zuvor gesperrtes Protokoll auf");
        }
        finally { AppPaths.UseDataRoot(savedDataRoot); }
        string manifestRoot = Path.Combine(root, "Manifestprüfung"); Directory.CreateDirectory(manifestRoot);
        var manifest = await SharedMusicManifest.LoadAsync(manifestRoot, root, MusicFileAccess.SafeSharedPath, CancellationToken.None);
        manifest.Next["test"] = new("Test.mp3", new string('a', 64), 100, DateTime.UtcNow.Ticks);
        manifest.Save(CancellationToken.None);
        string manifestPath = Directory.GetFiles(root, "shared-music-*.json").Single(file => !file.EndsWith("local-exclusions.json"));
        foreach (string invalid in new[] { "null", "{\"test\":null}", "{\"test\":{\"RelativePath\":\"..\\\\Fremd.mp3\",\"Sha256\":\"abc\",\"Size\":1,\"LastWriteUtcTicks\":1}}" })
        {
            await File.WriteAllTextAsync(manifestPath, invalid); bool rejected = false;
            try { await SharedMusicManifest.LoadAsync(manifestRoot, root, MusicFileAccess.SafeSharedPath, CancellationToken.None); }
            catch (InvalidDataException) { rejected = true; }
            Check(rejected && await File.ReadAllTextAsync(manifestPath) == invalid, "Beschädigte Manifestdaten werden ohne Rücksetzung und ohne Dateizugriff außerhalb der Bibliothek abgewiesen");
        }
        await BoundedSchnittAudioAuditAsync(root);
    }

    static async Task BoundedSchnittAudioAuditAsync(string root)
    {
        var audio = new AudioEngine(SchnittWorkspace.AssetDirectory);
        string source = Path.Combine(root, "Lange-synthetische-Stille.flac");
        await audio.RunAsync(["-v", "error", "-nostdin", "-f", "lavfi", "-i", "anullsrc=r=16000:cl=mono:d=2400", "-codec:a", "flac", source]);
        string hash = Sha(source);
        GC.Collect(); long baseline = GC.GetTotalMemory(true), peak = baseline;
        using var monitoring = new CancellationTokenSource();
        var sampler = Task.Run(async () =>
        {
            while (!monitoring.IsCancellationRequested)
            { peak = Math.Max(peak, GC.GetTotalMemory(false)); await Task.Delay(5); }
        });
        string temporary;
        try
        {
            using var decoded = await audio.DecodeToTemporaryAsync(source);
            temporary = decoded.Stream.Name;
            Check(decoded.Length == 2400L * 16000 && decoded.Read(decoded.Length - 16000, 16000).All(sample => sample == 0),
                "40 Minuten synthetisches Audio werden vollständig dekodiert und am Ende korrekt gelesen");
            peak = Math.Max(peak, GC.GetTotalMemory(false));
            Console.WriteLine($"PCM-Prüfung: 153.600.000 Byte auf Datenträger; zusätzlicher verwalteter Speicher {peak - baseline:N0} Byte");
            Check(peak - baseline < 32L * 1024 * 1024, "Die lange PCM-Tonspur bleibt unter 32 MiB zusätzlichem verwaltetem Speicher");
            var peaks = AnalysisPresentation.MakePeaks(decoded, CancellationToken.None);
            var track = new TrackAnalysis { Duration = 2400 };
            Analyzer.AddSilentEdges(track, decoded, CancellationToken.None);
            Check(peaks.Length == 1800 && peaks.All(value => value == 0) && track.Suggestions.Count == 0,
                "Wellenform und Randanalyse lesen lange Tonspuren in begrenzten Fenstern ohne falsche Stilleschnitte");
        }
        finally { monitoring.Cancel(); await sampler; }
        Check(!File.Exists(temporary) && Sha(source) == hash, "Temporäre PCM-Datei wird geschlossen entfernt; die Quelle bleibt bytegleich");
        string directory = Path.GetDirectoryName(temporary)!;
        var before = Directory.GetFiles(directory).ToHashSet(StringComparer.OrdinalIgnoreCase);
        bool cancelled = false;
        using (var stop = new CancellationTokenSource(TimeSpan.FromMilliseconds(50)))
            try { using var decoded = await audio.DecodeToTemporaryAsync(source, stop.Token); }
            catch (OperationCanceledException) { cancelled = true; }
        bool failed = false;
        try { using var decoded = await audio.DecodeToTemporaryAsync(Path.Combine(root, "Fehlend.mp3")); }
        catch (IOException) { failed = true; }
        Check(cancelled && failed && before.SetEquals(Directory.GetFiles(directory)) && Sha(source) == hash,
            "Abbruch und FFmpeg-Fehler hinterlassen keine PCM-Reste und verändern keine Quelldatei");
    }

    static void StandardsFolderWindowAudit()
    {
        string root = Path.Combine(_root, "Ordnerwechselprüfung"), profile = Path.Combine(root, "Profil");
        Directory.CreateDirectory(profile);
        string path = Path.Combine(profile, "music-folders.json"); File.WriteAllText(path, "{defekt");
        var backend = new PreviewBackend(); var feed = new TestCatalogFeed();
        var window = new MainWindow(new UserProfile("editor", UserRole.Editor), PreviewBackend.SessionFor("editor"),
            backend.Repository("editor", profile, feed), backend.Identity(profile), MusicFolderSettings.Load(path));
        try
        {
            ShowOffscreen(window);
            Check(backend.Requests.IsEmpty && feed.Starts == 0 && window.MusicSync.Watcher is null
                && !Control<AufbereitungView>(window, "AufbereitungWorkspaceView").IsEnabled
                && Control<TextBlock>(window, "SettingsStatusText").Text.Contains("neu wählen"),
                "Die echte WPF-App zeigt beschädigte Einstellungen und startet weder Cloudabgleich, Überwachung noch Bearbeitung");
            Complete(InvokeTask(window, "RefreshCloudDataAsync"));
            Check(backend.Requests.IsEmpty && File.ReadAllText(path) == "{defekt", "Auch ausdrückliches Synchronisieren umgeht die Konfigurationssperre nicht");
            string first = Path.Combine(root, "Erster-Musikordner");
            Complete(InvokeTask(window, "SetMusicDirectoryAsync", first));
            PumpUntil(() => feed.Starts == 1, "Nach gespeicherter Ordnerkorrektur startet die Änderungsverbindung nicht.");
            Check(MusicFolderSettings.Load(path).MusicDirectory == first && window.MusicSync.SyncedOnce is true && feed.Starts == 1,
                "Bewusste Ordnerwahl aktiviert den Abgleich erst nach erfolgreicher Speicherung");
            string second = Path.Combine(root, "Zweiter-Musikordner"), rejected = Path.Combine(root, "Gleichzeitig");
            using (var locked = new FileStream(path, FileMode.Open, FileAccess.Read, FileShare.Read))
            {
                var release = ReleaseLockAfterAsync(locked);
                int inputs = 0;
                ResponsiveOperation(() => Task.WhenAll(InvokeTask(window, "SetMusicDirectoryAsync", second), release), () =>
                {
                    Control<TextBox>(window, "SearchInput").Text = "Ordnerwechsel " + ++inputs;
                    if (inputs == 2)
                    {
                        Check(Field(window, "_changingMusicFolder") is true && !Control<MusikDownloadView>(window, "MusikDownloadWorkspaceView").IsEnabled,
                            "Während der Pfadspeicherung sind neue Bearbeitungen gesperrt, die Navigation bleibt bedienbar");
                        Complete(InvokeTask(window, "SetMusicDirectoryAsync", rejected));
                        Complete(InvokeTask(window, "RefreshCloudDataAsync"));
                    }
                }, "Ordnerwechsel mit 1,4 Sekunden gesperrter Konfiguration");
            }
            Check(MusicFolderSettings.Load(path).MusicDirectory == second && !Directory.Exists(rejected)
                && Control<AufbereitungView>(window, "AufbereitungWorkspaceView").MusicFolderPath == second,
                "Konkurrierender Ordnerwechsel wird verworfen; alle Werkzeuge verwenden erst den bestätigten neuen Pfad");
            string blocker = Path.Combine(root, "Datei-statt-Ordner"); File.WriteAllText(blocker, "erhalten");
            string savedHash = Sha(path);
            Complete(InvokeTask(window, "SetMusicDirectoryAsync", blocker));
            Check(Sha(path) == savedHash && Control<TextBox>(window, "MusicFolderPathInput").Text == second
                && Control<AufbereitungView>(window, "AufbereitungWorkspaceView").IsEnabled,
                "Fehlgeschlagener Ordnerwechsel erhält Konfiguration und Werkzeugpfade und gibt die Bedienung wieder frei");
        }
        finally { window.Close(); }
    }
}
