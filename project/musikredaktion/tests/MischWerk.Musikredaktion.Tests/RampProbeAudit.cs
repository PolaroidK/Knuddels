using System.Diagnostics;
using System.IO;
using System.Security.Cryptography;
using System.Text.Json;
using MischWerk.MusikSchnitt;
using MischWerk.MusikSchnitt.Ramp;
using MischWerk.Musikredaktion.Services;

internal static partial class Program
{
    sealed record RampProbeCase(string Id, string Path, long? ExpectedFirstVoiceMs = null, bool KnownNoVoice = false);
    static async Task RampProbeAsync(string[] args)
    {
        int manifestIndex = Array.IndexOf(args, "--manifest"), outputIndex = Array.IndexOf(args, "--output");
        if (manifestIndex < 0 || outputIndex < 0 || manifestIndex + 1 >= args.Length || outputIndex + 1 >= args.Length)
            throw new ArgumentException("Die lesende Ramp-Erprobung benötigt --manifest und --output.");
        var cases = JsonSerializer.Deserialize<RampProbeCase[]>(File.ReadAllText(args[manifestIndex + 1]))
            ?? throw new InvalidDataException("Die Ramp-Prüfliste ist leer.");
        if (cases.Length is < 1 or > 100 || cases.Any(item => !File.Exists(item.Path)) || cases.Select(item => item.Id).Distinct().Count() != cases.Length)
            throw new InvalidDataException("Die Ramp-Prüfliste benötigt 1–100 vorhandene Dateien mit eindeutigen Kennungen.");
        string output = Path.GetFullPath(args[outputIndex + 1]);
        string build = TestPaths.BuildRoot + Path.DirectorySeparatorChar;
        if (!output.StartsWith(build, StringComparison.OrdinalIgnoreCase)) throw new ArgumentException("Ramp-Erprobungsdaten bleiben unter build/.");
        Directory.CreateDirectory(Path.GetDirectoryName(output)!);
        using var model = File.OpenRead(Path.Combine(SchnittWorkspace.AssetDirectory, "yamnet.onnx"));
        string modelHash = Convert.ToHexString(SHA256.HashData(model)).ToLowerInvariant();
        using var probe = new VocalOnsetProbe(new AudioEngine(SchnittWorkspace.AssetDirectory), SchnittWorkspace.AssetDirectory);
        using var process = Process.GetCurrentProcess();
        List<object> results = [];
        foreach (var item in cases)
        {
            TimeSpan cpu = process.TotalProcessorTime;
            using var limit = new CancellationTokenSource(TimeSpan.FromMinutes(3));
            var result = args.Contains("--canonical") ? await probe.AnalyzeCanonicalAsync(item.Path, 120, limit.Token) : await probe.AnalyzeAsync(item.Path, 120, limit.Token);
            long? error = item.ExpectedFirstVoiceMs is { } expected && result.CandidateMs is { } candidate ? candidate - expected : null;
            results.Add(new { item.Id, SourcePath = item.Path, Result = result, item.ExpectedFirstVoiceMs, item.KnownNoVoice,
                ErrorMs = error, CpuSeconds = (process.TotalProcessorTime - cpu).TotalSeconds,
                WorkingSetBytes = process.WorkingSet64, PeakWorkingSetBytes = process.PeakWorkingSet64 });
            var report = new { Method = result.Method, ModelSHA256 = modelHash, Experimental = true,
                QualityValidated = false, SourceFilesReadOnly = true, NetworkUsed = false, LogicalProcessors = Environment.ProcessorCount, Results = results };
            string temporary = output + ".tmp";
            File.WriteAllText(temporary, JsonSerializer.Serialize(report, new JsonSerializerOptions { WriteIndented = true }));
            File.Move(temporary, output, true);
            Console.WriteLine($"Ramp-Probe {item.Id}: {result.State}, Kandidat {result.CandidateMs?.ToString() ?? "unbekannt"} ms, {result.TotalSeconds:0.00} s; keine Tags geschrieben.");
        }
    }

    static void RampPolicyAudit()
    {
        static Analyzer.Frame Frame(double time, float score) => new(time, 0, 0, 0, 0, 0, 0, 0, score);
        Check(VocalOnsetProbe.Evaluate([], 0) == ("unavailable", null), "Ramp: fehlende Analyse ist unbekannt und niemals null Sekunden freie Zeit");
        Check(VocalOnsetProbe.Evaluate([Frame(0, .01f), Frame(.48, .02f)], 1440) == ("not-detected-in-scan", null),
            "Ramp: kein Stimmeinsatz im Prüfausschnitt ist kein Nachweis einer unbegrenzten Ramp");
        Check(VocalOnsetProbe.Evaluate([Frame(0, .8f), Frame(.48, .7f)], 1440) == ("immediate-candidate", 0),
            "Ramp: ein sofortiger vorläufiger Stimmeinsatz bleibt von unbekannt unterscheidbar");
        Check(VocalOnsetProbe.Evaluate([Frame(0, .3f), Frame(.48, .01f), Frame(.96, .9f), Frame(1.44, .8f)], 2400) == ("uncertain", 0),
            "Ramp: ein früher unsicherer Stimmhinweis wird nicht durch eine spätere vermeintlich sichere Marke übergangen");
        Check(VocalOnsetProbe.Evaluate([Frame(0, .01f), Frame(.48, .8f), Frame(.96, .7f)], 1920) == ("candidate", 480),
            "Ramp: Modellfenster liefern ausdrücklich nur einen vorläufigen Zeitkandidaten");
    }

    static async Task RampClockAuditAsync(string[] args)
    {
        int input = Array.IndexOf(args, "--input");
        if (input < 0 || input + 1 >= args.Length) throw new ArgumentException("Zeitvergleich benötigt --input.");
        string path = Path.GetFullPath(args[input + 1]);
        var audio = new AudioEngine(SchnittWorkspace.AssetDirectory);
        bool canonical = args.Contains("--canonical");
        using var decoded = canonical ? await CanonicalRampDecoder.DecodePrefixAsync(path, 30, CancellationToken.None)
            : await audio.DecodePrefixToTemporaryAsync(path, 30, CancellationToken.None);
        long? first = null;
        for (long start = 0; start < decoded.Length && first is null; start += 16000)
        {
            var samples = decoded.Read(start, (int)Math.Min(16000, decoded.Length - start));
            int index = Array.FindIndex(samples, sample => Math.Abs(sample) > .01f);
            if (index >= 0) first = start + index;
        }
        var measurement = new { Decoder = canonical ? "NAudio-3.3-FileClock-Wdl-16000-mono" : "FFmpeg-f32le-16000-mono", SampleRate = 16000,
            Threshold = .01, FirstSample = first, FirstTimeMs = first * 1000d / 16000,
            AudioHashAlgorithm = "mp3-audiobounds-sha256-v1", AudioSha256 = SharedAudioMetadata.AudioIdentity(path, CancellationToken.None) };
        File.WriteAllText(TestPaths.BuildPath(canonical ? "ramp-clock-canonical-result.json" : "ramp-clock-result.json"), JsonSerializer.Serialize(measurement, new JsonSerializerOptions { WriteIndented = true }));
        Console.WriteLine(JsonSerializer.Serialize(measurement));
    }
}
