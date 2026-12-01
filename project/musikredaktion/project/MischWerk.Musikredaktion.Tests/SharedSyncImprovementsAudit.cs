using System.IO;
using Aufbereitung;
using MischWerk.Musikredaktion.Services;

internal static partial class Program
{
    static void AddManualTestRamp(string path)
    {
        var basis = RampFileStore.Read(path, CancellationToken.None);
        var ramp = RampFileStore.Automatic(basis, new("estimated", 500, 2000, 2000, 0)) with
        { State = "corrected", Origin = "manual", Method = "manual", ModelSha256 = null, AnalysisVersion = "manual-v1", UncertaintyMs = 0 };
        if (!Task.Run(() => RampFileStore.Apply(basis, ramp, CancellationToken.None)).GetAwaiter().GetResult()) throw new Exception("Synthetische Ramp konnte nicht gespeichert werden.");
    }

    static async Task SharedSyncImprovementsAuditAsync()
    {
        await SharedRenameOnlyAuditAsync();
        await SharedSafeStopAuditAsync(false);
        await SharedSafeStopAuditAsync(true);
        await SharedTargetedRetryAuditAsync();
        await SharedSyncJournalAuditAsync();
    }

    static async Task SharedRenameOnlyAuditAsync()
    {
        string root = Path.Combine(_root, "Reines-Umbenennen"), aFolder = Path.Combine(root, "A"), bFolder = Path.Combine(root, "B");
        var backend = new PreviewBackend(); backend.SetMusicAccess("future", false, false, false);
        using var a = backend.Repository("editor", Path.Combine(root, "Profil-A"));
        using var b = backend.Repository("future", Path.Combine(root, "Profil-B"));
        string source = TestAudio(aFolder, "Name bleibt als Tag", "Testgenerator", "Soul", 1987);
        using (var tags = TagLib.File.Create(source)) { tags.Tag.Album = "Geschütztes Album"; tags.Tag.Comment = "Geschützter Kommentar"; tags.Save(); }
        var track = Cleaner.Read(source);
        ProcessingCache.Current.Remember(ProcessingStamp.From(track, track.OriginalHash, false) with { MetadataReviewed = true });
        AddManualTestRamp(source);
        var first = await a.SynchronizeMusicAsync(aFolder);
        string id = first.Catalog.Single().DocumentId;
        await b.SynchronizeMusicAsync(bFolder);
        string copy = Directory.GetFiles(bFolder, "*.mp3").Single();
        string hash = Sha(copy), audio = SharedAudioMetadata.AudioIdentity(copy, CancellationToken.None)!;
        var ramp = RampTagCodec.Read(copy, audio)!;
        DateTime added = first.Catalog.Single().AddedAt;
        long up = backend.UploadedAudioBytes, down = backend.DownloadedAudioBytes;
        string renamed = Path.Combine(aFolder, "Neuer Unterordner", "Neuer Dateiname.mp3");
        Directory.CreateDirectory(Path.GetDirectoryName(renamed)!); File.Move(source, renamed);
        var sent = await a.SynchronizeMusicAsync(aFolder, verifyContent: false);
        var received = await b.SynchronizeMusicAsync(bFolder, verifyContent: false);
        string renamedCopy = Path.Combine(bFolder, "Neuer Unterordner", "Neuer Dateiname.mp3");
        Check(sent.Catalog.Single().DocumentId == id && received.Catalog.Single().AddedAt == added && received.MetadataUpdated > 0
            && File.Exists(renamedCopy) && !File.Exists(copy) && Sha(renamedCopy) == hash,
            "Reines Umbenennen und Verschieben erreicht den Empfänger unter derselben Kennung ohne Änderung der vollständigen Datei");
        Check(backend.UploadedAudioBytes == up && backend.DownloadedAudioBytes == down && RampTagCodec.Read(renamedCopy, audio) == ramp && Cleaner.Read(renamedCopy).MetadataReviewed,
            "Umbenennen erhält Tags, manuelle Ramp und Prüfbestätigung ohne Audioübertragung");
        using (var tags = TagLib.File.Create(renamedCopy))
            Check(tags.Tag.Title == "Name bleibt als Tag" && tags.Tag.Album == "Geschütztes Album" && tags.Tag.Comment == "Geschützter Kommentar"
                && tags.Tag.Year == 1987 && tags.Tag.Genres.SequenceEqual(["Soul"]), "Auch Album, Kommentar, Jahr und Genre bleiben beim reinen Umbenennen unverändert");

        string caseName = Path.Combine(Path.GetDirectoryName(renamed)!, "neuer dateiname.mp3"); File.Move(renamed, caseName);
        await a.SynchronizeMusicAsync(aFolder, verifyContent: false); await b.SynchronizeMusicAsync(bFolder, verifyContent: false);
        string actual = Directory.GetFiles(Path.Combine(bFolder, "Neuer Unterordner"), "*.mp3").Single();
        Check(Path.GetFileName(actual) == "neuer dateiname.mp3" && Sha(actual) == hash, "Auch ausschließlich geänderte Groß-/Kleinschreibung des Dateinamens wird übernommen");

        string lockedName = Path.Combine(aFolder, "Nach Dateisperre.mp3"); File.Move(caseName, lockedName);
        await a.SynchronizeMusicAsync(aFolder, verifyContent: false);
        using (var locked = new FileStream(actual, FileMode.Open, FileAccess.Read, FileShare.Read))
        {
            var failed = await b.SynchronizeMusicAsync(bFolder);
            Check(failed.Issues is { Count: >= 1 } && File.Exists(actual) && !File.Exists(Path.Combine(bFolder, "Nach Dateisperre.mp3")),
                "Eine gesperrte Umbenennungsquelle bleibt erhalten und erhält einen konkreten Fehler statt einer Teilumbenennung");
        }
        var recovered = await b.SynchronizeMusicAsync(bFolder, verifyContent: false,
            retrySelection: new(new HashSet<string>(StringComparer.OrdinalIgnoreCase) { actual }, new HashSet<string>()));
        string recoveredName = Path.Combine(bFolder, "Nach Dateisperre.mp3");
        Check(recovered.Warnings.Count == 0 && File.Exists(recoveredName) && Sha(recoveredName) == hash
            && (await a.LoadSharedCatalogAsync()).Single().DownloadFileName == "Nach Dateisperre.mp3",
            "Gezieltes Wiederholen nach einer Dateisperre übernimmt den aktuellen Namen ohne alte Tags oder Dateinamen zurückzuschreiben");
        actual = recoveredName; caseName = lockedName;

        string blocked = Path.Combine(aFolder, "Kollisionsziel.mp3"); File.Move(caseName, blocked);
        string foreign = Path.Combine(bFolder, "Kollisionsziel.mp3"); File.WriteAllText(foreign, "Geschützte fremde lokale Datei");
        string foreignHash = Sha(foreign);
        await a.SynchronizeMusicAsync(aFolder, verifyContent: false);
        var collision = await b.SynchronizeMusicAsync(bFolder, verifyContent: false);
        string safeCopy = Directory.GetFiles(bFolder, "Kollisionsziel (*).mp3").Single();
        Check(Sha(foreign) == foreignHash && Sha(safeCopy) == hash && !File.Exists(actual) && collision.Catalog.Any(entry => entry.DocumentId == id),
            "Ein belegtes Umbenennungsziel wird nicht überschrieben; der gemeinsame Titel erhält einen sicheren Namen ohne Inhaltsverlust");
        using var reopened = backend.Repository("future", Path.Combine(root, "Profil-B"));
        await reopened.SynchronizeMusicAsync(bFolder, verifyContent: false);
        Check(Directory.GetFiles(bFolder, "Kollisionsziel (*).mp3").Length == 1 && Sha(safeCopy) == hash && Sha(foreign) == foreignHash,
            "Der sichere Kollisionsname bleibt nach Neustart stabil und erzeugt keine weiteren Kopien");
    }

