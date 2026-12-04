namespace MischWerk.MusikDownload;

public enum DownloadPhase { Preparing, Downloading, Converting, Verifying, Completed }

public sealed record DownloadRequest(string Url, string OutputDirectory, int Bitrate = 320, bool ReuseCompleted = true, string? ResumeKey = null, MusicMetadata? Music = null);
public sealed record DownloadProgress(DownloadPhase Phase, string Title, double? Percent, string Message, double? BytesPerSecond = null, double? RemainingSeconds = null);
public sealed record DownloadResult(string VideoId, string Title, string OutputFile, double DurationSeconds, long Bytes, bool Verified, int Bitrate = 320, bool Reused = false, string? Artist = null, string? Genre = null)
{
    [System.Text.Json.Serialization.JsonIgnore]
    public string DisplayTitle => string.IsNullOrWhiteSpace(Artist) ? Title : Artist + " – " + Title;
}
public enum SourceKind { Video, Playlist, MusicAlbum }
public sealed record YouTubeSource(SourceKind Kind, string Url, string Id, string? SingleVideoUrl = null);
public sealed record AlbumTrack(int Position, string VideoId, string Title, string Artist, double? DurationSeconds, bool Available, string? UnavailableReason = null, MusicMetadata? Music = null);
public sealed record AlbumCollection(string Id, string Title, string Artist, string Url, IReadOnlyList<AlbumTrack> Tracks);
public enum QueueItemState { Pending, Active, Completed, Failed, Cancelled }
public sealed record SavedQueueItem(Guid Id, DownloadRequest Request, string Title, QueueItemState State, string? Error = null, DownloadResult? Result = null);
public sealed class DownloadException(string message, string? diagnostic = null, bool isNonMusic = false) : Exception(message)
{
    public string? Diagnostic { get; } = diagnostic;
    public bool IsNonMusic { get; } = isNonMusic;
}
