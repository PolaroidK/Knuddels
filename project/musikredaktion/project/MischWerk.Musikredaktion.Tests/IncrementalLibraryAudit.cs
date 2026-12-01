using System.IO;
using Aufbereitung;

internal static partial class Program
{
    static async Task IncrementalLibraryAuditAsync()
    {
        string root = Path.Combine(_root, "Wachsende Bibliothek"), music = Path.Combine(root, "Musik"), data = Path.Combine(root, "Laufstand");
        static async Task Finished(LibraryReviewQueue queue)
        {
            using var timeout = new CancellationTokenSource(TimeSpan.FromSeconds(10));
            while (queue.Running) await Task.Delay(10, timeout.Token);
        }
        string approved = TestAudio(music, "Bereits bestätigt", "Testgenerator", "Dream Pop", 2001);
        var old = Cleaner.Read(approved); old.MetadataReviewed = true;
        ProcessingCache.Current.Remember(ProcessingStamp.From(old, old.OriginalHash, false)); ProcessingCache.Current.Save();
        using var queue = new LibraryReviewQueue(music, data, "wachsend", null);
        int calls = 0;
        queue.Analyze = (proposal, _) => { calls++; proposal.NameVerificationPending = false; proposal.Genres = ["Dream Pop"]; proposal.ReleaseYear = 2001; proposal.ReleaseYearConfirmed = true; proposal.ReleaseYearSource = YearSource.MusicBrainz; return Task.CompletedTask; };
        await queue.StartAsync([approved]); await Finished(queue);
        Check(queue.Total == 1 && queue.Open == 0 && calls == 0,
            "Eine bereits gespeicherte Bestätigung wird ohne neue Quellenabfrage übernommen");
        string next = TestAudio(music, "Neu hinzugekommen", "Testgenerator", null, 0);
        int notifications = 0; queue.Changed += () => notifications++;
        await queue.RefreshFilesAsync([approved, next]);
        Check(notifications == 1, "Die Bestandsübernahme bündelt Oberflächenmeldungen statt einer Meldung je Titel");
        Check(queue.Total == 2 && queue.Open == 1 && calls == 0,
            "Neue Titel ergänzen die bestehende Bibliothek; nur der unbestätigte Titel wird angeboten");
        await queue.StartAsync([]); await Finished(queue);
        Check(queue.Open == 0 && calls == 1, "Nach erfolgreicher Ergänzung sinkt die offene Anzahl ohne erneute Anfrage für bestätigte Titel");
        using var otherAccount = new LibraryReviewQueue(music, Path.Combine(root, "Zweites Konto"), "anderes-konto", null);
        otherAccount.Analyze = (_, _) => throw new Exception("Übernommene Bestätigungen dürfen nicht recherchiert werden.");
        await otherAccount.StartAsync([approved, next]); await Finished(otherAccount);
        Check(otherAccount.Open == 0, "Ein anderes Konto übernimmt die vorhandenen hashgebundenen Bestätigungen ohne neue Recherche");

        string snapshot = Directory.GetFiles(data, "*.json").Single();
        var store = new LibraryReviewStore(snapshot);
        var large = Enumerable.Range(0, 3055).Select(index => new LibraryReviewEntry(index, $"Titel-{index}.mp3", MetadataConfirmed: index < 1054)).ToArray();
        store.Save(store.Load()! with { Entries = large });
        using var grown = new LibraryReviewQueue(music, data, "wachsend", null);
        Check(grown.Total == 3055 && grown.Open == 2001, "3.055 Titel mit 1.054 Bestätigungen ergeben genau 2.001 offene Titel");
        for (int index = 1054; index < 1076; index++) large[index] = large[index] with { MetadataConfirmed = true };
        store.Save(store.Load()! with { Entries = large });
        using var progressed = new LibraryReviewQueue(music, data, "wachsend", null);
        Check(progressed.Open == 1979, "Nach weiteren 22 Bestätigungen sinkt die offene Anzahl dauerhaft auf 1.979");
    }
}
