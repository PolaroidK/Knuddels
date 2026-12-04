using System.IO;
using System.Text.Json;
using Aufbereitung;
using MischWerk.Musikredaktion.Services;

internal static partial class Program
{
    static async Task ExistingLibraryRefreshAuditAsync()
    {
        string savedRoot = AppPaths.DataRoot;
        try
        {
            var backend = new PreviewBackend();
            backend.SetMusicAccess("editor", true, true, true, owner: true);
            backend.SetMusicAccess("requester", true, true, true);
            string root = Path.Combine(_root, "Bestätigten-Altbestand-aktualisieren");
            string aFolder = Path.Combine(root, "A"), bFolder = Path.Combine(root, "B");
            string aProfile = Path.Combine(root, "Profil-A"), bProfile = Path.Combine(root, "Profil-B");
            AppPaths.UseDataRoot(aProfile);
            string source = TestAudio(aFolder, "Alter Titel", "Alter Interpret", "Pop", 2001);
            var original = Cleaner.Read(source);
            ProcessingCache.Current.Remember(ProcessingStamp.From(original, original.OriginalHash, false) with { MetadataReviewed = true });
            using var a = backend.Repository("editor", aProfile);
            await a.SynchronizeMusicAsync(aFolder);
            AppPaths.UseDataRoot(bProfile);
            using (var oldClient = backend.Repository("requester", bProfile)) await oldClient.SynchronizeMusicAsync(bFolder);
            string copy = Directory.GetFiles(bFolder, "*.mp3").Single();
            Check(Cleaner.Read(copy).MetadataReviewed, "Der simulierte Altbestand besitzt bereits eine gespeicherte frühere Prüfbestätigung");
            string audioHash = SharedAudioMetadata.AudioIdentity(copy, CancellationToken.None)!;
            AppPaths.UseDataRoot(aProfile);
            using (var tags = TagLib.File.Create(source))
            {
                tags.Tag.Title = "Korrigierter Titel"; tags.Tag.Performers = ["Korrigierter Interpret"];
                tags.Tag.Genres = ["Progressive House"]; tags.Tag.Year = 1984; tags.Save();
            }
            var corrected = Cleaner.Read(source);
            ProcessingCache.Current.Remember(ProcessingStamp.From(corrected, corrected.OriginalHash, false) with { MetadataReviewed = true });
            await a.SynchronizeMusicAsync(aFolder);
            long up = backend.UploadedAudioBytes, down = backend.DownloadedAudioBytes;
            AppPaths.UseDataRoot(bProfile);
            using var currentClient = backend.Repository("requester", bProfile);
            var received = await currentClient.SynchronizeMusicAsync(bFolder);
            var result = Cleaner.Read(copy);
            Check(received.Warnings.Count == 0 && result.Title == "Korrigierter Titel" && result.Artist == "Korrigierter Interpret"
                    && result.Genres.SequenceEqual(["Progressive House"]) && result.ReleaseYear == 1984 && result.MetadataReviewed,
                "Neufassung ersetzt die vier veralteten Angaben eines bereits bestätigten Altbestands durch den neueren Cloud-Stand");
            var remote = (await currentClient.LoadSharedCatalogAsync()).Single();
            Check(remote.Title == "Korrigierter Titel" && remote.Artist == "Korrigierter Interpret" && SharedAudioMetadata.AudioIdentity(copy, CancellationToken.None) == audioHash
                    && received.Uploaded == 0 && received.Downloaded == 0 && backend.UploadedAudioBytes == up && backend.DownloadedAudioBytes == down,
                "Alle drei Musikrechte veröffentlichen beim Empfangen keine alten Angaben zurück und übertragen keine Audiodaten");
            string stable = Sha(copy);
            var idle = await currentClient.SynchronizeMusicAsync(bFolder);
            Check(idle.Uploaded + idle.Downloaded + idle.MetadataUpdated == 0 && idle.Warnings.Count == 0 && Sha(copy) == stable,
                "Der aktualisierte Altbestand bleibt nach erneutem Abgleich unverändert aktuell");
            string manifestPath = Directory.EnumerateFiles(bProfile, "shared-music-*.json", SearchOption.AllDirectories)
                .Single(path => !path.EndsWith(".local-exclusions.json", StringComparison.Ordinal));
            var manifest = JsonSerializer.Deserialize<Dictionary<string, SharedLocalFile>>(File.ReadAllText(manifestPath))!;
            string id = manifest.Keys.Single();
            Check(manifest[id].Sha256 == manifest[id].SharedBaseSha256, "Der alte Privatvermerk wird nur für eine bytegleiche gemeinsame Ausgangsfassung simuliert");
            AtomicFileStore.WriteJson(manifestPath, new Dictionary<string, SharedLocalFile> { [id] = manifest[id] with { PrivateMetadata = true } });
            AppPaths.UseDataRoot(aProfile);
            using (var tags = TagLib.File.Create(source)) { tags.Tag.Genres = ["Disco"]; tags.Tag.Year = 1979; tags.Save(); }
            corrected = Cleaner.Read(source);
            ProcessingCache.Current.Remember(ProcessingStamp.From(corrected, corrected.OriginalHash, false) with { MetadataReviewed = true });
            await a.SynchronizeMusicAsync(aFolder);
            AppPaths.UseDataRoot(bProfile);
            using var recoveredClient = backend.Repository("requester", bProfile);
            var recovered = await recoveredClient.SynchronizeMusicAsync(bFolder);
            result = Cleaner.Read(copy);
            Check(recovered.Warnings.Count == 0 && result.Genres.SequenceEqual(["Disco"]) && result.ReleaseYear == 1979 && result.MetadataReviewed,
                "Eine nachweislich unveränderte alte Cloudkopie wird auch mit früher fälschlichem Privatvermerk aktualisiert");
            await LegacyLibraryRefreshAuditAsync();
            await CacheOnlyConfirmationAuditAsync();
        }
        finally { AppPaths.UseDataRoot(savedRoot); }
    }

