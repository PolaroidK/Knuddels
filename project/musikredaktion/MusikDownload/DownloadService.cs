using System.Collections.Concurrent;
using System.Globalization;
using System.Text.Json;
using System.Text.RegularExpressions;

namespace MischWerk.MusikDownload;

public sealed class DownloadService(string toolsDirectory, string storageDirectory, MusicService? musicService = null)
{
    private readonly ProcessRunner runner = new();
    private readonly string tools = Path.GetFullPath(toolsDirectory);
    private readonly string storage = Path.GetFullPath(storageDirectory);
    private readonly CompletedStore completed = new(storageDirectory);
    private readonly MusicService musicInspector = musicService ?? new(toolsDirectory, storageDirectory);
    public event Action<string>? Log;

    public void CheckTools()
    {
        foreach (var name in new[] { "yt-dlp.exe", "ffmpeg.exe", "ffprobe.exe", "deno.exe" })
            if (!File.Exists(Path.Combine(tools, name)))
                throw new DownloadException("Die Programmdateien sind unvollständig. Bitte MischWerk erneut installieren.", "Fehlt: " + name);
    }

    public async Task<DownloadResult> DownloadAsync(DownloadRequest request, IProgress<DownloadProgress>? progress = null, CancellationToken cancellationToken = default)
    {
        var url = YouTubeUrl.Normalize(request.Url);
        if (request.Bitrate != 320) throw new DownloadException("Musik wird ausschließlich mit 320 kbit/s gespeichert.");
        if (request.ResumeKey is not null && !Guid.TryParseExact(request.ResumeKey, "N", out _)) throw new DownloadException("Der gespeicherte Auftragsschlüssel ist ungültig.");
        CheckTools();
        var folder = Path.GetFullPath(request.OutputDirectory);
        try
        {
            Directory.CreateDirectory(folder);
            var probePath = Path.Combine(folder, ".tonspur-write-" + Guid.NewGuid().ToString("N") + ".tmp");
            using (new FileStream(probePath, FileMode.CreateNew, FileAccess.Write, FileShare.None, 1, FileOptions.DeleteOnClose)) { }
        }
        catch (Exception ex) when (ex is IOException or UnauthorizedAccessException) { throw new DownloadException("Im Ausgabeordner kann nicht gespeichert werden. Bitte Schreibrechte und freien Speicherplatz prüfen.", ex.Message); }
        if (request.ReuseCompleted)
        {
            try
            {
                if (await completed.FindAsync(request, cancellationToken) is { } previous)
                {
                    DiscardResumeData(request);
                    progress?.Report(new(DownloadPhase.Completed, previous.DisplayTitle, 100, "Bereits vorhanden – Datei unverändert und geprüft."));
                    return previous;
                }
            }
            catch (Exception ex) when (ex is IOException or UnauthorizedAccessException) { Log?.Invoke("Vorhandene Datei konnte nicht wiederverwendet werden: " + ex.Message); }
        }
        progress?.Report(new(DownloadPhase.Preparing, request.Music?.DisplayTitle ?? "Musiktitel", null, "Verfügbarkeit und Titelangaben werden gelesen …"));
        var music = await musicInspector.InspectAsync(url, cancellationToken);
        var jobsRoot = Path.Combine(storage, "jobs");
        var job = Path.Combine(jobsRoot, request.ResumeKey ?? Guid.NewGuid().ToString("N"));
        Directory.CreateDirectory(job);
        var partialMp3 = Path.Combine(job, "encoded.mp3.part");
        var messages = new ConcurrentQueue<string>();
        var videoId = new Uri(url).Query[3..];
        var title = music.Title;
        var uploader = music.Artist;
        double expectedDuration = 0;
        string? sourceFile = null;
        var liveVideo = false;
        var successful = false;
        var sourceReady = false;
        var cancelled = false;
        void Report(DownloadPhase phase, double? percent, string message, double? speed = null, double? eta = null)
            => progress?.Report(new(phase, music.DisplayTitle, percent, message, speed, eta));
        void Capture(string line)
        {
            var clean = Redact(line);
            messages.Enqueue(clean);
            while (messages.Count > 60) messages.TryDequeue(out _);
            Log?.Invoke(clean);
        }
        try
        {
            cancellationToken.ThrowIfCancellationRequested();
            Report(DownloadPhase.Preparing, null, "Videoinformationen werden geladen …");
            var args = new[]
            {
                "--ignore-config", "--no-plugin-dirs", "--encoding", "utf-8", "--no-color", "--output-na-placeholder", "null",
                "--no-playlist", "--no-simulate", "--windows-filenames", "--newline", "--progress", "--progress-delta", "0.2",
                "--js-runtimes", "deno:" + Path.Combine(tools, "deno.exe"), "--no-remote-components",
                "--cache-dir", Path.Combine(storage, "cache"),
                "--ffmpeg-location", tools,
                "--retries", "6", "--fragment-retries", "6", "--extractor-retries", "4", "--file-access-retries", "3",
                "--retry-sleep", "http:exp=1:8", "--socket-timeout", "20", "--concurrent-fragments", "1",
                "--match-filter", "!is_live", "--continue", "--no-overwrites",
                "--format", "bestaudio/best", "--paths", job, "--paths", "temp:" + job, "--output", "source.%(ext)s",
                "--print", "before_dl:__TONSPUR_INFO__" + MusicService.InfoTemplate,
                "--progress-template", "download:__TONSPUR_PROGRESS__{\"status\":%(progress.status)j,\"downloaded\":%(progress.downloaded_bytes)j,\"total\":%(progress.total_bytes,progress.total_bytes_estimate)j,\"speed\":%(progress.speed)j,\"eta\":%(progress.eta)j}",
                "--print", "after_move:__TONSPUR_FILE__%(filepath)j",
                "--", url
            };
            var exit = await runner.RunAsync(Path.Combine(tools, "yt-dlp.exe"), args, (line, _) =>
            {
                try
                {
                    if (line.StartsWith("__TONSPUR_INFO__", StringComparison.Ordinal))
                    {
                        using var doc = JsonDocument.Parse(line[16..]);
                        var info = doc.RootElement;
                        music = MusicMetadataPolicy.Read(info);
                        if (music.VideoId != videoId) throw new DownloadException("Die Musikdaten gehören nicht zum angeforderten Video.");
                        title = music.Title;
                        uploader = music.Artist;
                        expectedDuration = Number(info, "duration") ?? 0;
                        liveVideo = info.TryGetProperty("is_live", out var live) && live.ValueKind == JsonValueKind.True;
                        Report(DownloadPhase.Downloading, 0, "Audiostream wird heruntergeladen …");
                    }
                    else if (line.StartsWith("__TONSPUR_PROGRESS__", StringComparison.Ordinal))
                    {
                        using var doc = JsonDocument.Parse(line[20..]);
                        var data = doc.RootElement;
                        var total = Number(data, "total");
                        var downloaded = Number(data, "downloaded") ?? 0;
                        double? percentage = total > 0 ? Math.Clamp(downloaded / total.Value * 100, 0, 100) : null;
                        Report(DownloadPhase.Downloading, percentage, "Audiostream wird heruntergeladen …", Number(data, "speed"), Number(data, "eta"));
                    }
                    else if (line.StartsWith("__TONSPUR_FILE__", StringComparison.Ordinal))
                        sourceFile = JsonSerializer.Deserialize<string>(line[16..]);
                    else Capture(line);
                }
                catch (JsonException) { Capture(line); }
            }, cancellationToken);
            if (exit != 0) throw new DownloadException(FriendlyError(string.Join('\n', messages)), string.Join('\n', messages));
            if (liveVideo || messages.Any(x => x.Contains("does not pass filter", StringComparison.OrdinalIgnoreCase)))
                throw new DownloadException("Laufende Livestreams werden in dieser Version noch nicht unterstützt.");
            if (sourceFile is null || !File.Exists(sourceFile)) throw new DownloadException("Es wurde keine vollständige Audiodatei heruntergeladen.", string.Join('\n', messages));
            var relative = Path.GetRelativePath(job, Path.GetFullPath(sourceFile));
            if (relative.StartsWith("..", StringComparison.Ordinal) || Path.IsPathRooted(relative))
                throw new DownloadException("Der Download wurde aus Sicherheitsgründen abgebrochen: unerwarteter Dateipfad.");
            sourceReady = true;
            var encoder = new AudioEncoder(tools);
            encoder.Log += line => Log?.Invoke(line);
            var encoded = await encoder.ConvertAsync(sourceFile, partialMp3, request.Bitrate, music, expectedDuration, p => progress?.Report(p), cancellationToken);
            cancellationToken.ThrowIfCancellationRequested();
            var published = OutputNames.Publish(partialMp3, folder, title, uploader);
            var result = new DownloadResult(videoId, title, published, encoded.DurationSeconds, new FileInfo(published).Length, true, request.Bitrate, Artist: uploader, Genre: music.Genre);
            successful = true;
            try { await completed.RememberAsync(request, result, CancellationToken.None); }
            catch (Exception ex) when (ex is IOException or UnauthorizedAccessException or DownloadException) { Log?.Invoke("MP3 ist gespeichert; der Eintrag für die Wiedererkennung konnte nicht geschrieben werden: " + ex.Message); }
            Report(DownloadPhase.Completed, 100, "Fertig – MP3 erfolgreich geprüft.");
            return result;
        }
        catch (OperationCanceledException) { cancelled = true; throw; }
        finally
        {
            // These paths belong exclusively to this invocation, never to input media.
            try { if (File.Exists(partialMp3)) File.Delete(partialMp3); } catch (IOException) { } catch (UnauthorizedAccessException) { }
            try
            {
                var fullJob = Path.GetFullPath(job);
                var prefix = Path.GetFullPath(jobsRoot) + Path.DirectorySeparatorChar;
                if ((successful || request.ResumeKey is null || sourceReady && !cancelled) && fullJob.StartsWith(prefix, StringComparison.OrdinalIgnoreCase) && Directory.Exists(fullJob)) Directory.Delete(fullJob, recursive: true);
            }
            catch (IOException) { }
            catch (UnauthorizedAccessException) { }
        }
    }

