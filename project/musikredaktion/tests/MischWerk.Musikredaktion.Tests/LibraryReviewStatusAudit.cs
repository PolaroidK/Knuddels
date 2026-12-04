using System.IO;
using Aufbereitung;

internal static partial class Program
{
    static async Task LibraryReviewStatusAuditAsync()
    {
        string root = Path.Combine(_root, "Prüfstatus");
        static async Task Finished(LibraryReviewQueue queue)
        {
            using var timeout = new CancellationTokenSource(TimeSpan.FromSeconds(15));
            while (queue.Running) await Task.Delay(10, timeout.Token);
        }
        static void Found(Track proposal, string[] genres, int? year)
        {
            proposal.Genres = genres; proposal.ReleaseYear = year; proposal.ReleaseYearConfirmed = year is not null;
            proposal.ReleaseYearSource = YearSource.MusicBrainz; proposal.NameVerificationPending = false;
            proposal.ConfirmedRecording = new(proposal.Title, proposal.Artist, proposal.Seconds, "f3333333-3333-3333-3333-333333333333", 100);
        }
        string music = Path.Combine(root, "Vollständiger Treffer"), data = Path.Combine(root, "Laufstand");
        string path = TestAudio(music, "Neuer Treffer", "Testgenerator", null, 0);
        string audio = Mp3Tags.AudioHash(path); int calls = 0;
        using (var queue = new LibraryReviewQueue(music, data, "vollständig", null))
        {
            queue.Analyze = (proposal, _) =>
            {
                calls++; Found(proposal, ["Dream Pop", "Nü Jazz / Ätherklänge"], 2007);
                proposal.ProviderFailurePending = true; return Task.CompletedTask;
            };
            await queue.StartAsync([path]); await Finished(queue);
            var result = queue.Entries.Single();
            Check(result is { FullyVerified: true, SourceUnavailable: false, NeedsSourceRetry: false, Changed: true, Status: "Korrigiert" }
                && result.Genre.Contains("Nü Jazz / Ätherklänge") && result.Year == 2007 && calls == 1 && Mp3Tags.AudioHash(path) == audio,
                "Neu geschriebene freie Genres und genaues Jahr gelten trotz fehlgeschlagener Zusatzabfrage als vollständig korrigiert, ohne zweite Recherche oder Audioänderung");
            await Task.Run(queue.RetryIncomplete); await Finished(queue);
            Check(queue.Open == 0 && calls == 1, "Die Zahl offener Titel sinkt nach vollständiger Bestätigung auf null und steigt beim erneuten Prüfen nicht wieder");
            Check(Cleaner.Read(path).MetadataReviewed
                && MischWerk.Musikredaktion.Services.SharedAudioMetadata.Read(path, Sha(path))?.Processing?.MetadataReviewed == true,
                "Der vollständige Treffer speichert die hashgebundene Bestätigung und liefert sie im gemeinsamen Kontenabgleich mit");
            Check(calls == 1, "Offene erneut prüfen überspringt vollständig erkannte Titel");
        }
        // Ein früher gespeicherter falscher Pausenstatus wird ohne neue Anfrage
        // aus den tatsächlich gespeicherten Feldbelegen berichtigt.
        string snapshot = Directory.GetFiles(data, "*.json").Single();
        var store = new LibraryReviewStore(snapshot); var run = store.Load()!;
        store.Save(run with { Entries = [run.Entries.Single() with { Status = "Quelle pausiert", SourceUnavailable = false }] });
        using (var resumed = new LibraryReviewQueue(music, data, "vollständig", null))
        {
            resumed.Analyze = (_, _) => throw new Exception("Ein vollständiger alter Treffer darf keine Anfrage auslösen.");
            await resumed.StartAsync([]); await Finished(resumed);
            Check(resumed.Entries.Single() is { FullyVerified: true, Status: "Korrigiert", SourceUnavailable: false },
                "Neustart korrigiert auch alte vollständige Quelle-pausiert-Ergebnisse ohne erneute Recherche");
        }

        string partialRoot = Path.Combine(root, "Teilerfolg"), partial = TestAudio(partialRoot, "Teilerfolg", "Testgenerator", null, 0);
        using (var queue = new LibraryReviewQueue(partialRoot, data, "teilweise", null) { SourceRetryDelay = TimeSpan.FromMilliseconds(10) })
        {
            int partialCalls = 0;
            queue.Analyze = (proposal, _) => { partialCalls++; Found(proposal, ["Dream Pop"], null); proposal.ProviderFailurePending = true; return Task.CompletedTask; };
            await queue.StartAsync([partial]); await Finished(queue);
            Check(queue.Entries.Single() is { Status: "Jahr prüfen", GenreVerified: true, YearVerified: false, SourceUnavailable: true, Attempts: 3, NeedsSourceRetry: false }
                && partialCalls == 3 && Cleaner.Read(partial).Genres.SequenceEqual(["Dream Pop"]),
                "Ein gespeicherter Genre-Erfolg bleibt sichtbar; nur das unbelegte Jahr bleibt offen und echte Quellenfehler werden höchstens dreimal versucht");
        }
        string keptRoot = Path.Combine(root, "Vorhandene Angaben"), kept = TestAudio(keptRoot, "Vorhanden", "Testgenerator", "Eigener freier Stil", 1991);
        using (var queue = new LibraryReviewQueue(keptRoot, data, "vorhanden", null))
        {
            queue.Analyze = (proposal, _) => { Found(proposal, [], 1991); return Task.CompletedTask; };
            string before = Sha(kept); await queue.StartAsync([kept]); await Finished(queue);
            Check(queue.Entries.Single() is { Status: "Genre prüfen", YearVerified: true, GenreVerified: false }
                && queue.Entries.Single().Evidence.Contains("vorhanden, nicht neu belegt") && Sha(kept) == before,
                "Vorhandene freie Genres werden erhalten, aber ohne Recherchebeleg nicht fälschlich als neu bestätigt ausgegeben");
        }
        Check(new LibraryReviewEntry(0, "Beispiel.mp3", Status: "Quelle pausiert", NamesVerified: true, GenreVerified: true, YearVerified: true)
            .NormalizeResult() is { Status: "Geprüft", NeedsSourceRetry: false },
            "Vollständig bestätigte unveränderte Titel heißen kurz Geprüft");
    }
}
