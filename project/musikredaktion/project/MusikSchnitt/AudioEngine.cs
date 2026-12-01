using System.Diagnostics;
using System.Globalization;

namespace MischWerk.MusikSchnitt;

public sealed class AudioEngine
{
    public string ExecutablePath
    {
        get;
    }
    public AudioEngine(string assets) => ExecutablePath = Path.Combine(assets, "ffmpeg.exe");
    private static string N(double value) => value.ToString("0.000000", CultureInfo.InvariantCulture);

    public Task RunAsync(IEnumerable<string> args, CancellationToken ct = default) => RunToStreamAsync(args, Stream.Null, ct);

    private async Task RunToStreamAsync(IEnumerable<string> args, Stream output, CancellationToken ct)
    {
        if (!File.Exists(ExecutablePath))
            throw new FileNotFoundException("FFmpeg fehlt im Ordner assets.", ExecutablePath);
        var info = new ProcessStartInfo(ExecutablePath) { UseShellExecute = false, CreateNoWindow = true, RedirectStandardOutput = true, RedirectStandardError = true };
        foreach (var arg in args)
            info.ArgumentList.Add(arg);
        using var process = Process.Start(info) ?? throw new IOException("Die Audioverarbeitung konnte nicht gestartet werden.");
        using var registration = ct.Register(() => { try { if (!process.HasExited) process.Kill(true); } catch (InvalidOperationException) { } });
        var errorTask = ReadErrorsAsync(process.StandardError, ct);
        try
        {
            await process.StandardOutput.BaseStream.CopyToAsync(output, ct);
            await process.WaitForExitAsync(ct);
            string errors = await errorTask;
            ct.ThrowIfCancellationRequested();
            if (process.ExitCode != 0) throw new IOException("Audioverarbeitung fehlgeschlagen: " + errors);
        }
        finally
        {
            try { if (!process.HasExited) process.Kill(true); await process.WaitForExitAsync(CancellationToken.None); }
            catch (InvalidOperationException) { }
            try { await errorTask; } catch (OperationCanceledException) { }
        }
    }

    static async Task<string> ReadErrorsAsync(StreamReader reader, CancellationToken ct)
    {
        char[] block = new char[4096];
        var errors = new System.Text.StringBuilder(1600);
        int count;
        while ((count = await reader.ReadAsync(block.AsMemory(), ct)) > 0)
            if (errors.Length < 1600) errors.Append(block, 0, Math.Min(count, 1600 - errors.Length));
        return errors.ToString();
    }

    internal Task<DecodedAudio> DecodeToTemporaryAsync(string file, CancellationToken ct = default) => DecodeToTemporaryCoreAsync(file, null, ct);

    internal Task<DecodedAudio> DecodePrefixToTemporaryAsync(string file, double maximumSeconds, CancellationToken ct)
    {
        if (!double.IsFinite(maximumSeconds) || maximumSeconds < 1 || maximumSeconds > 600) throw new ArgumentOutOfRangeException(nameof(maximumSeconds));
        return DecodeToTemporaryCoreAsync(file, maximumSeconds, ct);
    }

    async Task<DecodedAudio> DecodeToTemporaryCoreAsync(string file, double? maximumSeconds, CancellationToken ct)
    {
        var audio = new DecodedAudio();
        try
        {
            List<string> args = ["-v", "error", "-nostdin", "-i", file];
            if (maximumSeconds is { } seconds) args.AddRange(["-t", N(seconds)]);
            args.AddRange(["-vn", "-f", "f32le", "-ar", "16000", "-ac", "1", "pipe:1"]);
            await RunToStreamAsync(args, audio.Stream, ct);
            await audio.Stream.FlushAsync(ct);
            if (audio.Stream.Length % sizeof(float) != 0) throw new InvalidDataException("Die dekodierte Tonspur ist unvollständig.");
            return audio;
        }
        catch { audio.Dispose(); throw; }
    }

    public async Task<string> PreviewTrackAsync(TrackAnalysis track, string tempFolder, CancellationToken ct = default)
    {
        Directory.CreateDirectory(tempFolder);
        var dest = Path.Combine(tempFolder, Guid.NewGuid() + ".wav");
        await RunAsync(["-v", "error", "-nostdin", "-i", track.FilePath, "-vn", "-ac", "1", "-ar", "16000", "-codec:a", "pcm_s16le", dest], ct);
        return dest;
    }

