using System.IO;
using System.Text.Json;
using Aufbereitung;
using MischWerk.MusikSchnitt.Ramp;
using MischWerk.Musikredaktion;
using MischWerk.Musikredaktion.Services;

internal static partial class Program
{
    static async Task SharedRampTransferAuditAsync()
    {
        string saved = AppPaths.DataRoot;
        try
        {
            string root = Path.Combine(_root, "Berechtigte-Ramp-Übertragung"), aFolder = Path.Combine(root, "A"), bFolder = Path.Combine(root, "B");
            string aProfile = Path.Combine(root, "Profil-A"), bProfile = Path.Combine(root, "Profil-B");
            var backend = new PreviewBackend();
            AppPaths.UseDataRoot(aProfile);
            string source = TestAudio(aFolder, "Ramp übertragen", "Testgenerator");
            using var a = backend.Repository("editor", aProfile);
            using var b = backend.Repository("future", bProfile);
            string id = (await a.SynchronizeMusicAsync(aFolder)).Catalog.Single().DocumentId;
            AppPaths.UseDataRoot(bProfile); await b.SynchronizeMusicAsync(bFolder);
            string copy = Directory.GetFiles(bFolder, "*.mp3").Single();
            string audio = SharedAudioMetadata.AudioIdentity(source, CancellationToken.None)!;
            using var examples = JsonDocument.Parse(File.ReadAllText(TestPaths.RampExamples));
            var manual = RampMetadataFormat.Parse(examples.RootElement[0].GetProperty("payload").GetRawText()) with
            {
                Scope = "local", CatalogId = null, AudioSha256 = audio, State = "corrected", Origin = "manual", Method = "manual",
                ModelSha256 = null, AnalysisVersion = "manual-v1", RampMs = 1000, DurationMs = 6000, AnalyzedUntilMs = 6000,
                UncertaintyMs = 0, Revision = 1
            };
            AppPaths.UseDataRoot(aProfile); RampTagCodec.WritePreparedCopy(source, manual, audio);
            await a.SynchronizeMusicAsync(aFolder);
            AppPaths.UseDataRoot(bProfile); await b.SynchronizeMusicAsync(bFolder);
            long uploaded = backend.UploadedAudioBytes, downloaded = backend.DownloadedAudioBytes;

            // Entspricht dem gemeldeten Altstand: manuelle MP3-Revision 3,
            // lokaler Abgleichzähler 0 und eine offene private Kennzeichnung.
            var changed = RampTagCodec.Read(copy, audio)! with { Revision = 3, RampMs = 1968 };
            RampTagCodec.WritePreparedCopy(copy, changed, audio);
            string manifest = Directory.GetFiles(bProfile, "shared-music-*.json").Single(path => !path.EndsWith(".local-exclusions.json"));
            var old = JsonSerializer.Deserialize<Dictionary<string, SharedLocalFile>>(File.ReadAllText(manifest))!;
            old[id] = old[id] with { RampRevision = 0, PrivateRamp = true, PrivateMetadata = true };
            File.WriteAllText(manifest, JsonSerializer.Serialize(old));
            var accepted = await b.SynchronizeMusicAsync(bFolder);
            var shared = (await a.LoadSharedCatalogAsync()).Single().Ramp!;
            Check(accepted.Warnings.Count == 0 && shared is { RampMs: 1968, Revision: 2 }
                && RampTagCodec.Read(copy, audio) == shared,
                "Ramp-Recht überträgt die manuelle Revision 3 trotz altem Abgleichzähler 0 und bestätigt den gemeinsamen Stand in der eigenen MP3");
            AppPaths.UseDataRoot(aProfile); var received = await a.SynchronizeMusicAsync(aFolder);
            Check(received.Warnings.Count == 0 && RampTagCodec.Read(source, audio) == shared
                && backend.UploadedAudioBytes == uploaded && backend.DownloadedAudioBytes == downloaded,
                "Die berechtigte Ramp-Korrektur erreicht vorhandene Bestände ohne Audioübertragung");

            backend.SetMusicAccess("future", false, false, false);
            AppPaths.UseDataRoot(bProfile);
            var privateRamp = shared with { Revision = shared.Revision + 1, RampMs = 2400 };
            RampTagCodec.WritePreparedCopy(copy, privateRamp, audio);
            string privateHash = Sha(copy);
            var local = await b.SynchronizeMusicAsync(bFolder);
            Check(local.Warnings.Count == 0 && Sha(copy) == privateHash && (await b.LoadSharedCatalogAsync()).Single().Ramp == shared,
                "Ohne Ramp-Recht bleibt dieselbe manuelle Änderung ausschließlich lokal und erzeugt keine Rechtewarnung");
            AppPaths.UseDataRoot(aProfile);
            RampTagCodec.WritePreparedCopy(source, shared with { Revision = 3, RampMs = 2200 }, audio);
            await a.SynchronizeMusicAsync(aFolder);
            AppPaths.UseDataRoot(bProfile); await b.SynchronizeMusicAsync(bFolder);
            Check(Sha(copy) == privateHash, "Ein neuer gemeinsamer Stand erhält eine lokale Korrektur ohne Schreibrecht");
            backend.SetMusicAccess("future", false, true, false);
            var granted = await b.SynchronizeMusicAsync(bFolder);
            Check(granted.Warnings.Count == 0 && (await b.LoadSharedCatalogAsync()).Single().Ramp is { RampMs: 2400, Revision: 4 }
                && RampTagCodec.Read(copy, audio) is { RampMs: 2400, Revision: 4 },
                "Nachträglich gesetztes Metadatenrecht überträgt die offene Ramp ohne zusätzliches Veröffentlichungs- oder Audiorecht");
            using var reopened = backend.Repository("future", bProfile);
            string stable = Sha(copy);
            var idle = await reopened.SynchronizeMusicAsync(bFolder);
            Check(idle.Warnings.Count == 0 && idle.Uploaded + idle.Downloaded + idle.MetadataUpdated == 0 && Sha(copy) == stable,
                "Neustart nach Ramp-Bestätigung erzeugt weder erneute Writes noch eine Konfliktschleife");
            Check(!MainWindow.MusicSyncSummary(new(0, 0, [], ["Prüfkonflikt"])).Contains("Auf aktuellem Stand"),
                "Eine tatsächlich offene Warnung behauptet keinen vollständig aktuellen Abgleich");

            AppPaths.UseDataRoot(aProfile); await a.SynchronizeMusicAsync(aFolder);
            AppPaths.UseDataRoot(bProfile);
            RampTagCodec.WritePreparedCopy(copy, RampTagCodec.Read(copy, audio)! with { RampMs = 2800, Revision = 5 }, audio);
            AppPaths.UseDataRoot(aProfile);
            using (var file = new FileStream(source, FileMode.Open, FileAccess.ReadWrite))
            {
                var bounds = Aufbereitung.Audio.Mp3Frames.AudioBounds(file); file.Position = bounds.End - 1;
                int value = file.ReadByte(); file.Position--; file.WriteByte((byte)(value ^ 1));
            }
            await a.SynchronizeMusicAsync(aFolder);
            AppPaths.UseDataRoot(bProfile);
            var incompatible = await b.SynchronizeMusicAsync(bFolder);
            var incompatibleAgain = await b.SynchronizeMusicAsync(bFolder);
            Check(incompatible.Warnings.Count == 1 && !incompatible.RetryNeeded && incompatibleAgain.Warnings.Count == 1
                && !incompatibleAgain.RetryNeeded && (await b.LoadSharedCatalogAsync()).Single().AudioMetadata!.AudioHash != audio,
                "Eine Ramp für alte Audiodaten setzt keine neuere Audiospur zurück und startet auch beim Wiederlauf keinen technischen Wiederholungstimer");
        }
        finally { AppPaths.UseDataRoot(saved); }
    }
}
