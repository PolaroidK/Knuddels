using System.Collections.Concurrent;

namespace Aufbereitung;

public sealed record BatchResult(int Done, string[] Errors)
{
    public int Recycled { get; init; }
}
public sealed class CleaningBatch
{
    internal object SyncRoot { get; } = new();
    internal HashSet<string> ReservedPaths { get; } = new(StringComparer.OrdinalIgnoreCase);
    internal HashSet<string> ProtectedPaths { get; } = new(StringComparer.OrdinalIgnoreCase);
    internal PreparationPaths? Paths { get; init; }
}

public static class BatchProcessor
{
    public static int Workers => Math.Clamp(Environment.ProcessorCount / 2, 2, 4);
    internal static async Task<BatchResult> RunAsync(Track[] tracks, CleaningBatch batch, bool rename, GainSettings? gain, CancellationToken token,
        Action<string>? progress = null, int? workers = null, Func<Track, CancellationToken, Task>? prepare = null, RunDiagnostics? diagnosis = null,
        Func<Track, CancellationToken, Task<bool>>? sortDefective = null)
    {
        diagnosis ??= new RunDiagnostics(); int done = 0, recycled = 0;
        var errors = new ConcurrentQueue<string>(); var work = tracks.DistinctBy(track => Path.GetFullPath(track.Path), StringComparer.OrdinalIgnoreCase).ToArray();
        // Quellpfade bleiben geschützt, auch wenn ein anderer Arbeiter eine Datei bereits umbenannt hat.
        if (rename) lock (batch.SyncRoot) batch.ProtectedPaths.UnionWith(work.Select(track => Path.GetFullPath(track.Path)));
        try
        {
            await Parallel.ForEachAsync(work, new ParallelOptions { MaxDegreeOfParallelism = Math.Clamp(workers ?? Workers, 2, 4), CancellationToken = token }, async (track, stop) =>
            {
                for (int attempt = 0; attempt < 3; attempt++)
                {
                try
                {
                    if (track.TransientFailure)
                    {
                        var scanned = await Task.Run(() => Cleaner.Read(track.Path, gain != null, rename, stop), stop).ConfigureAwait(false);
                        Recognition.Analyze(scanned, FileOrder.Automatic);
                        track.ReplaceScanStateFrom(scanned);
                    }
                    if (prepare != null)
                    {
                        try { await prepare(track, stop).ConfigureAwait(false); }
                        catch (OperationCanceledException) when (stop.IsCancellationRequested) { throw; }
                        catch (Exception ex) { diagnosis.Add(track.Path, "Online", ex.Message); }
                    }
                    using (PerformanceTrace.Measure("Bereinigen", track.Path))
                        await Cleaner.ApplyAsync(track, batch, rename, gain, stop,
                            phase => progress?.Invoke($"{Volatile.Read(ref done)}/{work.Length} · {phase}")).ConfigureAwait(false);
                    if (await TrySortAsync(track, stop).ConfigureAwait(false))
                    { Interlocked.Increment(ref done); break; }
                    diagnosis.Add(track);
                    if (track.Outcome is { } result)
                        foreach (var step in new[] { result.Tags, result.Gain, result.Rename, result.Storage }.Where(step => step.State == "Fehler")) errors.Enqueue(track.SourceName + ": " + step.Reason);
                    Interlocked.Increment(ref done);
                    break;
                }
                catch (OperationCanceledException) when (stop.IsCancellationRequested)
                { track.Reason = "Vorgang angehalten. Bereits abgeschlossene Dateien bleiben bereinigt."; track.Refresh(); break; }
                catch (Exception ex)
                {
                    track.RecordFailure(ex);
                    // Kurzzeitige Dateisperren werden erneut versucht.
                    if (track.TransientFailure && ex is not PersistenceException && attempt < 2)
                    { await Task.Delay(500 * (attempt + 1), stop).ConfigureAwait(false); continue; }
                    if (ex is not PersistenceException && await TrySortAsync(track, stop).ConfigureAwait(false))
                    { Interlocked.Increment(ref done); break; }
                    diagnosis.Add(track.Path, ex is PersistenceException ? "Speichern" : "Dateizugriff", ex.Message);
                    errors.Enqueue(track.SourceName + ": " + ex.Message);
                    break;
                }
                }
                progress?.Invoke($"{Volatile.Read(ref done)}/{work.Length} bearbeitet");
            }).ConfigureAwait(false);
        }
        catch (OperationCanceledException) when (token.IsCancellationRequested) { }
        finally
        {
            try { ProcessingCache.Current.Save(); }
            catch (Exception ex) when (ex is IOException or UnauthorizedAccessException)
            {
                foreach (var track in work) Persistence.Report(track, ex);
                diagnosis.Add("Bibliothek", "Speichern", ex.Message); errors.Enqueue(ex.Message);
            }
            diagnosis.Save();
        }
        return new(done, errors.ToArray()) { Recycled = recycled };

        async Task<bool> TrySortAsync(Track track, CancellationToken stop)
        {
            if (sortDefective is null || track.TransientFailure || !(track.Failed || track.AudioWarnings.Length > 0
                || track.Outcome is { Tags.State: "Fehler" } or { Gain.State: "Fehler" })) return false;
            try
            {
                if (!await sortDefective(track, stop).ConfigureAwait(false)) return false;
                track.Recycled = true; track.Completed = false; track.ConfirmationSelected = false;
                track.Reason = "Beschädigte Audiodatei in den Papierkorb verschoben."; track.Refresh();
                diagnosis.Add(track.Path, "Aussortiert", track.Reason); Interlocked.Increment(ref recycled); return true;
            }
            catch (OperationCanceledException) when (stop.IsCancellationRequested) { throw; }
            catch (Exception ex) when (ex is IOException or UnauthorizedAccessException or InvalidOperationException)
            { diagnosis.Add(track.Path, "Aussortieren nicht möglich", ex.Message); return false; }
        }
    }
}