    public async Task<string> PreviewAsync(TrackAnalysis track, CutSuggestion cut, bool after, string tempFolder, CancellationToken ct = default)
    {
        Directory.CreateDirectory(tempFolder);
        var dest = Path.Combine(tempFolder, Guid.NewGuid() + ".wav");
        if (!after)
            await RunAsync(["-v", "error", "-nostdin", "-ss", N(cut.Start), "-i", track.FilePath, "-t", N(cut.End - cut.Start), "-vn", "-ac", "1", "-ar", "16000", "-codec:a", "pcm_s16le", dest], ct);
        else
        {
            double left = Math.Min(2, cut.Start), right = Math.Min(2, track.Duration - cut.End);
            if (left < .05 && right < .05)
                throw new InvalidOperationException("Es bleibt keine Hörprobe übrig.");
            string filter;
            if (left < .05)
                filter = $"[0:a]atrim=start={N(cut.End)}:end={N(cut.End + right)},asetpts=PTS-STARTPTS,afade=t=in:d=0.02[a]";
            else if (right < .05)
                filter = $"[0:a]atrim=start={N(cut.Start - left)}:end={N(cut.Start)},asetpts=PTS-STARTPTS,afade=t=out:st={N(Math.Max(0, left - .15))}:d=0.15[a]";
            else
                filter = $"[0:a]atrim=start={N(cut.Start - left)}:end={N(cut.Start)},asetpts=PTS-STARTPTS[l];[0:a]atrim=start={N(cut.End)}:end={N(cut.End + right)},asetpts=PTS-STARTPTS[r];[l][r]acrossfade=d=0.08:c1=tri:c2=tri[a]";
            await RunAsync(["-v", "error", "-nostdin", "-i", track.FilePath, "-filter_complex", filter, "-map", "[a]", "-ac", "1", "-ar", "16000", "-codec:a", "pcm_s16le", dest], ct);
        }
        return dest;
    }

    public static List<string> ExportArguments(string source, string destination, double duration, IReadOnlyList<TimeRange> cuts)
    {
        var keep = CutPlan.Keep(duration, cuts);
        if (keep.Count == 0)
            throw new InvalidOperationException("Es bleibt keine Musik übrig.");
        List<string> filters = [];
        for (int i = 0; i < keep.Count; i++)
            filters.Add($"[0:a]atrim=start={N(keep[i].Start)}:end={N(keep[i].End)},asetpts=PTS-STARTPTS[k{i}]");
        string current = "k0";
        double expected = keep.Sum(x => x.Length);
        for (int i = 1; i < keep.Count; i++)
        {
            double join = Math.Min(.08, Math.Min(keep[i - 1].Length, keep[i].Length) / 4);
            filters.Add($"[{current}][k{i}]acrossfade=d={N(join)}:c1=tri:c2=tri[j{i}]");
            current = $"j{i}";
            expected -= join;
        }
        filters.Add($"[{current}]afade=t=in:d=0.015,afade=t=out:st={N(Math.Max(0, expected - .10))}:d=0.10[a]");
        return ["-v", "error", "-nostdin", "-i", source, "-filter_complex", string.Join(';', filters), "-map", "[a]", "-map_metadata", "0", "-codec:a", "libmp3lame", "-q:a", "0", "-id3v2_version", "3", destination];
    }

    internal static string ExportDestination(string source, string outputFolder) =>
        Path.GetExtension(source).Equals(".mp3", StringComparison.OrdinalIgnoreCase)
        && Path.GetFullPath(Path.GetDirectoryName(source)!).Equals(Path.GetFullPath(outputFolder), StringComparison.OrdinalIgnoreCase)
            ? Path.GetFullPath(source) : Path.GetFullPath(Path.Combine(outputFolder, Path.GetFileNameWithoutExtension(source).TrimEnd() + ".mp3"));

    public async Task<string> ExportAsync(TrackAnalysis track, string outputFolder, CancellationToken ct = default)
    {
        var cuts = CutPlan.Normalize(track.Duration, track.Suggestions);
        if (cuts.Count == 0)
            throw new InvalidOperationException("Für diese Datei ist kein Schnitt ausgewählt.");
        if (string.IsNullOrWhiteSpace(track.SourceHash) || !string.Equals(await Format.HashAsync(track.FilePath, ct), track.SourceHash, StringComparison.OrdinalIgnoreCase))
            throw new InvalidOperationException("Die Originaldatei wurde seit der Analyse verändert. Bitte erneut analysieren.");
        Directory.CreateDirectory(outputFolder);
        var destination = ExportDestination(track.FilePath, outputFolder);
        string temp = Path.Combine(outputFolder, ".mischwerk-schnitt-" + Guid.NewGuid() + ".mp3");
        try
        {
            await RunAsync(ExportArguments(track.FilePath, temp, track.Duration, cuts), ct);
            // Die vollständige Schnittfassung vor dem Ersetzen prüfen.
            using var validation = await DecodeToTemporaryAsync(temp, ct);
            var keep = CutPlan.Keep(track.Duration, cuts);
            double expected = keep.Sum(x => x.Length);
            for (int i = 1; i < keep.Count; i++)
                expected -= Math.Min(.08, Math.Min(keep[i - 1].Length, keep[i].Length) / 4);
            if (Math.Abs(validation.Length / 16000d - expected) > .15)
                throw new IOException("Die erzeugte Datei hat eine unerwartete Länge.");
            if (!string.Equals(await Format.HashAsync(track.FilePath, ct), track.SourceHash, StringComparison.OrdinalIgnoreCase))
                throw new IOException("Die Quelle wurde während des Exports verändert.");
            File.Move(temp, destination, true);
            return destination;
        }
        finally { if (File.Exists(temp)) File.Delete(temp); }
    }
}
