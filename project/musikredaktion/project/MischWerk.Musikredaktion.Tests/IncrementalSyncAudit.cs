using System.IO;
using Aufbereitung;
using MischWerk.Musikredaktion.Services;

internal static partial class Program
{
    sealed class SyncProgressCapture : IProgress<SharedMusicSyncProgress>
    {
        internal readonly List<SharedMusicSyncProgress> Updates = [];
        public void Report(SharedMusicSyncProgress value) => Updates.Add(value);
        internal int LocalTotal => Updates.Max(value => value.LocalTotal);
    }

    static async Task IncrementalSyncAuditAsync()
    {
        string root = Path.Combine(_root, "Inkrementeller Musikabgleich"), music = Path.Combine(root, "Musik"), profile = Path.Combine(root, "Profil");
        var backend = new PreviewBackend();
        backend.SetMusicAccess("editor", true, true, true, owner: true);
        string first = TestAudio(music, "Bekannter Titel", "Testgenerator");
        string neighbor = TestAudio(music, "Unveränderter Nachbar", "Testgenerator");
        using var repository = backend.Repository("editor", profile);
        var initial = await repository.SynchronizeMusicAsync(music, verifyContent: false);
        Check(initial.Uploaded == 2 && initial.Warnings.Count == 0, "Neue Dateien werden auch ohne erzwungene Vollprüfung veröffentlicht");
        var unchangedProgress = new SyncProgressCapture();
        using (var locked = new FileStream(neighbor, FileMode.Open, FileAccess.Read, FileShare.None))
        {
            var unchanged = await repository.SynchronizeMusicAsync(music, verifyContent: false, progress: unchangedProgress);
            Check(unchangedProgress.LocalTotal == 0 && unchanged.Warnings.Count == 0,
                "Bekannte unveränderte Titel werden weder erneut lokal geprüft noch geöffnet");
        }
        string pending = TestAudio(music, "Noch nicht bestätigt", "Testgenerator");
        backend.RejectSharedAudioConfirmation = true;
        var failedProgress = new SyncProgressCapture();
        var failed = await repository.SynchronizeMusicAsync(music, verifyContent: false, progress: failedProgress);
        Check(failed.Uploaded == 0 && failed.Warnings.Count == 1 && failedProgress.LocalTotal == 1 && File.Exists(pending),
            "Eine 409-Ablehnung nach dem Upload erhält die neue Datei und betrifft nur deren Übertragung");
        using (var locked = new FileStream(neighbor, FileMode.Open, FileAccess.Read, FileShare.None))
        using (var restarted = backend.Repository("editor", profile))
        {
            var retryProgress = new SyncProgressCapture();
            var retry = await restarted.SynchronizeMusicAsync(music, verifyContent: false, progress: retryProgress);
            Check(retryProgress.LocalTotal == 1 && retry.Warnings.Count == 1,
                "Auch nach Neustart wiederholt ein fehlgeschlagener Upload nur den offenen Titel statt des Vollbestands");
            backend.RejectSharedAudioConfirmation = false;
            var recovered = await restarted.SynchronizeMusicAsync(music, verifyContent: false);
            Check(recovered.Uploaded == 1 && recovered.Warnings.Count == 0 && recovered.Catalog.Count == 3,
                "Nach Behebung des Dienstfehlers wird die offene Datei ohne erneute Prüfung der Nachbartitel bestätigt");
        }
        using var replica = backend.Repository("future", Path.Combine(root, "Empfängerprofil"));
        backend.SetMusicAccess("future", false, false, false);
        string received = Path.Combine(root, "Empfänger");
        var reception = await replica.SynchronizeMusicAsync(received, verifyContent: false);
        Check(reception.Downloaded == 3 && reception.Warnings.Count == 0 && Directory.GetFiles(received, "*.mp3").Length == 3,
            "Ein aktives Konto ohne die drei Musik-Schreibfreigaben empfängt sämtliche gemeinsamen Titel");
        DateTime before = File.GetLastWriteTimeUtc(first);
        using (var tags = TagLib.File.Create(first)) { tags.Tag.Title = "Geänderte Angabe"; tags.Save(); }
        File.SetLastWriteTimeUtc(first, before);
        var changedProgress = new SyncProgressCapture();
        var changed = await repository.SynchronizeMusicAsync(music, verifyContent: false, progress: changedProgress,
            changedLocalPaths: new HashSet<string>([first], StringComparer.OrdinalIgnoreCase));
        Check(changedProgress.LocalTotal == 1 && changed.MetadataUpdated == 1 && changed.Uploaded == 0 && changed.Warnings.Count == 0,
            "Eine echte Dateimeldung prüft ihren Titel trotz erhaltenem Datum ohne erneuten Audioupload");

        string working = Path.Combine(music, ".Aufbereitung-0123456789abcdef.mp3.stage.mp3");
        File.Copy(first, working);
        string workHash = Sha(working);
        var temporaryProgress = new SyncProgressCapture();
        await repository.SynchronizeMusicAsync(music, verifyContent: false, progress: temporaryProgress);
        Check(temporaryProgress.LocalTotal == 0 && SharedMusicFiles.Enumerate(music).Length == 3
            && File.Exists(working) && Sha(working) == workHash,
            "Temporäre Aufbereitungsdateien werden weder gezählt noch synchronisiert oder gelöscht");
        string data = Path.Combine(root, "Prüfliste");
        using (var queue = new LibraryReviewQueue(music, data, "isoliert", null))
        {
            await queue.RefreshFilesAsync([first, working]);
            Check(queue.Total == 1 && queue.Entries.Single().RelativePath == Path.GetFileName(first),
                "Die Bibliotheksprüfung nimmt temporäre MP3-Arbeitskopien nicht als Titel auf");
        }
        var store = new LibraryReviewStore(Directory.GetFiles(data, "*.json").Single());
        var saved = store.Load()!;
        store.Save(saved with { Entries = [.. saved.Entries, new(100, Path.GetFileName(working), "Veralteter Arbeitseintrag")] });
        using var reopened = new LibraryReviewQueue(music, data, "isoliert", null);
        Check(reopened.Total == 1 && File.Exists(working) && Sha(working) == workHash,
            "Gespeicherte alte Arbeitseinträge verschwinden aus der Prüfliste; die zugehörigen Dateien bleiben geschützt");
    }
}
