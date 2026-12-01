using System.IO;
using System.Net.Http;
using Aufbereitung;

internal static partial class Program
{
    private static async Task CleanMetadataAuditAsync(string fixture, string root)
    {
        var file = AudioCopy(fixture, root, "Vollständige Prüfung");
        using (var tags = TagLib.File.Create(file))
        {
            tags.Tag.Title = "Ein eindeutiger Testtite";
            tags.Tag.Performers = ["testgenerator"];
            tags.Tag.Genres = ["Pop"]; tags.Tag.Year = 1980; tags.Save();
        }
        double seconds;
        using (var tags = TagLib.File.Create(file)) seconds = tags.Properties.Duration.TotalSeconds;
        var song = new Dictionary<string, object>
        {
            ["id"] = "f4444444-4444-4444-4444-444444444444", ["title"] = "Ein eindeutiger Testtitel",
            ["artist-credit"] = new[] { new { name = "Testgenerator" } }, ["length"] = seconds * 1000,
            ["score"] = 100, ["first-release-date"] = "2001-05-03", ["genres"] = new[] { new { name = "synthpop", count = 5 } },
        };
        MusicBrainz Catalog() => new(new Handler(request => Task.FromResult(request.RequestUri!.Query.Contains("query=")
            ? Json(new { recordings = new[] { song } }) : Json(song))));
        using (var workspace = new AufbereitungWorkspace(null, Catalog(), new AppSettings()))
        {
            await workspace.AddAsync([file]);
            await workspace.CleanAsync();
            var track = workspace.Tracks.Single();
            Check(track.Completed && track.MetadataReviewed && !track.NameVerificationPending && track.State == "Fertig"
                && workspace.WorkTrackCount == 0, "Ein Bereinigen-Lauf prüft Namen, Genre, Jahr und Fassung und schließt mit Fertig sowie automatischer Bestätigung ab");
            using (var readback = TagLib.File.Create(track.Path))
            {
                Check(readback.Tag.Title == "Ein eindeutiger Testtitel" && readback.Tag.Performers.SequenceEqual(["Testgenerator"]),
                    "Korrigierte Titel- und Interpretenschreibweise steht nach erneutem Öffnen tatsächlich in den MP3-Tags");
                Check(readback.Tag.Genres.SequenceEqual(["Pop"]) && readback.Tag.Year == 2001,
                    "Vorhandenes Genre bleibt trotz abweichender Online-Angabe erhalten; das belegte Jahr wird geschrieben");
            }
            Check(Path.GetFileName(track.Path) == "Ein eindeutiger Testtitel - Testgenerator.mp3", "Dateiname stimmt mit der korrigierten Schreibweise in den Tags überein");
            track.GenreSelection = "Deutschpop"; track.YearSelection = 1999;
            Check(!track.Completed && !track.MetadataReviewed && track.State != "Fertig",
                "Eine Korrektur öffnet den Titel wieder; erst erneutes Bereinigen darf Fertig erzeugen");
            await workspace.CleanAsync();
            file = track.Path;
            Check(track.Completed && track.MetadataReviewed && track.State == "Fertig" && workspace.WorkTrackCount == 0,
                "Korrigieren und erneutes Bereinigen endet wieder mit Fertig und dauerhafter Bestätigung");
            using var manual = TagLib.File.Create(file);
            Check(manual.Tag.Genres.SequenceEqual(["Deutschpop"]) && manual.Tag.Year == 1999,
                "Automatische Prüfung schützt ausdrücklich manuell gewählte Genre- und Jahreswerte beim Schreiben");
        }
        var reloaded = Cleaner.Read(file, requireGain: true, requireRename: true);
        Check(reloaded.GenreSource == "Manuell" && reloaded.ReleaseYearSource == YearSource.Manual,
            "Manuelle Genre- und Jahresherkunft bleibt nach erneutem Einlesen erhalten");

        var original = new Track { Path = "Prüfbeispiel.mp3", Title = "Ein eindeutiger Testtite", Artist = "Testgenerator", Seconds = seconds,
            Genres = ["Pop"], ReleaseYear = 1980, ReleaseYearConfirmed = true, ReleaseYearSource = YearSource.Mp3Tag };
        using (var wrongVersion = new MusicBrainz(new Handler(request =>
        {
            var live = new Dictionary<string, object>(song) { ["title"] = "Ein eindeutiger Testtitel (Live)" };
            return Task.FromResult(request.RequestUri!.Query.Contains("query=") ? Json(new { recordings = new[] { live } }) : Json(live));
        })))
        {
            await new OnlineRecognition(wrongVersion, new AppSettings()).Enrich(original, CancellationToken.None, new RunDiagnostics(), refreshMetadata: true);
            Check(original.Title == "Ein eindeutiger Testtite" && original.Genre == "Pop" && original.YearSelection == 1980
                && original.NameVerificationPending, "Unpassende Live-Fassung korrigiert weder Namen noch Genre oder Jahr der Originalfassung");
        }
        using (var ambiguous = new MusicBrainz(new Handler(_ =>
        {
            var other = new Dictionary<string, object>(song) { ["id"] = "f5555555-5555-5555-5555-555555555555", ["title"] = "Ein eindeutiger Testtiter" };
            return Task.FromResult(Json(new { recordings = new[] { song, other } }));
        })))
        {
            await new OnlineRecognition(ambiguous, new AppSettings()).Enrich(original, CancellationToken.None, new RunDiagnostics(), refreshMetadata: true);
            Check(original.Title == "Ein eindeutiger Testtite" && original.NameVerificationPending, "Mehrdeutige ähnlich geschriebene Titel werden nicht automatisch umbenannt");
        }
    }
}