    static async Task SharedSafeStopAuditAsync(bool uploading)
    {
        string root = Path.Combine(_root, uploading ? "Sicherer-Uploadstopp" : "Sicherer-Downloadstopp");
        string source = Path.Combine(root, "Quelle"), target = Path.Combine(root, "Empfang");
        var backend = new PreviewBackend();
        for (int i = 0; i < 7; i++)
        {
            string file = TestAudio(source, "Sicherer Titel " + i, "Testgenerator", "Funk", 1987);
            AddManualTestRamp(file);
        }
        using var publisher = backend.Repository("editor", Path.Combine(root, "Profil-A"));
        using var receiver = backend.Repository("future", Path.Combine(root, "Profil-B"));
        if (!uploading) await publisher.SynchronizeMusicAsync(source);
        var control = new SharedMusicSyncControl();
        var started = new TaskCompletionSource(TaskCreationOptions.RunContinuationsAsynchronously);
        var release = new TaskCompletionSource(TaskCreationOptions.RunContinuationsAsynchronously);
        int count = 0;
        backend.BeforeStorageTransfer = _ =>
        {
            if (Interlocked.Increment(ref count) == 3) started.TrySetResult();
            return release.Task;
        };
        var run = uploading ? publisher.SynchronizeMusicAsync(source, control: control) : receiver.SynchronizeMusicAsync(target, control: control);
        await started.Task.WaitAsync(TimeSpan.FromSeconds(20));
        control.Pause(); release.TrySetResult();
        var paused = await run;
        Check(paused.Interruption == SharedMusicInterruption.Paused && paused.Warnings.Count == 0
            && (uploading ? paused.Uploaded : paused.Downloaded) == 3 && count == 3,
            (uploading ? "Upload" : "Download") + ": Pause schließt genau die drei laufenden Titel vollständig ab und beginnt keine weiteren");
        Check(Directory.GetFiles(source, "*.mp3").Length == 7 && !Directory.EnumerateFiles(root, "*.mischwerk-tmp", SearchOption.AllDirectories).Any(),
            "Pause erhält sämtliche Quellen und hinterlässt keine halbfertigen Arbeitsdateien");
        backend.BeforeStorageTransfer = null;
        using var restarted = backend.Repository(uploading ? "editor" : "future", Path.Combine(root, uploading ? "Profil-A" : "Profil-B"));
        var rest = await restarted.SynchronizeMusicAsync(uploading ? source : target, verifyContent: false);
        Check((uploading ? rest.Uploaded : rest.Downloaded) == 4 && rest.Catalog.Count == 7 && rest.Warnings.Count == 0,
            (uploading ? "Upload" : "Download") + ": Neustart setzt genau die vier übrigen Titel ohne doppelte Veröffentlichungen fort");
        if (uploading) await receiver.SynchronizeMusicAsync(target);
        foreach (string file in Directory.GetFiles(target, "*.mp3"))
        {
            string audio = SharedAudioMetadata.AudioIdentity(file, CancellationToken.None)!;
            using var tags = TagLib.File.Create(file);
            Check(RampTagCodec.Read(file, audio) is { Origin: "manual", RampMs: 500 } && tags.Tag.Year == 1987 && tags.Tag.Genres.SequenceEqual(["Funk"]),
                "Wiederaufgenommener Titel enthält vollständige Tags und die manuelle Ramp");
        }
        var stopped = new SharedMusicSyncControl(); stopped.Stop();
        long before = backend.UploadedAudioBytes + backend.DownloadedAudioBytes;
        var idleStop = await restarted.SynchronizeMusicAsync(uploading ? source : target, control: stopped);
        Check(idleStop.Interruption == SharedMusicInterruption.Stopped && idleStop.Uploaded + idleStop.Downloaded == 0
            && backend.UploadedAudioBytes + backend.DownloadedAudioBytes == before, "Ein vor Beginn abgebrochener Abgleich überträgt keine Dateien und entfernt keine Titel");
    }

