using System.IO;
using MischWerk.Musikredaktion.Models;

using static MischWerk.Musikredaktion.Services.MusicFileAccess;
using static MischWerk.Musikredaktion.Services.FirestoreMusicCodec;

namespace MischWerk.Musikredaktion.Services;

internal sealed partial class SharedMusicSyncEngine(ISharedMusicCloud cloud, SharedMusicLocalState localState, MusicFileLock fileLock,
    LocalMusicChangeDetector changes, Aufbereitung.ProcessingCache processing, string root, CancellationToken ct, bool verifyContent,
    IProgress<SharedMusicSyncProgress>? progress, IReadOnlySet<string>? requestedDownloadIds, IReadOnlySet<string>? changedLocalPaths, bool restoreMissingDownloads,
    SharedMusicSyncControl? control, SharedMusicRetrySelection? retrySelection, bool fullCatalog = true)
{
    ISharedMusicCloud Cloud => cloud;
    SharedMusicLocalState State => localState;
    MusicFileLock FileLock => fileLock;
    Aufbereitung.ProcessingCache Processing => processing;
    string Root => root;
    CancellationToken Cancellation => ct;
    bool VerifyContent => verifyContent;
    bool RestoreMissingDownloads => restoreMissingDownloads;
    /// <summary>Ausdrücklicher Vollabgleich: vollständige Katalogabfrage und vollständiges Storage-Aufräumen.</summary>
    bool FullCatalog => fullCatalog;
    bool StopRequested => control?.Interruption is SharedMusicInterruption.Paused or SharedMusicInterruption.Stopped;
    SharedMusicRetrySelection? RetrySelection => retrySelection;
    IReadOnlySet<string>? RequestedDownloads => requestedDownloadIds;
    IReadOnlySet<string>? ChangedLocalPaths => changedLocalPaths;
    SharedMusicManifest manifest = null!;
    Dictionary<string, SharedLocalFile> previous = null!, next = null!;
    Dictionary<string, KeyValuePair<string, SharedLocalFile>> previousByPath = null!, previousByFileId = null!;
    HashSet<string> localExclusions = null!;
    Dictionary<string, MusicEntry> catalog = null!;
    Dictionary<string, string> versions = null!;
    IReadOnlyList<MusicEntry> current = [];
    string[] localFiles = [];
    readonly List<string> warnings = [];
    readonly List<SharedMusicSyncIssue> issues = [];
    readonly HashSet<string> resolvedIssueKeys = new(StringComparer.Ordinal);
    readonly HashSet<string> retriedLocalIds = new(StringComparer.Ordinal);
    static string LocalIssueKey(string relative) => "local:" + relative.ToUpperInvariant();
    static string RemoteIssueKey(string id) => "remote:" + id;
    void AddIssue(SharedMusicSyncIssue issue) { issues.Add(issue); warnings.Add(issue.Message); }
    void AddLocalIssue(string path, string message, bool automaticRetry, bool connectionFailure = false)
    {
        string relative = NormalizeRelativeFileName(Path.GetRelativePath(root, path));
        var known = previousByPath.GetValueOrDefault(relative);
        string title = known.Value?.LocalTitle is { Length: > 0 } name ? name : Path.GetFileNameWithoutExtension(path);
        AddIssue(new(LocalIssueKey(relative), known.Key ?? "", title, relative, message, false, automaticRetry, connectionFailure));
    }
    bool authority;
    bool retryNeeded;
    CatalogReadMode catalogMode = CatalogReadMode.Full;
    SharedMusicCloudCounters.Snapshot startCounters = null!;
    SharedMusicAccess access = SharedMusicAccess.None;
    int uploaded, downloaded, metadataUpdated, removed, duplicatesRemoved, duplicateCandidates, processingVersion, localChecked, remoteChecked, remoteTotal;
    long lastProgress;
    void Save() => manifest.Save(ct);
    /// <summary>Den soeben bestätigten Löschvermerk gezielt nachlesen statt den ganzen Katalog erneut
    /// abzufragen. Er bleibt im Laufkatalog, damit das Aufräumen ihn noch im selben Lauf erfasst.</summary>
    /// <summary>Lädt die Tag-Hülle eines schlanken Katalogeintrags nach, bevor er angewendet oder hochgeladen wird.</summary>
    async Task<MusicEntry> FullEntryAsync(MusicEntry entry)
    {
        if (entry.AudioMetadata is not { EnvelopeOmitted: true }) return entry;
        if (await cloud.FullCatalogDocumentAsync(entry.DocumentId, ct) is { } document && ParseCatalogEntry(document) is { } full
            && full.AudioMetadata is { EnvelopeOmitted: false })
            return full;
        throw new InvalidDataException($"Die gemeinsame Tag-Hülle von „{entry.Title}“ ist gerade nicht verfügbar.");
    }

    async Task RememberRemovalAsync(string id)
    {
        if (await cloud.ReadCatalogDocumentAsync(id, ct) is { } confirmed && ParseCatalogEntry(confirmed) is { } marked)
        {
            catalog[id] = marked;
            if (confirmed.TryGetProperty("updateTime", out var version)) versions[id] = version.GetString()!;
        }
        else { catalog.Remove(id); versions.Remove(id); }
    }
    internal async Task<SharedMusicSyncResult> RunAsync()
    {
        startCounters = cloud.Counters.Read();
        await InitializeAsync();
        if (!StopRequested) await new LocalMusicPublisher(this).RunAsync();
        current = catalog.Values.Where(entry => entry.HasDownload && !Aufbereitung.AppPaths.IsWorkingFile(entry.DownloadFileName)).ToArray();
        if (!StopRequested && retrySelection is null) await new SharedMusicRemoval(this).RunAsync();
        if (!StopRequested) await new RemoteMusicReceiver(this).RunAsync();
        Save();
        processing.Save();
        localState.PruneRenames(root, next);
        changes.Remember(root, next, current.Select(entry => entry.DocumentId).ToHashSet(StringComparer.Ordinal), localExclusions);
        foreach (var id in next.Where(pair => pair.Key.StartsWith("local-", StringComparison.Ordinal) && !File.Exists(SafeSharedPath(Root, pair.Value.RelativePath))).Select(pair => pair.Key).ToArray()) next.Remove(id);
        Save();
        return new(uploaded, downloaded, Presentation(current), warnings, removed, authority, localExclusions.Count, metadataUpdated, duplicatesRemoved, duplicateCandidates, retryNeeded,
            control?.Interruption ?? SharedMusicInterruption.None, issues, resolvedIssueKeys, Metrics());
    }
    SharedMusicSyncMetrics Metrics()
    {
        var end = cloud.Counters.Read();
        string mode = catalogMode switch { CatalogReadMode.Pending => "gemeldet", CatalogReadMode.Changes => "aenderungen", _ => "vollstaendig" };
        return new(catalog.Count, end.FullLoads - startCounters.FullLoads, end.Listed - startCounters.Listed, end.Pages - startCounters.Pages,
            end.ChangeQueries - startCounters.ChangeQueries, end.Changed - startCounters.Changed, end.Counts - startCounters.Counts,
            end.Targeted - startCounters.Targeted, end.Envelopes - startCounters.Envelopes, end.StorageListings - startCounters.StorageListings, mode);
    }
    async Task InitializeAsync()
    {
        access = await cloud.ReadAccessAsync(ct);
        authority = access.Remove;
        if (!Directory.Exists(root))
        {
            if (authority) throw new DirectoryNotFoundException("Der maßgebliche Musikordner ist nicht erreichbar. Es wurden keine gemeinsamen Titel entfernt.");
            Directory.CreateDirectory(root);
        }
        if (File.GetAttributes(root).HasFlag(FileAttributes.ReparsePoint)) throw new IOException("Der Musikordner ist eine Verknüpfung. Der Abgleich wurde zum Schutz der Bibliothek angehalten.");
        manifest = await localState.LoadManifestAsync(root, ct);
        previous = manifest.Previous; next = manifest.Next; localExclusions = manifest.Exclusions;
        // Ohne gesicherten Änderungsstream oder bei ausdrücklichem Abgleich vollständig, sonst
        // der bestätigte Katalog mit gezielt nachgelesenen gemeldeten Änderungen.
        var snapshot = access.Receive ? await cloud.CatalogDocumentsAsync(fullCatalog, ct) : new CatalogSnapshot([], CatalogReadMode.Full);
        var documents = snapshot.Documents; catalogMode = snapshot.Mode;
        catalog = documents.Select(ParseCatalogEntry).OfType<MusicEntry>().ToDictionary(e => e.DocumentId, StringComparer.Ordinal);
        current = catalog.Values.Where(entry => entry.HasDownload && !Aufbereitung.AppPaths.IsWorkingFile(entry.DownloadFileName)).ToArray();
        versions = documents.Where(d => d.TryGetProperty("updateTime", out _)).ToDictionary(ReadDocumentId, d => d.GetProperty("updateTime").GetString()!, StringComparer.Ordinal);
        previousByPath = previous.GroupBy(pair => pair.Value.RelativePath, StringComparer.OrdinalIgnoreCase)
            .ToDictionary(group => group.Key, PreferredKnown, StringComparer.OrdinalIgnoreCase);
        previousByFileId = previousByPath.Values.Where(pair => pair.Value.FileId.Length > 0).GroupBy(pair => pair.Value.FileId, StringComparer.Ordinal)
            .ToDictionary(group => group.Key, PreferredKnown, StringComparer.Ordinal);
        if (retrySelection is not null)
            foreach (string path in retrySelection.LocalPaths)
            {
                _ = SafeSharedPath(root, Path.GetRelativePath(root, path));
                if (!File.Exists(path)) AddLocalIssue(path, "Die lokale Datei ist nicht mehr vorhanden. Es wurde keine andere Datei übertragen oder ersetzt.", false);
            }
        // Eine unvollständige lokale Aufzählung bewirkt niemals ein Entfernen gemeinsamer Dateien.
        await fileLock.WaitAsync(ct);
        try
        {
            processingVersion = fileLock.Version;
            localFiles = await Task.Run(() => SharedMusicFiles.Enumerate(root).Where(path =>
            {
                if (StopRequested || retrySelection is not null && !retrySelection.LocalPaths.Contains(path)) return false;
                if (retrySelection is not null) return true;
                string relative = NormalizeRelativeFileName(Path.GetRelativePath(root, path));
                var prior = previousByPath.GetValueOrDefault(relative);
                if (prior.Value is not null && !prior.Value.RelativePath.Equals(relative, StringComparison.Ordinal)) return true;
                // Nach einem ausdrücklich geleerten Katalog baut die Hauptbibliothek
                // auch unveränderte Originale unter ihren bisherigen Kennungen neu auf.
                if (access.Remove && access.Publish && prior.Key is not null && !catalog.ContainsKey(prior.Key)) return true;
                return SharedMusicWorkSelection.NeedsLocalWork(path, prior.Value, verifyContent, changedLocalPaths, access,
                    prior.Key?.StartsWith("local-", StringComparison.Ordinal) == true);
            }).ToArray(), ct);
        }
        finally { fileLock.Release(); }
        Report(catalog.Values.Where(entry => entry.HasDownload && !Aufbereitung.AppPaths.IsWorkingFile(entry.DownloadFileName)).ToArray());
    }
    void Report(IReadOnlyList<MusicEntry>? initial = null, MusicEntry? updated = null)
    {
        if (progress is null) return;
        long now = Environment.TickCount64;
        if (initial is null && updated is null && localChecked < localFiles.Length && now - lastProgress < 150) return;
        if (initial is null && updated is null && remoteTotal > 0 && remoteChecked < remoteTotal && now - lastProgress < 150) return;
        lastProgress = now;
        progress.Report(new(localChecked, localFiles.Length, uploaded, downloaded, remoteChecked, remoteTotal, initial, updated));
    }
}
