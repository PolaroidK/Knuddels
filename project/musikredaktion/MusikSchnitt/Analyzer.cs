using Microsoft.ML.OnnxRuntime;
using Microsoft.ML.OnnxRuntime.Tensors;

namespace MischWerk.MusikSchnitt;

public sealed class Analyzer : IDisposable
{
    private readonly AudioEngine audio;
    private readonly string assets;
    private InferenceSession? session;
    private readonly SpeechTranscriber transcriber;
    private readonly AnalysisPresentation presentation;
    private static readonly int[] NoiseIndices = Enumerable.Range(6, 18).Concat(Enumerable.Range(36, 20)).Concat(Enumerable.Range(67, 65)).Concat(Enumerable.Range(277, 217)).Concat(Enumerable.Range(507, 13)).Where(i => i != 87).ToArray();
    internal readonly record struct Frame(double Time, float Speech, float Singing, float Rapping, float Music, float Audience, float Noise, int NoiseIndex, float Vocal = 0);
    private static readonly int[] VocalIndices = Enumerable.Range(0, 13).Concat(Enumerable.Range(24, 9)).ToArray();

    public Analyzer(AudioEngine audio, string assets)
    {
        this.audio = audio;
        this.assets = assets;
        transcriber = new SpeechTranscriber(assets);
        presentation = new AnalysisPresentation(assets);

    }

    public async Task<TrackAnalysis> AnalyzeAsync(string path, bool recognizeSpeech, bool sensitive, IProgress<string>? progress, CancellationToken ct)
    {
        string hash = await Format.HashAsync(path, ct);
        progress?.Report("Tonspur wird gelesen …");
        using var wave = await audio.DecodeToTemporaryAsync(path, ct);
        if (wave.Length < 16000)
            throw new IOException("Die Audiodatei enthält weniger als eine Sekunde Ton.");
        var frames = Classify(wave, progress, ct);
        var track = new TrackAnalysis { FilePath = path, SourceHash = hash, Duration = wave.Length / 16000d, Status = "Analysiert", Peaks = AnalysisPresentation.MakePeaks(wave, ct) };
        AddSilentEdges(track, wave, ct);
        AddRanges(track, frames, SpeechMask(frames, sensitive), "Sprache", f => f.Speech);
        AddRanges(track, frames, frames.Select(f => f.Audience > (sensitive ? .40 : .70) && f.Music < .65).ToArray(), "Publikum", f => f.Audience);
        AddRanges(track, frames, frames.Select(f => f.Noise > (sensitive ? .58 : .78) && f.Music < .55).ToArray(), "Geräusch", f => f.Noise);
        ConsolidateEdges(track, frames);
        if (recognizeSpeech) await transcriber.RefineAsync(track, wave, progress, ct);
        if (!string.Equals(hash, await Format.HashAsync(path, ct), StringComparison.OrdinalIgnoreCase))
            throw new IOException("Die Datei wurde während der Analyse verändert. Bitte erneut prüfen.");
        return track;
    }

    internal List<Frame> Classify(float[] wave, IProgress<string>? progress, CancellationToken ct) => Classify(new ArrayAudioSamples(wave), progress, ct);

    internal List<Frame> Classify(AudioSamples wave, IProgress<string>? progress, CancellationToken ct)
    {
        if (session is null)
        {
            using var options = new SessionOptions { IntraOpNumThreads = 2, InterOpNumThreads = 1 };
            session = new InferenceSession(Path.Combine(assets, "yamnet.onnx"), options);
        }
        List<Frame> frames = [];
        for (long offset = 0; offset < wave.Length; offset += 384000)
        {
            ct.ThrowIfCancellationRequested();
            int count = (int)Math.Min(399360, wave.Length - offset);
            float[] chunk = wave.Read(offset, count);
            var input = NamedOnnxValue.CreateFromTensor("waveform", new DenseTensor<float>(chunk, [chunk.Length]));
            using var result = session.Run(new[] { input }, new[] { "output_0" });
            var tensor = result.First().AsTensor<float>();
            var values = tensor.ToArray();
            int valid = Math.Min(tensor.Dimensions[0], (int)Math.Ceiling(Math.Min(384000, wave.Length - offset) / 7680d));
            for (int f = 0; f < valid; f++)
            {
                int b = f * 521, best = NoiseIndices[0];
                foreach (int i in NoiseIndices)
                    if (values[b + i] > values[b + best])
                        best = i;
                float vocal = VocalIndices.Max(index => values[b + index]);
                frames.Add(new(offset / 16000d + f * .48, values[b], values[b + 24], values[b + 31], values[b + 132], Math.Max(values[b + 61], Math.Max(values[b + 62], values[b + 64])), values[b + best], best, vocal));
            }
            progress?.Report($"Geräusche prüfen: {Math.Min(100, (offset + count) * 100 / wave.Length)} %");
        }
        return frames;
    }

