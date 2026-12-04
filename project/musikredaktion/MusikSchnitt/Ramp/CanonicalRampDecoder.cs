using System.Runtime.InteropServices;
using System.Runtime.Versioning;
using NAudio.Wave;
using NAudio.Wave.SampleProviders;

namespace MischWerk.MusikSchnitt.Ramp;

// Dieselbe ursprüngliche Dateiuhr wie NAudio AudioFileReader im Live Studio.
// Kein Cue-In, keine Fades und kein pauschaler MP3-Delay-Abzug.
[SupportedOSPlatform("windows")]
internal static class CanonicalRampDecoder
{
    internal static Task<DecodedAudio> DecodePrefixAsync(string path, double maximumSeconds, CancellationToken ct) => Task.Run(() =>
    {
        if (!double.IsFinite(maximumSeconds) || maximumSeconds < 1 || maximumSeconds > 600) throw new ArgumentOutOfRangeException(nameof(maximumSeconds));
        using var reader = new AudioFileReader(path);
        ISampleProvider samples = reader.WaveFormat.Channels switch
        {
            1 => reader,
            2 => new StereoToMonoSampleProvider(reader) { LeftVolume = .5f, RightVolume = .5f },
            _ => throw new InvalidDataException("Die Ramp-Analyse unterstützt wie das Live Studio nur Mono oder Stereo.")
        };
        if (samples.WaveFormat.SampleRate != 16000) samples = new WdlResamplingSampleProvider(samples, 16000);
        var result = new DecodedAudio();
        try
        {
            long remaining = checked((long)(maximumSeconds * 16000));
            float[] buffer = new float[16000];
            while (remaining > 0)
            {
                ct.ThrowIfCancellationRequested();
                int count = samples.Read(buffer.AsSpan(0, (int)Math.Min(buffer.Length, remaining)));
                if (count == 0) break;
                result.Stream.Write(MemoryMarshal.AsBytes(buffer.AsSpan(0, count))); remaining -= count;
            }
            result.Stream.Flush();
            return result;
        }
        catch { result.Dispose(); throw; }
    }, ct);
}
