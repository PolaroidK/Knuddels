using System.IO;
using MischWerk.MusikSchnitt.Ramp;
using MischWerk.Musikredaktion.Services;
using NAudio.Wave;

internal static partial class Program
{
    static async Task RampDecoderAuditAsync()
    {
        string path = Path.Combine(AppContext.BaseDirectory, "Fixtures", "ramp-clock-2000ms.mp3");
        Check(SharedAudioMetadata.AudioIdentity(path, CancellationToken.None) == "612e5231e1f4a946bfcd48a715619c5aa94b04f9ea71d7d85a088e3b590fd45e",
            "Ramp-Dateiuhr: Redaktion und Studio verwenden exakt dieselben tagfreien Referenzbytes");
        using var original = new AudioFileReader(path);
        float[] block = new float[original.WaveFormat.SampleRate * original.WaveFormat.Channels];
        long offset = 0; double? nativeMs = null;
        int count;
        while ((count = original.Read(block.AsSpan())) > 0 && nativeMs is null)
        {
            int index = Array.FindIndex(block, 0, count, sample => Math.Abs(sample) > .01f);
            if (index >= 0) nativeMs = (offset + index) * 1000d / original.WaveFormat.SampleRate / original.WaveFormat.Channels;
            offset += count;
        }
        var decoded = await CanonicalRampDecoder.DecodePrefixAsync(path, 30, CancellationToken.None);
        string temporary = decoded.Stream.Name;
        try
        {
            var samples = decoded.Read(0, checked((int)decoded.Length));
            int first = Array.FindIndex(samples, sample => Math.Abs(sample) > .01f);
            double actual = first * 1000d / 16000;
            Check(nativeMs is not null && first > 0 && Math.Abs(actual - nativeMs.Value) < 1,
                $"Ramp-Dateiuhr: Mono/16-kHz-Adapter folgt derselben NAudio-Marke ({actual:0.000} gegenüber {nativeMs:0.000} ms)");
        }
        finally { decoded.Dispose(); }
        Check(!File.Exists(temporary), "Ramp-Dateiuhr: temporäre PCM-Datei wird nach der Analyse freigegeben");
        using var prefix = await CanonicalRampDecoder.DecodePrefixAsync(path, 1, CancellationToken.None);
        Check(prefix.Length == 16000 && prefix.Read(0, 16000).All(sample => sample == 0),
            "Ramp-Dateiuhr: begrenzte Dekodierung hält ihr Zeitbudget ein und erfindet im stillen Ausschnitt keinen Stimmeinsatz");
        using var cancelled = new CancellationTokenSource(); cancelled.Cancel();
        bool stopped = false;
        try { using var ignored = await CanonicalRampDecoder.DecodePrefixAsync(path, 30, cancelled.Token); }
        catch (OperationCanceledException) { stopped = true; }
        Check(stopped, "Ramp-Dateiuhr: Abbruch wird vor weiterer Dekodierung beachtet");
    }
}
