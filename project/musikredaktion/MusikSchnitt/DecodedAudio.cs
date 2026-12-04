using System.Runtime.InteropServices;

namespace MischWerk.MusikSchnitt;

internal abstract class AudioSamples
{
    internal abstract long Length { get; }
    internal abstract float[] Read(long start, int count);
}

internal sealed class ArrayAudioSamples(float[] values) : AudioSamples
{
    internal override long Length => values.LongLength;
    internal override float[] Read(long start, int count) => values.AsSpan(checked((int)start), count).ToArray();
}

// Die dekodierte Tonspur liegt auf dem Datenträger; im RAM bleiben nur Analysefenster.
internal sealed class DecodedAudio : AudioSamples, IDisposable
{
    internal FileStream Stream { get; }
    internal override long Length => Stream.Length / sizeof(float);
    internal DecodedAudio()
    {
        string directory = Path.Combine(Path.GetTempPath(), "MischWerk", "MusikSchnitt");
        Directory.CreateDirectory(directory);
        Stream = new FileStream(Path.Combine(directory, Guid.NewGuid().ToString("N") + ".pcm"), FileMode.CreateNew,
            FileAccess.ReadWrite, FileShare.None, 65536, FileOptions.DeleteOnClose | FileOptions.RandomAccess);
    }
    internal override float[] Read(long start, int count)
    {
        if (start < 0 || count < 0 || start > Length - count) throw new ArgumentOutOfRangeException(nameof(start));
        float[] values = new float[count];
        Stream.Position = checked(start * sizeof(float));
        Stream.ReadExactly(MemoryMarshal.AsBytes(values.AsSpan()));
        return values;
    }
    public void Dispose() => Stream.Dispose();
}
