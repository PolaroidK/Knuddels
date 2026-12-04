using System.Globalization;
using System.Text;
using System.Text.Json;

namespace MischWerk.MusikDownload;

public sealed record AudioEncodingResult(double DurationSeconds);

/// <summary>MP3-Kodierung mit festen 320 kbit/s. Die Lautstärke der Quelle bleibt unverändert.</summary>
public sealed class AudioEncoder(string toolsDirectory)
{
    public event Action<string>? Log;
    public async Task<AudioEncodingResult> ConvertAsync(string source, string target, int bitrate, MusicMetadata music,
        double expectedDuration = 0, Action<DownloadProgress>? progress = null, CancellationToken token = default)
    {
        if (bitrate != 320) throw new DownloadException("Musik wird ausschließlich mit 320 kbit/s gespeichert.");
        music = music.NormalizeGenres();
        var runner = new ProcessRunner();
        var errors = new Queue<string>();
        var args = new List<string> { "-hide_banner", "-loglevel", "error", "-nostdin", "-y", "-i", source,
            "-map", "0:a:0", "-vn", "-c:a", "libmp3lame", "-b:a", "320k", "-ar", "44100", "-ac", "2" };
        args.AddRange(MusicTags.EncodingArguments(music));
        args.AddRange(["-progress", "pipe:1", "-nostats", "-f", "mp3", target]);
        progress?.Invoke(new(DownloadPhase.Converting, music.DisplayTitle, 0, "MP3 mit 320 kbit/s wird erstellt …"));
        int exit = await runner.RunAsync(Path.Combine(toolsDirectory, "ffmpeg.exe"), args, (line, error) =>
        {
            if (error) { errors.Enqueue(line); while (errors.Count > 20) errors.Dequeue(); }
            else if (line.StartsWith("out_time_us=", StringComparison.Ordinal) && long.TryParse(line[12..], out long micros))
                progress?.Invoke(new(DownloadPhase.Converting, music.DisplayTitle, expectedDuration > 0 ? Math.Clamp(micros / 1_000_000d / expectedDuration * 100, 0, 100) : null, "MP3 wird erstellt …"));
        }, token);
        if (exit != 0) throw new DownloadException("Die MP3-Umwandlung ist fehlgeschlagen.", string.Join('\n', errors));
        MusicTags.WriteGenres(target, music);
        progress?.Invoke(new(DownloadPhase.Verifying, music.DisplayTitle, null, "MP3 und Tags werden geprüft …"));
        exit = await runner.RunAsync(Path.Combine(toolsDirectory, "ffmpeg.exe"), ["-v", "error", "-xerror", "-nostdin", "-i", target, "-f", "null", "-"],
            (line, error) => { if (error) { errors.Enqueue(line); while (errors.Count > 20) errors.Dequeue(); } }, token);
        if (exit != 0) throw new DownloadException("Die erzeugte MP3 ist nicht vollständig lesbar.", string.Join('\n', errors));
        var json = new StringBuilder();
        exit = await runner.RunAsync(Path.Combine(toolsDirectory, "ffprobe.exe"), ["-v", "error", "-show_entries", "stream=codec_name,sample_rate,channels,bit_rate:format=duration:format_tags", "-of", "json", target],
            (line, error) => { if (!error) json.AppendLine(line); }, token);
        if (exit != 0) throw new DownloadException("Die MP3 konnte nicht geprüft werden.");
        using var probe = JsonDocument.Parse(json.ToString());
        var format = probe.RootElement.GetProperty("format");
        var streams = probe.RootElement.GetProperty("streams");
        if (streams.GetArrayLength() != 1 || streams[0].GetProperty("codec_name").GetString() != "mp3"
            || streams[0].GetProperty("bit_rate").GetString() != "320000")
            throw new DownloadException("Die MP3 entspricht nicht dem festen 320-kbit/s-Profil.");
        double duration = double.Parse(format.GetProperty("duration").GetString()!, CultureInfo.InvariantCulture);
        if (!double.IsFinite(duration) || duration <= 0 || expectedDuration > 0 && Math.Abs(duration - expectedDuration) > Math.Max(3, expectedDuration * .02))
            throw new DownloadException("Die MP3 ist unvollständig oder hat eine unerwartete Länge.");
        MusicTags.Validate(format, music, target);
        Log?.Invoke("MP3 mit 320 kbit/s und erlaubten Musik-Tags geprüft.");
        return new(duration);
    }
}
