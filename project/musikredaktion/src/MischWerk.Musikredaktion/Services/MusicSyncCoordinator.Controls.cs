using System.IO;

namespace MischWerk.Musikredaktion.Services;

// Pause, Fortsetzen, Abbrechen und gezielte Wiederholung offener Vorgänge mit
// dauerhaftem Bedienstand je Konto und Musikordner.
internal sealed partial class MusicSyncCoordinator
{
    sealed record SyncRequest(bool RestoreMissing, bool VerifyContent, IReadOnlySet<string>? Downloads, string[] RetryKeys);
    SharedMusicSyncControl? _syncControl;
    SharedMusicSyncJournal? _journal;
    SyncRequest? _activeRequest;
    readonly Dictionary<string, SharedMusicSyncIssue> _issues = new(StringComparer.Ordinal);
    readonly HashSet<string> _pendingIssueKeys = new(StringComparer.Ordinal);
    bool _suspended, _journalReady;

    internal bool Suspended => _suspended;
    internal bool JournalReady => _journalReady;
    internal IReadOnlyCollection<SharedMusicSyncIssue> Issues => _issues.Values;
    internal int PendingIssueKeyCount => _pendingIssueKeys.Count;
    internal bool CanPause => _journalReady && !_suspended;
    internal bool CanResume => _journalReady && !IsBusy;
    internal bool CanStop => _journalReady && (IsBusy || !_suspended || _pendingDownloadIds.Count > 0 || _restoreMissingPending || _pendingIssueKeys.Count > 0);

    internal async Task InitializeStateAsync()
    {
        if (repository is null) return;
        _journalReady = false;
        _journal = repository.CreateSyncJournal(host.FolderSettings.MusicDirectory);
        var state = await _journal.LoadAsync(_stop.Token);
        _issues.Clear();
        foreach (var issue in state.Issues ?? []) _issues[issue.Key] = issue;
        _pendingIssueKeys.Clear(); _pendingIssueKeys.UnionWith(state.RetryKeys ?? []);
        _pendingDownloadIds.Clear(); _pendingDownloadIds.UnionWith(state.DownloadIds ?? []);
        _restoreMissingPending = state.RestoreMissing; _verifyContent = state.VerifyContent;
        _suspended = state.Suspended;
        _journalReady = true;
        ControlsChanged?.Invoke();
    }

    internal async Task PersistStateAsync()
    {
        if (_journal is null || !_journalReady) return;
        var active = _syncControl?.Interruption == SharedMusicInterruption.Stopped ? null : _activeRequest;
        var downloads = new HashSet<string>(_pendingDownloadIds, StringComparer.Ordinal);
        if (active?.Downloads is not null) downloads.UnionWith(active.Downloads);
        var keys = new HashSet<string>(_pendingIssueKeys, StringComparer.Ordinal);
        if (active is not null) keys.UnionWith(active.RetryKeys);
        var state = new SharedMusicSyncJournalData(Suspended: _suspended,
            RestoreMissing: _restoreMissingPending || active?.RestoreMissing == true,
            VerifyContent: _verifyContent || active?.VerifyContent == true, DownloadIds: downloads.ToArray(),
            Issues: _issues.Values.ToArray(), RetryKeys: keys.ToArray());
        try { await _journal.SaveAsync(state, CancellationToken.None); }
        catch (Exception ex) when (ex is IOException or UnauthorizedAccessException)
        {
            _issues["journal"] = new("journal", "", "Abgleichübersicht", "", "Der Bedien- und Fehlerstand konnte nicht gespeichert werden: " + ex.Message, false, false);
            Status(null, _issues["journal"].Message);
        }
    }

    internal async Task PauseAsync()
    {
        if (!_journalReady) return;
        _suspended = true; _syncControl?.Pause();
        _debounceTimer?.Stop(); _retryTimer?.Stop();
        ControlsChanged?.Invoke(); ShowFeedState();
        await PersistStateAsync();
    }

    internal async Task StopAsync()
    {
        if (!_journalReady) return;
        _suspended = true; _syncControl?.Stop();
        _debounceTimer?.Stop(); _retryTimer?.Stop();
        _pendingDownloadIds.Clear(); _pendingIssueKeys.Clear(); _restoreMissingPending = _verifyContent = false;
        ControlsChanged?.Invoke(); ShowFeedState();
        await PersistStateAsync();
    }

    internal async Task ResumeAsync()
    {
        if (!_journalReady || IsBusy) return;
        _suspended = false; _auditPending = true;
        await ScanAsync(false);
    }

    internal async Task RetryIssuesAsync(IReadOnlyList<SharedMusicSyncIssue> issues)
    {
        if (Closed || MusicIsBusy || !_journalReady) return;
        _pendingDownloadIds.Clear(); _pendingIssueKeys.Clear(); _restoreMissingPending = _verifyContent = false;
        _pendingIssueKeys.UnionWith(issues.Select(issue => issue.Key));
        _suspended = false;
        await ScanAsync(false);
    }

    SharedMusicRetrySelection? RetrySelection(string[] keys)
    {
        var selected = keys.Where(_issues.ContainsKey).Select(key => _issues[key]).ToArray();
        if (selected.Length == 0 || selected.Any(issue => issue.Key is "general" or "journal")) return null;
        return new(selected.Where(issue => !issue.IsDownload && issue.RelativePath.Length > 0)
                .Select(issue => MusicFileAccess.SafeSharedPath(host.FolderSettings.MusicDirectory, issue.RelativePath)).ToHashSet(StringComparer.OrdinalIgnoreCase),
            selected.Where(issue => issue.IsDownload).Select(issue => issue.DocumentId).ToHashSet(StringComparer.Ordinal));
    }

    void RememberIssues(SharedMusicSyncResult result, bool targeted)
    {
        if (result.Interruption == SharedMusicInterruption.None && !targeted)
        { _issues.Remove("general"); _issues.Remove("journal"); }
        if (result.ResolvedIssueKeys is { } resolved) foreach (string key in resolved) _issues.Remove(key);
        var active = result.Catalog.Where(entry => entry.HasDownload).Select(entry => entry.DocumentId).ToHashSet(StringComparer.Ordinal);
        foreach (string key in _issues.Where(pair => pair.Value.IsDownload && !active.Contains(pair.Value.DocumentId)).Select(pair => pair.Key).ToArray())
            _issues.Remove(key);
        foreach (var issue in result.Issues ?? []) _issues[issue.Key] = issue;
        ControlsChanged?.Invoke();
    }
}
