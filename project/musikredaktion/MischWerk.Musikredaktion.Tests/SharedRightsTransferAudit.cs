using System.IO;
using Aufbereitung;
using Aufbereitung.Audio;
using MischWerk.Musikredaktion.Services;

internal static partial class Program
{
    static async Task SharedRightsTransferAuditAsync()
    {
        string saved = AppPaths.DataRoot;
        try
        {
            foreach (bool editAudio in new[] { false, true })
            {
                var backend = new PreviewBackend();
                string root = Path.Combine(_root, editAudio ? "Audiofreigabe-Übernahme" : "Metadatenfreigabe-Übernahme");
                string aFolder = Path.Combine(root, "A"), bFolder = Path.Combine(root, "B"), aProfile = Path.Combine(root, "Profil-A"), bProfile = Path.Combine(root, "Profil-B");
                AppPaths.UseDataRoot(aProfile);
                string source = TestAudio(aFolder, "Rechte übertragen Änderungen", "Testgenerator");
                using var a = backend.Repository("editor", aProfile); using var b = backend.Repository("future", bProfile);
                string id = (await a.SynchronizeMusicAsync(aFolder)).Catalog.Single().DocumentId;
                AppPaths.UseDataRoot(bProfile); await b.SynchronizeMusicAsync(bFolder);
                string copy = Directory.GetFiles(bFolder, "*.mp3").Single();
                backend.SetMusicAccess("future", false, false, false);
                static void ChangeAudio(string path, int offset)
                {
                    using var file = new FileStream(path, FileMode.Open, FileAccess.ReadWrite);
                    var bounds = Mp3Frames.AudioBounds(file); file.Position = bounds.End - offset;
                    int value = file.ReadByte(); file.Position--; file.WriteByte((byte)(value ^ 1));
                }
                if (editAudio) ChangeAudio(copy, 1);
                else using (var tags = TagLib.File.Create(copy)) { tags.Tag.Genres = ["Rock"]; tags.Save(); }
                string localHash = Sha(copy);
                var privateResult = await b.SynchronizeMusicAsync(bFolder);
                Check(privateResult.Warnings.Count == 0 && Sha(copy) == localHash && privateResult.Uploaded + privateResult.MetadataUpdated == 0,
                    (editAudio ? "Audio" : "Metadaten") + ": fehlendes Recht erhält die Änderung ausschließlich lokal");
                AppPaths.UseDataRoot(aProfile);
                if (editAudio) ChangeAudio(source, 2);
                else using (var tags = TagLib.File.Create(source)) { tags.Tag.Genres = ["Pop"]; tags.Save(); }
                await a.SynchronizeMusicAsync(aFolder);
                AppPaths.UseDataRoot(bProfile);
                backend.SetMusicAccess("future", false, !editAudio, editAudio);
                var accepted = await b.SynchronizeMusicAsync(bFolder);
                var common = (await b.LoadSharedCatalogAsync()).Single();
                Check(accepted.Warnings.Count == 0 && common.DocumentId == id
                    && (editAudio ? common.AudioMetadata!.AudioHash == SharedAudioMetadata.AudioIdentity(copy, CancellationToken.None)
                        : common.Tags?.Values.Genres?.SequenceEqual(["Rock"]) == true || accepted.MetadataUpdated > 0),
                    (editAudio ? "Audio" : "Metadaten") + ": das einzeln gesetzte Recht überträgt die offene Änderung trotz inzwischen neuerem gemeinsamen Stand");
                AppPaths.UseDataRoot(aProfile); var received = await a.SynchronizeMusicAsync(aFolder);
                using (var tags = TagLib.File.Create(source))
                    Check(received.Warnings.Count == 0 && (editAudio
                        ? SharedAudioMetadata.AudioIdentity(source, CancellationToken.None) == SharedAudioMetadata.AudioIdentity(copy, CancellationToken.None)
                        : tags.Tag.Genres.SequenceEqual(["Rock"])),
                        (editAudio ? "Audio" : "Metadaten") + ": die berechtigte Änderung erreicht den bestehenden anderen Bestand");
            }
        }
        finally { AppPaths.UseDataRoot(saved); }
    }
}
