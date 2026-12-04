using System.IO;
using System.Net;
using System.Net.Http;
using System.Reflection;
using System.Text;
using System.Text.Json;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Media;
using System.Windows.Media.Imaging;
using System.Windows.Threading;
using Aufbereitung;
using MischWerk.Musikredaktion;
using MischWerk.Musikredaktion.Models;
using MischWerk.Musikredaktion.Services;
using MischWerk.Musikredaktion.Views;

// Sitzungsschutz, Tray-Autostart und Metadatenregeln der Recherche.
internal static partial class Program
{
    private static async Task SessionAsync()
    {
        var path = Path.Combine(_root, "session.bin");
        var store = new FirebaseSessionStore(path);
        store.Save(Options, Session);
        Check(!Encoding.UTF8.GetString(File.ReadAllBytes(path)).Contains(Session.RefreshToken), "Refresh-Token liegt mit Windows-Benutzerschutz verschlüsselt auf der Festplatte");
        Check(store.Load(Options) is { IdToken: "", RefreshToken: "test-refresh" }, "Sitzung bleibt nach erneutem Laden erhalten, Zugriffstoken wird nicht gespeichert");
        Check(store.Load(Options with { ProjectId = "another-project" }) is null, "Gespeicherte Sitzung ist an das Firebase-Projekt gebunden");
        var calls = new List<string>();
        using (var identity = new FirebaseIdentityClient(Options, new Handler(request =>
        {
            calls.Add(request.RequestUri!.Host);
            return Task.FromResult(request.Method == HttpMethod.Post
                ? Json(new { user_id = Session.UserId, id_token = "renewed-id", refresh_token = "renewed-refresh", expires_in = "3600" })
                : Json(new { fields = new { version = new { integerValue = "1" }, revision = new { integerValue = "1" },
                    enabled = new { booleanValue = true }, ownerProtected = new { booleanValue = true } } }));
        }), store))
        {
            var restored = await identity.RestoreSessionAsync();
            Check(restored is { Profile.Role: UserRole.Editor, Session.IdToken: "renewed-id" } && calls.Count == 2,
                "Neustart erneuert das Token und lädt die aktuelle Redaktionsrolle vom Server");
            Check(store.Load(Options)?.RefreshToken == "renewed-refresh", "Erneuertes Refresh-Token wird dauerhaft gesichert");
        }
        using (var identity = new FirebaseIdentityClient(Options, new Handler(_ => throw new HttpRequestException("Offline")), store))
        {
            try { await identity.RestoreSessionAsync(); } catch (HttpRequestException) { }
            Check(store.Load(Options) is not null, "Netzwerkausfall entfernt die gespeicherte Anmeldung nicht");
        }
        using (var identity = new FirebaseIdentityClient(Options, new Handler(_ => Task.FromResult(Json(new { error = new { message = "INVALID_REFRESH_TOKEN" } }, HttpStatusCode.BadRequest))), store))
        {
            Check(await identity.RestoreSessionAsync() is null && !File.Exists(path), "Dauerhaft widerrufene Anmeldung führt zurück zum Login");
        }
        Check(TrayService.AutostartCommand(@"C:\Programme\MischWerk Musikredaktion\App.exe") == "\"C:\\Programme\\MischWerk Musikredaktion\\App.exe\" --tray", "Autostart zitiert Pfade mit Leerzeichen und startet im Tray");
    }

    private static async Task MetadataAsync()
    {
        var track = new Track { Path = "test.mp3", Title = "Insomnia", Artist = "Faithless", Seconds = 210, Completed = true };
        var notifications = new List<string?>();
        track.PropertyChanged += (_, e) => notifications.Add(e.PropertyName);
        track.Genres = ["House"];
        Check(notifications.Contains(nameof(Track.GenreSelection)), "Online ergänztes Genre aktualisiert die Auswahl in der Oberfläche");
        ReleaseYearMetadata.ReadTag(track, 2013);
        var recording = new Recording("Insomnia", "Faithless", 210, "f1111111-1111-1111-1111-111111111111", 100)
        { ReleaseDate = "1995-01-01", ReleaseDateSource = "MusicBrainz", Genres = ["House"] };
        ReleaseYearMetadata.ApplyOnline(track, recording, new RunDiagnostics());
        Check(track.YearSelection == 1995, "Belegte Erstveröffentlichung ersetzt ein späteres Wiederveröffentlichungsjahr");
        track.YearSelection = 2013;
        ReleaseYearMetadata.ApplyOnline(track, recording, new RunDiagnostics());
        Check(track.YearSelection == 2013, "Manuell bestätigtes Jahr wird nicht automatisch überschrieben");
        ReleaseYearMetadata.ReadTag(track, 2013);
        ReleaseYearMetadata.ApplyOnline(track, recording with { Seconds = 400 }, new RunDiagnostics());
        Check(track.YearSelection == 2013, "Unpassende Aufnahme darf das Jahr nicht ersetzen");
        track.Genres = []; track.ReleaseYearConfirmed = false; track.Completed = true;
        Check(track.State.Contains("Genre und Jahr fehlen") && track.GenreDisplay == "Fehlt", "Fehlende Metadaten werden trotz abgeschlossener Audiobearbeitung sichtbar gemeldet");
        using var parsed = JsonDocument.Parse("""{"recordings":[{"id":"f1111111-1111-1111-1111-111111111111","title":"Insomnia","artist-credit":[{"name":"Faithless"}],"length":210000,"genres":[],"tags":[{"name":"favourite","count":9},{"name":"house","count":4}]}]}""");
        Check(MusicBrainz.Parse(parsed.RootElement).Single().Genres.Length == 0, "Allgemeine MusicBrainz-Tags werden nicht als Genrebeleg ausgegeben");
        var queryResult = new Dictionary<string, object>
        {
            ["id"] = recording.Id, ["title"] = "Insomnia", ["artist-credit"] = new[] { new { name = "Faithless" } },
            ["length"] = 210000, ["score"] = 100, ["first-release-date"] = "1995", ["genres"] = Array.Empty<object>(),
        };
        using var brainz = new MusicBrainz(new Handler(request => Task.FromResult(request.RequestUri!.Query.Contains("query=")
            ? Json(new { recordings = new[] { queryResult } })
            : Json(new Dictionary<string, object> { ["id"] = recording.Id, ["title"] = "Insomnia", ["artist-credit"] = new[] { new { name = "Faithless" } }, ["length"] = 210000, ["genres"] = new[] { new { name = "house", count = 4 } } }))));
        var onlineTrack = new Track { Path = "online.mp3", Title = "Insomnia", Artist = "Faithless", Seconds = 210 };
        await new OnlineRecognition(brainz, new AppSettings()).Enrich(onlineTrack, CancellationToken.None, new RunDiagnostics());
        Check(onlineTrack.Genre == "house" && onlineTrack.YearSelection == 1995, "Detailabfrage erhält freie Genrebezeichnung und das belegte Suchergebnis-Jahr derselben Aufnahme");
    }
}
