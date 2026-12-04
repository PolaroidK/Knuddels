using System.Diagnostics;
using System.IO;
using System.Text.Json;
using MischWerk.MusikSchnitt;
using MischWerk.MusikSchnitt.Ramp;
using MischWerk.Musikredaktion.Services;

internal static partial class Program
{
    static async Task<(RampMetadata Ramp, string Proof, long Correction)> PrepareAutomaticRampReferenceAsync(
        string referenceProof, string source, string title, string runtime, string root, FirebaseMusicRepository producer)
    {
        using var reference = JsonDocument.Parse(await File.ReadAllTextAsync(referenceProof));
        var item = reference.RootElement.GetProperty("Results").EnumerateArray().Single();
        string original = item.GetProperty("Path").GetString()!, originalHash = item.GetProperty("SourceSha256").GetString()!,
            audioHash = item.GetProperty("AudioSha256").GetString()!;
        long expected = item.GetProperty("ReferenceFirstVoiceMs").GetInt64();
        if (!reference.RootElement.GetProperty("AutomaticAnalysisActuallyExecuted").GetBoolean()
            || Sha(original) != originalHash || SharedAudioMetadata.AudioIdentity(original, CancellationToken.None) != audioHash)
            throw new InvalidDataException("Die öffentliche Analyse-/Aufnahmereferenz ist nicht unverändert vorhanden.");
        File.Copy(original, source, true);
        using (var tags = TagLib.File.Create(source))
        { tags.Tag.Title = title; tags.Tag.Performers = ["Öffentliche Jamendo-Referenz"]; tags.Save(); }
        if (RampTagCodec.HasOwnFrame(source)) throw new InvalidDataException("Die Analyse beginnt mit einer Kopie ohne Ramp-Tag.");
        var timing = Stopwatch.StartNew();
        using (var queue = new RampAnalysisQueue
        {
            Lease = producer.AcquireFileProcessingAsync,
            Analyze = (path, ct) => new SeparatedRampAnalyzer(Path.GetFullPath(runtime), SchnittWorkspace.AssetDirectory).AnalyzeAsync(path, ct)
        })
        {
            await queue.RefreshAsync(Path.GetDirectoryName(source)!);
            using var timeout = new CancellationTokenSource(TimeSpan.FromMinutes(6));
            while (queue.Remaining > 0) await Task.Delay(200, timeout.Token);
        }
        var ramp = RampTagCodec.Read(source, audioHash) ?? throw new InvalidDataException("Die Produktqueue hat keinen gültigen Ramp-Tag gespeichert.");
        Check(ramp is { Origin: "automatic", State: "estimated", Method: SeparatedRampAnalyzer.Method, AnalysisVersion: SeparatedRampAnalyzer.Version }
            && ramp.ModelSha256 == SeparatedRampAnalyzer.ModelSha256 && ramp.AudioSha256 == audioHash,
            "Die normale Produktqueue berechnet und speichert eine echte automatische Ramp mit unveränderter Audioidentität");
        Check(ramp.RampMs <= expected && expected - ramp.RampMs <= 1000,
            "Die einzelne automatische Referenz liegt konservativ höchstens eine Sekunde vor der offiziellen Stimmeinsatzannotation");
        Check(Sha(original) == originalHash, "Die öffentliche Originalreferenz bleibt während der gesamten Produktanalyse unverändert");
        string proof = Path.Combine(root, "analysis-proof.json");
        await File.WriteAllTextAsync(proof, JsonSerializer.Serialize(new
        {
            NormalProductQueueActuallyExecuted = true, AutomaticAnalysisActuallyExecuted = true, Method = ramp.Method,
            ramp.AnalysisVersion, ramp.ModelSha256, ramp.AudioHashAlgorithm, ramp.AudioSha256,
            Reference = new { Corpus = "Jamendo singing voice annotations", Source = "https://zenodo.org/records/2585988",
                Case = item.GetProperty("Id").GetString(), OriginalSourceSha256 = originalHash, FirstVoiceMs = expected,
                TimeBasis = "Offizielle Annotation der ursprünglichen Aufnahme; NAudio-Dateiuhr separat geprüft" },
            Ramp = JsonSerializer.Deserialize<JsonElement>(RampMetadataFormat.Serialize(ramp)),
            ErrorAgainstAnnotationMs = ramp.RampMs - expected, TotalSeconds = timing.Elapsed.TotalSeconds,
            NetworkUsedForAnalysis = false, OriginalUnchanged = true, GeneralAccuracyClaim = false
        }, new JsonSerializerOptions { WriteIndented = true }));
        // Für den anschließenden Transportnachweis zunächst eine schon vorhandene
        // taglose Empfängerkopie herstellen; die echte Analysemarke bleibt unverändert.
        RampTagCodec.RemoveFromPreparedCopy(source);
        return (ramp, proof, expected);
    }
}
