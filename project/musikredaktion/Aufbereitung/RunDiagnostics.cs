namespace Aufbereitung;

public sealed record StepResult(string State, string Reason = "")
{
    public bool Successful => State == "Erledigt";
    public static StepResult Done(string reason = "") => new("Erledigt", reason);
    public static StepResult Skip(string reason) => new("Übersprungen", reason);
    public static StepResult Error(string reason) => new("Fehler", reason);
}
public sealed record ProcessingOutcome(StepResult Tags, StepResult Gain, StepResult Rename, bool Changed)
{
    public StepResult Storage { get; init; } = StepResult.Done();
    // Der konkrete Grund gehört in die Meldung; ohne ihn bleibt ein Schreibfehler unerklärlich.
    internal string ProblemText => string.Join(" ", new[] { Tags, Storage, Rename }.Where(step => step.State == "Fehler" && step.Reason.Length > 0)
        .Select(step => step.Reason).Distinct());
}

internal sealed class PersistenceException(string storage, Exception cause)
    : IOException(storage + " konnte nicht gespeichert werden: " + cause.Message, cause);

internal static class Persistence
{
    internal static void Write(string storage, Action write)
    {
        try { write(); }
        catch (Exception ex) when (ex is IOException or UnauthorizedAccessException)
        { throw new PersistenceException(storage, ex); }
    }

    internal static void Report(Track track, Exception error)
    {
        var previous = track.Outcome ?? new(StepResult.Skip("Nicht ausgeführt."),
            StepResult.Skip("Nicht ausgeführt."), StepResult.Skip("Nicht ausgeführt."), false);
        string reason = previous.Storage.State == "Fehler" ? previous.Storage.Reason + " " + error.Message : error.Message;
        track.Outcome = previous with { Storage = StepResult.Error(reason) };
        track.Completed = false; track.Reason = reason; track.Refresh();
    }

    internal static void Try(Track track, Action write)
    {
        try { write(); }
        catch (Exception ex) when (ex is IOException or UnauthorizedAccessException) { Report(track, ex); }
    }
}

// Ein Protokoll je Lauf, begrenzt in Einträgen und in der Anzahl aufbewahrter Läufe.
internal sealed partial class RunDiagnostics
{
    internal const int RetainedRuns = 50, EntryLimit = 200, ReasonLimit = 100;
    const string FurtherReasons = "Weitere Gründe";
    static readonly object pruneGate = new();
    static Task pruning = Task.CompletedTask;
    readonly Queue<object> entries = new();
    readonly Dictionary<string, int> reasons = [];
    readonly string root = AppPaths.DataRoot;
    int omitted;
    bool pruned;
    internal readonly string Id = DateTime.Now.ToString("yyyyMMdd-HHmmss") + "-" + Guid.NewGuid().ToString("N")[..8];
    internal void Add(string path, string step, string reason)
    {
        string normalized = System.Text.RegularExpressions.Regex.Replace(reason, @"bei Byte \d+", "bei Byte …");
        normalized = System.Text.RegularExpressions.Regex.Replace(normalized, "'[^']+\\.mp3'", "<Datei>", System.Text.RegularExpressions.RegexOptions.IgnoreCase);
        string key = step + ": " + normalized;
        lock (gate)
        {
            if (!reasons.ContainsKey(key) && reasons.Count >= ReasonLimit) key = FurtherReasons;
            reasons[key] = reasons.GetValueOrDefault(key) + 1;
            entries.Enqueue(new { File = path, Step = step, Reason = reason });
            if (entries.Count > EntryLimit) { entries.Dequeue(); omitted++; }
            Save();
        }
    }
    readonly object gate = new();
    internal void Save()
    {
        lock (gate)
            try { AtomicFileStore.WriteJson(Path.Combine(root, "Diagnose", "Fehler-" + Id + ".json"), new { Run = Id, UpdatedUtc = DateTime.UtcNow, Reasons = reasons.OrderByDescending(entry => entry.Value).ToArray(), Omitted = omitted, Files = entries.ToArray() }); Prune(); }
            catch (Exception ex) when (ex is IOException or UnauthorizedAccessException)
            {
                // Diagnose darf einen Dateischritt nicht verhindern; der Aufrufer meldet den Speicherfehler weiterhin in der Zeile.
                System.Diagnostics.Trace.TraceError("Diagnose konnte nicht gespeichert werden: {0}", ex.Message);
            }
    }
    // Einmal je Lauf im Hintergrund; ein großer Altbestand hält die Bearbeitung nicht auf.
    void Prune()
    {
        if (pruned) return;
        pruned = true;
        string directory = Path.Combine(root, "Diagnose"), current = "Fehler-" + Id + ".json";
        lock (pruneGate) pruning = pruning.ContinueWith(_ => DeleteOldRuns(directory, current), CancellationToken.None, TaskContinuationOptions.None, TaskScheduler.Default);
    }
    internal static Task PruningCompleted { get { lock (pruneGate) return pruning; } }
    static void DeleteOldRuns(string directory, string current)
    {
        try
        {
            var names = Directory.EnumerateFiles(directory, "Fehler-*.json").Select(path => Path.GetFileName(path))
                .Where(name => name != current && OwnName().IsMatch(name)).OrderByDescending(name => name, StringComparer.Ordinal).ToArray();
            foreach (string name in names.Skip(RetainedRuns - 1))
                try { File.Delete(Path.Combine(directory, name)); }
                catch (Exception ex) when (ex is IOException or UnauthorizedAccessException) { /* Der nächste Lauf versucht es erneut. */ }
        }
        catch (Exception ex) when (ex is IOException or UnauthorizedAccessException)
        { System.Diagnostics.Trace.TraceError("Alte Diagnosen konnten nicht aufgeräumt werden: {0}", ex.Message); }
    }
    [System.Text.RegularExpressions.GeneratedRegex(@"^Fehler-\d{8}-\d{6}-[a-f0-9]{8}\.json$", System.Text.RegularExpressions.RegexOptions.CultureInvariant)]
    private static partial System.Text.RegularExpressions.Regex OwnName();
    internal void Add(Track track)
    {
        if (track.Outcome is not ProcessingOutcome result) return;
        foreach (var part in new[] { ("Tags", result.Tags), ("Gain", result.Gain), ("Umbenennen", result.Rename), ("Speichern", result.Storage) })
            if (part.Item2.State == "Fehler") Add(track.Path, part.Item1, part.Item2.Reason);
        foreach (string warning in track.AudioWarnings) Add(track.Path, "MP3-Hinweis", warning);
    }
}
