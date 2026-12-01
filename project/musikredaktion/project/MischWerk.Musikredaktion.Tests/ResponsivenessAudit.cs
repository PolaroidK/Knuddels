using System.Diagnostics;
using System.IO;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Threading;
using Aufbereitung;
using MischWerk.Musikredaktion;
using MischWerk.Musikredaktion.Models;
using MischWerk.Musikredaktion.Services;
using MischWerk.Musikredaktion.Views;

internal static partial class Program
{
    static void ResponsiveOperation(Func<Task> operation, Action input, string description)
    {
        var clock = Stopwatch.StartNew();
        double previous = 0, maximum = 0;
        int inputs = 0;
        var timer = new DispatcherTimer(DispatcherPriority.Input) { Interval = TimeSpan.FromMilliseconds(20) };
        timer.Tick += (_, _) =>
        {
            double now = clock.Elapsed.TotalMilliseconds;
            maximum = Math.Max(maximum, now - previous); previous = now;
            input(); inputs++;
        };
        timer.Start();
        try
        {
            var running = Task.WhenAll(operation(), Task.Delay(400));
            PumpUntil(() => running.IsCompleted, description + " dauert unerwartet lange.", 90);
            running.GetAwaiter().GetResult();
            maximum = Math.Max(maximum, clock.Elapsed.TotalMilliseconds - previous);
            Console.WriteLine($"UI-Messung: {description} · {inputs} Eingaben · größte Pause {maximum:F0} ms");
            Check(inputs >= 5 && maximum < 500, description + ": Eingaben werden während der Arbeit bedient; keine UI-Pause ab 500 ms");
        }
        finally { timer.Stop(); }
    }

    static Task ReleaseLockAfterAsync(FileStream locked, int milliseconds = 1400) => Task.Run(async () =>
    {
        await Task.Delay(milliseconds); locked.Dispose();
    });

