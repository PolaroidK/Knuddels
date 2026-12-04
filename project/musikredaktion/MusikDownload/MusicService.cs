using System.Collections.Concurrent;
using System.Text;
using System.Text.Json;

namespace MischWerk.MusikDownload;

public sealed class MusicService(string toolsDirectory, string storageDirectory)
{
    public const string InfoTemplate = "{\"id\":%(id)j,\"title\":%(title)j,\"track\":%(track)j,\"artist\":%(artist)j,\"artists\":%(artists)j,\"uploader\":%(uploader)j,\"channel\":%(channel)j,\"categories\":%(categories)j,\"genre\":%(genre)j,\"genres\":%(genres)j,\"duration\":%(duration)j,\"is_live\":%(is_live)j,\"live_status\":%(live_status)j}";
    private readonly ConcurrentDictionary<string, (DateTimeOffset Time, MusicMetadata Track)> cache = new();
    public async Task<MusicMetadata> InspectAsync(string input, CancellationToken token = default)
    {
        var url = YouTubeUrl.Normalize(input);
        token.ThrowIfCancellationRequested();
        if (cache.TryGetValue(url, out var cached) && DateTimeOffset.UtcNow - cached.Time < TimeSpan.FromMinutes(5)) return cached.Track;
        foreach (var name in new[] { "yt-dlp.exe", "deno.exe" })
            if (!File.Exists(Path.Combine(toolsDirectory, name))) throw new DownloadException("Die Programmdateien sind unvollständig. Bitte MischWerk erneut installieren.");
        using var timeout = CancellationTokenSource.CreateLinkedTokenSource(token);
        timeout.CancelAfter(TimeSpan.FromSeconds(90));
        var json = new StringBuilder();
        var errors = new Queue<string>();
        var sync = new object();
        try
        {
            var args = new[] { "--ignore-config", "--no-plugin-dirs", "--encoding", "utf-8", "--no-color", "--output-na-placeholder", "null", "--skip-download", "--no-playlist", "--js-runtimes", "deno:" + Path.Combine(toolsDirectory, "deno.exe"), "--no-remote-components", "--socket-timeout", "20", "--extractor-retries", "2", "--cache-dir", Path.Combine(storageDirectory, "cache"), "--print", InfoTemplate, "--", url };
            var exit = await new ProcessRunner().RunAsync(Path.Combine(toolsDirectory, "yt-dlp.exe"), args, (line, error) =>
            {
                if (error) { lock (sync) { errors.Enqueue(DownloadService.Redact(line)); while (errors.Count > 15) errors.Dequeue(); } }
                else { if (json.Length + line.Length > 2 * 1024 * 1024) throw new DownloadException("Die Musikdaten sind unerwartet groß."); json.AppendLine(line); }
            }, timeout.Token);
            if (exit != 0 || json.Length == 0) throw new DownloadException("Die Musikdaten sind nicht erreichbar. Bitte Link und Verbindung prüfen oder MischWerk aktualisieren.", string.Join('\n', errors));
            using var doc = JsonDocument.Parse(json.ToString());
            var track = MusicMetadataPolicy.Read(doc.RootElement);
            if (track.VideoId != new Uri(url).Query[3..]) throw new DownloadException("Die gelesenen Musikdaten gehören nicht zum angegebenen Video.");
            cache[url] = (DateTimeOffset.UtcNow, track);
            if (cache.Count > 256) foreach (var key in cache.OrderBy(x => x.Value.Time).Take(cache.Count - 256).Select(x => x.Key)) cache.TryRemove(key, out _);
            return track;
        }
        catch (OperationCanceledException) when (!token.IsCancellationRequested) { throw new DownloadException("Die Musikprüfung hat zu lange gedauert. Bitte erneut versuchen."); }
        catch (JsonException ex) { throw new DownloadException("Die Musikdaten wurden in einem unerwarteten Format geliefert. Bitte MischWerk aktualisieren.", ex.Message); }
    }
}