    static async Task SharedTargetedRetryAuditAsync()
    {
        string root = Path.Combine(_root, "Gezielte-Fehlerwiederholung"), source = Path.Combine(root, "Quelle"), target = Path.Combine(root, "Empfang");
        var backend = new PreviewBackend();
        for (int i = 0; i < 3; i++) TestAudio(source, "Fehlerfall " + i, "Testgenerator");
        using var publisher = backend.Repository("editor", Path.Combine(root, "Profil-A"));
        var published = await publisher.SynchronizeMusicAsync(source);
        using var receiver = backend.Repository("future", Path.Combine(root, "Profil-B"));
        backend.CorruptDownloads = true;
        var failed = await receiver.SynchronizeMusicAsync(target);
        Check(failed.Issues is { Count: 3 } && failed.Issues.Select(issue => issue.DocumentId).Distinct().Count() == 3 && failed.Downloaded == 0,
            "Alle fehlgeschlagenen Titel erhalten eigene Ursachen und stabile Kennungen statt nur einer ersten Warnung");
        string id = published.Catalog[0].DocumentId;
        backend.CorruptDownloads = false;
        backend.BeforeStorageTransfer = _ => Task.FromException(new TaskCanceledException("Synthetic request timed out"));
        var timeout = await receiver.SynchronizeMusicAsync(target);
        Check(timeout.Issues is { Count: 3 } && timeout.Issues.All(issue => issue.ConnectionFailure && issue.Message.Contains("zu lange gedauert"))
            && !Directory.GetFiles(target, "*.mp3").Any(), "Zeitüberschreitungen bleiben je Titel als deutsche wiederholbare Fehler sichtbar und erzeugen keine beschädigten Dateien");
        backend.BeforeStorageTransfer = null;
        var selection = new SharedMusicRetrySelection(new HashSet<string>(), new HashSet<string> { id });
        int downloads = backend.Downloads;
        var retry = await receiver.SynchronizeMusicAsync(target, verifyContent: false, retrySelection: selection, requestedDownloadIds: selection.DownloadIds);
        Check(retry.Downloaded == 1 && backend.Downloads == downloads + 1 && Directory.GetFiles(target, "*.mp3").Length == 1
            && retry.Issues is { Count: 0 } && retry.ResolvedIssueKeys!.SetEquals(new HashSet<string> { "remote:" + id }),
            "Die gezielte Wiederholung lädt ausschließlich den gewählten Fehlertitel und bestätigt nur dessen Erledigung");
    }