    static void ResponsivenessWindowAudit()
    {
        string previousRoot = AppPaths.DataRoot;
        string root = Path.Combine(_root, "Bedienbarkeit"), folder = Path.Combine(root, "Musik"), profile = Path.Combine(root, "Profil");
        Directory.CreateDirectory(folder); Directory.CreateDirectory(profile);
        AppPaths.UseDataRoot(Path.Combine(profile, "Aufbereitung"));
        var backend = new PreviewBackend();
        var feed = new TestCatalogFeed();
        var settings = new MusicFolderSettings(null, null, []) { MusicFolderPath = folder, PersistencePath = Path.Combine(profile, "music-folders.json") };
        settings.Save();
        var store = new FirebaseSessionStore(Path.Combine(profile, "session.bin"));
        store.Save(PreviewBackend.Configuration, PreviewBackend.SessionFor("editor"));
        string settingsHash = Sha(settings.PersistencePath!), sessionHash = Sha(Path.Combine(profile, "session.bin"));
        Complete(Task.Run(() => { for (int index = 0; index < 64; index++) TestAudio(folder, $"Bedienprobe {index:000}", "Testgenerator"); }));
        var musicHashes = Directory.GetFiles(folder, "*.mp3").ToDictionary(path => path, Sha);
        var window = new MainWindow(new UserProfile("editor", UserRole.Editor), PreviewBackend.SessionFor("editor"),
            backend.Repository("editor", profile, feed), backend.Identity(profile), settings);
        try
        {
            ShowOffscreen(window);
            PumpUntil(() => window.MusicSync.SyncedOnce is true && window.MusicSync.IsBusy is false, "Bedienprüfung startet nicht.", 60);
            Click(window, "InventoryNavButton");
            string manifest = Directory.GetFiles(profile, "shared-music-*.json").Single(path => !path.EndsWith("local-exclusions.json"));
            using (var locked = new FileStream(manifest, FileMode.Open, FileAccess.Read, FileShare.Read))
            {
                var release = ReleaseLockAfterAsync(locked);
                int inputs = 0;
                ResponsiveOperation(() =>
                {
                    return Task.WhenAll(window.MusicSync.ScanAsync(false), release);
                }, () =>
                {
                    Control<TextBox>(window, "SearchInput").Text = ++inputs % 2 == 0 ? "Bedienprobe 00" : "Bedienprobe";
                    if (inputs == 2) Click(window, "SettingsNavButton");
                    if (inputs == 3) Click(window, "InventoryNavButton");
                }, "Musikabgleich mit 1,4 Sekunden Dateisperre, Suche und Seitenwechsel");
            }
            // Kein Bestätigungsdialog: Die Prüfung verwendet denselben Hintergrundweg wie der Timer.
            var view = Control<AufbereitungView>(window, "AufbereitungWorkspaceView");
            Click(window, "AufbereitungNavButton");
            PumpUntil(() => view.DataContext is AufbereitungWorkspace && !view.IsBusy, "Aufbereitung lädt nicht.", 60);
            var workspace = (AufbereitungWorkspace)view.DataContext;
            string checkpoint = Path.Combine(AppPaths.DataRoot, "Laufstand.json");
            using (var locked = new FileStream(checkpoint, FileMode.Open, FileAccess.Read, FileShare.Read))
            {
                var release = ReleaseLockAfterAsync(locked);
                ResponsiveOperation(() => Task.WhenAll(workspace.AddAsync([folder], explicitlySelected: false), release),
                    () => Control<TextBox>(window, "SearchInput").Text = "Aufbereitung läuft", "Einlesen während gesperrter Laufstanddatei");
            }
            // Ein langer Bestandsimport mit echten synthetischen MP3s prüft auch die Übernahme in die WPF-Liste.
            string largeFolder = Path.Combine(root, "Großer-Prüfbestand");
            Complete(Task.Run(() => { for (int index = 0; index < 1100; index++) TestAudio(largeFolder, $"Prüfbestand {index:0000}", "Testgenerator"); }));
            ResponsiveOperation(() => workspace.AddAsync([largeFolder], explicitlySelected: false),
                () => Control<TextBox>(window, "SearchInput").Text = "Großer Bestand", "Einlesen und Anzeigen von 1.100 synthetischen MP3s");
            Check(workspace.Tracks.Count == 1164, "Der große Import erhält alle vorhandenen und hinzugefügten Titel");

            string cancelRoot = Path.Combine(root, "Abbruchprüfung");
            string cancellable = AudioCopy(AudioFixture, cancelRoot, "Abbruch ohne Datenverlust");
            string beforeCancel = Sha(cancellable);
            var pausing = new PausingHandler();
            using (var cancelWork = new AufbereitungWorkspace(null, new MusicBrainz(pausing), new AppSettings()))
            {
                Complete(cancelWork.AddAsync([cancellable]));
                bool cancelled = false;
                int liveInputs = 0;
                ResponsiveOperation(cancelWork.CleanAsync, () =>
                {
                    if (!cancelled && pausing.Started.Task.IsCompleted && ++liveInputs >= 5) { cancelled = true; cancelWork.Cancel(); }
                }, "Abbrechen einer laufenden Aufbereitung");
                Check(cancelled && Sha(cancellable) == beforeCancel && !cancelWork.IsBusy,
                    "Abbruch beendet die Aufbereitung und erhält die unveränderte Quelldatei");
            }
            var closingHandler = new PausingHandler();
            using (var closingWork = new AufbereitungWorkspace(null, new MusicBrainz(closingHandler), new AppSettings()))
            {
                Complete(closingWork.AddAsync([cancellable]));
                var cleaning = closingWork.CleanAsync();
                PumpUntil(() => closingHandler.Started.Task.IsCompleted, "Die Aufbereitung erreicht die simulierte Recherche nicht.");
                closingWork.Dispose(); Complete(cleaning);
                Check(!closingWork.IsBusy && Sha(cancellable) == beforeCancel,
                    "Schließen während aktiver Recherche beendet Arbeiter ohne vorzeitig entsorgte Token oder Anbieter und erhält die Quelle");
            }
            using (var confirmWork = new AufbereitungWorkspace(null, EmptyBrainz(), new AppSettings()))
            {
                Complete(confirmWork.AddAsync([cancellable]));
                var journal = Path.Combine(AppPaths.DataRoot, "Bibliothek.journal");
                if (!File.Exists(journal)) File.WriteAllBytes(journal, []);
                using var locked = new FileStream(journal, FileMode.Open, FileAccess.Read, FileShare.Read);
                var release = ReleaseLockAfterAsync(locked);
                var track = confirmWork.Tracks.Single();
                ResponsiveOperation(() => Task.WhenAll(confirmWork.ConfirmMetadataAsync(track), release),
                    () => Control<TextBox>(window, "SearchInput").Text = "Bestätigen läuft", "Angaben bestätigen während gesperrtem Bearbeitungsjournal");
                Check(track.Completed && track.MetadataReviewed && ProcessingCache.Load(AppPaths.DataRoot).Find(track.OriginalHash)?.MetadataReviewed == true,
                    "Die Bestätigung wird nach Freigabe der Datei dauerhaft und vollständig gespeichert");
            }
            using (var cleanWork = new AufbereitungWorkspace(null, EmptyBrainz(), new AppSettings()))
            {
                var files = Enumerable.Range(0, 6).Select(index => AudioCopy(AudioFixture, cancelRoot, "Bereinigung " + index)).ToArray();
                Complete(cleanWork.AddAsync(files));
                using var locked = new FileStream(Path.Combine(AppPaths.DataRoot, "Bibliothek.journal"), FileMode.Open, FileAccess.Read, FileShare.Read);
                var release = ReleaseLockAfterAsync(locked);
                ResponsiveOperation(() => Task.WhenAll(cleanWork.CleanAsync(), release),
                    () => Control<TextBox>(window, "SearchInput").Text = "Bereinigung läuft", "Vollständige parallele Bereinigung mit Dateisperre");
                Check(cleanWork.Tracks.All(track => track.Completed && File.Exists(track.Path)) && !cleanWork.CanRetry,
                    "Alle sechs synthetischen MP3s werden trotz vorübergehender Dateisperre vollständig bereinigt");
            }
            Check(Sha(settings.PersistencePath!) == settingsHash && Sha(Path.Combine(profile, "session.bin")) == sessionHash
                && store.Load(PreviewBackend.Configuration)?.UserId == "editor" && musicHashes.All(pair => File.Exists(pair.Key) && Sha(pair.Key) == pair.Value),
                "Abgleich, Aufbereitung, Navigation und Abbruch erhalten Einstellungen, DPAPI-Anmeldung und sämtliche vorhandenen Musikdateien bytegleich");
            string closingManifest = Directory.GetFiles(profile, "shared-music-*.json").Single(path => !path.EndsWith("local-exclusions.json"));
            using (var locked = new FileStream(closingManifest, FileMode.Open, FileAccess.Read, FileShare.Read))
            {
                var release = ReleaseLockAfterAsync(locked);
                int inputs = 0;
                ResponsiveOperation(() => Task.WhenAll(window.MusicSync.ScanAsync(false), release),
                    () => { if (++inputs == 5) window.Close(); }, "Fensterschluss während blockiertem Musikabgleich");
                Check(window.MusicSync.IsBusy is false && window.MusicSync.RetryTimer?.IsEnabled != true,
                    "Fensterschluss beendet den Abgleich ohne nachträglichen Wiederholungstimer");
            }
        }
        finally { if (Field(window, "_closed") is not true) window.Close(); AppPaths.UseDataRoot(previousRoot); }
        PumpUntil(() => feed.Stops == 1, "Der Prüfstream bleibt nach Fensterschluss aktiv.");
    }

}
