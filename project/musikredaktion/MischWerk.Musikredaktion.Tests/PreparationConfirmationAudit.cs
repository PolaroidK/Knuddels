using System.IO;
using Aufbereitung;
using MischWerk.Musikredaktion;
using MischWerk.Musikredaktion.Models;
using MischWerk.Musikredaktion.Services;
using MischWerk.Musikredaktion.Views;

internal static partial class Program
{
    static void PreparationConfirmationWindowAudit()
    {
        string savedRoot = AppPaths.DataRoot;
        string root = Path.Combine(_root, "Bestätigung ohne Dateiänderung"), music = Path.Combine(root, "Musik");
        var backend = new PreviewBackend();
        backend.SetMusicAccess("editor", publish: true, metadata: true, audio: true, owner: true);
        string source = TestAudio(music, "Fertiger Titel", "Testgenerator", "House", 2001,
            name: "Fertiger Titel - Testgenerator.mp3");
        string neighbor = TestAudio(music, "Unveränderter Nachbar", "Testgenerator");
        var feed = new TestCatalogFeed();
        var settings = new MusicFolderSettings(null, null, []) { MusicFolderPath = music,
            PersistencePath = Path.Combine(root, "music-folders.json") };
        var window = new MainWindow(new UserProfile("editor", UserRole.Editor), PreviewBackend.SessionFor("editor"),
            backend.Repository("editor", root, feed), backend.Identity(root), settings);
        try
        {
            ShowOffscreen(window);
            PumpUntil(() => window.MusicSync.SyncedOnce is true && window.MusicSync.IsBusy is false,
                "Der Ausgangsabgleich für die Bestätigungsprüfung wird nicht fertig.");
            var view = Control<AufbereitungView>(window, "AufbereitungWorkspaceView");
            Complete(view.LoadMusicFolderAsync(music));
            MusicQuietPeriod(2.5);
            string hash = Sha(source);
            var legacy = Cleaner.Read(source);
            legacy.ConfirmedRecording = new(legacy.Title, legacy.Artist, legacy.Seconds, "synthetischer-altbeleg", 100);
            ProcessingCache.Current.Remember(ProcessingStamp.From(legacy, legacy.OriginalHash, true));
            long uploaded = backend.UploadedAudioBytes, downloaded = backend.DownloadedAudioBytes;
            using (var locked = new FileStream(neighbor, FileMode.Open, FileAccess.Read, FileShare.None))
            {
                Complete(view.OpenReviewFileAsync(source));
                PumpUntil(() => window.MusicSync.IsBusy is false && backend.Documents.Values
                    .Select(FirestoreMusicCodec.ParseCatalogEntry).Any(entry => entry?.Title == "Fertiger Titel"
                        && (entry.AudioMetadata?.Processing?.MetadataReviewed == true || entry.Tags?.Values.MetadataReviewed == true)),
                    "Die automatisch übernommene Bestätigung wird ohne Dateiänderung nicht gemeinsam gespeichert.");
            }
            Check(Sha(source) == hash && backend.UploadedAudioBytes == uploaded && backend.DownloadedAudioBytes == downloaded,
                "Die laufende WPF-App überträgt eine neue automatische Bestätigung ohne MP3-Änderung, Audioübertragung oder Prüfung gesperrter Nachbartitel");
            int reads = backend.CatalogReads;
            MusicQuietPeriod(3);
            Check(backend.CatalogReads == reads && window.MusicSync.RetryNeeded is false,
                "Nach der automatischen Bestätigung bleibt der gemeinsame Abgleich ohne Wiederholungsschleife ruhig");
        }
        finally { window.Close(); AppPaths.UseDataRoot(savedRoot); }
    }

