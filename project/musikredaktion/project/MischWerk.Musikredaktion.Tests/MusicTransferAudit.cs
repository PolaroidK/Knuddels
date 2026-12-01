using System.IO;
using System.Net.Http;
using System.Text.Json;
using Aufbereitung;
using MischWerk.Musikredaktion.Services;

internal static partial class Program
{
    sealed class TransferProbe
    {
        int active, peak;
        internal int Peak => peak;
        internal readonly TaskCompletionSource ThreeStarted = new(TaskCreationOptions.RunContinuationsAsynchronously);
        internal Task? Hold;
        internal async Task Visit(HttpRequestMessage request)
        {
            int count = Interlocked.Increment(ref active);
            int prior;
            do { prior = peak; } while (count > prior && Interlocked.CompareExchange(ref peak, count, prior) != prior);
            if (count == 3) ThreeStarted.TrySetResult();
            try
            {
                if (Hold is { } hold) await hold;
                else
                {
                    // Auch unter Last erst auf drei gleichzeitige Übertragungen warten; danach bleibt Zeit, eine vierte zu erkennen.
                    await Task.WhenAny(ThreeStarted.Task, Task.Delay(TimeSpan.FromSeconds(10)));
                    await Task.Delay(40);
                }
            }
            finally { Interlocked.Decrement(ref active); }
        }
    }