    // Nur zusammenhängende Randbereiche zulassen. Gesang, Rap und stabile Musik
    // begrenzen den Schnitt auch dann, wenn gleichzeitig Sprache erkannt wurde.
    internal static void ConsolidateEdges(TrackAnalysis track, List<Frame> frames)
    {
        static bool Musical(Frame frame) => frame.Music >= .55f && frame.Speech < .45f || frame.Singing >= .30f || frame.Rapping >= .30f;
        double firstMusic = track.Duration, lastMusic = 0;
        for (int i = 0; i + 2 < frames.Count; i++)
        {
            if (!Musical(frames[i]) || !Musical(frames[i + 1]) || !Musical(frames[i + 2])) continue;
            firstMusic = Math.Min(firstMusic, frames[i].Time);
            lastMusic = Math.Min(track.Duration, frames[i + 2].Time + .96);
        }
        // Ohne verlässlich erkannten musikalischen Kern nur echte Randstille vorschlagen.
        bool hasMusic = lastMusic > firstMusic;
        if (hasMusic)
        {
            // Ein einzelnes schwaches Modellfenster darf die letzten hörbaren
            // Musikfenster vor einer Ansage nicht aus dem Schutzbereich lösen.
            foreach (var frame in frames.Where(frame => frame.Time >= lastMusic - .96))
            {
                if (frame.Speech >= .45f && frame.Singing < .30f && frame.Rapping < .30f || frame.Time > lastMusic + .96) break;
                if (Musical(frame)) lastMusic = Math.Min(track.Duration, Math.Max(lastMusic, frame.Time + .96));
            }
            foreach (var frame in frames.Where(frame => frame.Time < firstMusic).Reverse())
            {
                if (frame.Speech >= .45f && frame.Singing < .30f && frame.Rapping < .30f || frame.Time + .96 < firstMusic - .96) break;
                if (Musical(frame)) firstMusic = Math.Min(firstMusic, frame.Time);
            }
        }
        var candidates = track.Suggestions.Where(s => hasMusic || s.Category == "Stille").ToArray();
        var result = new List<CutSuggestion>();
        foreach (bool leading in new[] { true, false })
        {
            double boundary = leading ? 0 : track.Duration;
            List<CutSuggestion> connected = [];
            foreach (var candidate in leading ? candidates.OrderBy(s => s.Start) : candidates.OrderByDescending(s => s.End))
            {
                double gapStart = leading ? boundary : candidate.End;
                double gapEnd = leading ? candidate.Start : boundary;
                if (gapEnd - gapStart > .96 || frames.Any(f => f.Time >= gapStart && f.Time < gapEnd && Musical(f))) break;
                double start = candidate.Start, end = candidate.End;
                if (candidate.Category != "Stille")
                {
                    if (leading) end = Math.Min(end, Math.Max(0, firstMusic - .06));
                    else start = Math.Max(start, Math.Min(track.Duration, lastMusic + .06));
                }
                if (leading ? end <= boundary : start >= boundary) continue;
                connected.Add(candidate);
                boundary = leading ? Math.Max(boundary, end) : Math.Min(boundary, start);
            }
            double length = leading ? boundary : track.Duration - boundary;
            if (connected.Count == 0 || length < .25 || length >= track.Duration - .5) continue;
            var categories = connected.Select(s => s.Category).Distinct().ToArray();
            result.Add(new CutSuggestion
            {
                Start = leading ? 0 : boundary, End = leading ? boundary : track.Duration,
                Category = string.Join(" / ", categories), Location = leading ? "Anfang" : "Ende",
                Reason = "Zusammenhängender Randbereich: " + string.Join(", ", categories) + ". Der musikalische Mittelteil bleibt erhalten. Vor dem Auswählen anhören.",
                Score = connected.Max(s => s.Score), ReviewRequired = categories.Any(c => c != "Stille"), Enabled = false
            });
        }
        if (result.Sum(s => s.End - s.Start) >= track.Duration - .5) result.Clear();
        track.Suggestions = result;
    }

    internal static bool[] SpeechMask(IReadOnlyList<Frame> frames, bool sensitive)
    {
        // Deutliche Sprache verankert den Abschnitt. Leisere Silben und kurze Pausen
        // dürfen ihn fortsetzen, aber keinen eigenen Schnitt im Gesang eröffnen.
        float strong = sensitive ? .45f : .62f, weak = sensitive ? .22f : .30f;
        static bool Vocals(Frame frame) => frame.Singing >= .30f || frame.Rapping >= .30f;
        var mask = frames.Select(frame => !Vocals(frame) && frame.Speech >= strong).ToArray();
        for (int i = 0; i < mask.Length; i++)
        {
            if (!mask[i]) continue;
            for (int next = i - 1; next >= 0 && !Vocals(frames[next]) && frames[next].Speech >= weak; next--) mask[next] = true;
            for (int next = i + 1; next < frames.Count && !Vocals(frames[next]) && frames[next].Speech >= weak; next++) mask[next] = true;
        }
        return mask;
    }