    static async Task SharedSyncJournalAuditAsync()
    {
        string root = Path.Combine(_root, "Geschützter-Abgleichbedienstand"); Directory.CreateDirectory(root);
        string path = Path.Combine(root, "music-sync-status.json");
        var journal = new SharedMusicSyncJournal(path);
        Check(!(await journal.LoadAsync(CancellationToken.None)).Suspended && !File.Exists(path), "Ein fehlender neuer Bedienstand verändert keine vorhandenen Profile und startet ohne künstliche Pause");
        File.WriteAllText(path, "{unlesbar"); string brokenHash = Sha(path);
        var broken = await journal.LoadAsync(CancellationToken.None);
        Check(broken.Suspended && broken.Issues is [{ Key: "journal" }] && Sha(path) == brokenHash,
            "Eine beschädigte Fehlerübersicht hält den Abgleich sichtbar an und bleibt zunächst unverändert");
        await journal.SaveAsync(new(DownloadIds: ["offener-titel"], RestoreMissing: true, Issues: []), CancellationToken.None);
        string preserved = Directory.GetFiles(root, "*.unlesbar-*").Single();
        var repaired = await journal.LoadAsync(CancellationToken.None);
        Check(Sha(preserved) == brokenHash && repaired.DownloadIds is ["offener-titel"] && repaired.RestoreMissing,
            "Die ausdrückliche Wiederaufnahme kann den Bedienstand neu aufbauen und erhält die unlesbare Originaldatei");
        await Task.WhenAll(journal.SaveAsync(new(Suspended: true), CancellationToken.None), journal.SaveAsync(new(Suspended: false), CancellationToken.None));
        Check(!(await journal.LoadAsync(CancellationToken.None)).Suspended, "Aufeinanderfolgende Bedienaktionen werden in ihrer Reihenfolge atomar gespeichert");
    }
}
