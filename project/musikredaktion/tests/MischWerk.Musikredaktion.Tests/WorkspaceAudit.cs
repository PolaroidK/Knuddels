using System.IO;
using System.Net;
using System.Net.Http;
using Aufbereitung;

internal static partial class Program
{
    private sealed class PausingHandler : HttpMessageHandler
    {
        internal readonly TaskCompletionSource Started = new(TaskCreationOptions.RunContinuationsAsynchronously);
        protected override async Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken)
        {
            Started.TrySetResult();
            await Task.Delay(Timeout.Infinite, cancellationToken);
            return new HttpResponseMessage(HttpStatusCode.OK);
        }
    }

    private static string AudioCopy(string fixture, string root, string name)
    {
        var folder = Path.Combine(root, name); Directory.CreateDirectory(folder);
        var path = Path.Combine(folder, "Quelle.mp3"); File.Copy(fixture, path);
        using var tags = TagLib.File.Create(path);
        tags.GetTag(TagLib.TagTypes.Id3v2, true);
        tags.Tag.Title = name; tags.Tag.Performers = ["Testgenerator"]; tags.Tag.Genres = ["House"]; tags.Tag.Year = 1995;
        tags.Save();
        return path;
    }

    private static MusicBrainz EmptyBrainz() => new(new Handler(_ => Task.FromResult(Json(new { recordings = Array.Empty<object>() }))));

    private static async Task WorkspaceAuditAsync(string fixture, string root)
    {
        var checkedSource = AudioCopy(fixture, root, "Schon geprüft");
        var newSources = Enumerable.Range(1, 4).Select(index => AudioCopy(fixture, root, "Neuer Titel " + index)).ToArray();
        using (var work = new AufbereitungWorkspace(null, EmptyBrainz(), new AppSettings()))
        {
            await work.AddAsync([checkedSource]);
            await work.ConfirmMetadataAsync(work.Tracks.Single());
            checkedSource = work.Tracks.Single().Path;
        }
        using (var work = new AufbereitungWorkspace(null, EmptyBrainz(), new AppSettings()))
        {
            await work.InitializeAsync(newSources.Append(checkedSource));
            for (int index = 0; index < 1049; index++) work.Tracks.Add(new Track { MetadataReviewed = true, Path = "Geprüfter Bestand " + index });
            Check(work.Tracks.Count == 1054 && work.WorkTrackCount == 4 && work.WorkTracks.All(track => !track.MetadataReviewed),
                "Bei 1.050 geprüften und vier neuen Titeln enthält die Aufbereitungs-Arbeitsliste ausschließlich die vier neuen");
            await work.RefreshSharedStateAsync(newSources.Append(checkedSource));
            Check(work.WorkTrackCount == 4 && work.WorkTracks.All(track => !track.MetadataReviewed),
                "Automatisches Nachladen öffnet bestätigte Titel nicht wieder");
            await work.AddAsync([checkedSource]);
            Check(work.WorkTrackCount == 5 && work.WorkTracks.Count(track => track.MetadataReviewed) == 1,
                "Gezieltes erneutes Hinzufügen nimmt genau einen geprüften Titel in die Arbeitsliste auf");
            await work.ConfirmMetadataAsync(work.WorkTracks.Single(track => track.MetadataReviewed));
            Check(work.WorkTrackCount == 4, "Erneutes Bestätigen entfernt den gezielt hinzugefügten geprüften Titel wieder aus der Arbeitsliste");
        }
        using (var reopened = new AufbereitungWorkspace(null, EmptyBrainz(), new AppSettings()))
        {
            await reopened.InitializeAsync(newSources.Append(checkedSource));
            Check(reopened.WorkTrackCount == 4 && reopened.WorkTracks.All(track => !track.MetadataReviewed),
                "Auch nach einem Neustart bleibt geprüfte Musik aus der automatischen Arbeitsliste ausgeblendet");
        }
        var source = AudioCopy(fixture, root, "Wiederholbare Übermittlung");
        var attempts = 0;
        using (var workspace = new AufbereitungWorkspace(paths =>
        {
            attempts++;
            if (attempts == 1) throw new HttpRequestException("Simulierter Übertragungsausfall");
            Check(paths.Count == 1 && File.Exists(paths.Single()), "Erneute automatische Übermittlung verwendet die fertig bereinigte Datei");
            return Task.FromResult("Testübermittlung abgeschlossen.");
        }, EmptyBrainz(), new AppSettings()))
        {
            await workspace.AddAsync([source]);
            await workspace.CleanAsync();
            Check(workspace.Tracks[0].Completed && attempts == 1, "Übertragungsfehler lässt die lokale Audiobereinigung erhalten");
            Check(workspace.CanRetry, "Fehlgeschlagene automatische Übermittlung bleibt erneut versuchbar");
            var hash = Sha(workspace.Tracks[0].Path);
            await workspace.RetryFailedAsync();
            Check(attempts == 2 && Sha(workspace.Tracks[0].Path) == hash && !workspace.CanRetry,
                "Erneutes Versuchen übermittelt erneut und wendet Gain nicht doppelt an");
        }
        var firstFile = AudioCopy(fixture, root, "Erste Übermittlung");
        var secondFile = AudioCopy(fixture, root, "Zweite Übermittlung");
        var submitted = new Dictionary<string, int>();
        using (var workspace = new AufbereitungWorkspace(paths =>
        {
            var name = Path.GetFileName(paths.Single());
            submitted[name] = submitted.GetValueOrDefault(name) + 1;
            if (submitted.Count == 2 && submitted[name] == 1) throw new HttpRequestException("Zweite Übermittlung unterbrochen");
            return Task.FromResult("Übermittelt");
        }, EmptyBrainz(), new AppSettings()))
        {
            await workspace.AddAsync([firstFile, secondFile]);
            await workspace.CleanAsync();
            Check(workspace.CanRetry && submitted.Values.Sum() == 2, "Teilweise erfolgreiche Übermittlung merkt sich den verbleibenden Titel");
            await workspace.RetryFailedAsync();
            Check(!workspace.CanRetry && submitted.Values.Order().SequenceEqual([1, 2]), "Erneutes Versuchen dupliziert bereits erfolgreich übermittelte Titel nicht");
        }
        var cancellable = AudioCopy(fixture, root, "Abbruch");
        var prior = Sha(cancellable);
        using (var workspace = new AufbereitungWorkspace(null, new MusicBrainz(new PausingHandler()), new AppSettings()))
        {
            await workspace.AddAsync([cancellable]);
            var cleaning = workspace.CleanAsync();
            workspace.Cancel();
            await cleaning;
            Check(Sha(cancellable) == prior && !workspace.Tracks[0].Completed, "Abbruch während der Recherche lässt die Quelldatei unverändert");
            Check(workspace.Status.Contains("angehalten", StringComparison.OrdinalIgnoreCase), "Abgebrochene Bereinigung zeigt einen verständlichen Status");
        }
        var broken = Path.Combine(root, "Reparierte-Datei.mp3"); File.WriteAllBytes(broken, [1, 2, 3]);
        using (var workspace = new AufbereitungWorkspace(null, EmptyBrainz(), new AppSettings()))
        {
            await workspace.AddAsync([broken]);
            await workspace.CleanAsync();
            Check(workspace.CanRetry, "Fehlgeschlagene Bereinigung einer defekten MP3 aktiviert erneutes Versuchen");
            File.Copy(fixture, broken, overwrite: true);
            using (var tags = TagLib.File.Create(broken))
            {
                tags.GetTag(TagLib.TagTypes.Id3v2, true);
                tags.Tag.Title = "Reparierte Datei"; tags.Tag.Performers = ["Testgenerator"]; tags.Tag.Genres = ["House"]; tags.Tag.Year = 1995; tags.Save();
            }
            await workspace.RetryFailedAsync();
            Check(workspace.Tracks[0].Completed && !workspace.CanRetry, "Erneutes Versuchen führt eine inzwischen lesbare Datei bis zur fertigen Bereinigung");
        }
    }
}
