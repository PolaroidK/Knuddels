using System.ComponentModel;
using System.Runtime.CompilerServices;

namespace MischWerk.Musikredaktion.Models;

public enum EntryStatus
{
    Requested,
    Available,
    Unavailable
}

public enum StorageLocation
{
    MusicLibrary,
    AutoDj,
    MusicLibraryAndAutoDj,
    Unassigned
}

public sealed class MusicEntry : INotifyPropertyChanged
{
    public required string Title { get; init; }
    public required string Artist { get; init; }
    public string DocumentId { get; init; } = "";
    public string RequesterUid { get; init; } = "";
    public string RequestedBy { get; init; } = "";
    public DateTime UpdatedAt { get; init; }
    public DateTime AddedAt { get; init; }
    // Maßgeblich ist der erste Cloud-Upload; Bearbeitung und erneuter Download verlängern die Frist nicht.
    public bool IsRecentlyAdded(DateTime utcNow) => AddedAt != DateTime.MinValue
        && AddedAt.ToUniversalTime() > utcNow.AddDays(-3) && AddedAt.ToUniversalTime() <= utcNow;
    public DateTime AddedAtLocal => (AddedAt == DateTime.MinValue ? UpdatedAt : AddedAt).ToLocalTime();
    public EntryStatus Status { get; init; }
    public StorageLocation Location { get; init; } = StorageLocation.Unassigned;
    public string DownloadObjectPath { get; init; } = "";
    public string DownloadSha256 { get; init; } = "";
    public string DownloadFileName { get; init; } = "";
    public long DownloadSize { get; init; }
    public Services.SharedAudioMetadata? AudioMetadata { get; init; }
    public bool MetadataAuthority { get; init; }
    public MischWerk.MusikSchnitt.Ramp.RampMetadata? Ramp { get; init; }
    public string AudioIdentitySha256 { get; init; } = "";
    public Services.SharedAudioState? AudioState { get; init; }
    public Services.SharedMusicTags? Tags { get; init; }
    public string EffectiveSha256 => AudioMetadata?.FileHash ?? DownloadSha256;
    public long EffectiveSize => AudioMetadata?.FileSize ?? DownloadSize;
    public bool IsRemoved { get; init; }
    bool isDownloadSelected;
    public bool IsDownloadSelected
    {
        get => isDownloadSelected;
        set { if (isDownloadSelected == value) return; isDownloadSelected = value; OnPropertyChanged(); }
    }
    public bool HasDownload => !IsRemoved && !string.IsNullOrWhiteSpace(DownloadObjectPath)
        && DownloadSha256.Length == 64;
    public string StatusLabel => Status switch
    {
        EntryStatus.Available when HasDownload => "Im Bestand · Download bereit",
        EntryStatus.Available => "Im Bestand",
        EntryStatus.Unavailable => "Nicht im Abgleich",
        _ => "Offener Wunsch",
    };
    public string StorageLocationLabel => Location switch
    {
        StorageLocation.MusicLibrary when HasDownload => "Musikbibliothek · Download",
        StorageLocation.MusicLibrary => "Musikbibliothek",
        StorageLocation.AutoDj when HasDownload => "AutoDJ · Download",
        StorageLocation.AutoDj => "AutoDJ",
        StorageLocation.MusicLibraryAndAutoDj when HasDownload => "Musikbibliothek & AutoDJ · Download",
        StorageLocation.MusicLibraryAndAutoDj => "Musikbibliothek & AutoDJ",
        StorageLocation.Unassigned when HasDownload => "Freigegebener Download",
        _ => "Noch nicht abgeglichen"
    };

    public event PropertyChangedEventHandler? PropertyChanged;
    private void OnPropertyChanged([CallerMemberName] string? propertyName = null) =>
        PropertyChanged?.Invoke(this, new PropertyChangedEventArgs(propertyName));
}
