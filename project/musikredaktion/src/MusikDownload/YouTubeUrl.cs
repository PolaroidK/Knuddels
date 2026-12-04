namespace MischWerk.MusikDownload;

public static class YouTubeUrl
{
    private static readonly System.Text.RegularExpressions.Regex IdPattern = new("^[A-Za-z0-9_-]{11}$", System.Text.RegularExpressions.RegexOptions.CultureInvariant);

    public static string Normalize(string input) => Parse(input, allowCollections: false).Url;

    public static YouTubeSource Parse(string input, bool allowCollections = true)
    {
        input = input.Trim();
        if (!Uri.TryCreate(input, UriKind.Absolute, out var uri) || uri.Scheme is not ("https" or "http") || !string.IsNullOrEmpty(uri.UserInfo) || !uri.IsDefaultPort)
            throw new DownloadException("Bitte einen vollständigen YouTube-Link eingeben.");
        var host = uri.IdnHost.ToLowerInvariant();
        var accepted = host is "youtu.be" or "www.youtu.be" or "youtube.com" or "www.youtube.com" or "m.youtube.com" or "music.youtube.com" or "youtube-nocookie.com" or "www.youtube-nocookie.com";
        if (!accepted) throw new DownloadException("Bitte einen YouTube- oder YouTube-Music-Link verwenden.");
        string? Query(string name) => uri.Query.TrimStart('?').Split('&').Select(x => x.Split('=', 2)).Where(x => x.Length == 2 && x[0] == name).Select(x => Uri.UnescapeDataString(x[1])).FirstOrDefault();
        string? id = null;
        if (host is "youtu.be" or "www.youtu.be")
            id = uri.AbsolutePath.Trim('/');
        else if (host is "youtube.com" or "www.youtube.com" or "m.youtube.com" or "music.youtube.com" or "youtube-nocookie.com" or "www.youtube-nocookie.com")
        {
            var segments = uri.AbsolutePath.Trim('/').Split('/');
            if (segments.Length == 2 && segments[0] is "shorts" or "live" or "embed")
                id = segments[1];
            else if (uri.AbsolutePath.TrimEnd('/') == "/watch")
                id = Query("v");
        }
        var single = id is not null && IdPattern.IsMatch(id) ? "https://www.youtube.com/watch?v=" + id : null;
        if (allowCollections && Query("list") is { } playlist)
        {
            if (!System.Text.RegularExpressions.Regex.IsMatch(playlist, "^[A-Za-z0-9_-]{10,200}$")) throw new DownloadException("Die Playlist-ID ist ungültig. Bitte den vollständigen Album- oder Playlist-Link verwenden.");
            var origin = host == "music.youtube.com" ? "music.youtube.com" : "www.youtube.com";
            // Radio-Mixe benötigen ihr Startvideo; ohne dieses kann YouTube eine andere Liste liefern.
            var collectionUrl = playlist.StartsWith("RD", StringComparison.Ordinal) && single is not null
                ? single + "&list=" + playlist
                : "https://" + origin + "/playlist?list=" + playlist;
            return new(SourceKind.Playlist, collectionUrl, playlist, single);
        }
        if (allowCollections && host == "music.youtube.com" && uri.AbsolutePath.StartsWith("/browse/MPRE", StringComparison.Ordinal))
        {
            var browseId = uri.AbsolutePath[8..].TrimEnd('/');
            if (!System.Text.RegularExpressions.Regex.IsMatch(browseId, "^MPRE[A-Za-z0-9_-]{5,100}$")) throw new DownloadException("Der YouTube-Music-Albumlink ist ungültig.");
            return new(SourceKind.MusicAlbum, "https://music.youtube.com/browse/" + browseId, browseId);
        }
        if (id is null || !IdPattern.IsMatch(id))
            throw new DownloadException("Dieser Link enthält kein einzelnes YouTube-Video. Bitte einen Video- oder Shorts-Link verwenden.");
        return new(SourceKind.Video, single!, id);
    }
}