    public void DiscardResumeData(DownloadRequest request)
    {
        if (request.ResumeKey is null) return;
        if (!Guid.TryParseExact(request.ResumeKey, "N", out _)) throw new DownloadException("Ungültiger Auftragsschlüssel.");
        var root = Path.GetFullPath(Path.Combine(storage, "jobs")) + Path.DirectorySeparatorChar;
        var path = Path.GetFullPath(Path.Combine(root, request.ResumeKey));
        if (!path.StartsWith(root, StringComparison.OrdinalIgnoreCase)) throw new DownloadException("Ungültiger temporärer Auftragspfad.");
        if (Directory.Exists(path)) Directory.Delete(path, recursive: true);
    }

    public Task<int> UpdateDownloaderAsync(Action<string> onLine, CancellationToken token = default)
    {
        CheckTools();
        return runner.RunAsync(Path.Combine(tools, "yt-dlp.exe"), new[] { "--ignore-config", "--no-plugin-dirs", "--update-to", "nightly" }, (line, _) => onLine(Redact(line)), token);
    }

    private static string? Text(JsonElement data, string name) => data.TryGetProperty(name, out var value) && value.ValueKind == JsonValueKind.String && value.GetString() != "NA" ? value.GetString() : null;
    private static double? Number(JsonElement data, string name)
    {
        if (!data.TryGetProperty(name, out var value)) return null;
        if (value.ValueKind == JsonValueKind.Number && value.TryGetDouble(out var number)) return number;
        if (value.ValueKind == JsonValueKind.String && double.TryParse(value.GetString(), NumberStyles.Float, CultureInfo.InvariantCulture, out number)) return number;
        return null;
    }
    public static string Redact(string line) => Regex.Replace(line, @"(https?://[^\s?""<>]+)\?[^\s""<>]+", "$1?[Parameter ausgeblendet]");
    private static string FriendlyError(string text)
    {
        var value = text.ToLowerInvariant();
        if (value.Contains("private video")) return "Dieses Video ist privat und kann ohne berechtigten Zugang nicht geladen werden.";
        if (value.Contains("not a bot") || value.Contains("sign in") || value.Contains("login required")) return "YouTube verlangt für diesen Abruf eine Anmeldung oder Überprüfung. Bitte ein öffentlich zugängliches Video versuchen oder die Download-Funktion aktualisieren.";
        if (value.Contains("429") || value.Contains("too many requests")) return "YouTube begrenzt gerade die Anfragen. Bitte später erneut versuchen.";
        if (value.Contains("403") || value.Contains("forbidden")) return "YouTube hat den Abruf abgelehnt. Bitte MischWerk aktualisieren und danach erneut versuchen.";
        if (value.Contains("not available") || value.Contains("unavailable") || value.Contains("removed")) return "Dieses Video ist nicht verfügbar oder wurde entfernt.";
        if (value.Contains("timed out") || value.Contains("unable to download") || value.Contains("resolve") || value.Contains("network")) return "Der Download konnte trotz Wiederholungen nicht abgeschlossen werden. Bitte die Internetverbindung prüfen und erneut versuchen.";
        return "Der YouTube-Download ist fehlgeschlagen. Bitte Link und Verbindung prüfen oder MischWerk aktualisieren.";
    }
}
