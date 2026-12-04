using System.Diagnostics;
using System.Runtime.InteropServices;
using System.Runtime.Versioning;
using NAudio.Wave;
using NAudio.Wave.SampleProviders;

namespace MischWerk.MusikSchnitt.Ramp;

public sealed record RampAnalysisResult(string State, long? RampMs, long DurationMs, long AnalyzedUntilMs, long? UncertaintyMs);

[SupportedOSPlatform("windows")]
public sealed class SeparatedRampAnalyzer(string runtimeDirectory, string assets)
{
    public const string Method = "htdemucs-yamnet-naudio";
    public const string Version = "conservative-v1";
    public const string ModelSha256 = "8726e21a993978c7ba086d3872e7608d7d5bfca646ca4aca459ffda844faa8b4";
    // Die Versionskennung bindet zusätzlich YAMNet, Decoder und die fest validierte Entscheidung.
    public async Task<RampAnalysisResult> AnalyzeAsync(string source, CancellationToken ct, IProgress<string>? status = null)
    {
        string directory = Path.Combine(Path.GetTempPath(), "MischWerk", "Ramp", Guid.NewGuid().ToString("N"));
        Directory.CreateDirectory(directory);
        string input = Path.Combine(directory, "input.f32"), output = Path.Combine(directory, "vocal.f32");
        try
        {
            var clock = await Task.Run(() => Decode(source, input, ct), ct).ConfigureAwait(false);
            var start = new ProcessStartInfo(Path.Combine(runtimeDirectory, "python.exe"))
            { UseShellExecute = false, CreateNoWindow = true, RedirectStandardOutput = true, RedirectStandardError = true, WorkingDirectory = runtimeDirectory };
            foreach (string argument in new[] { "-I", "-S", "-B", Path.Combine(runtimeDirectory, "SeparateVocals.py"), "--input", input,
                "--output", output, "--model", Path.Combine(runtimeDirectory, "Modelle", "955717e8-8726e21a.th") }) start.ArgumentList.Add(argument);
            start.Environment["OMP_NUM_THREADS"] = "2"; start.Environment["MKL_NUM_THREADS"] = "2";
            start.Environment["OPENBLAS_NUM_THREADS"] = "2"; start.Environment["PYTHONDONTWRITEBYTECODE"] = "1";
            status?.Report("Stimme wird auf diesem PC analysiert …");
            using var process = Process.Start(start) ?? throw new IOException("Die lokale Ramp-Analyse konnte nicht gestartet werden.");
            try { process.PriorityClass = ProcessPriorityClass.BelowNormal; } catch (System.ComponentModel.Win32Exception) { }
            using var stop = ct.Register(() => { try { if (!process.HasExited) process.Kill(true); } catch (InvalidOperationException) { } });
            Task<string> error = process.StandardError.ReadToEndAsync(ct), text = process.StandardOutput.ReadToEndAsync(ct);
            using var timeout = CancellationTokenSource.CreateLinkedTokenSource(ct); timeout.CancelAfter(TimeSpan.FromMinutes(6));
            try { await process.WaitForExitAsync(timeout.Token).ConfigureAwait(false); }
            catch { try { if (!process.HasExited) process.Kill(true); } catch (InvalidOperationException) { } throw; }
            await Task.WhenAll(error, text).ConfigureAwait(false); ct.ThrowIfCancellationRequested();
            if (process.ExitCode != 0 || !File.Exists(output) || new FileInfo(output).Length != new FileInfo(input).Length)
                throw new IOException("Die lokale Ramp-Analyse konnte nicht abgeschlossen werden. Die Musikdatei bleibt unverändert.");
            return await Task.Run(() => Evaluate(output, clock.DurationMs, clock.AnalyzedMs, ct), ct).ConfigureAwait(false);
        }
        finally
        {
            foreach (string path in new[] { input, output }) try { File.Delete(path); } catch (IOException) { }
            try { Directory.Delete(directory); } catch (IOException) { }
        }
    }

    static (long DurationMs, long AnalyzedMs) Decode(string source, string destination, CancellationToken ct)
    {
        using var reader = new AudioFileReader(source);
        long duration = (long)Math.Round(reader.TotalTime.TotalMilliseconds);
        if (duration is < 1000 or > 604800000) throw new InvalidDataException("Der Titel ist für die Ramp-Analyse zu kurz oder zu lang.");
        ISampleProvider samples = reader.WaveFormat.Channels switch
        { 1 => new MonoToStereoSampleProvider(reader), 2 => reader, _ => throw new InvalidDataException("Ramp unterstützt Mono und Stereo.") };
        if (samples.WaveFormat.SampleRate != 44100) samples = new WdlResamplingSampleProvider(samples, 44100);
        using var file = new FileStream(destination, FileMode.CreateNew, FileAccess.Write, FileShare.None);
        float[] buffer = new float[88200]; long remaining = 120L * 88200, countTotal = 0;
        while (remaining > 0)
        {
            ct.ThrowIfCancellationRequested();
            int count = samples.Read(buffer.AsSpan(0, (int)Math.Min(remaining, buffer.Length))); if (count == 0) break;
            file.Write(MemoryMarshal.AsBytes(buffer.AsSpan(0, count))); remaining -= count; countTotal += count;
        }
        return (duration, Math.Min(duration, countTotal * 1000 / 88200));
    }

    RampAnalysisResult Evaluate(string path, long duration, long analyzed, CancellationToken ct)
    {
        using var stream = File.OpenRead(path);
        using var raw = new RawSourceWaveStream(stream, WaveFormat.CreateIeeeFloatWaveFormat(44100, 2));
        var mono = new StereoToMonoSampleProvider(raw.ToSampleProvider()) { LeftVolume = .5f, RightVolume = .5f };
        var resampled = new WdlResamplingSampleProvider(mono, 16000);
        using var wave = new DecodedAudio(); float[] buffer = new float[16000];
        for (int count; (count = resampled.Read(buffer)) > 0;)
        { ct.ThrowIfCancellationRequested(); wave.Stream.Write(MemoryMarshal.AsBytes(buffer.AsSpan(0, count))); }
        using var classifier = new Analyzer(new AudioEngine(assets), assets);
        var result = VocalOnsetProbe.Evaluate(classifier.Classify(wave, null, ct), analyzed);
        string state = result.State is "candidate" or "immediate-candidate" ? "estimated" : result.State;
        return new(state, result.TimeMs, duration, analyzed, result.TimeMs is null ? null : 960);
    }
}
