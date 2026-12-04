using Aufbereitung.Audio;

namespace Aufbereitung;

public sealed record GainSettings { public const double StandardTarget = 89.0; }
public sealed record GainAnalysis(double SuggestedDb, double Peak)
{
    public double Volume => GainSettings.StandardTarget - SuggestedDb;
}

public static class Mp3Gain
{
    const double StepDb = 20 * 0.3010299956639812 / 4;
    public static GainAnalysis Analyze(string path, CancellationToken token = default)
        => AnalyzeAsync(path, token).GetAwaiter().GetResult();

    internal static async Task<GainAnalysis> AnalyzeAsync(string path, CancellationToken token = default)
    {
        using var timing = PerformanceTrace.Measure("Gain-Analyse", path);
        using var decoder = await SharedAudio.OpenAsync(path, token).ConfigureAwait(false);
        var analysis = new ReplayGain(decoder.SampleRate);
        if (decoder.Channels is < 1 or > 2) throw new InvalidOperationException("Nur Mono- und Stereo-MP3 werden unterstützt.");
        var samples = new float[8192]; double peak=0; int read;
        while ((read=decoder.ReadSamples(samples,0,samples.Length))>0)
        {
            token.ThrowIfCancellationRequested();
            for(int i=0;i<read;i+=decoder.Channels)
            {
                double left=samples[i]*32768.0, right=decoder.Channels==1?left:samples[i+1]*32768.0;
                if(!double.IsFinite(left) || !double.IsFinite(right)) throw new InvalidDataException("Ungültige Audiosamples.");
                peak=Math.Max(peak,Math.Max(Math.Abs(left),Math.Abs(right)));
                analysis.Add(left,right);
            }
        }
        return new(analysis.Gain(),peak);
    }
    public static string Normalize(string path, string originalPath, Track track, CancellationToken token, Action<string>? progress)
        => NormalizeAsync(path, originalPath, track, token, progress).GetAwaiter().GetResult();

    internal static async Task<string> NormalizeAsync(string path, string originalPath, Track track, CancellationToken token, Action<string>? progress)
    {
        track.LastGainSteps = 0;
        progress?.Invoke("Lautstärke analysieren: " + track.SourceName);
        var before = await AnalyzeAsync(path, token).ConfigureAwait(false);
        if(before.Peak<=0.00001)
        {
            Mp3Frames.VerifyTransformation(originalPath, path, 0, token);
            return "Stille: keine Pegeländerung nötig.";
        }
        int proposed=(int)Math.Round(before.SuggestedDb/StepDb,MidpointRounding.AwayFromZero);
        int clipLimit=(int)Math.Floor(4*Math.Log2(32767.0/before.Peak));
        int steps=Math.Min(proposed,clipLimit);
        if(steps==0)
        {
            Mp3Frames.VerifyTransformation(originalPath, path, 0, token);
            return $"Ziel 89,0 dB: bereits passend oder durch Clipping-Schutz begrenzt ({before.Volume:0.0} dB). Keine Änderung der Audiodaten.";
        }
        progress?.Invoke("Verlustfrei auf 89,0 dB Zielpegel abgleichen: " + track.SourceName);
        Mp3Frames.Visit(path,steps,true,token);
        Mp3Frames.VerifyTransformation(originalPath, path, steps, token);
        progress?.Invoke("Pegel und Clipping kontrollieren: " + track.SourceName);
        var after = await AnalyzeAsync(path, token).ConfigureAwait(false);
        if(after.Peak>32768.5) throw new InvalidOperationException("Die Spitzenkontrolle ist fehlgeschlagen. Original bleibt erhalten.");
        if(Math.Abs((before.SuggestedDb-after.SuggestedDb)-steps*StepDb)>0.35)
            throw new InvalidOperationException("Die gemessene Pegeländerung ist unerwartet. Original bleibt erhalten.");
        string limited=steps<proposed?" Ziel zum Clipping-Schutz begrenzt.":"";
        track.LastGainSteps = steps;
        return $"Pegel: {before.Volume:0.0} → {after.Volume:0.0} dB · Standardziel 89,0 dB · verlustfrei.{limited}";
    }
}