    internal static void AddSilentEdges(TrackAnalysis track, ReadOnlySpan<float> wave) =>
        AddSilentEdges(track, new ArrayAudioSamples(wave.ToArray()), CancellationToken.None);

    internal static void AddSilentEdges(TrackAnalysis track, AudioSamples wave, CancellationToken ct)
    {
        const int window = 320; // 20 ms bei 16 kHz
        const int minimumSilence = 25;
        const double keepPadding = .06;
        long count = wave.Length / window;
        if (count < minimumSilence * 2) return;
        long firstSound = FindStableActivity(wave, true, ct), lastSound = FindStableActivity(wave, false, ct);
        if (firstSound < 0 || lastSound < 0) return;

        double duration = wave.Length / 16000d;
        double firstSoundTime = firstSound * window / 16000d;
        double? leadingEnd = null;
        double? trailingStart = null;
        if (firstSound >= minimumSilence)
        {
            // Ansteigende leise Energie kann der Anfang einer Einblendung sein. Diesen Bereich erhalten.
            if (!HasEnergyTrend(wave, firstSound, rising: true))
                leadingEnd = Math.Min(duration - .5, Math.Max(0, firstSoundTime - keepPadding));
        }

        long trailingSilence = count - lastSound - 1;
        if (trailingSilence >= minimumSilence)
        {
            // Abfallende Energie kann ein musikalischer Ausklang sein. Den Ausklang nicht als Stille werten.
            if (!HasEnergyTrend(wave, lastSound + 1, rising: false))
                trailingStart = Math.Max(.5, (lastSound + 1) * window / 16000d + keepPadding);
        }

        if (leadingEnd is double end && trailingStart is double start && start - end < .5)
            return; // Bei kurzem hörbarem Inhalt keine überlappenden Randschnitte vorschlagen.
        if (leadingEnd is double leading && leading >= .25)
            track.Suggestions.Add(new()
            {
                Start = 0,
                End = leading,
                Category = "Stille",
                Reason = "Stille am Anfang erkannt. Ein kurzer Sicherheitspuffer vor dem ersten Ton bleibt erhalten.",
                ReviewRequired = false,
                Score = 1,
                Enabled = false,
                Location = "Anfang"
            });
        if (trailingStart is double trailing && duration - trailing >= .25)
            track.Suggestions.Add(new()
            {
                Start = trailing,
                End = duration,
                Category = "Stille",
                Reason = "Stille am Ende erkannt. Ein kurzer Sicherheitspuffer nach dem letzten Ton bleibt erhalten.",
                ReviewRequired = false,
                Score = 1,
                Enabled = false,
                Location = "Ende"
            });
    }

    private static long FindStableActivity(AudioSamples wave, bool fromStart, CancellationToken ct)
    {
        const int window = 320, blockWindows = 200;
        long count = wave.Length / window;
        var recent = new Queue<(long Index, bool Active)>();
        for (long processed = 0; processed < count; processed += blockWindows)
        {
            ct.ThrowIfCancellationRequested();
            int windows = (int)Math.Min(blockWindows, count - processed);
            long start = fromStart ? processed : count - processed - windows;
            float[] samples = wave.Read(start * window, windows * window);
            for (int step = 0; step < windows; step++)
            {
                int index = fromStart ? step : windows - step - 1;
                var (rms, peak) = Energy(samples.AsSpan(index * window, window));
                recent.Enqueue((start + index, rms > .00025f || peak > .001f));
                if (recent.Count > 5) recent.Dequeue();
                if (recent.Count == 5 && recent.Count(value => value.Active) >= 3)
                    return recent.First(value => value.Active).Index;
            }
        }
        return -1;
    }

    private static (float Rms, float Peak) Energy(ReadOnlySpan<float> samples)
    {
        double sum = 0; float peak = 0;
        foreach (float value in samples) { float magnitude = Math.Abs(value); sum += magnitude * magnitude; peak = Math.Max(peak, magnitude); }
        return ((float)Math.Sqrt(sum / samples.Length), peak);
    }

    private static bool HasEnergyTrend(AudioSamples wave, long boundary, bool rising)
    {
        const int windows = 25, window = 320;
        if (rising ? boundary > wave.Length / window - windows : boundary < windows) return false;
        float[] samples = wave.Read((rising ? boundary : boundary - windows) * window, windows * window);
        float[] rms = new float[windows];
        for (int index = 0; index < windows; index++) rms[index] = Energy(samples.AsSpan(index * window, window)).Rms;
        return HasEnergyTrend(rms, rising ? 0 : windows, rising);
    }