    static async Task PreparationConfirmationAuditAsync()
    {
        string root = Path.Combine(_root, "Automatische Bestätigung");
        string source = TestAudio(root, "Vollständig aufbereitet", "Testgenerator", "Nü Jazz", 2001);
        var fresh = Cleaner.Read(source);
        fresh.NameVerificationPending = false;
        Cleaner.Apply(fresh, new CleaningBatch(), true);
        Check(fresh is { Completed: true, MetadataReviewed: true, State: "Fertig" }
            && ProcessingCache.Current.Find(fresh.OriginalHash)?.MetadataReviewed == true,
            "Eine vollständig erfolgreiche Aufbereitung bestätigt die Angaben sofort und dauerhaft ohne zusätzlichen Klick");
        Check(SharedAudioMetadata.Read(fresh.Path, fresh.OriginalHash)?.Processing?.MetadataReviewed == true,
            "Die automatische Bestätigung gehört zum bestehenden gemeinsamen Metadatenvertrag");

        string[] legacyPaths = [
            TestAudio(Path.Combine(root, "Altbestand"), "Fertiger Altbestand", "Testgenerator", "Dream Pop", 1999,
                name: "Fertiger Altbestand - Testgenerator.mp3"),
            TestAudio(Path.Combine(root, "Altbestand"), "Fertiger Prüfbestand", "Testgenerator", "House", 2003,
                name: "Fertiger Prüfbestand - Testgenerator.mp3")
        ];
        foreach (string path in legacyPaths)
        {
            var track = Cleaner.Read(path);
            track.ConfirmedRecording = new(track.Title, track.Artist, track.Seconds, "synthetischer-altbeleg", 100);
            ProcessingCache.Current.Remember(ProcessingStamp.From(track, track.OriginalHash, true));
        }
        string[] hashes = legacyPaths.Select(Sha).ToArray();
        using (var workspace = new AufbereitungWorkspace(null, EmptyBrainz(), new AppSettings(),
            audioLookup: (_, _, _) => throw new Exception("Fertige Titel benötigen keine neue Recherche.")))
        {
            int confirmed = 0;
            workspace.MetadataConfirmed += _ => confirmed++;
            await workspace.InitializeAsync([legacyPaths[0]]);
            Check(workspace.WorkTrackCount == 0 && workspace.Tracks.Single().MetadataReviewed && confirmed == 1,
                "Ein bislang fertiger, unbestätigter Titel wird beim Einlesen automatisch übernommen und zum gemeinsamen Abgleich gemeldet");
            await workspace.AddAsync([legacyPaths[0]]);
            Check(workspace.WorkTrackCount == 1 && workspace.WorkTracks.Single().MetadataReviewed,
                "Auch automatisch bestätigte Titel lassen sich über Plus gezielt erneut hinzufügen");
        }
        int changes = 0;
        using (var queue = new LibraryReviewQueue(Path.Combine(root, "Altbestand"), root, "fertiger-bestand", null))
        {
            queue.FileChanged = _ => changes++;
            queue.Analyze = (_, _) => throw new Exception("Fertige Titel dürfen keine Bibliotheksrecherche starten.");
            await queue.StartAsync(legacyPaths);
            Check(queue.Open == 0 && !queue.Running && changes == 1,
                "Die Bibliotheksprüfung übernimmt fertige Altstände und meldet neue Bestätigungen direkt zum gemeinsamen Abgleich");
        }
        ProcessingCache.Current.Save();
        using (var reopened = new AufbereitungWorkspace(null, EmptyBrainz(), new AppSettings()))
        {
            await reopened.InitializeAsync(legacyPaths);
            Check(reopened.WorkTrackCount == 0 && legacyPaths.Select(Sha).SequenceEqual(hashes)
                && hashes.All(hash => ProcessingCache.Load(AppPaths.DataRoot).Find(hash)?.MetadataReviewed == true),
                "Die Übernahme übersteht das Neuladen und verändert weder MP3-Dateien noch Gain");
        }

        int nextHash = 500000;
        Track Completed(string name)
        {
            var track = new Track { Title = name, Artist = "Testgenerator", Genres = ["Dream Pop"],
                ReleaseYear = 2001, ReleaseYearConfirmed = true, ReleaseYearSource = YearSource.Mp3Tag,
                OriginalHash = (++nextHash).ToString("X64"), Completed = true };
            track.AppliedState = ProcessingStamp.From(track, track.OriginalHash, true);
            return track;
        }
        var bulk = Enumerable.Range(0, 2001).Select(index => Completed("Fertiger Titel " + index)).ToArray();
        foreach (var track in bulk) PreparationConfirmation.TryConfirmCompleted(track);
        ProcessingCache.Current.Save();
        var reloaded = ProcessingCache.Load(AppPaths.DataRoot);
        Check(bulk.All(track => track.MetadataReviewed && reloaded.Find(track.OriginalHash) is { MetadataReviewed: true, GainRevision: ProcessingStamp.CurrentGainRevision }),
            "2.001 fertige Titel werden ohne Einzelbestätigung dauerhaft übernommen und behalten ihren Gainstand");

        var missing = Completed("Genre fehlt"); missing.Genres = [];
        var year = Completed("Jahr fehlt"); year.ReleaseYearConfirmed = false;
        var name = Completed("Zuordnung offen"); name.NameVerificationPending = true;
        var ambiguous = Completed("Name prüfen"); ambiguous.NeedsRecognitionReview = true;
        var preserved = Completed("Tags erhalten"); preserved.PreserveOriginalTags = true;
        var failed = Completed("Fehler"); failed.Failed = true;
        var transient = Completed("Dateisperre"); transient.TransientFailure = true;
        var unfinished = Completed("Nicht abgeschlossen"); unfinished.Completed = false;
        var errors = new[] { "Tags", "Gain", "Umbenennen", "Speichern" }.Select(step =>
        {
            var track = Completed(step + " fehlgeschlagen");
            track.Outcome = new(step == "Tags" ? StepResult.Error("Prüffehler") : StepResult.Done(),
                step == "Gain" ? StepResult.Error("Prüffehler") : StepResult.Done(),
                step == "Umbenennen" ? StepResult.Error("Prüffehler") : StepResult.Done(), false)
                { Storage = step == "Speichern" ? StepResult.Error("Prüffehler") : StepResult.Done() };
            return track;
        });
        Check(new[] { missing, year, name, ambiguous, preserved, failed, transient, unfinished }.Concat(errors)
            .All(track => !PreparationConfirmation.TryConfirmCompleted(track) && !track.MetadataReviewed),
            "Offene Angaben, unklare Namen, Abbruch und sämtliche fehlgeschlagenen Teilschritte werden nicht automatisch bestätigt");

        string previousDataRoot = AppPaths.DataRoot;
        try
        {
            AppPaths.UseDataRoot(Path.Combine(root, "Gesperrter Prüfstand"));
            Directory.CreateDirectory(Path.Combine(AppPaths.DataRoot, "Bibliothek.journal"));
            var locked = Completed("Bestätigung nicht gespeichert");
            Check(!PreparationConfirmation.TryConfirmCompleted(locked) && !locked.MetadataReviewed
                && !locked.Completed && locked.Outcome?.Storage.State == "Fehler",
                "Eine nicht speicherbare automatische Bestätigung bleibt unbestätigt und zeigt den Speicherfehler");
        }
        finally { AppPaths.UseDataRoot(previousDataRoot); }
    }
}
