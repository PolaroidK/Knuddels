using System.Net;
using System.Text;
using System.Text.Json;
using System.Text.RegularExpressions;

namespace MischWerk.MusikDownload;

public sealed class AlbumService(string toolsDirectory, string storageDirectory)
{
    public const int MaximumTracks = 1000;
    public const int MaximumMixTracks = 100;
    public async Task<AlbumCollection> LoadAsync(string input, CancellationToken token = default)
    {
        var source = YouTubeUrl.Parse(input);
        bool isMix = source.Id.StartsWith("RD", StringComparison.Ordinal);
        if (source.Kind == SourceKind.Video) throw new DownloadException("Bitte einen Album- oder Playlist-Link verwenden.");
        new DownloadService(toolsDirectory, storageDirectory).CheckTools();
        using var timeout = CancellationTokenSource.CreateLinkedTokenSource(token);
        timeout.CancelAfter(TimeSpan.FromMinutes(2));
        try
        {
            var url = source.Url;
            if (source.Kind == SourceKind.MusicAlbum)
            {
                using var handler = new HttpClientHandler { AllowAutoRedirect = false, UseCookies = false, AutomaticDecompression = DecompressionMethods.All };
                using var http = new HttpClient(handler) { Timeout = TimeSpan.FromSeconds(25) };
                http.DefaultRequestHeaders.UserAgent.ParseAdd("Mozilla/5.0 MischWerk/1.0");
                using var response = await GetAlbumPageAsync(http, new Uri(url), timeout.Token);
                response.EnsureSuccessStatusCode();
                await using var content = await response.Content.ReadAsStreamAsync(timeout.Token);
                using var memory = new MemoryStream();
                var buffer = new byte[16384];
                int read;
                while ((read = await content.ReadAsync(buffer, timeout.Token)) > 0)
                {
                    if (memory.Length + read > 8 * 1024 * 1024) throw new DownloadException("Die Albumseite ist unerwartet groß. Bitte den Playlist-Link des Albums verwenden.");
                    memory.Write(buffer, 0, read);
                }
                var html = Encoding.UTF8.GetString(memory.ToArray());
                var match = Regex.Match(html, "OLAK5uy_[A-Za-z0-9_-]{10,150}");
                if (!match.Success) throw new DownloadException("Der Albumlink konnte nicht aufgelöst werden. Bitte in YouTube Music den Playlist-Link des Albums über ‚Teilen‘ kopieren.");
                url = "https://music.youtube.com/playlist?list=" + match.Value;
            }
            var json = new StringBuilder();
            var errors = new Queue<string>();
            var sync = new object();
            var args = new[] { "--ignore-config", "--no-plugin-dirs", "--encoding", "utf-8", "--no-color", "--flat-playlist", "--dump-single-json", "--skip-download", "--yes-playlist", "--ignore-errors", "--playlist-end", (isMix ? MaximumMixTracks : MaximumTracks + 1).ToString(), "--js-runtimes", "deno:" + Path.Combine(toolsDirectory, "deno.exe"), "--no-remote-components", "--socket-timeout", "20", "--extractor-retries", "2", "--cache-dir", Path.Combine(storageDirectory, "cache"), "--", url };
            var exit = await new ProcessRunner().RunAsync(Path.Combine(toolsDirectory, "yt-dlp.exe"), args, (line, error) =>
            {
                if (error) { lock (sync) { errors.Enqueue(DownloadService.Redact(line)); while (errors.Count > 15) errors.Dequeue(); } }
                else
                {
                    if (json.Length + line.Length > 32 * 1024 * 1024) throw new DownloadException("Die Playlist ist für diese Vorschau zu groß.");
                    json.AppendLine(line);
                }
            }, timeout.Token);
            if (exit != 0 || json.Length == 0) throw new DownloadException("Das Album konnte nicht geladen werden. Es muss öffentlich erreichbar sein. Bitte den Link und die Verbindung prüfen.", string.Join('\n', errors));
            var collection = Parse(json.ToString(), url);
            return isMix ? collection with { Title = collection.Title + $" · Mix-Auswahl, höchstens {MaximumMixTracks} Titel" } : collection;
        }
        catch (OperationCanceledException) when (!token.IsCancellationRequested) { throw new DownloadException("Das Laden der Titelliste hat zu lange gedauert. Bitte später erneut versuchen."); }
        catch (HttpRequestException ex) { throw new DownloadException("Die Albumseite konnte nicht erreicht werden. Bitte den Playlist-Link des Albums verwenden.", ex.Message); }
        catch (JsonException ex) { throw new DownloadException("Die Titelliste wurde in einem unerwarteten Format geliefert. Bitte die Download-Funktion aktualisieren.", ex.Message); }
    }

