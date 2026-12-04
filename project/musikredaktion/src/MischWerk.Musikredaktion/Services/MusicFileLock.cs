namespace MischWerk.Musikredaktion.Services;

internal sealed class MusicProcessingStartedException() : Exception("Die Musikbearbeitung hat begonnen. Der Abgleich wird anschließend mit dem aktuellen Ordnerinhalt fortgesetzt.");

// Gemeinsame Sperre für Manifest, Dateiaustausch und Musikbearbeitung. Jede neue
// Bearbeitung erhöht die Version; ein laufender Abgleich erkennt sie daran.
internal sealed class MusicFileLock
{
    readonly SemaphoreSlim gate = new(1, 1);
    int version;

    internal event Action? ProcessingFinished;
    internal int Version => Volatile.Read(ref version);

    internal Task WaitAsync(CancellationToken ct) => gate.WaitAsync(ct);
    internal void Release() => gate.Release();

    /// <summary>Exklusive Musikbearbeitung; das Freigeben meldet den Abschluss.</summary>
    internal async Task<IDisposable> AcquireProcessingAsync(CancellationToken ct)
    {
        await gate.WaitAsync(ct);
        Interlocked.Increment(ref version);
        return new Lease(this);
    }

    sealed class Lease(MusicFileLock owner) : IDisposable
    {
        bool released;
        public void Dispose()
        {
            if (released) return;
            released = true; owner.gate.Release(); owner.ProcessingFinished?.Invoke();
        }
    }
}
