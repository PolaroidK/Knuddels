using NAudio.Wave;

internal static class RampTimingMeasurements
{
    public static object Run(string file)
    {
        using var reader = new AudioFileReader(file);
        var onset = FirstSignal(reader);
        reader.CurrentTime = TimeSpan.FromSeconds(1.5);
        var seekStart = reader.CurrentTime.TotalMilliseconds;
        var afterSeek = FirstSignal(reader) + seekStart;
        return new { onsetMs = onset, onsetAfterSeekMs = afterSeek,
            durationMs = reader.TotalTime.TotalMilliseconds, sampleRate = reader.WaveFormat.SampleRate };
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