    private static async Task<HttpResponseMessage> GetAlbumPageAsync(HttpClient http, Uri uri, CancellationToken token)
    {
        for (var redirects = 0; redirects <= 5; redirects++)
        {
            var response = await http.GetAsync(uri, HttpCompletionOption.ResponseHeadersRead, token);
            if ((int)response.StatusCode is < 300 or >= 400) return response;
            var location = response.Headers.Location;
            response.Dispose();
            if (location is null) throw new DownloadException("Die Albumseite lieferte eine unvollständige Weiterleitung.");
            var next = new Uri(uri, location);
            if (next.Scheme != "https" || !next.IsDefaultPort || next.UserInfo.Length != 0 || next.IdnHost is not ("music.youtube.com" or "www.youtube.com" or "youtube.com" or "consent.youtube.com"))
                throw new DownloadException("Der Albumlink konnte nicht direkt gelesen werden. Bitte den Playlist-Link des Albums verwenden.");
            uri = next;
        }
        throw new DownloadException("Die Albumseite hat zu oft weitergeleitet. Bitte den Playlist-Link verwenden.");
    }

    public static AlbumCollection Parse(string json, string url)
    {
        using var doc = JsonDocument.Parse(json);
        var root = doc.RootElement;
        if (root.ValueKind != JsonValueKind.Object || !root.TryGetProperty("entries", out var entries) || entries.ValueKind != JsonValueKind.Array) throw new DownloadException("Dieser Link enthält keine lesbare Album- oder Playlist-Titelliste.");
        if (entries.GetArrayLength() > MaximumTracks) throw new DownloadException($"Die Playlist enthält mehr als {MaximumTracks} Titel. Bitte eine kleinere Playlist verwenden.");
        var tracks = new List<AlbumTrack>();
        var number = 0;
        foreach (var item in entries.EnumerateArray())
        {
            number++;
            if (item.ValueKind != JsonValueKind.Object) { tracks.Add(new(number, "", "Nicht verfügbarer Titel", "", null, false, "Titel nicht verfügbar")); continue; }
            var id = GetText(item, "id") ?? "";
            var title = GetText(item, "title") ?? "Unbekannter Titel";
            var availability = GetText(item, "availability") ?? "";
            var unavailable = !Regex.IsMatch(id, "^[A-Za-z0-9_-]{11}$") || availability is "private" or "premium_only" or "subscriber_only" or "needs_auth" || title.Contains("[Deleted video]", StringComparison.OrdinalIgnoreCase) || title.Contains("[Private video]", StringComparison.OrdinalIgnoreCase);
            double? duration = item.TryGetProperty("duration", out var durationJson) && durationJson.ValueKind == JsonValueKind.Number && durationJson.TryGetDouble(out var seconds) ? seconds : null;
            var position = item.TryGetProperty("playlist_index", out var index) && index.ValueKind == JsonValueKind.Number && index.TryGetInt32(out var original) && original > 0 ? original : number;
            tracks.Add(new(position, id, unavailable ? title : MusicMetadataPolicy.CleanTitle(title), CleanArtist(GetText(item, "artist") ?? GetText(item, "channel") ?? GetText(item, "uploader") ?? ""), duration, !unavailable, unavailable ? "Privat, gelöscht oder nicht verfügbar" : null));
        }
        if (tracks.Count == 0) throw new DownloadException("Das Album enthält keine Titel.");
        var artists = tracks.Where(x => x.Available && x.Artist.Length > 0).Select(x => x.Artist).Distinct(StringComparer.OrdinalIgnoreCase).ToArray();
        var artist = artists.Length == 1 ? artists[0] : CleanArtist(GetText(root, "uploader") ?? GetText(root, "channel") ?? "");
        var titleRoot = GetText(root, "title") ?? "YouTube-Album";
        if (titleRoot.StartsWith("Album - ", StringComparison.OrdinalIgnoreCase)) titleRoot = titleRoot[8..];
        return new(GetText(root, "id") ?? YouTubeUrl.Parse(url).Id, MusicMetadataPolicy.CleanTitle(titleRoot), artist, url, tracks);
    }
    internal static string CleanArtist(string artist) => MusicMetadataPolicy.CleanArtist(artist);
    private static string? GetText(JsonElement json, string key) => json.TryGetProperty(key, out var element) && element.ValueKind == JsonValueKind.String ? element.GetString() : null;
}
