using System.IO;
using System.Net;
using System.Net.Http;
using System.Text.Json;
using Aufbereitung;

internal static partial class Program
{
    private static async Task ActiveMetadataAuditAsync()
    {
        Check(AufbereitungWorkspace.Genres.All(genre => GenreEnrichment.One([genre]).SequenceEqual([genre])),
            "Alle bisherigen Genre-Vorschläge bleiben bei manueller Auswahl exakt erhalten");
        Check(GenreEnrichment.Normalize(["eurodance", "Dream Pop", "Nü Jazz / Ätherklänge"]).SequenceEqual(["eurodance", "Dream Pop", "Nü Jazz / Ätherklänge"]),
            "Freie Genres und mehrere vorhandene Werte bleiben ohne inhaltliche Umdeutung erhalten");
        var file = TestAudio(Path.Combine(_root, "Aktive-Metadaten"), "Recherchebeispiel", "Testgenerator", null, 0);
        var track = Cleaner.Read(file);
        var id = "f2222222-2222-2222-2222-222222222222";
        var searchCalls = 0;
        var song = new Dictionary<string, object>
        {
            ["id"] = id, ["title"] = track.Title, ["artist-credit"] = new[] { new { name = track.Artist } },
            ["length"] = track.Seconds * 1000, ["score"] = 100,
        };
        using var brainz = new MusicBrainz(new Handler(request =>
        {
            if (request.RequestUri!.Query.Contains("query="))
            {
                searchCalls++;
                if (searchCalls == 1)
                {
                    var busy = Json(new { error = "Search busy" }, HttpStatusCode.ServiceUnavailable);
                    busy.Headers.Add("X-RateLimit-Zone", "search");
                    return Task.FromResult(busy);
                }
                return Task.FromResult(Json(new { recordings = new[] { song } }));
            }
            return Task.FromResult(Json(new Dictionary<string, object>(song)
            { ["first-release-date"] = "1995-04-03", ["genres"] = new[] { new { name = "eurodance", count = 4 } } }));
        }));
        using var workspace = new AufbereitungWorkspace(null, brainz, new AppSettings());
        await workspace.AddAsync([file]);
        var before = Sha(file);
        await new OnlineRecognition(brainz, new AppSettings()).Enrich(workspace.Tracks.Single(), CancellationToken.None, new RunDiagnostics(), refreshMetadata: true);
        var found = workspace.Tracks.Single();
        Check(found.Genre == "eurodance" && found.YearSelection == 1995,
            "Automatischer Recherche-Prüfschritt ergänzt fehlendes Genre und genaues Jahr");
        Check(searchCalls >= 2, "Aktive Recherche versucht einen vorübergehend ausgelasteten Suchdienst erneut");
        Check(Sha(file) == before && !found.Completed, "Metadatenrecherche ändert nur die Vorschau und schreibt keine MP3 um");
        Check(found.MetadataLookupStatus.Contains("MusicBrainz") && found.MetadataLookupStatus.Contains("vollständig"),
            "Automatischer Recherche-Prüfschritt nennt Quelle und Abschlussstatus");
        found.GenreSelection = "Deutschpop"; found.YearSelection = 2001;
        var previousCalls = searchCalls;
        await new OnlineRecognition(brainz, new AppSettings()).Enrich(found, CancellationToken.None, new RunDiagnostics(), refreshMetadata: true);
        Check(searchCalls > previousCalls && found.Genre == "Deutschpop" && found.YearSelection == 2001,
            "Erneute aktive Recherche umgeht alte Suchergebnisse und schützt manuelle Werte");
        var requests = new List<string>();
        var originalRecord = new Dictionary<string, object>(song)
        {
            ["id"] = "f6666666-6666-6666-6666-666666666666", ["score"] = 95,
            ["first-release-date"] = "1972", ["genres"] = new[] { new { name = "rock", count = 5 } },
        };
        var laterRecord = new Dictionary<string, object>(song)
        { ["score"] = 100, ["first-release-date"] = "2001" };
        using var ranked = new MusicBrainz(new Handler(request =>
        {
            requests.Add(Uri.UnescapeDataString(request.RequestUri!.Query));
            return Task.FromResult(Json(new { recordings = new[] { laterRecord, originalRecord } }));
        }));
        var rankedTrack = new Track { Path = "Öffentliches Auswahlbeispiel", Title = track.Title, Artist = track.Artist, Seconds = track.Seconds };
        await new OnlineRecognition(ranked, new AppSettings()).Enrich(rankedTrack, CancellationToken.None, new RunDiagnostics(), refreshMetadata: true);
        Check(requests.First().Contains("dur:["), "Automatische Recherche begrenzt zuerst die Laufzeit statt die Studiofassung durch viele Live-Treffer zu verdrängen");
        Check(rankedTrack.Genre == "rock" && rankedTrack.YearSelection is null,
            "Widersprüchliche Jahre verschiedener möglicher Aufnahmen werden nicht nach Suchscore oder frühestem Datum geraten");
    }

    private static async Task LiveMetadataAuditAsync()
    {
        // Nur öffentliche Beispieldaten; keine Musikdatei oder persönliche Metadaten werden gelesen.
        using var musicBrainz = new MusicBrainz();
        var record = await musicBrainz.GetRecording("e832b734-62e9-4eb7-84f8-0951f39e719e", CancellationToken.None, refresh: true);
        Check(record.Genres.Length > 0 && ReleaseYearMetadata.ParseDate(record.ReleaseDate) is not null,
            "Echter MusicBrainz-Abruf liefert Genre und Veröffentlichungsjahr für eine öffentliche Beispielaufnahme");
        using var workspace = new AufbereitungWorkspace(null, musicBrainz, new AppSettings());
        var track = new Track { Path = "Öffentliches Beispiel", Title = record.Title, Artist = record.Artist, Seconds = record.Seconds };
        workspace.Tracks.Add(track);
        await new OnlineRecognition(musicBrainz, new AppSettings()).Enrich(track, CancellationToken.None, new RunDiagnostics(), refreshMetadata: true);
        var output = new { track.Title, track.Artist, track.Genre, Year = track.YearSelection,
            track.MetadataLookupStatus, PublicRecordingId = record.Id };
        File.WriteAllText(Path.Combine(_root, "Live-Metadaten.json"), JsonSerializer.Serialize(output, new JsonSerializerOptions { WriteIndented = true }));
        Console.WriteLine(JsonSerializer.Serialize(output));
        Check(track.Genre.Length > 0 && track.YearSelection is not null,
            "Aktive Namenssuche ergänzt Genre und Jahr des öffentlichen Beispiels aus echten MusicBrainz-Antworten");
        Console.WriteLine("Live-Prüfbericht: " + _root);
    }
}
