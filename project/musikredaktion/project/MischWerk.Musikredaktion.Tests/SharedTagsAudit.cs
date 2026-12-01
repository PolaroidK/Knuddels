using System.IO;
using Aufbereitung;
using MischWerk.Musikredaktion.Services;

internal static partial class Program
{
    static async Task SharedTagsAuditAsync()
    {
        string saved = AppPaths.DataRoot;
        try
        {
            var backend = new PreviewBackend();
            string root = Path.Combine(_root, "Große-Cover-Tagpatch"), aFolder = Path.Combine(root, "A"), bFolder = Path.Combine(root, "B");
            string aProfile = Path.Combine(root, "Profil-A"), bProfile = Path.Combine(root, "Profil-B");
            AppPaths.UseDataRoot(aProfile);
            string source = TestAudio(aFolder, "Großes Cover", "Testgenerator");
            using (var tags = TagLib.File.Create(source))
            {
                tags.Tag.Album = "Vorhandenes Album";
                tags.Tag.Pictures = [new TagLib.Picture(new TagLib.ByteVector(new byte[70000])) { MimeType = "image/png", Type = TagLib.PictureType.FrontCover }];
                TagLib.Id3v2.UserTextInformationFrame.Get((TagLib.Id3v2.Tag)tags.GetTag(TagLib.TagTypes.Id3v2, true), "FREMDES_FELD", true).Text = ["Erhalten"];
                tags.Save();
            }
            using var a = backend.Repository("editor", aProfile); using var b = backend.Repository("future", bProfile);
            var first = await a.SynchronizeMusicAsync(aFolder); string id = first.Catalog.Single().DocumentId;
            AppPaths.UseDataRoot(bProfile); await b.SynchronizeMusicAsync(bFolder); string copy = Directory.GetFiles(bFolder, "*.mp3").Single();
            long up = backend.UploadedAudioBytes, down = backend.DownloadedAudioBytes;
            AppPaths.UseDataRoot(aProfile);
            using (var tags = TagLib.File.Create(source)) { tags.Tag.Title = "Gezielt korrigiert"; tags.Tag.Genres = ["Funk"]; tags.Tag.Year = 1988; tags.Save(); }
            var track = Cleaner.Read(source); track.MetadataReviewed = true;
            ProcessingCache.Current.Remember(ProcessingStamp.From(track, track.OriginalHash, false) with { CleanRevision = 0 });
            var changed = await a.SynchronizeMusicAsync(aFolder);
            Check(changed.MetadataUpdated == 1 && changed.Uploaded == 0 && changed.Warnings.Count == 0 && changed.Catalog.Single().Tags is { Revision: 1 },
                "Großcover: gezielte Musikdaten und Bestätigung werden als eigener gebundener Patch gespeichert");
            AppPaths.UseDataRoot(bProfile); var received = await b.SynchronizeMusicAsync(bFolder);
            using (var tags = TagLib.File.Create(copy))
                Check(tags.Tag.Title == "Gezielt korrigiert" && tags.Tag.Genres.SequenceEqual(["Funk"]) && tags.Tag.Year == 1988
                    && tags.Tag.Album == "Vorhandenes Album" && tags.Tag.Pictures.Single().Data.Count == 70000
                    && TagLib.Id3v2.UserTextInformationFrame.Get((TagLib.Id3v2.Tag)tags.GetTag(TagLib.TagTypes.Id3v2, false), "FREMDES_FELD", false).Text.Single() == "Erhalten",
                    "Großcover: Empfänger ändert nur die vier Angaben und erhält Album, Cover und fremde Frames");
            Check(received.Downloaded == 0 && backend.UploadedAudioBytes == up && backend.DownloadedAudioBytes == down && Cleaner.Read(copy).MetadataReviewed,
                "Großcover: Bestätigung erreicht den zweiten Cache ohne Audioübertragung oder erfundenen Gain");
            string stableHash = Sha(copy);
            using (var locked = new FileStream(copy, FileMode.Open, FileAccess.Read, FileShare.None))
            {
                var idle = await b.SynchronizeMusicAsync(bFolder, verifyContent: false);
                Check(idle.Uploaded + idle.Downloaded + idle.MetadataUpdated == 0 && idle.Warnings.Count == 0,
                    "Großcover: unveränderte gepatchte Kopie wird beim Änderungslauf nicht erneut geöffnet");
            }
            Check(Sha(copy) == stableHash, "Großcover: ruhiger Wiederlauf erhält den vollständigen Dateihash");
            File.Move(copy, Path.Combine(root, "Lokal entfernt.mp3"));
            var restored = await b.SynchronizeMusicAsync(bFolder, requestedDownloadIds: new HashSet<string> { id });
            using (var tags = TagLib.File.Create(copy))
                Check(restored.Downloaded == 1 && restored.Warnings.Count == 0 && Sha(copy) == stableHash
                    && tags.Tag.Title == "Gezielt korrigiert" && tags.Tag.Genres.SequenceEqual(["Funk"]) && tags.Tag.Year == 1988
                    && tags.Tag.Album == "Vorhandenes Album" && tags.Tag.Pictures.Single().Data.Count == 70000 && Cleaner.Read(copy).MetadataReviewed,
                    "Großcover: Wiederherstellen verbindet alte Storage-Datei und aktuelle Cloud-Tags einschließlich Prüfbestätigung");
            AppPaths.UseDataRoot(aProfile);
            using (var tags = TagLib.File.Create(source)) { tags.Tag.Genres = ["Pop"]; tags.Save(); }
            var newer = await a.SynchronizeMusicAsync(aFolder);
            AppPaths.UseDataRoot(bProfile);
            using (var tags = TagLib.File.Create(copy)) { tags.Tag.Genres = ["Rock"]; tags.Save(); }
            string localHash = Sha(copy);
            var conflict = await b.SynchronizeMusicAsync(bFolder);
            Check(newer.Catalog.Single().Tags?.Revision == 2 && conflict.Warnings.Count == 0 && Sha(copy) == localHash
                && (await b.LoadSharedCatalogAsync()).Single().Tags is { Revision: 3 } accepted && accepted.Values.Genres!.SequenceEqual(["Rock"]),
                "Großcover: eine lokale Korrektur mit Metadatenrecht wird auf die aktuelle gemeinsame Revision übertragen");
            var repeatedConflict = await b.SynchronizeMusicAsync(bFolder);
            Check(repeatedConflict.Uploaded == 0 && repeatedConflict.MetadataUpdated == 0 && repeatedConflict.Warnings.Count == 0
                && Sha(copy) == localHash && (await b.LoadSharedCatalogAsync()).Single().Tags!.Revision == 3,
                "Großcover: eine bestätigte berechtigte Korrektur bleibt ohne erneute Writes oder Konfliktschleife ruhig");
        }
        finally { AppPaths.UseDataRoot(saved); }
    }
}