    static async Task LegacyLibraryRefreshAuditAsync()
    {
        var backend = new PreviewBackend(); backend.SetMusicAccess("requester", true, true, true);
        string root = Path.Combine(_root, "Altbestand-ohne-lokales-Manifest"), aFolder = Path.Combine(root, "A"), bFolder = Path.Combine(root, "B");
        string aProfile = Path.Combine(root, "Profil-A"), bProfile = Path.Combine(root, "Profil-B");
        AppPaths.UseDataRoot(aProfile);
        string source = TestAudio(aFolder, "Alte Schreibweise", "Alter Künstler", "Pop", 2001);
        var track = Cleaner.Read(source); ProcessingCache.Current.Remember(ProcessingStamp.From(track, track.OriginalHash, false) with { MetadataReviewed = true });
        using var a = backend.Repository("editor", aProfile);
        await a.SynchronizeMusicAsync(aFolder);
        Directory.CreateDirectory(bFolder); string copy = Path.Combine(bFolder, Path.GetFileName(source)); File.Copy(source, copy);
        using (var tags = TagLib.File.Create(source)) { tags.Tag.Title = "Sauberer Titel"; tags.Tag.Performers = ["Sauberer Künstler"]; tags.Tag.Genres = ["Funk"]; tags.Tag.Year = 1986; tags.Save(); }
        string previousPath = source; source = Path.Combine(aFolder, "Sauberer Titel - Sauberer Künstler.mp3"); File.Move(previousPath, source);
        a.RememberLocalRenames(aFolder, new Dictionary<string, string> { [previousPath] = source });
        track = Cleaner.Read(source); ProcessingCache.Current.Remember(ProcessingStamp.From(track, track.OriginalHash, false) with { MetadataReviewed = true });
        await a.SynchronizeMusicAsync(aFolder);
        long up = backend.UploadedAudioBytes, down = backend.DownloadedAudioBytes;
        AppPaths.UseDataRoot(bProfile);
        using var b = backend.Repository("requester", bProfile);
        var received = await b.SynchronizeMusicAsync(bFolder);
        copy = Directory.GetFiles(bFolder, "*.mp3").Single();
        var result = Cleaner.Read(copy); var cloud = (await b.LoadSharedCatalogAsync()).Single();
        Check(result.Title == "Sauberer Titel" && result.Artist == "Sauberer Künstler" && result.Genres.SequenceEqual(["Funk"])
                && result.ReleaseYear == 1986 && result.MetadataReviewed && received.Warnings.Count == 0 && Path.GetFileName(copy) == Path.GetFileName(source),
            "Ein alter Originaldownload ohne lokales Manifest übernimmt nach der Neuinstallation die aktuellen Cloud-Angaben");
        Check(cloud.Title == "Sauberer Titel" && cloud.Artist == "Sauberer Künstler" && received.Uploaded == 0 && received.Downloaded == 0
                && backend.UploadedAudioBytes == up && backend.DownloadedAudioBytes == down && Directory.GetFiles(bFolder, "*.mp3").Length == 1,
            "Auch ohne Manifest schreibt ein Altbestand mit allen Musikrechten keine alten Daten zurück und erzeugt keine Dublette");
    }

    static async Task CacheOnlyConfirmationAuditAsync()
    {
        var backend = new PreviewBackend(); string root = Path.Combine(_root, "Bestätigung-ohne-Dateiänderung");
        string aFolder = Path.Combine(root, "A"), bFolder = Path.Combine(root, "B"), aProfile = Path.Combine(root, "Profil-A"), bProfile = Path.Combine(root, "Profil-B");
        AppPaths.UseDataRoot(aProfile); string source = TestAudio(aFolder, "Nur Bestätigung", "Testgenerator");
        using var a = backend.Repository("editor", aProfile); await a.SynchronizeMusicAsync(aFolder);
        long up = backend.UploadedAudioBytes; string hash = Sha(source);
        var track = Cleaner.Read(source); ProcessingCache.Current.Remember(ProcessingStamp.From(track, track.OriginalHash, false) with { MetadataReviewed = true });
        var changed = await a.SynchronizeMusicAsync(aFolder);
        Check(changed.MetadataUpdated == 1 && Sha(source) == hash && backend.UploadedAudioBytes == up,
            "Eine neue ausdrückliche Bestätigung wird trotz unveränderter MP3 weiter gemeinsam gespeichert");
        AppPaths.UseDataRoot(bProfile); using var b = backend.Repository("requester", bProfile); await b.SynchronizeMusicAsync(bFolder);
        Check(Cleaner.Read(Directory.GetFiles(bFolder, "*.mp3").Single()).MetadataReviewed,
            "Eine reine Cache-Bestätigung erreicht weiterhin das zweite Konto");
    }
}
