using System.IO;
using System.Text.Json;
using Aufbereitung;
using MischWerk.MusikSchnitt.Ramp;
using MischWerk.Musikredaktion.Services;

internal static partial class Program
{
    static async Task SharedAccessAuditAsync()
    {
        string saved = AppPaths.DataRoot;
        try
        {
            var legacyOnly = JsonSerializer.SerializeToElement(new { fields = new { version = new { integerValue = "1" }, revision = new { integerValue = "4" },
                enabled = new { booleanValue = true }, ownerProtected = new { booleanValue = false }, role = new { stringValue = "editor" },
                permissions = new { mapValue = new { fields = new { musicUse = new { booleanValue = true }, djBroadcast = new { booleanValue = true }, musicManage = new { booleanValue = true } } } } } });
            Check(SharedMusicAccess.Parse(legacyOnly) is { Receive: true, Publish: false, Metadata: false, Audio: false, Remove: false },
                "Alte Rollen, musicUse und djBroadcast vergeben keines der drei neuen Musikrechte");
            for (int mask = 0; mask < 8; mask++)
            {
                var backend = new PreviewBackend();
                bool publish = (mask & 1) != 0, metadata = (mask & 2) != 0, audio = (mask & 4) != 0;
                backend.SetMusicAccess("requester", publish, metadata, audio);
                string profile = Path.Combine(_root, "Matrix-" + mask, "Profil"), folder = Path.Combine(_root, "Matrix-" + mask, "Musik");
                AppPaths.UseDataRoot(profile);
                string source = TestAudio(folder, "Rechte unabhängig", "Testgenerator");
                string before = Sha(source);
                using var service = backend.Repository("requester", profile);
                var first = await service.SynchronizeMusicAsync(folder);
                Check(first.Warnings.Count == 0 && first.Catalog.Count == 1 && first.Uploaded == (publish ? 1 : 0)
                    && backend.Objects.Count == (publish ? 1 : 0) && Sha(source) == before,
                    $"Musikrechte {mask}: neue lokale Musik bleibt erhalten; nur musicPublish verteilt sie");
                backend.SetMusicAccess("requester", true, metadata, audio);
                var granted = await service.SynchronizeMusicAsync(folder);
                Check(granted.Catalog.Count == 1 && backend.Objects.Count == 1 && granted.Warnings.Count == 0,
                    $"Musikrechte {mask}: nachträgliche Freigabe bewertet den aktuellen lokalen Stand ohne doppelte Einträge");
                Check(!backend.Requests.Any(request => request.Contains("/documents:commit", StringComparison.Ordinal)),
                    $"Musikrechte {mask}: kein direkter Firestore-Katalogwrite umgeht den geschützten Dienst");
            }
            var cloud = new PreviewBackend();
            string root = Path.Combine(_root, "Private-Varianten"), aFolder = Path.Combine(root, "A"), bFolder = Path.Combine(root, "B");
            string aProfile = Path.Combine(root, "Profil-A"), bProfile = Path.Combine(root, "Profil-B");
            AppPaths.UseDataRoot(aProfile);
            string aFile = TestAudio(aFolder, "Private Angaben", "Testgenerator");
            using var a = cloud.Repository("editor", aProfile);
            using var b = cloud.Repository("requester", bProfile);
            var initial = await a.SynchronizeMusicAsync(aFolder); string id = initial.Catalog.Single().DocumentId;
            cloud.SetMusicAccess("requester", false, false, false);
            AppPaths.UseDataRoot(bProfile);
            await b.SynchronizeMusicAsync(bFolder); string bFile = Directory.GetFiles(bFolder, "*.mp3").Single();
            using (var tags = TagLib.File.Create(bFile)) { tags.Tag.Title = "Meine eigene Fassung"; tags.Tag.Genres = ["Funk"]; tags.Save(); }
            string privateHash = Sha(bFile); long uploaded = cloud.UploadedAudioBytes;
            var local = await b.SynchronizeMusicAsync(bFolder);
            Check(local.Warnings.Count == 0 && local.Catalog.Single().Title == "Meine eigene Fassung" && Sha(bFile) == privateHash
                && cloud.UploadedAudioBytes == uploaded && local.Uploaded == 0 && local.MetadataUpdated == 0,
                "Ohne Metadatenrecht bleibt die Änderung normal sichtbar und unverändert lokal, ohne Upload oder Rechtewarnung");
            AppPaths.UseDataRoot(aProfile);
            using (var tags = TagLib.File.Create(aFile)) { tags.Tag.Title = "Neue gemeinsame Angaben"; tags.Save(); }
            await a.SynchronizeMusicAsync(aFolder);
            AppPaths.UseDataRoot(bProfile);
            var incoming = await b.SynchronizeMusicAsync(bFolder);
            Check(Sha(bFile) == privateHash && incoming.Catalog.Single().Title == "Meine eigene Fassung" && Directory.GetFiles(bFolder, "*.mp3").Length == 1,
                "Ein neuer gemeinsamer Stand überschreibt keine privaten Tags und erzeugt keine zweite Datei");

            var rampCloud = new PreviewBackend();
            aProfile = Path.Combine(_root, "Ramp-Verteilung", "Profil-A"); bProfile = Path.Combine(_root, "Ramp-Verteilung", "Profil-B");
            aFolder = Path.Combine(_root, "Ramp-Verteilung", "A"); bFolder = Path.Combine(_root, "Ramp-Verteilung", "B");
            AppPaths.UseDataRoot(aProfile); aFile = TestAudio(aFolder, "Ramp gemeinsam", "Testgenerator");
            using var producer = rampCloud.Repository("editor", aProfile); using var receiver = rampCloud.Repository("future", bProfile);
            rampCloud.SetMusicAccess("future", false, false, false);
            initial = await producer.SynchronizeMusicAsync(aFolder); id = initial.Catalog.Single().DocumentId;
            AppPaths.UseDataRoot(bProfile); await receiver.SynchronizeMusicAsync(bFolder); bFile = Directory.GetFiles(bFolder, "*.mp3").Single();
            string audioHash = SharedAudioMetadata.AudioIdentity(aFile, CancellationToken.None)!;
            using var vectors = JsonDocument.Parse(File.ReadAllText(TestPaths.RampExamples));
            var ramp = RampMetadataFormat.Parse(vectors.RootElement[0].GetProperty("payload").GetRawText()) with
            { Scope = "local", CatalogId = null, AudioSha256 = audioHash, RampMs = 1000, DurationMs = 6000, AnalyzedUntilMs = 6000, Revision = 1 };
            AppPaths.UseDataRoot(aProfile); RampTagCodec.WritePreparedCopy(aFile, ramp, audioHash);
            uploaded = rampCloud.UploadedAudioBytes; long downloaded = rampCloud.DownloadedAudioBytes;
            var firstRamp = await producer.SynchronizeMusicAsync(aFolder);
            Check(firstRamp.Warnings.Count == 0 && firstRamp.Catalog.Single().Ramp?.Revision == 1 && rampCloud.UploadedAudioBytes == uploaded,
                "Die erste Ramp wird über den geschützten Writer ohne erneuten Audio-Upload gespeichert");
            AppPaths.UseDataRoot(bProfile); var firstReceived = await receiver.SynchronizeMusicAsync(bFolder);
            Check(RampTagCodec.Read(bFile, audioHash) is { Revision: 1, Scope: "shared", RampMs: 1000 } && firstReceived.Warnings.Count == 0
                && rampCloud.DownloadedAudioBytes == downloaded && SharedAudioMetadata.AudioIdentity(bFile, CancellationToken.None) == audioHash,
                "Eine schon vorhandene Kopie ohne Ramp erhält den eigenen Tag bei unveränderter Audiospur ohne Audio-Download");
            string stable = Sha(bFile);
            var repeated = await receiver.SynchronizeMusicAsync(bFolder);
            Check(repeated.Uploaded == 0 && repeated.Downloaded == 0 && repeated.MetadataUpdated == 0 && Sha(bFile) == stable,
                "Der empfangene Ramp-Tag erzeugt weder Rückupload noch wiederholte Tagänderung");
            AppPaths.UseDataRoot(aProfile);
            var corrected = ramp with { State = "corrected", Origin = "manual", Method = "manual", ModelSha256 = null, AnalysisVersion = "manual-v1", RampMs = 1200, Revision = 2 };
            RampTagCodec.WritePreparedCopy(aFile, corrected, audioHash);
            var correction = await producer.SynchronizeMusicAsync(aFolder);
            AppPaths.UseDataRoot(bProfile); var correctedReceived = await receiver.SynchronizeMusicAsync(bFolder);
            Check(correction.Warnings.Count == 0 && correctedReceived.Warnings.Count == 0 && RampTagCodec.Read(bFile, audioHash) is { Revision: 2, State: "corrected", RampMs: 1200 }
                && rampCloud.UploadedAudioBytes == uploaded && rampCloud.DownloadedAudioBytes == downloaded,
                "Eine nachträgliche manuelle Ramp-Korrektur erreicht dieselbe Empfängerkopie ohne Audioübertragung");
        }
        finally { AppPaths.UseDataRoot(saved); }
        Console.WriteLine($"{_checks} gezielte Clientprüfungen erfolgreich.");
    }
}