    private static bool HasEnergyTrend(float[] rms, int boundary, bool rising)
    {
        const int group = 5; // 100 ms
        const int groups = 5; // 500 ms
        if (rising ? boundary > rms.Length - group * groups : boundary < group * groups)
            return false;
        Span<double> energy = stackalloc double[groups];
        int first = rising ? boundary : boundary - group * groups;
        for (int g = 0; g < groups; g++)
        {
            double total = 0;
            for (int i = 0; i < group; i++)
                total += rms[first + g * group + i];
            energy[g] = total / group;
        }
        int trendSteps = 0;
        for (int i = 1; i < groups; i++)
        {
            bool increases = energy[i] > energy[i - 1] * 1.2 && energy[i] - energy[i - 1] > .00008;
            if (rising ? increases : energy[i] < energy[i - 1] / 1.2 && energy[i - 1] - energy[i] > .00008)
                trendSteps++;
        }
        return trendSteps >= 3 && energy.ToArray().Max() >= .0005;
    }

    private void AddRanges(TrackAnalysis track, List<Frame> frames, bool[] mask, string category, Func<Frame, float> strength)
    {
        // Kleine Lücken werden nur innerhalb bereits erkannter Abschnitte geschlossen.
        for (int i = 1; i < mask.Length - 1; i++)
            if (!mask[i] && mask[i - 1] && mask[i + 1])
                mask[i] = true;
        int start = -1;
        for (int i = 0; i <= mask.Length; i++)
        {
            if (i < mask.Length && mask[i])
            {
                if (start < 0)
                    start = i;
                continue;
            }
            if (start < 0)
                continue;
            int length = i - start;
            if (length >= (category == "Sprache" ? 2 : 3))
            {
                double a = Math.Max(0, frames[start].Time - .25), b = Math.Min(track.Duration, frames[i - 1].Time + 1.15);
                if (a < 2)
                    a = 0;
                if (track.Duration - b < 2)
                    b = track.Duration;
                // Nach einer Einleitung auch die anschließende nichtmusikalische Pause berücksichtigen.
                if (a == 0 && b < track.Duration - 5)
                {
                    for (int next = i; next + 2 < frames.Count && frames[next].Time < b + 12; next++)
                        if (frames[next].Time >= b && frames[next].Music > .65 && frames[next + 1].Music > .65 && frames[next + 2].Music > .65)
                        {
                            b = Math.Min(track.Duration, Math.Max(b, frames[next].Time - .15));
                            break;
                        }
                }
                // Auch eine Pause vor einer Abmoderation gehört zum zusammenhängenden
                // Rand. Bisher wurde nur die entsprechende Anfangspause berücksichtigt.
                if (b == track.Duration && a > 5)
                {
                    for (int previous = start - 1; previous >= 2 && frames[previous].Time > a - 12; previous--)
                        if (frames[previous].Time + .96 <= a && frames[previous].Music > .65
                            && frames[previous - 1].Music > .65 && frames[previous - 2].Music > .65)
                        {
                            a = Math.Max(0, Math.Min(a, frames[previous].Time + 1.11));
                            break;
                        }
                }
                var subset = frames.GetRange(start, length);
                var peak = subset.MaxBy(strength);
                bool middle = a > 0 && b < track.Duration;
                bool overlap = subset.Average(f => f.Music) > .25;
                string reason = category switch
                {
                    "Sprache" => "Gesprochene Passage erkannt. Sie kann eine Ansage, ein Dialog oder ein gewolltes Sample sein.",
                    "Publikum" => "Applaus, Jubel oder Publikum erkannt. Das beweist keine Live-Fassung.",
                    _ => "Nichtmusikalischer Klang erkannt: " + presentation.TranslateNoise(peak.NoiseIndex) + ". Im Songkontext prüfen."
                };
                if (middle)
                    reason += " Ein Innenschnitt entfernt auch diesen Zeitabschnitt der Begleitmusik.";
                if (overlap)
                    reason += " Musik liegt unter der erkannten Stelle.";
                track.Suggestions.Add(new()
                {
                    Start = a,
                    End = b,
                    Category = category,
                    Reason = reason,
                    ReviewRequired = middle || overlap,
                    Score = subset.Max(strength),
                    Enabled = false,
                    Location = a == 0 ? "Anfang" : b >= track.Duration - .01 ? "Ende" : "Im Stück"
                });
            }
            start = -1;
        }
    }

    public void Dispose()
    {
        session?.Dispose();
        transcriber.Dispose();
    }
}
