using System.IO;
using MischWerk.Musikredaktion.Services;

internal static partial class Program
{
    static async Task MusicFileCommitAuditAsync()
    {
        await PreparationTemporaryCleanupAuditAsync();
        await PreparationFileLockAuditAsync();
        string root = Path.Combine(_root, "Dateifreigabe"); Directory.CreateDirectory(root);
        string target = Path.Combine(root, "Musik.mp3"), prepared = Path.Combine(root, "Vorbereitet.mp3");
        File.Copy(AudioFixture, target); File.Copy(AudioFixture, prepared);
        using (var tags = TagLib.File.Create(prepared)) { tags.Tag.Title = "Neue Angaben"; tags.Save(); }
        string before = Sha(target), after = Sha(prepared);
        using (var reader = new FileStream(target, FileMode.Open, FileAccess.Read, FileShare.Read))
        {
            var operation = MusicFileAccess.ReplacePreparedAsync(prepared, target, before, CancellationToken.None);
            await Task.Delay(150);
            Check(!operation.IsCompleted && Sha(target) == before, "Kurz lesend gesperrte Musik wird nicht überschrieben oder beschädigt");
            reader.Dispose(); await operation;
        }
        Check(Sha(target) == after && !File.Exists(prepared), "Atomarer Tagabgleich wird nach kurzer Lesesperre erfolgreich fortgesetzt");

        File.Copy(AudioFixture, prepared); before = Sha(target);
        using (var reader = new FileStream(target, FileMode.Open, FileAccess.Read, FileShare.ReadWrite))
        {
            var operation = MusicFileAccess.ReplacePreparedAsync(prepared, target, before, CancellationToken.None);
            await Task.Delay(60);
            Aufbereitung.AtomicFileStore.RetrySharingViolation(target, () => File.AppendAllText(target, "Externe Änderung"), CancellationToken.None);
            string changed = Sha(target);
            bool protectedChange = false;
            try { await operation; } catch (IOException ex) { protectedChange = !MusicFileAccess.IsSharingViolation(ex); }
            Check(protectedChange && Sha(target) == changed && File.Exists(prepared), "Eine Änderung während der Wartezeit verhindert den Austausch und bleibt erhalten");
        }
        File.Delete(prepared); File.Copy(AudioFixture, prepared); before = Sha(target);
        using (var reader = new FileStream(target, FileMode.Open, FileAccess.Read, FileShare.Read))
        using (var stop = new CancellationTokenSource(80))
        {
            bool canceled = false;
            try { await MusicFileAccess.ReplacePreparedAsync(prepared, target, before, stop.Token); } catch (OperationCanceledException) { canceled = true; }
            Check(canceled && Sha(target) == before && File.Exists(prepared), "Abbruch während einer Dateisperre erhält die Musik und startet keinen verspäteten Austausch");
        }
    }

