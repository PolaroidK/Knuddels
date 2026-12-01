using System.IO;
using System.Text.Json;
using Aufbereitung;
using MischWerk.Musikredaktion.Services;
using MischWerk.MusikSchnitt.Ramp;

internal static partial class Program
{
    static async Task MusicRebuildAuditAsync()
    {
        string saved = AppPaths.DataRoot;
        string root = Path.Combine(_root, "Kontrollierter Musikneuaufbau"), music = Path.Combine(root, "Musik"), profile = Path.Combine(root, "Profil");
        var backend = new PreviewBackend();
        backend.SetMusicAccess("editor", true, true, true, owner: true);
        try
        {
            AppPaths.UseDataRoot(Path.Combine(profile, "Aufbereitung"));
            string rampFile = TestAudio(music, "Bestätigter Ramptitel", "Testgenerator");
            string covered = TestAudio(music, "Bestätigtes großes Cover", "Testgenerator");
            using (var tags = TagLib.File.Create(covered))
            {
                tags.Tag.Pictures = [new TagLib.Picture(new TagLib.ByteVector(new byte[70000])) { MimeType = "image/png", Type = TagLib.PictureType.FrontCover }];
                tags.Save();
            }
            foreach (string path in new[] { rampFile, covered })
            {
                var track = Cleaner.Read(path); track.MetadataReviewed = true;
                ProcessingCache.Current.Remember(ProcessingStamp.From(track, track.OriginalHash, true));
            }
            string audio = SharedAudioMetadata.AudioIdentity(rampFile, CancellationToken.None)!;
            using var vectors = JsonDocument.Parse(File.ReadAllText(TestPaths.RampExamples));
            var ramp = RampMetadataFormat.Parse(vectors.RootElement[0].GetProperty("payload").GetRawText()) with
            { Scope = "local", CatalogId = null, AudioSha256 = audio, RampMs = 1000, DurationMs = 6000, AnalyzedUntilMs = 6000, Revision = 1 };
            Check(RampFileStore.Apply(RampFileStore.Read(rampFile, CancellationToken.None), ramp, CancellationToken.None),
                "Der Neuaufbau-Prüfbestand enthält eine hashgebunden bestätigte Ramp und bereits erfolgten Gain");
            using (var publisher = backend.Repository("editor", profile))
            {
                var first = await publisher.SynchronizeMusicAsync(music, verifyContent: false);
                Check(first.Uploaded == 2 && first.Warnings.Count == 0, "Der bestätigte Ausgangsbestand einschließlich Großcover wird vollständig veröffentlicht");
            }
            var ids = backend.Documents.Where(pair => pair.Key.StartsWith("musikredaktion_catalog/"))
                .ToDictionary(pair => pair.Value.GetProperty("fields").GetProperty("downloadFileName").GetProperty("stringValue").GetString()!, pair => pair.Key.Split('/')[1]);
            var hashes = new[] { rampFile, covered }.ToDictionary(path => path, Sha);
            foreach (string key in backend.Documents.Keys.Where(key => key.StartsWith("musikredaktion_catalog/")).ToArray()) backend.Documents.TryRemove(key, out _);
            backend.Objects.Clear();
            string working = Path.Combine(music, ".Aufbereitung-neuaufbau.mp3.stage.mp3"); File.Copy(covered, working);
            using (var restarted = backend.Repository("editor", profile))
            {
                var progress = new SyncProgressCapture();
                var rebuilt = await restarted.SynchronizeMusicAsync(music, verifyContent: false, progress: progress);
                if (rebuilt.Warnings.Count > 0) Console.WriteLine("Neuaufbau-Diagnose: " + string.Join(" · ", rebuilt.Warnings));
                Check(rebuilt.Uploaded == 2 && rebuilt.Warnings.Count == 0 && progress.LocalTotal == 2 && rebuilt.Catalog.Count == 2,
                    "Ein leerer gemeinsamer Bestand lädt die bekannten Originale trotz unveränderter Dateisignaturen erneut hoch und ignoriert Arbeitskopien");
                Check(rebuilt.Catalog.All(entry => ids[entry.DownloadFileName] == entry.DocumentId),
                    "Der Neuaufbau erhält die bisherigen Titelkennungen aus dem lokalen Manifest");
                Check(rebuilt.Catalog.Single(entry => entry.DownloadFileName == Path.GetFileName(rampFile)).Ramp is { RampMs: 1000 }
                    && rebuilt.Catalog.Single(entry => entry.DownloadFileName == Path.GetFileName(covered)).Tags?.Values.MetadataReviewed == true,
                    "Ramp und ausdrückliche Großcover-Bestätigung werden nach dem Katalogreset erneut gemeinsam gespeichert");
                Check(hashes.All(pair => Sha(pair.Key) == pair.Value && Cleaner.Read(pair.Key).MetadataReviewed
                    && ProcessingCache.Current.Find(pair.Value)?.GainRevision == 1),
                    "Der Neuaufbau erhält alle Quelldateien, Prüfbestätigungen und den bestehenden Gainstand ohne erneute Bearbeitung");
                var quiet = new SyncProgressCapture();
                var repeated = await restarted.SynchronizeMusicAsync(music, verifyContent: false, progress: quiet);
                Check(quiet.LocalTotal == 0 && repeated.Uploaded == 0 && repeated.Warnings.Count == 0,
                    "Nach erfolgreichem Neuaufbau endet die lokale Inhaltsprüfung wieder vollständig");
            }
            AppPaths.UseDataRoot(Path.Combine(root, "Empfängerprofil", "Aufbereitung"));
            backend.SetMusicAccess("future", false, false, false);
            using var recipient = backend.Repository("future", Path.Combine(root, "Empfängerprofil"));
            string target = Path.Combine(root, "Empfänger");
            var received = await recipient.SynchronizeMusicAsync(target, verifyContent: false);
            Check(received.Downloaded == 2 && received.Warnings.Count == 0 && Directory.GetFiles(target, "*.mp3").Length == 2
                && Directory.GetFiles(target, "*.mp3").All(path => Cleaner.Read(path).MetadataReviewed),
                "Ein aktives Konto ohne Schreibfreigaben empfängt den vollständig bestätigten Neuaufbau ohne temporäre Zusatzdateien");
        }
        finally { AppPaths.UseDataRoot(saved); }
    }
}
