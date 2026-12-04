using System.Security.Cryptography;
using System.Text;
using System.Text.Json;

namespace Aufbereitung;

// Ausschließlich eigene, rotierende Messprotokolle. Bestehende Diagnoseberichte bleiben erhalten.
internal sealed class PerformanceLog(int pendingLimit = 2048, int fileLimit = 1024 * 1024, int retainedFiles = 8)
{
    readonly object queueGate = new(), flushGate = new();
    readonly Queue<(string Root, PerformanceTrace.Measurement Value)> pending = new();
    readonly byte[] salt = RandomNumberGenerator.GetBytes(32);
    readonly string session = DateTime.UtcNow.ToString("yyyyMMdd-HHmmss") + "-" + Guid.NewGuid().ToString("N");
    int sequence;
    internal int PendingCount { get { lock (queueGate) return pending.Count; } }
    internal long Dropped { get; private set; }
    internal void Enqueue(string root, PerformanceTrace.Measurement value)
    {
        // Sitzungsbezogenes Pseudonym: weder Dateiname noch lokaler Pfad im Protokoll.
        string identity = value.File.Length == 0 ? "" : Convert.ToHexString(HMACSHA256.HashData(salt, Encoding.UTF8.GetBytes(value.File)))[..20];
        lock (queueGate)
        {
            if (pending.Count == pendingLimit) { pending.Dequeue(); Dropped++; }
            pending.Enqueue((root, value with { File = identity }));
        }
    }
    internal void Flush()
    {
        lock (flushGate)
        {
            (string Root, PerformanceTrace.Measurement Value)[] batch;
            lock (queueGate) { batch = pending.ToArray(); pending.Clear(); }
            foreach (var group in batch.GroupBy(entry => entry.Root))
            {
                try
                {
                    string directory = Path.Combine(group.Key, "Diagnose", "Laufzeiten-v2");
                    Directory.CreateDirectory(directory);
                    foreach (var entry in group)
                    {
                        byte[] line = Encoding.UTF8.GetBytes(JsonSerializer.Serialize(entry.Value) + "\n");
                        if (line.Length > fileLimit) continue;
                        string path = Path.Combine(directory, $"Messung-{session}-{sequence:000000}.jsonl");
                        if (File.Exists(path) && new FileInfo(path).Length + line.Length > fileLimit)
                            path = Path.Combine(directory, $"Messung-{session}-{++sequence:000000}.jsonl");
                        // Vor dem Schreiben Platz im begrenzten Ring schaffen.
                        var old = new DirectoryInfo(directory).GetFiles("Messung-*.jsonl")
                            .Where(file => IsOwnedName(file.Name)).OrderByDescending(file => file.LastWriteTimeUtc).ThenByDescending(file => file.Name).ToArray();
                        int keep = File.Exists(path) ? retainedFiles : retainedFiles - 1;
                        foreach (var file in old.Skip(keep)) file.Delete();
                        using var stream = new FileStream(path, FileMode.Append, FileAccess.Write, FileShare.Read);
                        stream.Write(line);
                    }
                }
                catch (Exception ex) when (ex is IOException or UnauthorizedAccessException) { /* Messungen dürfen die Bearbeitung nicht stoppen. */ }
            }
        }
    }
    static bool IsOwnedName(string name) => System.Text.RegularExpressions.Regex.IsMatch(name,
        @"^Messung-\d{8}-\d{6}-[a-f0-9]{32}-\d{6,}\.jsonl$", System.Text.RegularExpressions.RegexOptions.CultureInvariant);
}