    static async Task MusicTransferAuditAsync()
    {
        string root = Path.Combine(_root, "Parallele Musikübertragung"), music = Path.Combine(root, "Quelle");
        var backend = new PreviewBackend(); backend.SetMusicAccess("editor", true, true, true, owner: true);
        var sources = Enumerable.Range(0, 12).Select(i => TestAudio(music, "Paralleler Titel " + i, "Testgenerator")).ToArray();
        var hashes = sources.ToDictionary(path => path, Sha);
        using var owner = backend.Repository("editor", Path.Combine(root, "Quellprofil"));
        var uploads = new TransferProbe(); backend.BeforeStorageTransfer = uploads.Visit;
        var published = await owner.SynchronizeMusicAsync(music, verifyContent: false);
        Check(uploads.Peak == 3, "Drei unabhängige Uploads laufen tatsächlich gleichzeitig und überschreiten die feste Grenze nicht");
        Check(published.Uploaded == 12 && published.Warnings.Count == 0 && published.Catalog.Count == 12 && backend.Objects.Count == 12,
            "Zwölf parallele Uploads ergeben zwölf vollständige Titel und genau zwölf Musikobjekte");
        Check(sources.All(path => File.Exists(path) && Sha(path) == hashes[path]), "Parallele Uploads lassen sämtliche lokalen Originale bytegleich erhalten");
        Check(backend.Requests.Count(request => request.EndsWith("/syncSharedMusic", StringComparison.Ordinal)) == 12,
            "Neue Titel benötigen nur eine Katalogbestätigung statt eines absichtlich fehlgeschlagenen Vorabversuchs");
        Check(backend.Requests.Count(request => request.StartsWith("GET ", StringComparison.Ordinal) && request.Contains("/musikredaktion_catalog/", StringComparison.Ordinal)) == 12,
            "Jede erfolgreiche Veröffentlichung liest ihre Versionsbestätigung genau einmal");
        Check(backend.Requests.Count(request => request.EndsWith("/accountPermissions/editor", StringComparison.Ordinal)) == 1,
            "Die aktuelle Arbeitsfreigabe wird einmal je Abgleich gelesen; Schreibrechte bleiben zusätzlich serverseitig geprüft");

        backend.SetMusicAccess("future", false, false, false);
        using var receiver = backend.Repository("future", Path.Combine(root, "Empfängerprofil"));
        string received = Path.Combine(root, "Empfänger");
        var downloads = new TransferProbe(); backend.BeforeStorageTransfer = downloads.Visit;
        var downloaded = await receiver.SynchronizeMusicAsync(received, verifyContent: false);
        Check(downloads.Peak == 3 && downloaded.Downloaded == 12 && downloaded.Warnings.Count == 0,
            "Ein aktives Konto ohne Schreibfreigaben empfängt drei unabhängige Titel gleichzeitig");
        Check(downloaded.Catalog.All(entry => Sha(Path.Combine(received, entry.DownloadFileName)) == entry.DownloadSha256),
            "Alle parallel empfangenen Dateien stimmen vollständig mit ihren Katalogprüfsummen überein");
        long bytes = backend.DownloadedAudioBytes, sent = backend.UploadedAudioBytes;
        await receiver.SynchronizeMusicAsync(received, verifyContent: false);
        await owner.SynchronizeMusicAsync(music, verifyContent: false);
        Check(bytes == backend.DownloadedAudioBytes && sent == backend.UploadedAudioBytes,
            "Unveränderte Wiederholungen übertragen weder Upload- noch Downloaddaten erneut");

        string duplicateRoot = Path.Combine(root, "Neue doppelte Kopien");
        Directory.CreateDirectory(duplicateRoot);
        File.Copy(sources[0], Path.Combine(duplicateRoot, "Kopie A.mp3")); File.Copy(sources[0], Path.Combine(duplicateRoot, "Kopie B.mp3"));
        var duplicatesBackend = new PreviewBackend(); duplicatesBackend.SetMusicAccess("editor", true, true, true, owner: true);
        using var duplicateRepository = duplicatesBackend.Repository("editor", Path.Combine(root, "Dublettenprofil"));
        var duplicates = await duplicateRepository.SynchronizeMusicAsync(duplicateRoot, verifyContent: false);
        Check(duplicates.Uploaded == 1 && duplicates.DuplicatesRemoved == 1 && duplicates.Catalog.Count == 1
            && duplicatesBackend.Objects.Count == 1 && Directory.GetFiles(duplicateRoot, "*.mp3").Length == 1,
            "Zwei gleichzeitig neu hinzugefügte identische Titel erzeugen nur einen Upload und eine führende Kennung");

        string failingRoot = Path.Combine(root, "Gestörter Upload");
        foreach (string source in sources.Take(4)) { Directory.CreateDirectory(failingRoot); File.Copy(source, Path.Combine(failingRoot, Path.GetFileName(source))); }
        var failing = new PreviewBackend(); failing.SetMusicAccess("editor", true, false, false);
        int attempts = 0;
        failing.BeforeStorageTransfer = _ => Interlocked.Increment(ref attempts) == 1 ? Task.FromException(new IOException("Isolierter Übertragungsfehler")) : Task.CompletedTask;
        string failingProfile = Path.Combine(root, "Fehlerprofil");
        using (var failedOwner = failing.Repository("editor", failingProfile))
        {
            var partial = await failedOwner.SynchronizeMusicAsync(failingRoot, verifyContent: false);
            Check(partial.Uploaded == 3 && partial.Warnings.Count == 1 && Directory.GetFiles(failingRoot, "*.mp3").Length == 4,
                "Ein fehlgeschlagener paralleler Upload erhält seine Datei und blockiert die übrigen Titel nicht");
        }
        failing.BeforeStorageTransfer = null;
        using (var restarted = failing.Repository("editor", failingProfile))
        {
            var retry = await restarted.SynchronizeMusicAsync(failingRoot, verifyContent: false);
            Check(retry.Uploaded == 1 && retry.Catalog.Count == 4 && retry.Warnings.Count == 0 && failing.Objects.Count == 4,
                "Nach Neustart wird ausschließlich der offene Upload ohne doppelte Titel fortgesetzt");
        }

        string badTarget = Path.Combine(root, "Beschädigte Downloads");
        using var badReceiver = backend.Repository("future", Path.Combine(root, "Beschädigtes Profil"));
        backend.CorruptDownloads = true;
        var corrupt = await badReceiver.SynchronizeMusicAsync(badTarget, verifyContent: false);
        Check(corrupt.Downloaded == 0 && corrupt.Warnings.Count == 12 && Directory.GetFiles(badTarget, "*", SearchOption.AllDirectories).Length == 0,
            "Beschädigte parallele Downloads werden vollständig verworfen und hinterlassen weder Zieldateien noch temporäre Kopien");
        backend.CorruptDownloads = false;
        var repair = await badReceiver.SynchronizeMusicAsync(badTarget, verifyContent: false);
        Check(repair.Downloaded == 12 && repair.Warnings.Count == 0, "Ein erneuter Abgleich empfängt alle zuvor beschädigten Titel vollständig");

        var release = new TaskCompletionSource(TaskCreationOptions.RunContinuationsAsynchronously);
        var blocked = new TransferProbe { Hold = release.Task }; backend.BeforeStorageTransfer = blocked.Visit;
        using var cancellation = new CancellationTokenSource();
        string cancelledTarget = Path.Combine(root, "Abgebrochene Downloads");
        using var cancelledReceiver = backend.Repository("future", Path.Combine(root, "Abbruchprofil"));
        Task<SharedMusicSyncResult> pending = cancelledReceiver.SynchronizeMusicAsync(cancelledTarget, cancellation.Token, verifyContent: false);
        try { await blocked.ThreeStarted.Task.WaitAsync(TimeSpan.FromSeconds(8)); }
        finally { cancellation.Cancel(); release.TrySetResult(); }
        await ThrowsAsync<OperationCanceledException>(async () => await pending, "Abbruch wartet die laufenden Übertragungen ab und beendet den parallelen Empfang");
        Check(Directory.GetFiles(cancelledTarget, "*", SearchOption.AllDirectories).Length == 0,
            "Nach Abbruch werden keine verspäteten Downloads übernommen und alle eigenen Zwischenkopien entfernt");

        // Gleiche Zielnamen müssen trotz unterschiedlicher Audiodateien kollisionssicher bleiben.
        backend.BeforeStorageTransfer = null;
        foreach (var entry in published.Catalog)
        {
            string path = "musikredaktion_catalog/" + entry.DocumentId;
            var fields = JsonSerializer.Deserialize<Dictionary<string, JsonElement>>(backend.Documents[path].GetProperty("fields").GetRawText())!;
            fields["downloadFileName"] = JsonSerializer.SerializeToElement(new { stringValue = "Gleiches Ziel.mp3" }); backend.Put(path, fields);
        }
        using var collidingReceiver = backend.Repository("future", Path.Combine(root, "Zielkonfliktprofil"));
        string collisions = Path.Combine(root, "Gleiche Dateinamen");
        var collision = await collidingReceiver.SynchronizeMusicAsync(collisions, verifyContent: false);
        Check(collision.Downloaded == 12 && collision.Warnings.Count == 0 && Directory.GetFiles(collisions, "*.mp3").Length == 12
            && Directory.GetFiles(collisions, "*.mp3").Select(Sha).ToHashSet().SetEquals(published.Catalog.Select(entry => entry.DownloadSha256)),
            "Zwölf verschiedene Titel mit demselben Cloud-Dateinamen werden ohne Überschreiben oder Verlust empfangen");

        string editingRoot = Path.Combine(root, "Bearbeitung während Upload");
        string editable = TestAudio(editingRoot, "Erster Titel", "Testgenerator");
        TestAudio(editingRoot, "Zweiter Titel", "Testgenerator"); TestAudio(editingRoot, "Dritter Titel", "Testgenerator");
        var editingBackend = new PreviewBackend(); editingBackend.SetMusicAccess("editor", true, true, true, owner: true);
        var finish = new TaskCompletionSource(TaskCreationOptions.RunContinuationsAsynchronously);
        var editingProbe = new TransferProbe { Hold = finish.Task }; editingBackend.BeforeStorageTransfer = editingProbe.Visit;
        using var editingOwner = editingBackend.Repository("editor", Path.Combine(root, "Bearbeitungsprofil"));
        Task<SharedMusicSyncResult> editing = editingOwner.SynchronizeMusicAsync(editingRoot, verifyContent: false);
        string editedHash = "";
        try
        {
            await editingProbe.ThreeStarted.Task.WaitAsync(TimeSpan.FromSeconds(8));
            using var lease = await editingOwner.AcquireFileProcessingAsync().WaitAsync(TimeSpan.FromSeconds(3));
            using (var tags = TagLib.File.Create(editable)) { tags.Tag.Title = "Bewusst geändert"; tags.Save(); }
            editedHash = Sha(editable);
        }
        finally { finish.TrySetResult(); }
        await ThrowsAsync<MusicProcessingStartedException>(async () => await editing,
            "Eine begonnene Musikbearbeitung unterbricht die Übernahme bereits laufender Uploads");
        Check(Sha(editable) == editedHash && !editingBackend.Documents.Keys.Any(path => path.StartsWith("musikredaktion_catalog/", StringComparison.Ordinal)),
            "Während des Uploads geänderte Originale bleiben erhalten und alte vorbereitete Titel werden nicht nachträglich veröffentlicht");

        var race = new PreviewBackend(); race.SetMusicAccess("editor", true, true, true, owner: true);
        string raceRoot = Path.Combine(root, "Änderung während Bestätigung"), raceProfile = Path.Combine(root, "Bestätigungsprofil");
        string raceFile = TestAudio(raceRoot, "Vorheriger Titel", "Testgenerator");
        race.BeforeCatalogWrite = () => { using var tags = TagLib.File.Create(raceFile); tags.Tag.Title = "Während Bestätigung korrigiert"; tags.Save(); };
        using (var firstAttempt = race.Repository("editor", raceProfile))
        {
            var result = await firstAttempt.SynchronizeMusicAsync(raceRoot, verifyContent: false);
            Check(result.Warnings.Count == 1 && result.Catalog.Count == 1 && File.Exists(raceFile),
                "Eine externe Bearbeitung während der Bestätigung bleibt als offene Änderung unter der veröffentlichten Kennung erhalten");
        }
        string stableId = race.Documents.Keys.Single(path => path.StartsWith("musikredaktion_catalog/", StringComparison.Ordinal));
        using (var nextAttempt = race.Repository("editor", raceProfile))
        {
            var result = await nextAttempt.SynchronizeMusicAsync(raceRoot, verifyContent: false);
            Check(result.Warnings.Count == 0 && result.Catalog.Count == 1 && result.Catalog.Single().Title == "Während Bestätigung korrigiert"
                && race.Documents.Keys.Single(path => path.StartsWith("musikredaktion_catalog/", StringComparison.Ordinal)) == stableId,
                "Nach Neustart übernimmt dieselbe Kennung die spätere Korrektur ohne zweiten Titel oder verlorene Angaben");
        }

        var legacy = new PreviewBackend(); legacy.SetMusicAccess("editor", true, true, true, owner: true);
        string legacyRoot = Path.Combine(root, "Alte Mehrfachzuordnung"), legacyProfile = Path.Combine(root, "Altprofil");
        string legacyFile = TestAudio(legacyRoot, "Alte Zuordnung", "Testgenerator");
        string legacyId;
        using (var first = legacy.Repository("editor", legacyProfile))
            legacyId = (await first.SynchronizeMusicAsync(legacyRoot, verifyContent: false)).Catalog.Single().DocumentId;
        string manifestPath = Directory.GetFiles(legacyProfile, "shared-music-*.json").Single(path => !path.EndsWith(".local-exclusions.json", StringComparison.Ordinal));
        var priorFiles = JsonSerializer.Deserialize<Dictionary<string, SharedLocalFile>>(File.ReadAllText(manifestPath))!;
        using (var tags = TagLib.File.Create(legacyFile)) { tags.Tag.Genres = ["Neue bestätigte Angaben"]; tags.Save(); }
        var info = new FileInfo(legacyFile);
        var known = priorFiles[legacyId] with { Sha256 = Sha(legacyFile), Size = info.Length, LastWriteUtcTicks = info.LastWriteTimeUtc.Ticks };
        var aliasFiles = new Dictionary<string, SharedLocalFile> { ["local-" + known.Sha256] = known with { PrivateAudio = true }, [legacyId] = known };
        File.WriteAllText(manifestPath, JsonSerializer.Serialize(aliasFiles));
        legacy.Documents.TryRemove("musikredaktion_catalog/" + legacyId, out _); legacy.Objects.Clear();
        using (var resumed = legacy.Repository("editor", legacyProfile))
        {
            var result = await resumed.SynchronizeMusicAsync(legacyRoot, verifyContent: false);
            Check(result.Uploaded == 1 && result.Warnings.Count == 0 && result.Catalog.Single().DocumentId == legacyId,
                "Ein alter lokaler Cachealias vor dem bestätigten Eintrag verdrängt beim Neuaufbau niemals dessen stabile Kennung");
        }

        legacy.SetMusicAccess("future", false, false, false);
        string legacyTarget = Path.Combine(root, "Früherer Empfänger"), legacyTargetProfile = Path.Combine(root, "Früheres Empfangsprofil");
        using var legacyReceiver = legacy.Repository("future", legacyTargetProfile);
        var oldReception = await legacyReceiver.SynchronizeMusicAsync(legacyTarget, verifyContent: false);
        legacy.Documents.TryRemove("musikredaktion_catalog/" + legacyId, out _);
        using (var tags = TagLib.File.Create(legacyFile)) { tags.Tag.Genres = ["Aktuelle gemeinsame Angaben"]; tags.Save(); }
        string replacementId;
        using (var freshOwner = legacy.Repository("editor", Path.Combine(root, "Frisches Quellprofil")))
            replacementId = (await freshOwner.SynchronizeMusicAsync(legacyRoot, verifyContent: false)).Catalog.Single().DocumentId;
        var migrated = await legacyReceiver.SynchronizeMusicAsync(legacyTarget, verifyContent: false);
        Check(replacementId != legacyId && migrated.Warnings.Count == 0 && migrated.Downloaded == 0 && migrated.Catalog.Count == 1
            && Directory.GetFiles(legacyTarget, "*.mp3").Length == 1
            && Sha(Directory.GetFiles(legacyTarget, "*.mp3").Single()) == migrated.Catalog.Single().EffectiveSha256,
            "Ein unveränderter verwalteter Empfänger übernimmt eine ersetzte Katalogkennung bei exakt gleicher Audiospur ohne zweite Datei oder neuen Download");

        string protectedFile = Directory.GetFiles(legacyTarget, "*.mp3").Single();
        using (var tags = TagLib.File.Create(protectedFile)) { tags.Tag.Genres = ["Private lokale Angaben"]; tags.Save(); }
        string protectedManifest = Directory.GetFiles(legacyTargetProfile, "shared-music-*.json").Single(path => !path.EndsWith(".local-exclusions.json", StringComparison.Ordinal));
        var protectedFiles = JsonSerializer.Deserialize<Dictionary<string, SharedLocalFile>>(File.ReadAllText(protectedManifest))!;
        var protectedInfo = new FileInfo(protectedFile);
        protectedFiles[replacementId] = protectedFiles[replacementId] with
        { PrivateMetadata = true, Sha256 = Sha(protectedFile), Size = protectedInfo.Length, LastWriteUtcTicks = protectedInfo.LastWriteTimeUtc.Ticks };
        File.WriteAllText(protectedManifest, JsonSerializer.Serialize(protectedFiles));
        string protectedHash = Sha(protectedFile);

        string differentTarget = Path.Combine(root, "Abweichende Audiospur"), differentProfile = Path.Combine(root, "Abweichendes Profil");
        using var differentReceiver = legacy.Repository("future", differentProfile);
        await differentReceiver.SynchronizeMusicAsync(differentTarget, verifyContent: false);
        string differentFile = Directory.GetFiles(differentTarget, "*.mp3").Single();

        legacy.Documents.TryRemove("musikredaktion_catalog/" + replacementId, out _);
        using (var tags = TagLib.File.Create(legacyFile)) { tags.Tag.Genres = ["Weitere gemeinsame Angaben"]; tags.Save(); }
        string nextId;
        using (var changedTags = legacy.Repository("editor", Path.Combine(root, "Weitere Metadatenquelle")))
            nextId = (await changedTags.SynchronizeMusicAsync(legacyRoot, verifyContent: false)).Catalog.Single().DocumentId;
        using var protectedReceiver = legacy.Repository("future", legacyTargetProfile);
        var protectedResult = await protectedReceiver.SynchronizeMusicAsync(legacyTarget, verifyContent: false);
        Check(protectedResult.Downloaded == 1 && protectedResult.Warnings.Count == 0 && Directory.GetFiles(legacyTarget, "*.mp3").Length == 2
            && Sha(protectedFile) == protectedHash, "Eine Kennungsübernahme erhält private lokale Metadaten auch bei exakt gleicher Audiospur");
        await differentReceiver.SynchronizeMusicAsync(differentTarget, verifyContent: false);
        string differentHash = Sha(differentFile);
        legacy.Documents.TryRemove("musikredaktion_catalog/" + nextId, out _);
        using (var file = File.Open(legacyFile, FileMode.Open, FileAccess.ReadWrite))
        { var bounds = Aufbereitung.Audio.Mp3Frames.AudioBounds(file); file.Position = bounds.End - 1; int value = file.ReadByte(); file.Position--; file.WriteByte((byte)(value ^ 1)); }
        using (var changedOwner = legacy.Repository("editor", Path.Combine(root, "Andere Audioquelle")))
            await changedOwner.SynchronizeMusicAsync(legacyRoot, verifyContent: false);
        var differentResult = await differentReceiver.SynchronizeMusicAsync(differentTarget, verifyContent: false);
        Check(differentResult.Downloaded == 1 && differentResult.Warnings.Count == 0 && Directory.GetFiles(differentTarget, "*.mp3").Length == 2
            && Sha(differentFile) == differentHash, "Eine neue Kennung mit anderer Audiospur überschreibt niemals einen verwalteten Vorgänger allein wegen desselben Dateinamens");

        var versions = new PreviewBackend(); versions.SetMusicAccess("editor", true, true, true, owner: true);
        string versionA = Path.Combine(root, "Bekannte Fassung A"), versionB = Path.Combine(root, "Bekannte Fassung B");
        string fileA = TestAudio(versionA, "Bekannte Fassungen", "Testgenerator", "House", name: "A.mp3");
        string fileB = TestAudio(versionB, "Bekannte Fassungen", "Testgenerator", "Pop", name: "B.mp3");
        var records = new Dictionary<string, SharedLocalFile>();
        foreach (var item in new[] { (Folder: versionA, File: fileA), (Folder: versionB, File: fileB) })
        {
            string profile = item.Folder + " Profil";
            using var single = versions.Repository("editor", profile);
            var result = await single.SynchronizeMusicAsync(item.Folder, verifyContent: false);
            string id = result.Catalog.Single().DocumentId;
            string manifestFile = Directory.GetFiles(profile, "shared-music-*.json").Single(path => !path.EndsWith(".local-exclusions.json", StringComparison.Ordinal));
            records[id] = JsonSerializer.Deserialize<Dictionary<string, SharedLocalFile>>(File.ReadAllText(manifestFile))![id] with { LocallyIntroduced = false };
            versions.Documents.TryRemove("musikredaktion_catalog/" + id, out _);
        }
        string combined = Path.Combine(root, "Beide bekannten Fassungen"), combinedProfile = Path.Combine(root, "Beide bekannten Profile");
        Directory.CreateDirectory(combined); Directory.CreateDirectory(combinedProfile);
        File.Copy(fileA, Path.Combine(combined, "A.mp3")); File.Copy(fileB, Path.Combine(combined, "B.mp3"));
        string manifestKey = Convert.ToHexString(System.Security.Cryptography.SHA256.HashData(System.Text.Encoding.UTF8.GetBytes(combined.ToUpperInvariant())))[..20];
        File.WriteAllText(Path.Combine(combinedProfile, "shared-music-" + manifestKey + ".json"), JsonSerializer.Serialize(records)); versions.Objects.Clear();
        using var combinedOwner = versions.Repository("editor", combinedProfile);
        var preserved = await combinedOwner.SynchronizeMusicAsync(combined, verifyContent: false);
        Check(preserved.Uploaded == 2 && preserved.Warnings.Count == 0 && preserved.Catalog.Select(entry => entry.DocumentId).ToHashSet().SetEquals(records.Keys)
            && Directory.GetFiles(combined, "*.mp3").Length == 2,
            "Schon bekannte Fassungen mit gleicher Audiospur und unterschiedlichen Angaben behalten beim Neuaufbau beide Kennungen und Dateien");
    }
}
