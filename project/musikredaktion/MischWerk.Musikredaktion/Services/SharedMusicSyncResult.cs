using MischWerk.Musikredaktion.Models;

namespace MischWerk.Musikredaktion.Services;

// Ergebnis und Fortschritt eines Musikabgleichs für Oberfläche und Prüfungen.
public sealed record SharedMusicSyncResult(int Uploaded, int Downloaded, IReadOnlyList<MusicEntry> Catalog, IReadOnlyList<string> Warnings, int Removed = 0, bool IsAuthority = false, int LocallyExcluded = 0, int MetadataUpdated = 0, int DuplicatesRemoved = 0, int DuplicateCandidates = 0, bool RetryNeeded = false,
    SharedMusicInterruption Interruption = SharedMusicInterruption.None, IReadOnlyList<SharedMusicSyncIssue>? Issues = null,
    IReadOnlySet<string>? ResolvedIssueKeys = null, SharedMusicSyncMetrics? Metrics = null);
public sealed record SharedMusicSyncProgress(int LocalChecked, int LocalTotal, int Uploaded, int Downloaded,
    int RemoteChecked, int RemoteTotal, IReadOnlyList<MusicEntry>? InitialCatalog = null, MusicEntry? UpdatedEntry = null);
