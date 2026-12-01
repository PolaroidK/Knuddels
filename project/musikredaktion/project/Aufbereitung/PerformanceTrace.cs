using System.Collections.Concurrent;
using System.Diagnostics;

namespace Aufbereitung;

// Gepufferte Messung: keine Datenträgerzugriffe im UI- oder Anbieterpfad.
internal static class PerformanceTrace
{
    internal sealed record Measurement(DateTime Utc, string Phase, string File, double Milliseconds, int Thread);
    static readonly PerformanceLog Log = new();
    static readonly ConcurrentDictionary<string, (long Count, double Milliseconds)> Totals = new();
    static readonly AsyncLocal<string?> CurrentFile = new();
    static readonly System.Threading.Timer Timer = new(_ => Flush(), null, 1000, 1000);
    static PerformanceTrace() => AppDomain.CurrentDomain.ProcessExit += (_, _) => Flush();

    internal static IDisposable Measure(string phase, string? file = null) => new Scope(phase, file);
    sealed class Scope : IDisposable
    {
        readonly string phase, file, root;
        readonly string? previous;
        readonly long start = Stopwatch.GetTimestamp();
        int disposed;
        internal Scope(string phase, string? file)
        {
            this.phase = phase; previous = CurrentFile.Value;
            this.file = file ?? previous ?? ""; root = AppPaths.DataRoot;
            if (file != null) CurrentFile.Value = file;
        }
        public void Dispose()
        {
            if (Interlocked.Exchange(ref disposed, 1) != 0) return;
            double elapsed = Stopwatch.GetElapsedTime(start).TotalMilliseconds;
            var value = new Measurement(DateTime.UtcNow, phase, file, elapsed, Environment.CurrentManagedThreadId);
            Totals.AddOrUpdate(phase, (1, elapsed), (_, old) => (old.Count + 1, old.Milliseconds + elapsed));
            Log.Enqueue(root, value); CurrentFile.Value = previous;
        }
    }
    internal static Dictionary<string, (long Count, double Milliseconds)> Snapshot() => new(Totals);
    internal static void Reset() { Flush(); Totals.Clear(); }
    internal static void Flush() => Log.Flush();
}
