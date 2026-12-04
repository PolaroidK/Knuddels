using System.Diagnostics;
using System.Text.Json;
using NAudio.Wave;

/// <summary>
/// Synthetische Ramp-Zeitmarke: zwei Sekunden Stille, dann ein Ton. Die NAudio-Dateiuhr der Audioengine muss mit
/// FFmpeg und der kanonischen Zeitbasis der Redaktion (contracts/ramp-clock-v1.json) übereinstimmen und nach einem
/// Seek dieselbe absolute Marke liefern.
/// </summary>
internal static class RampTimingMeasurements
{
    public static object Verify()
    {
        var work = Path.Combine(StudioTestPaths.BuildDirectory, "test-work", "ramp-timing-" + Guid.NewGuid().ToString("N"));
        Directory.CreateDirectory(work);
        try
        {
            var file = Path.Combine(work, "silence-then-tone.mp3");
            Ffmpeg(["-hide_banner", "-loglevel", "error", "-f", "lavfi", "-i", "sine=frequency=1000:sample_rate=44100:duration=2",
                "-af", "adelay=2000:all=1", "-ac", "2", "-codec:a", "libmp3lame", "-b:a", "192k", "-y", file]);
            var decoded = Ffmpeg(["-hide_banner", "-loglevel", "error", "-i", file, "-f", "f32le", "-ac", "2", "-ar", "44100", "pipe:1"]);
            var marker = -1;
            for (var index = 0; index < decoded.Length / 4; index++)
                if (Math.Abs(BitConverter.ToSingle(decoded, index * 4)) > .01f) { marker = index; break; }
            Assert.True(marker >= 0, "FFmpeg findet die synthetische Zeitmarke nicht.");
            var ffmpegOnsetMs = marker * 1000d / 44100 / 2;
            var native = Run(file);
            using var reference = JsonDocument.Parse(File.ReadAllText(Path.Combine(StudioTestPaths.AreaDirectory, "contracts", "ramp-clock-v1.json")));
            var canonical = reference.RootElement.GetProperty("editorCanonical16kOnsetMs").GetDouble();
            var tolerance = reference.RootElement.GetProperty("canonicalToleranceMs").GetDouble();
            Assert.True(Math.Abs(native.OnsetMs - canonical) < tolerance, "Die kanonische NAudio-Zeitbasis der Redaktion muss zur Studio-Dateiuhr passen.");
            var differenceMs = native.OnsetMs - ffmpegOnsetMs;
            Assert.True(Math.Abs(differenceMs) < 50, $"Die Decoder-Zeitbasen unterscheiden sich um {differenceMs} ms.");
            Assert.True(Math.Abs(native.OnsetAfterSeekMs - native.OnsetMs) < 5, "Seek und sequenzielles Dekodieren müssen dieselbe absolute Marke ergeben.");
            return new { native.OnsetMs, native.OnsetAfterSeekMs, native.DurationMs, native.SampleRate, ffmpegOnsetMs, differenceMs,
                syntheticOnly = true, noAudioDevice = true, originalFileTimeBeforeCueIn = true };
        }
        finally { Directory.Delete(work, true); }
    }

    private sealed record NativeTiming(double OnsetMs, double OnsetAfterSeekMs, double DurationMs, int SampleRate);

    private static NativeTiming Run(string file)
    {
        using var reader = new AudioFileReader(file);
        var onset = FirstSignal(reader);
        reader.CurrentTime = TimeSpan.FromSeconds(1.5);
        var seekStart = reader.CurrentTime.TotalMilliseconds;
        var afterSeek = FirstSignal(reader) + seekStart;
        return new(onset, afterSeek, reader.TotalTime.TotalMilliseconds, reader.WaveFormat.SampleRate);
    }

    private static byte[] Ffmpeg(string[] arguments)
    {
        var start = new ProcessStartInfo(StudioTestPaths.Ffmpeg, arguments)
            { RedirectStandardOutput = true, RedirectStandardError = true, UseShellExecute = false, CreateNoWindow = true };
        using var process = Process.Start(start)!;
        using var output = new MemoryStream();
        var error = process.StandardError.ReadToEndAsync();
        process.StandardOutput.BaseStream.CopyTo(output);
        process.WaitForExit();
        Assert.True(process.ExitCode == 0, "FFmpeg ist fehlgeschlagen: " + error.Result);
        return output.ToArray();
    }

    private static double FirstSignal(AudioFileReader reader)
    {
        var buffer = new float[4096];
        ISampleProvider provider = reader;
        long samples = 0;
        int read;
        while ((read = provider.Read(buffer)) > 0)
        {
            for (var index = 0; index < read; index++)
                if (Math.Abs(buffer[index]) > .01f)
                    return (samples + index) * 1000d / reader.WaveFormat.SampleRate / reader.WaveFormat.Channels;
            samples += read;
        }
        throw new InvalidOperationException("Der synthetische Ramp-Zeitmarker wurde nicht gefunden.");
    }
}
