using System.IO;
using MischWerk.Musikredaktion.Services;
using MischWerk.MusikSchnitt.Ramp;

internal static partial class Program
{
    static async Task RampQueueAuditAsync()
    {
        RampApprovalAudit();
        string root = Path.Combine(_root, "Ramp-Warteschlange");
        string Copy(string name)
        {
            string folder = Path.Combine(root, name); Directory.CreateDirectory(folder);
            string path = Path.Combine(folder, "Titel.mp3"); File.Copy(AudioFixture, path); return path;
        }
        static TaskCompletionSource Signal() => new(TaskCreationOptions.RunContinuationsAsynchronously);
        static async Task Idle(RampAnalysisQueue queue)
        {
            using var timeout = new CancellationTokenSource(TimeSpan.FromSeconds(15));
            while (queue.Remaining > 0) await Task.Delay(20, timeout.Token);
        }
        static RampAnalysisResult Result() => new("estimated", 500, 1000, 1000, 100);
        Check(RampTime.Format(3600123) == "60:00.123" && RampTime.Parse("60:00.123") == 3600123
            && RampTime.Parse("18:22,4") == 1102400 && RampTime.Parse("00:60.000") is null
            && RampTime.Parse("-1:00.000") is null && RampTime.Parse("0:00.0001") is null,
            "Ramp-Zeiten bleiben über eine Stunde eindeutig und weisen ungültige Eingaben zurück");

        string pausedPath = Copy("Pause"), before = Sha(pausedPath);
        var entered = Signal(); int calls = 0;
        using (var queue = new RampAnalysisQueue { ResourcesAvailable = () => true })
        {
            queue.Analyze = async (_, ct) =>
            {
                if (Interlocked.Increment(ref calls) == 1) { entered.TrySetResult(); await Task.Delay(Timeout.Infinite, ct); }
                return Result();
            };
            await queue.RefreshAsync(Path.GetDirectoryName(pausedPath)!); await entered.Task.WaitAsync(TimeSpan.FromSeconds(5));
            queue.SetPaused(true);
            await Task.Delay(80);
            Check(queue.Paused && queue.Remaining == 1 && Sha(pausedPath) == before,
                "Pausieren bricht die laufende Analyse ab und erhält Musik sowie genau einen offenen Auftrag");
            queue.SetPaused(false); await Idle(queue);
            Check(calls == 2 && RampFileStore.Read(pausedPath, CancellationToken.None).Ramp?.RampMs == 500,
                "Fortsetzen analysiert den offenen Titel erneut und speichert genau das neue Ergebnis");
        }

        string manualPath = Copy("Manuell"); entered = Signal(); var finish = Signal();
        using (var queue = new RampAnalysisQueue { ResourcesAvailable = () => true })
        {
            queue.Analyze = async (_, ct) => { entered.TrySetResult(); await finish.Task.WaitAsync(ct); return Result(); };
            await queue.RefreshAsync(Path.GetDirectoryName(manualPath)!); await entered.Task.WaitAsync(TimeSpan.FromSeconds(5));
            await queue.SaveManualAsync(manualPath, 700); string corrected = Sha(manualPath);
            finish.TrySetResult(); await Idle(queue);
            queue.Reanalyze([manualPath]); await Idle(queue);
            Check(Sha(manualPath) == corrected && RampFileStore.Read(manualPath, CancellationToken.None).Ramp is { Origin: "manual", RampMs: 700 },
                "Eine während der Analyse gespeicherte manuelle Marke überlebt das späte Ergebnis und erneute Analyseaufträge");
        }

        string oldPath = Copy("Alter Ordner"); before = Sha(oldPath); entered = Signal(); var canceled = Signal(); calls = 0;
        using (var queue = new RampAnalysisQueue { ResourcesAvailable = () => true })
        {
            queue.Analyze = async (_, ct) =>
            {
                Interlocked.Increment(ref calls);
                entered.TrySetResult();
                try { await Task.Delay(Timeout.Infinite, ct); }
                finally { canceled.TrySetResult(); }
                return Result();
            };
            await queue.RefreshAsync(Path.GetDirectoryName(oldPath)!); await entered.Task.WaitAsync(TimeSpan.FromSeconds(5));
            await queue.ResetFolderAsync();
            await Task.Delay(100);
            Check(calls == 1 && canceled.Task.IsCompleted && queue.Remaining == 0 && !queue.Rows.Any() && Sha(oldPath) == before,
                "Ordnerwechsel wartet den Analyseabbruch ab und verhindert spätes Schreiben in den alten Bestand");
        }

        string tagsPath = Copy("Parallele Tags"); entered = Signal(); finish = Signal(); calls = 0;
        using (var queue = new RampAnalysisQueue { ResourcesAvailable = () => true })
        {
            queue.Analyze = async (_, ct) => { calls++; entered.TrySetResult(); await finish.Task.WaitAsync(ct); return Result(); };
            await queue.RefreshAsync(Path.GetDirectoryName(tagsPath)!); await entered.Task.WaitAsync(TimeSpan.FromSeconds(5));
            using (var tags = TagLib.File.Create(tagsPath)) { tags.GetTag(TagLib.TagTypes.Id3v2, true).Title = "Parallel korrigierter Titel"; tags.Save(); }
            finish.TrySetResult(); await Idle(queue);
            var saved = RampFileStore.Read(tagsPath, CancellationToken.None);
            Check(calls == 1 && saved.Title == "Parallel korrigierter Titel" && saved.Ramp?.RampMs == 500,
                "Reine Metadatenänderungen bleiben erhalten und benötigen bei gleicher Audiospur keine zweite Ramp-Modellrechnung");
            bool refused = false; string unchanged = Sha(tagsPath);
            try { await queue.SaveManualAsync(tagsPath, 700, expectedAudioHash: new string('f', 64)); } catch (IOException) { refused = true; }
            Check(refused && Sha(tagsPath) == unchanged, "Manuelle Zeit einer anderen oder veralteten Audiospur wird ohne Musikänderung zurückgewiesen");
        }

        string memoryPath = Copy("Arbeitsspeicher"); before = Sha(memoryPath);
        using (var queue = new RampAnalysisQueue { ResourcesAvailable = () => false, Analyze = (_, _) => throw new Exception("Kein Modellstart erlaubt") })
        {
            await queue.RefreshAsync(Path.GetDirectoryName(memoryPath)!);
            using var timeout = new CancellationTokenSource(TimeSpan.FromSeconds(5));
            while (!queue.Paused) await Task.Delay(20, timeout.Token);
            Check(queue.Remaining == 1 && Sha(memoryPath) == before,
                "Zu wenig freier Arbeitsspeicher pausiert vor dem Modellstart und erhält die Musik");
        }
    }
}
