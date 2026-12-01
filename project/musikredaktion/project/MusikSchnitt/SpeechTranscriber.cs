using Whisper.net;

namespace MischWerk.MusikSchnitt;

// Lokale Whisper-Transkription erkannter Sprachstellen. Bestätigte Sprachzeiten
// dürfen Randvorschläge nur verkürzen, nie in den musikalischen Kern verlängern.
internal sealed class SpeechTranscriber(string assets) : IDisposable
{
    const string ModelName = "ggml-base.bin";
    WhisperFactory? whisper;

    internal async Task RefineAsync(TrackAnalysis track, AudioSamples wave, IProgress<string>? progress, CancellationToken ct)
    {
        var speech = track.Suggestions.Where(s => s.Category.Contains("Sprache", StringComparison.Ordinal)).ToArray();
        if (speech.Length == 0) return;
        string modelPath = Path.Combine(assets, ModelName);
        if (!File.Exists(modelPath))
            throw new FileNotFoundException($"Das Sprachmodell {ModelName} fehlt im Programmordner unter Schnitt/Modelle.", modelPath);
        whisper ??= WhisperFactory.FromPath(modelPath);
        using var processor = whisper.CreateBuilder().WithLanguage("auto").WithThreads(Math.Min(4, Environment.ProcessorCount)).WithNoContext().Build();
        foreach (var cut in speech)
        {
            ct.ThrowIfCancellationRequested();
            progress?.Report("Sprachstelle erkennen: " + Format.Time(cut.Start));
            double start = Math.Max(0, cut.Start - 1), end = Math.Min(track.Duration, Math.Min(cut.End + 1, start + 40));
            using var stream = ToWave(wave.Read((long)(start * 16000), (int)Math.Min(wave.Length - (long)(start * 16000), (int)((end - start) * 16000))));
            List<string> text = [];
            double firstWord = double.PositiveInfinity, lastWord = 0;
            await foreach (var segment in processor.ProcessAsync(stream).WithCancellation(ct))
                if (!string.IsNullOrWhiteSpace(segment.Text))
                {
                    text.Add(segment.Text.Trim());
                    firstWord = Math.Min(firstWord, start + segment.Start.TotalSeconds);
                    lastWord = Math.Max(lastWord, start + segment.End.TotalSeconds);
                }
            cut.Transcript = string.Join(' ', text);
            // Die überlappenden Klassifikationsfenster liefern nur grobe Grenzen.
            if (text.Count > 0 && cut.End - cut.Start <= 40)
            {
                if (cut.Start == 0 && lastWord > .25) cut.End = Math.Min(cut.End, lastWord + .12);
                else if (cut.End == track.Duration && double.IsFinite(firstWord)) cut.Start = Math.Max(cut.Start, Math.Max(0, firstWord - .12));
            }
            if (cut.End - cut.Start > 40)
                cut.Transcript += " [Spracherkennung zeigt die ersten 40 Sekunden.]";
        }
    }

    static MemoryStream ToWave(ReadOnlySpan<float> samples)
    {
        var stream = new MemoryStream();
        using (var writer = new BinaryWriter(stream, System.Text.Encoding.ASCII, true))
        {
            writer.Write("RIFF"u8);
            writer.Write(36 + samples.Length * 2);
            writer.Write("WAVEfmt "u8);
            writer.Write(16);
            writer.Write((short)1);
            writer.Write((short)1);
            writer.Write(16000);
            writer.Write(32000);
            writer.Write((short)2);
            writer.Write((short)16);
            writer.Write("data"u8);
            writer.Write(samples.Length * 2);
            foreach (float f in samples)
                writer.Write((short)Math.Clamp((int)Math.Round(f * 32767), short.MinValue, short.MaxValue));
        }
        stream.Position = 0;
        return stream;
    }

    public void Dispose() => whisper?.Dispose();
}
