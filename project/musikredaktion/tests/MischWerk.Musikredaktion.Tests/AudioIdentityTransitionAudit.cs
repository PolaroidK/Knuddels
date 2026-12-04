using System.IO;
using Aufbereitung;
using MischWerk.Musikredaktion.Services;

internal static partial class Program
{
    // Regulärer Übergang: Eine Taghülle über 64 KiB wird ohne audioMetadata, aber mit
    // audioIdentity gespeichert. Wird das große Cover später entfernt, entscheidet die
    // vorhandene audioIdentity über die Audiospur – ohne Storage-Abruf oder Audio-Upload.
    static async Task AudioIdentityTransitionAuditAsync()
    {
        string saved = AppPaths.DataRoot;
        string root = Path.Combine(_root, "Audioidentität-Übergang"), profile = Path.Combine(root, "Profil"), music = Path.Combine(root, "Musik");
        try
        {
            AppPaths.UseDataRoot(Path.Combine(profile, "Aufbereitung"));
            var backend = new PreviewBackend();
            backend.SetMusicAccess("editor", true, true, true, owner: true);
            string file = TestAudio(music, "Großes Cover", "Testgenerator");
            using (var tags = TagLib.File.Create(file))
            {
                byte[] cover = Enumerable.Range(0, 70000).Select(index => (byte)(index % 251)).ToArray();
                tags.Tag.Pictures = [new TagLib.Picture(new TagLib.ByteVector(cover)) { MimeType = "image/png", Type = TagLib.PictureType.FrontCover }];
                tags.Save();
            }
            using var repository = backend.Repository("editor", profile);
            var first = await repository.SynchronizeMusicAsync(music);
            var entry = first.Catalog.Single();
            Check(first.Uploaded == 1 && entry.AudioMetadata is null && entry.AudioIdentitySha256.Length == 64,
                "Eine Taghülle über 64 KiB wird ohne audioMetadata, aber mit gebundener audioIdentity gespeichert");

            using (var tags = TagLib.File.Create(file)) { tags.Tag.Pictures = []; tags.Save(); }
            long uploaded = Interlocked.Read(ref backend.UploadedAudioBytes), downloaded = Interlocked.Read(ref backend.DownloadedAudioBytes);
            int storageReads = backend.Requests.Count(request => request.StartsWith("GET firebasestorage.googleapis.com", StringComparison.Ordinal));
            var second = await repository.SynchronizeMusicAsync(music);
            var updated = second.Catalog.Single();
            Check(second.Uploaded == 0 && second.Warnings.Count == 0 && Interlocked.Read(ref backend.UploadedAudioBytes) == uploaded
                && Interlocked.Read(ref backend.DownloadedAudioBytes) == downloaded
                && backend.Requests.Count(request => request.StartsWith("GET firebasestorage.googleapis.com", StringComparison.Ordinal)) == storageReads,
                "Nach Entfernen des großen Covers entscheidet die audioIdentity ohne Storage-Abruf und ohne Audio-Upload");
            Check(updated.DocumentId == entry.DocumentId && updated.AudioIdentitySha256 == entry.AudioIdentitySha256
                && SharedAudioMetadata.AudioIdentity(file, CancellationToken.None) == entry.AudioIdentitySha256,
                "Der Übergang auf eine kleine Taghülle behält Titelkennung und gemeinsame Audiospur");
        }
        finally { AppPaths.UseDataRoot(saved); }
    }
}
