using System.IO;
using Aufbereitung;

internal static partial class Program
{
    static async Task LibraryReviewAuditAsync()
    {
        await LibraryReviewStatusAuditAsync();
        await IncrementalLibraryAuditAsync();
        string root = Path.Combine(_root, "Rundumprüfung"); Directory.CreateDirectory(root);
        static async Task Finished(LibraryReviewQueue queue)
        {
            using var timeout = new CancellationTokenSource(TimeSpan.FromSeconds(15));
            while (queue.Running) await Task.Delay(20, timeout.Token);
        }
        static void Found(Track proposal, string title, string artist, string[] genres, int? year)
        {
            proposal.Title = title; proposal.Artist = artist; proposal.Genres = genres;
            proposal.ReleaseYear = year; proposal.ReleaseYearConfirmed = year is not null; proposal.ReleaseYearSource = YearSource.MusicBrainz;
            proposal.NameVerificationPending = false; proposal.ConfirmedRecording = new(title, artist, proposal.Seconds, "f3333333-3333-3333-3333-333333333333", 100);
        }
        string music = Path.Combine(root, "Musik"), data = Path.Combine(root, "Laufstand");
        string source = TestAudio(music, "21 Gnus", "Green Day", null, 0);
        using (var tags = TagLib.File.Create(source))
        {
            tags.Tag.Album = "Vorhandenes Album";
            tags.Tag.Pictures = [new TagLib.Picture(new TagLib.ByteVector(new byte[70000])) { MimeType = "image/png", Type = TagLib.PictureType.FrontCover }]; tags.Save();
        }
        string audio = Mp3Tags.AudioHash(source); int calls = 0, renames = 0;
        string corrected;
        using (var queue = new LibraryReviewQueue(music, data, "synthetisch", null))
        {
            queue.Analyze = (proposal, _) =>
            {
                calls++;
                Check(!proposal.MetadataReviewed && proposal.ConfirmedRecording is null && proposal.Genres.Length == 0 && proposal.ReleaseYear is null,
                    "Ein ungeprüfter Titel wird ohne vorweggenommenen Recherchebeleg untersucht");
                // Eine parallele reine Tagänderung darf bei der sicheren Korrektur
                // nicht durch den früheren Snapshot ersetzt werden.
                using (var tags = TagLib.File.Create(source))
                { TagLib.Id3v2.UserTextInformationFrame.Get((TagLib.Id3v2.Tag)tags.GetTag(TagLib.TagTypes.Id3v2, true), "PARALLELE_ANGABE", true).Text = ["Erhalten"]; tags.Save(); }
                Found(proposal, "21 Guns", "Green Day", ["Dream Pop", "Nü Jazz / Ätherklänge"], 2009);
                return Task.CompletedTask;
            };
            queue.Renamed = changes => { renames += changes.Count; return Task.CompletedTask; };
            await queue.StartAsync([source]); await Finished(queue);
            var result = queue.Entries.Single(); corrected = Path.Combine(music, result.RelativePath);
            Check(calls == 1 && result is { NamesVerified: true, GenreVerified: true, YearVerified: true, Changed: true } && renames == 1,
                "Sichere Korrektur wird einzeln gespeichert, umbenannt und mit neuem Ergebnis dokumentiert");
            using var tags = TagLib.File.Create(corrected);
            Check(tags.Tag.Title == "21 Guns" && tags.Tag.Album == "Vorhandenes Album" && tags.Tag.Pictures.Single().Data.Count == 70000
                && GenreTagCodec.Read(tags, corrected).SequenceEqual(["Dream Pop", "Nü Jazz / Ätherklänge"])
                && TagLib.Id3v2.UserTextInformationFrame.Get((TagLib.Id3v2.Tag)tags.GetTag(TagLib.TagTypes.Id3v2, false), "PARALLELE_ANGABE", false).Text.Single() == "Erhalten"
                && Mp3Tags.AudioHash(corrected) == audio,
                "Rundumprüfung erhält Cover, freie Mehrfachgenres, parallele fremde Tags und die unveränderte Audiospur ohne Gain");
        }
        using (var resumed = new LibraryReviewQueue(music, data, "synthetisch", null))
        {
            resumed.Analyze = (_, _) => throw new Exception("Ein fertiges Ergebnis darf nicht wiederholt werden.");
            string hash = Sha(corrected); await resumed.StartAsync([corrected]); await Finished(resumed);
            Check(resumed.Done == 1 && resumed.Entries.Single().NamesVerified && Sha(corrected) == hash,
                "Gespeicherter Prüffortschritt überlebt Neustart ohne erneute Recherche oder Musikänderung");
        }

        string manualRoot = Path.Combine(root, "Manuelle Angaben"), manualPath = TestAudio(manualRoot, "Manueller Titel", "Testgenerator", "Eigener Stil", 1988);
        var manual = Cleaner.Read(manualPath); manual.GenreSource = "Manuell"; manual.ReleaseYearSource = YearSource.Manual; manual.MetadataReviewed = true;
        ProcessingCache.Current.Remember(ProcessingStamp.From(manual, manual.OriginalHash, false));
        using (var queue = new LibraryReviewQueue(manualRoot, data, "manuell", null))
        {
            queue.Analyze = (_, _) => throw new Exception("Bestätigte Angaben dürfen nicht erneut recherchiert werden.");
            string before = Sha(manualPath); await queue.StartAsync([manualPath]); await Finished(queue);
            Check(Sha(manualPath) == before && queue.Open == 0 && queue.Entries.Single() is { MetadataConfirmed: true, Changed: false },
                "Bestehende bestätigte Angaben werden bytegleich übernommen und ohne erneute Recherche aus der offenen Liste entfernt");
        }

        string pausedRoot = Path.Combine(root, "Pause"), pausedPath = TestAudio(pausedRoot, "Pause", "Testgenerator");
        var entered = new TaskCompletionSource(TaskCreationOptions.RunContinuationsAsynchronously);
        using (var queue = new LibraryReviewQueue(pausedRoot, data, "pause", null))
        {
            queue.Analyze = async (_, ct) => { entered.TrySetResult(); await Task.Delay(Timeout.Infinite, ct); };
            string before = Sha(pausedPath); await queue.StartAsync([pausedPath]); await entered.Task.WaitAsync(TimeSpan.FromSeconds(5));
            await Task.Run(() => queue.SetPaused(true)); await Finished(queue);
            Check(queue.Paused && queue.Done == 0 && Sha(pausedPath) == before,
                "Pausieren beendet die laufende Rundumrecherche ohne Musikänderung und erhält den offenen Auftrag");
        }
        using (var resumed = new LibraryReviewQueue(pausedRoot, data, "pause", null))
        {
            Check(resumed.Paused && resumed.Total == 1, "Ein ausdrücklich pausierter Prüflauf bleibt nach Neustart pausiert");
            resumed.Analyze = (proposal, _) => { Found(proposal, "Pause", "Testgenerator", [], null); return Task.CompletedTask; };
            await Task.Run(() => resumed.SetPaused(false)); await Finished(resumed);
            Check(resumed.Done == 1 && resumed.Entries.Single() is { NamesVerified: true, GenreVerified: false, YearVerified: false },
                "Fortsetzen prüft den offenen Titel und trennt sichere Namen von fehlenden Angaben");
        }

        string stalePath = TestAudio(Path.Combine(root, "Gleichzeitiger Austausch"), "Früherer Stand", "Testgenerator");
        var stale = Cleaner.Read(stalePath); stale.Title = "Überholter Vorschlag";
        using (var tags = TagLib.File.Create(stalePath)) { tags.Tag.Title = "Inzwischen manuell korrigiert"; tags.Save(); }
        string newerHash = Sha(stalePath);
        Check(!await Cleaner.TryApplyMetadataSnapshotAsync(stale, true, CancellationToken.None) && Sha(stalePath) == newerHash,
            "Eine nach der Recherche ausgetauschte Quelle wird weder überschrieben noch als erfolgreich korrigiert gemeldet");

        string faultRoot = Path.Combine(root, "Speicherfehler"), faultData = Path.Combine(root, "Gesperrter Laufstand");
        string faultPath = TestAudio(faultRoot, "Speicherfehler", "Testgenerator");
        FileStream? journalLock = null;
        using (var queue = new LibraryReviewQueue(faultRoot, faultData, "speicherfehler", null))
        {
            queue.Analyze = (proposal, _) =>
            {
                string snapshot = Directory.GetFiles(faultData, "*.json").Single();
                journalLock = new FileStream(snapshot + ".journal", FileMode.OpenOrCreate, FileAccess.ReadWrite, FileShare.Read);
                Found(proposal, "Speicherfehler", "Testgenerator", [], null); return Task.CompletedTask;
            };
            string before = Sha(faultPath);
            try
            {
                await queue.StartAsync([faultPath]); await Finished(queue);
                Check(queue.Paused && queue.Status.Contains("nicht gespeichert") && Sha(faultPath) == before,
                    "Ein gesperrter Prüfspeicher pausiert sicher ohne Musikänderung oder endlose automatische Wiederholung");
            }
            finally { journalLock?.Dispose(); }
        }
        using (var resumed = new LibraryReviewQueue(faultRoot, faultData, "speicherfehler", null))
        {
            resumed.Analyze = (proposal, _) => { Found(proposal, "Speicherfehler", "Testgenerator", [], null); return Task.CompletedTask; };
            await resumed.StartAsync([]); await Finished(resumed);
            Check(resumed.Entries.Single().NamesVerified,
                "Nach behobenem Speicherfehler bleibt ein nicht dauerhaft quittierter Titel erneut prüfbar");
        }
    }
}
