using System.Diagnostics;
using System.IO;
using System.Text.Json;
using MischWerk.MusikSchnitt;
using MischWerk.MusikSchnitt.Ramp;
using MischWerk.Musikredaktion.Services;

internal static partial class Program
{
    static async Task SeparatedRampAuditAsync(string[] args)
    {
        string Arg(string key) { int index = Array.IndexOf(args, key); return index >= 0 && index + 1 < args.Length ? args[index + 1] : throw new ArgumentException(key + " fehlt."); }
        using var manifest = JsonDocument.Parse(await File.ReadAllTextAsync(Arg("--manifest")));
        string output = Path.GetFullPath(Arg("--output"));
        if (!TestPaths.IsInBuild(output))
            throw new ArgumentException("Ramp-Abnahmebelege bleiben unter build/.");
        var analyzer = new SeparatedRampAnalyzer(Path.GetFullPath(Arg("--runtime")), SchnittWorkspace.AssetDirectory);
        var results = new List<object>();
        foreach (var item in manifest.RootElement.EnumerateArray())
        {
            string id = item.GetProperty("Id").GetString()!, path = Path.GetFullPath(item.GetProperty("Path").GetString()!);
            string before = Sha(path), audio = SharedAudioMetadata.AudioIdentity(path, CancellationToken.None)!;
            using var stop = new CancellationTokenSource(TimeSpan.FromMinutes(6));
            var timing = Stopwatch.StartNew();
            var result = await analyzer.AnalyzeAsync(path, stop.Token);
            Check(Sha(path) == before && SharedAudioMetadata.AudioIdentity(path, CancellationToken.None) == audio,
                "Tatsächliche lokale Ramp-Analyse erhält die Originaldatei und ihre Audiodaten: " + id);
            results.Add(new { Id = id, Path = path, SourceSha256 = before, AudioHashAlgorithm = RampMetadataFormat.HashAlgorithm,
                AudioSha256 = audio, Result = result, Method = SeparatedRampAnalyzer.Method, AnalysisVersion = SeparatedRampAnalyzer.Version,
                ModelSha256 = SeparatedRampAnalyzer.ModelSha256, Decoder = "naudio-3.3-original-file-clock-stereo-44100-wdl-16000",
                ReferenceFirstVoiceMs = item.TryGetProperty("ExpectedFirstVoiceMs", out var reference) ? reference.Clone() : (JsonElement?)null,
                TotalSeconds = timing.Elapsed.TotalSeconds, NetworkUsed = false, OriginalUnchanged = true });
            Directory.CreateDirectory(Path.GetDirectoryName(output)!);
            await File.WriteAllTextAsync(output, JsonSerializer.Serialize(new { AutomaticAnalysisActuallyExecuted = true,
                MaximumSeconds = 120, CpuThreads = 2, AudioUploaded = false, Results = results }, new JsonSerializerOptions { WriteIndented = true }));
            Console.WriteLine($"Tatsächliche Ramp {id}: {result.State}, {result.RampMs} ms, {timing.Elapsed.TotalSeconds:0.00} s.");
        }
    }
}
