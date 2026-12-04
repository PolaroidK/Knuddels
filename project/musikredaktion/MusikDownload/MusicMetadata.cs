using System.Net;
using System.Text.Json;
using System.Text.RegularExpressions;

namespace MischWerk.MusikDownload;

public sealed record MusicMetadata(string VideoId, string Title, string Artist, string? Genre = null)
{
    // Genre bleibt für frühere gespeicherte Warteschlangen lesbar. Neue
    // strukturierte Angaben erhalten ihre einzelnen Werte ohne Trennerraten.
    public string[] Genres { get; init; } = [];
    [System.Text.Json.Serialization.JsonIgnore]
    public string[] GenreValues => Aufbereitung.GenreEnrichment.Normalize(Genres.Length > 0 ? Genres : [Genre ?? ""]);
    public MusicMetadata NormalizeGenres()
    {
        var values = GenreValues;
        return this with { Genres = values, Genre = values.Length == 0 ? null : string.Join("; ", values) };
    }
    [System.Text.Json.Serialization.JsonIgnore]
    public string DisplayTitle => Artist.Length == 0 ? Title : Artist + " – " + Title;
}

public static class MusicMetadataPolicy
{
    public const string Profile = "mischwerk-title-artist-open-genres-320-no-gain-v3";
    public static string CleanTitle(string value)
    {
        var result = RemoveTrailingBrackets(Normalize(value));
        result = Regex.Replace(result, @"\s+(?:[-–—|:]\s*)(?:official\s+(?:(?:music|lyric)\s+)?(?:video|audio|visuali[sz]er)|lyrics?\s+video)(?:\s+(?:hd|4k|hq|remaster(?:ed)?))*\s*$", "", RegexOptions.IgnoreCase | RegexOptions.CultureInvariant);
        return RemoveTrailingBrackets(result);
    }
    public static string CleanArtist(string value)
    {
        var result = RemoveTrailingBrackets(Normalize(value));
        result = Regex.Replace(result, @"\s*[-–—]\s*Topic$", "", RegexOptions.IgnoreCase | RegexOptions.CultureInvariant);
        if (result.EndsWith("VEVO", StringComparison.Ordinal) && result.Length > 4) result = result[..^4];
        return result.Trim();
    }
    private static string Normalize(string value)
        => Regex.Replace(new string(WebUtility.HtmlDecode(value).Select(c => char.IsControl(c) ? ' ' : c).ToArray()), @"\s+", " ").Trim();

    private static string RemoveTrailingBrackets(string text)
    {
        const string open = "([{【（";
        const string close = ")]}】）";
        var result = text;
        while (result.Length > 0 && close.Contains(result[^1]))
        {
            var stack = new Stack<char>();
            var start = -1;
            for (var i = result.Length - 1; i >= 0; i--)
            {
                var closing = close.IndexOf(result[i]);
                if (closing >= 0) stack.Push(open[closing]);
                else if (open.Contains(result[i]))
                {
                    if (stack.Count == 0 || stack.Pop() != result[i]) break;
                    if (stack.Count == 0) { start = i; break; }
                }
            }
            if (start < 0) break;
            string suffix = result[(start + 1)..^1].Trim();
            // Fassungsangaben und Bestandteile echter Namen erhalten. Nur eindeutige
            // Video-/Qualitätszusätze entfernen, keine vermeintliche Rechtschreibkorrektur.
            if (!Regex.IsMatch(suffix, @"^(?:(?:official\s+)?(?:(?:music|lyrics?)\s+)?(?:video|audio|visuali[sz]er)|lyrics?|hd|hq|[48]k|1080p|720p)(?:[\s|,/–-]+(?:official|hd|hq|[48]k|1080p|720p))*$",
                RegexOptions.IgnoreCase | RegexOptions.CultureInvariant)) break;
            var previous = result[..start].TrimEnd(' ', '-', '–', '—', '|', ':');
            if (previous.Length == 0) break;
            result = previous;
        }
        return result;
    }

    public static MusicMetadata Read(JsonElement info)
    {
        if (info.ValueKind != JsonValueKind.Object) throw new DownloadException("Die Musikdaten konnten nicht gelesen werden.");
        if (info.TryGetProperty("is_live", out var live) && live.ValueKind == JsonValueKind.True || Text(info, "live_status") == "is_upcoming")
            throw new DownloadException("Laufende oder angekündigte Livestreams werden nicht als Musiktitel geladen.", isNonMusic: true);
        var rawTrack = Text(info, "track");
        var artist = Text(info, "artist") ?? Joined(info, "artists");
        // Die ausdrückliche Auswahl entscheidet. YouTube-Kategorien sind keine verlässliche Musikerkennung.
        var rawTitle = CleanTitle(Text(info, "title") ?? rawTrack ?? "");
        var split = Regex.Match(rawTitle, @"^(.+?)\s+[-–—]\s+(.+)$", RegexOptions.CultureInvariant);
        var title = rawTrack is null ? rawTitle : CleanTitle(rawTrack);
        if (split.Success)
        {
            var prefix = CleanArtist(split.Groups[1].Value);
            if (artist is null) { artist = prefix; if (rawTrack is null) title = CleanTitle(split.Groups[2].Value); }
            else if (rawTrack is null && prefix.Equals(CleanArtist(artist), StringComparison.OrdinalIgnoreCase)) title = CleanTitle(split.Groups[2].Value);
        }
        var channel = Text(info, "channel") ?? Text(info, "uploader") ?? "";
        // Beliebige Uploadkanäle sind kein belegter Interpret. Unklare Angaben bleiben offen.
        if (artist is null && (channel.EndsWith(" - Topic", StringComparison.OrdinalIgnoreCase) || channel.EndsWith("VEVO", StringComparison.OrdinalIgnoreCase))) artist = channel;
        artist = CleanArtist(artist ?? "");
        var id = Text(info, "id") ?? "";
        if (!Regex.IsMatch(id, "^[A-Za-z0-9_-]{11}$") || title.Length == 0)
            throw new DownloadException("Für dieses Video konnten Kennung und Titel nicht gelesen werden.");
        var genres = Values(info, "genres").Concat(Values(info, "genre")).Select(CleanTitle).Where(x => x.Length > 0).Distinct(StringComparer.OrdinalIgnoreCase).ToArray();
        return new MusicMetadata(id, title, artist) { Genres = genres }.NormalizeGenres();
    }
    public static string? Text(JsonElement data, string name)
    {
        if (!data.TryGetProperty(name, out var value) || value.ValueKind != JsonValueKind.String) return null;
        var text = value.GetString()?.Trim();
        return string.IsNullOrWhiteSpace(text) || text is "NA" or "null" ? null : text;
    }
    private static string? Joined(JsonElement data, string name)
    {
        var parts = Values(data, name).ToArray();
        return parts.Length == 0 ? null : string.Join(", ", parts);
    }
    private static IEnumerable<string> Values(JsonElement data, string name)
    {
        if (!data.TryGetProperty(name, out var value)) yield break;
        if (value.ValueKind == JsonValueKind.String && Text(data, name) is { } text) yield return text;
        else if (value.ValueKind == JsonValueKind.Array)
            foreach (var item in value.EnumerateArray()) if (item.ValueKind == JsonValueKind.String && !string.IsNullOrWhiteSpace(item.GetString())) yield return item.GetString()!.Trim();
    }
}