    static async Task PreparationTemporaryCleanupAuditAsync()
    {
        string folder = Path.Combine(_root, "Aufbereitung-Arbeitskopien");
        string source = TestAudio(folder, "Arbeitskopien", "Testgenerator", "Pop", 2001);
        string audio = Aufbereitung.Mp3Tags.AudioHash(source);
        var track = Aufbereitung.Cleaner.Read(source); track.Title = "Neue geprüfte Angaben";
        string stage = ""; Task release = Task.CompletedTask;
        try
        {
            await Task.Run(() => Aufbereitung.Cleaner.ApplyForAudit(track, new Aufbereitung.CleaningBatch(), false, null, path =>
            {
                stage = path;
                Check(Directory.GetFiles(folder, "*.mp3").SequenceEqual([source]),
                    "Während der Aufbereitung zählt ausschließlich der richtige Titel als MP3");
                var reader = new FileStream(path, FileMode.Open, FileAccess.Read, FileShare.Read);
                release = Task.Run(async () => { try { await Task.Delay(250); } finally { reader.Dispose(); } });
            }));
        }
        finally { await release; }
        Check(track.Outcome?.Tags.Successful == true && Aufbereitung.Cleaner.Read(source).Title == "Neue geprüfte Angaben"
            && Aufbereitung.Mp3Tags.AudioHash(source) == audio && !File.Exists(stage)
            && Directory.GetFiles(folder).Length == 1,
            "Kurz gesperrte Aufbereitungs-Arbeitskopien werden übernommen und vollständig entfernt; die Audiospur bleibt erhalten");
        Check(Path.GetExtension(stage) == ".mischwerk-tmp",
            "Aufbereitungs-Arbeitskopien tragen keine Musikendung und zählen auch bei einer Unterbrechung nicht als Titel");

        track = Aufbereitung.Cleaner.Read(source); track.Title = "Abgebrochene Angaben";
        string original = Sha(source); bool canceled = false;
        try
        {
            await Task.Run(() => Aufbereitung.Cleaner.ApplyForAudit(track, new Aufbereitung.CleaningBatch(), false, null, path =>
            {
                stage = path;
                var reader = new FileStream(path, FileMode.Open, FileAccess.Read, FileShare.Read);
                release = Task.Run(async () => { try { await Task.Delay(250); } finally { reader.Dispose(); } });
                throw new OperationCanceledException();
            }));
        }
        catch (OperationCanceledException) { canceled = true; }
        finally { await release; }
        Check(canceled && Sha(source) == original && !File.Exists(stage) && Directory.GetFiles(folder).Length == 1,
            "Auch bei Abbruch und kurzer Lesesperre werden beide Arbeitskopien entfernt und das Original bleibt bytegleich");

        var files = new Aufbereitung.PreparationWorkFiles(source);
        File.Copy(source, files.Working); File.Copy(source, files.Stage);
        File.SetAttributes(files.Working, FileAttributes.ReadOnly);
        bool cleanupFailed = false;
        try { files.Dispose(); }
        catch (UnauthorizedAccessException) { cleanupFailed = true; }
        finally { File.SetAttributes(files.Working, FileAttributes.Normal); }
        Check(cleanupFailed && File.Exists(files.Working) && !File.Exists(files.Stage) && Sha(source) == original,
            "Ein dauerhafter Bereinigungsfehler bleibt sichtbar, verhindert aber nicht das Entfernen der zweiten Arbeitskopie");
        files.Dispose();

        track = Aufbereitung.Cleaner.Read(source);
        using (var tags = TagLib.File.Create(source)) { tags.Tag.Title = "Aktuelle Fassung"; tags.Save(); }
        await Aufbereitung.Cleaner.ApplyAsync(track, new Aufbereitung.CleaningBatch(), false, new Aufbereitung.GainSettings(), CancellationToken.None);
        Check(track.Title == "Aktuelle Fassung" && track.Outcome?.Tags.Successful == true && track.Outcome.Gain.Successful
            && Directory.GetFiles(folder).Length == 1,
            "Eine inzwischen geänderte Quelle wird aus der temporären Fassung neu eingelesen und einschließlich Gain ohne Rückstände verarbeitet");
    }

    static async Task PreparationFileLockAuditAsync()
    {
        string source = TestAudio(Path.Combine(_root, "Aufbereitung-Dateisperre"), "Lesesperre", "Testgenerator", "Pop", 2001);
        string audio = Aufbereitung.Mp3Tags.AudioHash(source);
        var track = Aufbereitung.Cleaner.Read(source); track.Title = "Neue sichere Angaben";
        using (var reader = new FileStream(source, FileMode.Open, FileAccess.Read, FileShare.Read))
        {
            var operation = Aufbereitung.Cleaner.TryApplyMetadataSnapshotAsync(track, false, CancellationToken.None);
            using var timeout = new CancellationTokenSource(TimeSpan.FromSeconds(5));
            while (!operation.IsCompleted && !track.LastFailure.Contains("gesperrt")) await Task.Delay(10, timeout.Token);
            Check(!operation.IsCompleted, "Der echte Aufbereitungs-Austausch wartet bei bestehender Lesesperre, statt einen fehlenden Titel zu melden");
            reader.Dispose(); Check(await operation && Aufbereitung.Cleaner.Read(source).Title == "Neue sichere Angaben"
                && Aufbereitung.Mp3Tags.AudioHash(source) == audio, "Aufbereitung setzt den blockierten Dateiaustausch ohne neue Recherche und ohne Audioänderung fort");
        }
        track = Aufbereitung.Cleaner.Read(source); track.Title = "Überholter Vorschlag";
        string replacement = TestAudio(Path.Combine(_root, "Parallele Fassung"), "Parallel ersetzt", "Testgenerator", "Rock", 2002);
        string replacementHash = Sha(replacement);
        using (var reader = new FileStream(source, FileMode.Open, FileAccess.Read, FileShare.Read))
        {
            var operation = Aufbereitung.Cleaner.TryApplyMetadataSnapshotAsync(track, false, CancellationToken.None);
            using var timeout = new CancellationTokenSource(TimeSpan.FromSeconds(5));
            while (!operation.IsCompleted && !track.LastFailure.Contains("gesperrt")) await Task.Delay(10, timeout.Token);
            reader.Dispose(); File.Replace(replacement, source, null);
            Check(!await operation && Sha(source) == replacementHash,
                "Ein während der Austauschpause ersetzter Titel wird vor jedem Versuch neu abgesichert und bleibt unangetastet");
        }
    }
}
