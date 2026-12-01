using System.Diagnostics;

namespace MischWerk.MusikSchnitt.Ramp;

public sealed record VocalOnsetProbeResult(string Method, string Decoder, string State, long? CandidateMs, long WindowMs,
    long AnalyzedUntilMs, float PeakScore, double DecodeSeconds, double InferenceSeconds, double TotalSeconds, string SourceSha256);

// Messbare Vergleichsbasis, ausdrücklich kein bereits freigegebenes Ramp-Verfahren.
// Modell-Scores sind unkalibrierte Klassenwerte und keine Trefferwahrscheinlichkeiten.
public sealed class VocalOnsetProbe(AudioEngine audio, string assets) : IDisposable
{
    readonly Analyzer classifier = new(audio, assets);
    public Task<VocalOnsetProbeResult> AnalyzeAsync(string path, double maximumSeconds = 120, CancellationToken ct = default) =>
        AnalyzeCoreAsync(path, maximumSeconds, false, ct);
    public Task<VocalOnsetProbeResult> AnalyzeCanonicalAsync(string path, double maximumSeconds = 120, CancellationToken ct = default)
    {
        if (!OperatingSystem.IsWindows()) throw new PlatformNotSupportedException("Die kanonische Ramp-Dateiuhr benötigt wie das Live Studio Windows.");
        return AnalyzeCoreAsync(path, maximumSeconds, true, ct);
    }
    Task<VocalOnsetProbeResult> AnalyzeCoreAsync(string path, double maximumSeconds, bool canonical, CancellationToken ct) =>
        Task.Run<VocalOnsetProbeResult>(async () =>
        {
            var total = Stopwatch.StartNew();
            string before = await Format.HashAsync(path, ct);
            var decode = Stopwatch.StartNew();
            using var wave = canonical && OperatingSystem.IsWindows()
                ? await CanonicalRampDecoder.DecodePrefixAsync(path, maximumSeconds, ct)
                : await audio.DecodePrefixToTemporaryAsync(path, maximumSeconds, ct);
            decode.Stop();
            var inference = Stopwatch.StartNew();
            var frames = classifier.Classify(wave, null, ct);
            inference.Stop();
            var result = Evaluate(frames, wave.Length * 1000 / 16000);
            if (!before.Equals(await Format.HashAsync(path, ct), StringComparison.OrdinalIgnoreCase))
                throw new IOException("Die Quelldatei wurde während der Ramp-Erprobung verändert.");
            return new(canonical ? "yamnet-naudio-baseline-v1" : "yamnet-baseline-v1", canonical ? "naudio-3.3-file-clock" : "ffmpeg-gapless", result.State, result.TimeMs, 960, wave.Length * 1000 / 16000,
                frames.Select(frame => frame.Vocal).DefaultIfEmpty().Max(), decode.Elapsed.TotalSeconds,
                inference.Elapsed.TotalSeconds, total.Elapsed.TotalSeconds, before);
        }, ct);

    internal static (string State, long? TimeMs) Evaluate(IReadOnlyList<Analyzer.Frame> frames, long analyzedMs)
    {
        if (analyzedMs < 975 || frames.Count == 0) return ("unavailable", null);
        int first = -1;
        for (int index = 0; index < frames.Count; index++)
            if (frames[index].Vocal >= .25f) { first = index; break; }
        if (first < 0) return ("not-detected-in-scan", null);
        // Bereits ein früher schwacher Hinweis verhindert eine spätere vermeintlich sichere Ramp.
        bool sustained = first + 1 < frames.Count && frames[first + 1].Vocal >= .25f
            && Math.Max(frames[first].Vocal, frames[first + 1].Vocal) >= .55f;
        long time = (long)Math.Round(frames[first].Time * 1000);
        return (sustained ? time == 0 ? "immediate-candidate" : "candidate" : "uncertain", time);
    }
    public void Dispose() => classifier.Dispose();
}
