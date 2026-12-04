using System.IO;
using Aufbereitung;
using MischWerk.Musikredaktion.Services;

internal static partial class Program
{
    static async Task SharedRestoreAuditAsync()
    {
        string savedRoot = AppPaths.DataRoot;
        try
        {
            var backend = new PreviewBackend();
            backend.SetMusicAccess("future", false, false, false);
            string root = Path.Combine(_root, "Cloud-Wiederherstellung"), sourceFolder = Path.Combine(root, "Quelle"), folder = Path.Combine(root, "Empfang");
            string sourceProfile = Path.Combine(root, "Quellprofil"), profile = Path.Combine(root, "Empfangsprofil");
            AppPaths.UseDataRoot(sourceProfile);
            string source = TestAudio(sourceFolder, "Ursprünglicher Titel", "Ursprünglicher Künstler", "Pop", 2001);
            TestAudio(sourceFolder, "Zweiter Titel", "Testgenerator");
            using var publisher = backend.Repository("editor", sourceProfile);
            var first = await publisher.SynchronizeMusicAsync(sourceFolder);
            string id = first.Catalog.Single(entry => entry.Title == "Ursprünglicher Titel").DocumentId;
            AppPaths.UseDataRoot(profile);
            using (var receiver = backend.Repository("future", profile)) await receiver.SynchronizeMusicAsync(folder);
            string outside = Path.Combine(root, "Entfernte-Dateien"); Directory.CreateDirectory(outside);
            foreach (string file in Directory.GetFiles(folder, "*.mp3")) File.Move(file, Path.Combine(outside, Path.GetFileName(file)));
            using var restarted = backend.Repository("future", profile);
            var excluded = await restarted.SynchronizeMusicAsync(folder);
            Check(excluded.Downloaded == 0 && excluded.LocallyExcluded == 2, "Ein Neustart respektiert lokale Entfernungen weiterhin im automatischen Abgleich");

            AppPaths.UseDataRoot(sourceProfile);
            using (var tags = TagLib.File.Create(source))
            {
                tags.Tag.Title = "Aktueller Titel"; tags.Tag.Performers = ["Aktueller Künstler"];
                tags.Tag.Genres = ["Funk", "Soul"]; tags.Tag.Year = 1987;
                tags.Tag.Album = "Aktuelles Album"; tags.Tag.Comment = "Nachträglicher Cloud-Kommentar";
                tags.Tag.Track = 7; tags.Save();
            }
            var track = Cleaner.Read(source);
            ProcessingCache.Current.Remember(ProcessingStamp.From(track, track.OriginalHash, false) with { MetadataReviewed = true });
            var updated = await publisher.SynchronizeMusicAsync(sourceFolder);
            Check(updated.Uploaded == 0 && updated.MetadataUpdated == 1 && updated.Catalog.Count == 2, "Nachträglich geänderte Cloud-Tags behalten Kennung und Audiodatei");
            AppPaths.UseDataRoot(profile);
            var selected = await restarted.SynchronizeMusicAsync(folder, requestedDownloadIds: new HashSet<string> { id });
            string copy = Directory.GetFiles(folder, "*.mp3").Single();
            using (var tags = TagLib.File.Create(copy))
                Check(selected.Downloaded == 1 && selected.LocallyExcluded == 1 && selected.Warnings.Count == 0
                    && tags.Tag.Title == "Aktueller Titel" && tags.Tag.Performers.Single() == "Aktueller Künstler"
                    && tags.Tag.Genres.SequenceEqual(["Funk", "Soul"]) && tags.Tag.Year == 1987
                    && tags.Tag.Album == "Aktuelles Album" && tags.Tag.Comment == "Nachträglicher Cloud-Kommentar" && tags.Tag.Track == 7
                    && Cleaner.Read(copy).MetadataReviewed,
                    "Gezieltes Wiederherstellen liefert sämtliche aktuellen Cloud-Tags und die Prüfbestätigung auch ohne Schreibrechte");
            string stableHash = Sha(copy);
            var all = await restarted.SynchronizeMusicAsync(folder, restoreMissingDownloads: true);
            Check(all.Downloaded == 1 && all.LocallyExcluded == 0 && Directory.GetFiles(folder, "*.mp3").Length == 2
                && Sha(copy) == stableHash && all.Uploaded == 0 && all.Warnings.Count == 0,
                "Bewusstes Synchronisieren holt alle übrigen fehlenden Titel zurück und erhält vorhandene aktuelle Dateien ohne Dubletten");
            var idle = await restarted.SynchronizeMusicAsync(folder, restoreMissingDownloads: true);
            Check(idle.Downloaded + idle.Uploaded + idle.MetadataUpdated == 0 && idle.Warnings.Count == 0,
                "Erneutes Wiederherstellen ist ohne Änderungen und zusätzliche Übertragungen abgeschlossen");

            File.Move(copy, Path.Combine(outside, "Erneut entfernt.mp3"));
            backend.CorruptDownloads = true;
            var failed = await restarted.SynchronizeMusicAsync(folder, requestedDownloadIds: new HashSet<string> { id });
            Check(failed.Downloaded == 0 && failed.RetryNeeded && failed.Warnings.Count > 0 && !File.Exists(copy),
                "Ein beschädigter Wiederherstellungsdownload bleibt als Fehler erkennbar und wird nicht als Datei übernommen");
            backend.CorruptDownloads = false;
            var retry = await restarted.SynchronizeMusicAsync(folder, requestedDownloadIds: new HashSet<string> { id });
            Check(retry.Downloaded == 1 && retry.LocallyExcluded == 0 && retry.Warnings.Count == 0 && Sha(copy) == stableHash,
                "Wiederholen nach einem Downloadfehler stellt die aktuelle Fassung vollständig wieder her");
        }
        finally { AppPaths.UseDataRoot(savedRoot); }
    }
}
