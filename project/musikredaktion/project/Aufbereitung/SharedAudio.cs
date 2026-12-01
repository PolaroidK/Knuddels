using System.Security.Cryptography;

namespace Aufbereitung;

// Begrenzter, ausschließlich lesender PCM-Zwischenspeicher. Die volle Prüfsumme
// wird bei jedem Zugriff geprüft; Dateizeit und Dateigröße ersetzen sie niemals.
internal static class SharedAudio
{
    internal sealed record Data(byte[] Encoded, float[]? Pcm, int Rate, int Channels, TimeSpan Duration, long Length);
    static readonly object Gate = new();
    static readonly Dictionary<string, (Data Data, long Used)> Cache = new(StringComparer.Ordinal);
    static readonly SemaphoreSlim DecodeSlots = new(2, 2);
    static readonly SemaphoreSlim[] FileGates = Enumerable.Range(0, 64).Select(_ => new SemaphoreSlim(1, 1)).ToArray();
    const long Budget = 96L * 1024 * 1024, MaximumPcm = 32L * 1024 * 1024;
    static long bytes;
    internal static long DecodeCount;

    internal static async Task<Reader> OpenAsync(string path, CancellationToken token, string? expectedHash = null)
    {
        token.ThrowIfCancellationRequested();
        using var guard = new FileStream(path, FileMode.Open, FileAccess.Read, FileShare.Read);
        string hash;
        using (PerformanceTrace.Measure("Hash", path)) hash = Convert.ToHexString(SHA256.HashData(guard));
        if (!string.IsNullOrEmpty(expectedHash) && !hash.Equals(expectedHash, StringComparison.OrdinalIgnoreCase))
            throw new InvalidOperationException("Datei seit der Vorschau verändert. Bitte neu einlesen.");
        lock (Gate)
            if (Cache.TryGetValue(hash, out var cached))
            { Cache[hash] = (cached.Data, Environment.TickCount64); return new(cached.Data); }
        var fileGate = FileGates[(StringComparer.Ordinal.GetHashCode(hash) & int.MaxValue) % FileGates.Length];
        await fileGate.WaitAsync(token).ConfigureAwait(false);
        try
        {
            await DecodeSlots.WaitAsync(token).ConfigureAwait(false);
            try
            {
                lock (Gate)
                    if (Cache.TryGetValue(hash, out var cached))
                    { Cache[hash] = (cached.Data, Environment.TickCount64); return new(cached.Data); }
                guard.Position = 0;
                if (guard.Length > 32 * 1024 * 1024) return new(new NLayer.MpegFile(path));
                var encoded = new byte[checked((int)guard.Length)]; guard.ReadExactly(encoded);
                using var decoder = new NLayer.MpegFile(new MemoryStream(encoded, writable: false));
                float[]? pcm = null;
                // Große Aufnahmen bleiben gestreamt. Ein Optimierungscache darf den
                // Arbeitsspeicher nicht von der Bibliotheksgröße abhängig machen.
                if (decoder.Length <= MaximumPcm)
                {
                    using var timing = PerformanceTrace.Measure("Dekodieren", path);
                    var values = new float[checked((int)(decoder.Length / sizeof(float)))];
                    int cursor = 0, read;
                    while (cursor < values.Length && (read = decoder.ReadSamples(values, cursor, Math.Min(8192, values.Length - cursor))) > 0)
                    { token.ThrowIfCancellationRequested(); cursor += read; }
                    pcm = cursor == values.Length ? values : values[..cursor];
                    Interlocked.Increment(ref DecodeCount);
                }
                var data = new Data(encoded, pcm, decoder.SampleRate, decoder.Channels, decoder.Duration, decoder.Length);
                long size = encoded.LongLength + (pcm?.LongLength ?? 0) * sizeof(float);
                lock (Gate)
                {
                    while (Cache.Count > 0 && bytes + size > Budget)
                    {
                        var oldest = Cache.MinBy(entry => entry.Value.Used);
                        bytes -= oldest.Value.Data.Encoded.LongLength + (oldest.Value.Data.Pcm?.LongLength ?? 0) * sizeof(float);
                        Cache.Remove(oldest.Key);
                    }
                    Cache[hash] = (data, Environment.TickCount64); bytes += size;
                }
                return new(data);
            }
            finally { DecodeSlots.Release(); }
        }
        finally { fileGate.Release(); }
    }

    internal sealed class Reader : IDisposable
    {
        readonly Data? data;
        NLayer.MpegFile? decoder;
        int position;
        internal Reader(Data data) => this.data = data;
        internal Reader(NLayer.MpegFile decoder) => this.decoder = decoder;
        internal int SampleRate => data?.Rate ?? decoder!.SampleRate;
        internal int Channels => data?.Channels ?? decoder!.Channels;
        internal TimeSpan Duration => data?.Duration ?? decoder!.Duration;
        internal long Length => data?.Length ?? decoder!.Length;
        internal bool CanSeek => true;
        NLayer.MpegFile Native
        {
            get
            {
                if (decoder == null)
                {
                    decoder = new(new MemoryStream(data!.Encoded, writable: false));
                    // Den bisherigen sequenziellen Vorlauf für spätere Zielsprünge
                    // exakt rekonstruieren; kein veränderter Filterzustand am Rand.
                    int remaining = position; var scratch = new float[8192];
                    while (remaining > 0)
                    {
                        int read = decoder.ReadSamples(scratch, 0, Math.Min(scratch.Length, remaining));
                        if (read == 0) break; remaining -= read;
                    }
                }
                return decoder;
            }
        }
        internal long Position
        {
            get => decoder?.Position ?? (long)position * sizeof(float);
            set
            {
                // MPEG-Zielsprünge haben einen eigenen Dekoder-Vorlauf. Diesen
                // erhalten, statt scheinbar gleiche PCM-Ausschnitte einzusetzen.
                if (value == 0 && data?.Pcm != null) { decoder?.Dispose(); decoder = null; position = 0; }
                else Native.Position = value;
            }
        }
        internal TimeSpan Time
        {
            set { if (value == TimeSpan.Zero && data?.Pcm != null) Position = 0; else Native.Time = value; }
        }
        internal int ReadSamples(float[] buffer, int offset, int count)
        {
            if (decoder != null || data?.Pcm == null) return Native.ReadSamples(buffer, offset, count);
            int read = Math.Min(count, data.Pcm.Length - position);
            Array.Copy(data.Pcm, position, buffer, offset, read); position += read; return read;
        }
        public void Dispose() => decoder?.Dispose();
    }
}
