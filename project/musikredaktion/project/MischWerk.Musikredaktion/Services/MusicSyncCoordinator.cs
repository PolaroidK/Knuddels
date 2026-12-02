using System.IO;
using System.Net.NetworkInformation;
using Microsoft.Win32;
using MischWerk.Musikredaktion.Models;

namespace MischWerk.Musikredaktion.Services;

// Ablaufsteuerung des gemeinsamen Musikabgleichs ohne Oberflächenbezug: bündelt
// Datei- und Katalogmeldungen, plant Abgleiche und Wiederholungen, führt Pause,
// Abbruch und offene Vorgänge und meldet Statusänderungen als Ereignisse.
internal sealed partial class MusicSyncCoordinator(FirebaseMusicRepository? repository, IMusicSyncHost host,
    Func<IMusicSyncTimer> timerFactory, Action<Action> post) : IDisposable
{
    readonly HashSet<string> _localMusicChanges = new(StringComparer.OrdinalIgnoreCase);
    readonly Dictionary<string, MusicCatalogChange> _cloudMusicChanges = new(StringComparer.Ordinal);
    readonly CancellationTokenSource _stop = new();
    readonly HashSet<string> _pendingDownloadIds = new(StringComparer.Ordinal);
    IMusicSyncTimer? _retryTimer, _debounceTimer;
    FileSystemWatcher? _watcher;
    bool _auditPending, _checkingChanges, _retryNeeded, _monitoring, _syncedOnce, _hasWarnings, _confirmationPending;
    bool _restoreMissingPending, _scanPending, _verifyContent, _fullCatalogPending, _connectionFailed, _disposed;
    int _retryCount, _watcherGeneration, _syncGeneration;
    string _lastSummary = "";
    MusicFeedState _feedState = MusicFeedState.Connecting;

    /// <summary>Statusanzeige für Kopf- und Fußbereich.</summary>
    internal event Action<MusicSyncStatus>? StatusChanged;
    /// <summary>Pause-, Fortsetzen-, Abbruch- und Fehlerübersicht neu darstellen.</summary>
    internal event Action? ControlsChanged;

    internal bool IsAvailable => repository is not null;
    /// <summary>Verbindet den angemeldeten Musikbestand, bevor das Fenster geladen wird.</summary>
    internal void AttachRepository(FirebaseMusicRepository value) => repository = value;
    /// <summary>Ein Abgleich, Ordnerwechsel oder Programmstart läuft gerade.</summary>
    internal bool IsBusy { get; set; }
    internal bool IsCheckingChanges => _checkingChanges;
    internal bool ScanPending => _scanPending;
    internal bool AuditPending => _auditPending;
    internal bool RetryNeeded => _retryNeeded;
    internal bool SyncedOnce => _syncedOnce;
    internal bool VerifyContentPending => _verifyContent;
    internal bool RestoreMissingPending => _restoreMissingPending;
    internal IReadOnlySet<string> PendingDownloadIds => _pendingDownloadIds;
    internal IMusicSyncTimer? RetryTimer => _retryTimer;
    internal FileSystemWatcher? Watcher => _watcher;
    internal CancellationToken StopToken => _stop.Token;
    internal bool MusicIsBusy => IsBusy || _checkingChanges || host.IsChangingFolder || host.IsToolBusy;
    bool Closed => _disposed || host.IsClosed;

    void Status(string? badge, string? footer) => StatusChanged?.Invoke(new(badge, footer));
    void Post(Action action) { if (!Closed) post(() => { if (!Closed) action(); }); }

    /// <summary>Merkt für den nächsten Lauf eine vollständige Inhaltsprüfung vor.</summary>
    internal void RequestContentVerification() => _verifyContent = true;

    internal void ResetForFolderChange()
    {
        _localMusicChanges.Clear(); _cloudMusicChanges.Clear(); _verifyContent = false;
    }

    internal void StartMonitoring()
    {
        if (repository is null || _monitoring || Closed || !host.FolderSettings.IsUsable) return;
        _monitoring = true;
        repository.FileProcessingFinished += ProcessingFinished;
        NetworkChange.NetworkAvailabilityChanged += NetworkChanged;
        SystemEvents.PowerModeChanged += PowerChanged;
        repository.StartMusicUpdates(change => Post(() =>
        {
            if (!repository.NeedsCloudMusicUpdate(change)) return;
            _retryTimer?.Stop();
            _cloudMusicChanges[change.DocumentId] = change;
            ScheduleChanges();
        }), state => Post(() =>
        {
            _feedState = state;
            if (state == MusicFeedState.Connected && _retryNeeded)
            { _retryTimer?.Stop(); _retryCount = 0; _auditPending = true; ScheduleChanges(); }
            ShowFeedState();
        }));
    }

    internal void ShowFeedState()
    {
        if (Closed) return;
        if (!IsBusy && _suspended)
        { Status("Abgleich angehalten", "Der Cloudabgleich ist angehalten. Mit Fortsetzen wird er wieder aufgenommen. Bereits gespeicherte Musik bleibt erhalten."); return; }
        // Ein Verbindungs- oder Zugriffsfehler bleibt bis zum nächsten Lauf sichtbar, auch ohne Wiederholungsplan.
        if (IsBusy || !_syncedOnce || _retryNeeded || _connectionFailed) return;
        Status(_feedState is MusicFeedState.Connected or MusicFeedState.Connecting ? _hasWarnings ? "Teilweise synchronisiert" : "Synchronisiert"
                : _feedState == MusicFeedState.AccessDenied ? "Zugriff prüfen" : "Verbindung unterbrochen",
            _feedState == MusicFeedState.AccessDenied ? "Der gemeinsame Musikzugriff ist für dieses Konto nicht freigegeben."
                : _feedState == MusicFeedState.Reconnecting ? "Der letzte bestätigte Musikbestand bleibt erhalten. Die Verbindung wird automatisch wiederhergestellt."
                : _lastSummary);
    }

    void StopMonitoring()
    {
        _retryTimer?.Stop();
        _stop.Cancel();
        if (!_monitoring) return;
        _monitoring = false;
        if (repository is not null) repository.FileProcessingFinished -= ProcessingFinished;
        NetworkChange.NetworkAvailabilityChanged -= NetworkChanged;
        SystemEvents.PowerModeChanged -= PowerChanged;
    }

    /// <summary>Eine Musikbearbeitung wurde abgeschlossen.</summary>
    internal void ProcessingFinished() => Post(ScheduleChanges);
    void NetworkChanged(object? sender, NetworkAvailabilityEventArgs e)
    { if (e.IsAvailable) Post(() => { if (_retryNeeded) { _retryCount = 0; QueueFolderScan(); } }); }
    void PowerChanged(object sender, PowerModeChangedEventArgs e)
    { if (e.Mode == PowerModes.Resume) Post(async () => { _retryCount = 0; await StartFolderWatchersAsync(); QueueFolderScan(); }); }

    internal void ScheduleChanges()
    {
        if (Closed || !_journalReady || _suspended || _debounceTimer is null || MusicIsBusy || _retryNeeded && _retryTimer?.IsEnabled == true) return;
        if (!_auditPending && !_scanPending && _localMusicChanges.Count == 0 && _cloudMusicChanges.Count == 0) return;
        _debounceTimer.Stop(); _debounceTimer.Start();
    }
    void QueueFolderScan() => Post(() => { _auditPending = true; ScheduleChanges(); });

    internal void QueueMusicPath(string path) => Post(() =>
    {
        if (_localMusicChanges.Count >= 8192) { _localMusicChanges.Clear(); _auditPending = true; }
        else if (!_auditPending) _localMusicChanges.Add(Path.GetFullPath(path));
        ScheduleChanges();
    });
    internal void QueueConfirmedMusicPath(string path) => Post(() =>
    {
        // Die Bestätigung ändert nur den Prüfstand, nicht den Hash der Musikdatei.
        _confirmationPending = true;
        QueueMusicPath(path);
    });
    void FolderChanged(object sender, FileSystemEventArgs e)
    {
        if (Closed || !ReferenceEquals(sender, _watcher)) return;
        if (!Directory.Exists(host.FolderSettings.MusicDirectory))
        { Post(async () => { await StartFolderWatchersAsync(); QueueFolderScan(); }); return; }
        if (SharedMusicFiles.IsAudio(e.FullPath) || !File.Exists(e.FullPath)) QueueMusicPath(e.FullPath);
    }
    void FolderRenamed(object sender, RenamedEventArgs e)
    { if (!ReferenceEquals(sender, _watcher)) return; FolderChanged(sender, e); if (SharedMusicFiles.IsAudio(e.OldFullPath) || !File.Exists(e.OldFullPath)) QueueMusicPath(e.OldFullPath); }
    void WatcherFailed(object sender, ErrorEventArgs e) => Post(() =>
    { if (ReferenceEquals(sender, _watcher)) { _ = StartFolderWatchersAsync(); QueueFolderScan(); } });

    internal async Task StartFolderWatchersAsync()
    {
        int generation = ++_watcherGeneration;
        var previous = _watcher; _watcher = null;
        if (previous is not null) await Task.Run(previous.Dispose);
        if (Closed || generation != _watcherGeneration) return;
        if (!host.FolderSettings.IsUsable) return;
        if (_debounceTimer is null)
        {
            _debounceTimer = timerFactory(); _debounceTimer.Interval = TimeSpan.FromSeconds(2);
            _debounceTimer.Tick += DebounceTimer_Tick;
        }
        string root = host.FolderSettings.MusicDirectory;
        try
        {
            var watcher = await Task.Run(() =>
            {
                string target = root;
                bool missing = !Directory.Exists(target);
                while (!Directory.Exists(target))
                {
                    _stop.Token.ThrowIfCancellationRequested();
                    var parent = Directory.GetParent(target); if (parent is null) return null; target = parent.FullName;
                }
                var created = new FileSystemWatcher(target)
                {
                    IncludeSubdirectories = !missing,
                    NotifyFilter = missing ? NotifyFilters.DirectoryName : NotifyFilters.FileName | NotifyFilters.DirectoryName | NotifyFilters.LastWrite | NotifyFilters.Size
                };
                try
                {
                    created.Changed += FolderChanged; created.Created += FolderChanged;
                    created.Deleted += FolderChanged; created.Renamed += FolderRenamed;
                    created.Error += WatcherFailed; created.EnableRaisingEvents = true;
                    return created;
                }
                catch { created.Dispose(); throw; }
            }, _stop.Token);
            if (Closed || generation != _watcherGeneration) { if (watcher is not null) await Task.Run(watcher.Dispose); return; }
            _watcher = watcher;
        }
        catch (OperationCanceledException) when (Closed) { }
        catch (Exception ex) when (ex is IOException or UnauthorizedAccessException or ArgumentException)
        { if (!Closed) { Status(null, "Der Musikordner kann noch nicht überwacht werden. " + ex.Message); ScheduleRetry(); } }
    }

    async void DebounceTimer_Tick(object? sender, EventArgs e)
    {
        _debounceTimer?.Stop();
        if (repository is null || Closed || MusicIsBusy || _suspended || !_journalReady) return;
        bool audit = _auditPending || _scanPending;
        bool confirmation = _confirmationPending;
        var paths = new HashSet<string>(_localMusicChanges, StringComparer.OrdinalIgnoreCase);
        var changes = _cloudMusicChanges.Values.ToArray();
        _auditPending = false; _scanPending = false; _confirmationPending = false; _localMusicChanges.Clear(); _cloudMusicChanges.Clear();
        _checkingChanges = true;
        try
        {
            if (paths.Count > 0) await host.RefreshLibraryReviewInventoryAsync(paths);
            bool actual = confirmation || audit || changes.Any(repository.NeedsCloudMusicUpdate)
                || paths.Count > 0 && await repository.HasLocalMusicChangesAsync(host.FolderSettings.MusicDirectory, paths, _stop.Token);
            if (!actual) return;
            _checkingChanges = false;
            await ScanAsync(false, changedLocalPaths: paths);
        }
        catch (OperationCanceledException) when (Closed) { }
        catch (Exception ex)
        {
            _auditPending = true; Status("Verbindung prüfen", ex.Message);
            ScheduleRetry(SharedMusicFailure.IsPermanent(ex));
        }
        finally { _checkingChanges = false; ScheduleChanges(); }
    }

    /// <summary>Anzahl schneller automatischer Neuversuche, danach nur noch der langsame Takt.</summary>
    internal const int QuickRetries = 6;
    internal static readonly TimeSpan SlowRetryInterval = TimeSpan.FromMinutes(30);

    /// <summary>5, 10, 20, 40, 80 und 120 Sekunden, danach alle 30 Minuten. Wiederverbindung,
    /// Netz, Systemfortsetzung, eine Änderung oder ein ausdrücklicher Abgleich beginnen wieder schnell.</summary>
    internal static TimeSpan RetryDelay(int attempt) => attempt < QuickRetries
        ? TimeSpan.FromSeconds(Math.Min(120, 5 * Math.Pow(2, attempt))) : SlowRetryInterval;

    void ScheduleRetry(bool permanent = false)
    {
        _retryNeeded = true;
        if (_suspended) return;
        if (_retryTimer is null) { _retryTimer = timerFactory(); _retryTimer.Tick += Retry_Tick; }
        _retryTimer.Stop();
        // Ein dauerhafter Fehler (Zugriff verweigert, unbrauchbarer Katalogeintrag) wiederholt sich nicht im Minutentakt.
        if (permanent) _retryCount = Math.Max(_retryCount, QuickRetries);
        _retryTimer.Interval = RetryDelay(_retryCount);
        _retryCount = Math.Min(_retryCount + 1, QuickRetries);
        _retryTimer.Start();
    }
    void Retry_Tick(object? sender, EventArgs e)
    { _retryTimer?.Stop(); if (Closed || !_retryNeeded) return; _auditPending = true; ScheduleChanges(); }

    internal static string Summary(SharedMusicSyncResult result)
    {
        var details = new List<string>();
        if (result.Uploaded > 0) details.Add($"{result.Uploaded} hochgeladen");
        if (result.Downloaded > 0) details.Add($"{result.Downloaded} heruntergeladen");
        if (result.MetadataUpdated > 0) details.Add($"{result.MetadataUpdated} Angaben abgeglichen");
        if (result.Removed > 0) details.Add($"{result.Removed} gemeinsam entfernt");
        if (result.LocallyExcluded > 0) details.Add($"{result.LocallyExcluded} nur lokal entfernt");
        if (result.DuplicatesRemoved > 0) details.Add($"{result.DuplicatesRemoved} Dubletten im Papierkorb");
        if (result.DuplicateCandidates > 0) details.Add($"{result.DuplicateCandidates} mögliche Dubletten zur Prüfung erhalten");
        return $"{result.Catalog.Count} Titel · " + (details.Count == 0 ? result.Warnings.Count == 0 ? "Auf aktuellem Stand" : "Abgleich unvollständig" : string.Join(" · ", details))
            + (result.Warnings.Count == 0 ? "" : " · " + result.Warnings[0]);
    }

    /// <summary>Lädt bei angehaltenem Abgleich nur den bestätigten Cloudbestand zur Anzeige.</summary>
    internal async Task LoadSuspendedCatalogAsync()
    {
        if (repository is null) return;
        host.ReplaceCatalog(await repository.LoadSharedCatalogAsync(_stop.Token));
        ShowFeedState();
    }

    internal async Task ScanAsync(bool showSummary, IReadOnlySet<string>? requestedDownloadIds = null, IReadOnlySet<string>? changedLocalPaths = null)
    {
        if (repository is null || Closed || !host.EnsureUsableMusicFolder()) return;
        if (host.RenameFailure.Length > 0) { Status("Abgleich angehalten", host.RenameFailure); return; }
        if (!_journalReady) return;
        bool explicitFull = showSummary && requestedDownloadIds is null;
        if (showSummary && _suspended)
        { _pendingDownloadIds.Clear(); _restoreMissingPending = _verifyContent = false; }
        if (showSummary) { _suspended = false; _pendingIssueKeys.Clear(); _retryCount = 0; }
        if (_suspended) { _scanPending = true; return; }
        if (explicitFull) _restoreMissingPending = true;
        if (requestedDownloadIds is not null) _pendingDownloadIds.UnionWith(requestedDownloadIds);
        if (MusicIsBusy) { _scanPending = true; if (explicitFull) _verifyContent = _fullCatalogPending = true; await PersistStateAsync(); ScheduleChanges(); return; }
        bool fullCatalog = explicitFull || _fullCatalogPending;
        _fullCatalogPending = false;
        var knownChanges = new HashSet<string>(changedLocalPaths ?? new HashSet<string>(), StringComparer.OrdinalIgnoreCase);
        knownChanges.UnionWith(_localMusicChanges); changedLocalPaths = knownChanges;
        _localMusicChanges.Clear(); _cloudMusicChanges.Clear(); _scanPending = _auditPending = _confirmationPending = false;
        bool restoreMissing = _restoreMissingPending;
        _restoreMissingPending = false;
        requestedDownloadIds = _pendingDownloadIds.Count > 0 ? new HashSet<string>(_pendingDownloadIds) : null;
        _pendingDownloadIds.Clear();
        var retryKeys = _pendingIssueKeys.ToArray(); _pendingIssueKeys.Clear();
        SharedMusicRetrySelection? retrySelection = null;
        var serviceDownloads = new HashSet<string>(requestedDownloadIds ?? new HashSet<string>(), StringComparer.Ordinal);
        _retryTimer?.Stop();
        IsBusy = true; host.RefreshAvailability();
        int generation = ++_syncGeneration;
        bool verify = _verifyContent || explicitFull;
        _syncControl = new();
        _activeRequest = new(restoreMissing, verify, requestedDownloadIds, retryKeys);
        Status("Synchronisierung läuft …", "Gemeinsame Musik wird abgeglichen …");
        ControlsChanged?.Invoke();
        try
        {
            retrySelection = RetrySelection(retryKeys);
            if (retrySelection is not null) serviceDownloads.UnionWith(retrySelection.DownloadIds);
            await PersistStateAsync();
            if (_watcher is null) await StartFolderWatchersAsync();
            if (Closed) return;
            _verifyContent = false;
            var progress = new Progress<SharedMusicSyncProgress>(update =>
            {
                if (Closed || !IsBusy || generation != _syncGeneration) return;
                if (update.InitialCatalog is { } initial) host.ReplaceCatalog(initial);
                if (update.UpdatedEntry is { } changed) host.UpsertEntry(changed);
                Status(null, $"{host.EntryCount} Titel · lokal {update.LocalChecked}/{update.LocalTotal} geprüft · {update.Uploaded} hochgeladen · {update.Downloaded} heruntergeladen"
                    + (update.RemoteTotal == 0 ? "" : $" · Cloud-Abgleich {update.RemoteChecked}/{update.RemoteTotal}"));
            });
            var result = await repository.SynchronizeMusicAsync(host.FolderSettings.MusicDirectory, ct: _stop.Token, verifyContent: verify,
                progress: progress, requestedDownloadIds: serviceDownloads.Count > 0 ? serviceDownloads : null, changedLocalPaths: changedLocalPaths,
                restoreMissingDownloads: restoreMissing, control: _syncControl, retrySelection: retrySelection,
                // Automatische Läufe nutzen den vom Änderungsstream gesicherten Katalog; der Klick auf
                // „Synchronisieren“ fragt den gemeinsamen Katalog weiterhin vollständig ab.
                fullCatalog: fullCatalog);
            if (Closed) return;
            await host.RefreshLibraryReviewInventoryAsync(changedLocalPaths);
            await host.RefreshToolsAfterSyncAsync();
            if (Closed) return;
            host.ReplaceCatalog(result.Catalog);
            host.ApplySyncResult(result, requestedDownloadIds);
            RememberIssues(result, retrySelection is not null);
            _hasWarnings = result.Warnings.Count > 0 || _issues.Count > 0;
            bool connectionFailed = result.Issues?.Any(issue => issue.ConnectionFailure) == true && result.Uploaded + result.Downloaded + result.MetadataUpdated == 0;
            _connectionFailed = connectionFailed;
            string footer = Summary(result);
            _lastSummary = footer; _syncedOnce = true;
            if (_issues.Count > 0 && result.Warnings.Count == 0) _lastSummary = footer += $" · {_issues.Count} offene Abgleiche";
            if (_watcher is null) _lastSummary = footer += " · Die Ordnerüberwachung wird erneut eingerichtet.";
            Status(connectionFailed ? "Verbindung prüfen" : !_hasWarnings && _watcher is not null ? "Synchronisiert" : "Teilweise synchronisiert", footer);
            _retryNeeded = result.RetryNeeded || _watcher is null;
            if (result.Interruption == SharedMusicInterruption.Paused) { PreserveDownloadRequest(); _verifyContent |= verify; }
            if (result.RetryNeeded) PreserveDownloadRequest();
            if (_retryNeeded) ScheduleRetry(); else _retryCount = 0;
            host.RefreshAvailability();
            if (showSummary && result.Interruption == SharedMusicInterruption.None)
                host.ShowNotice("Musik synchronisieren", footer + (result.Warnings.Count > 1 ? "\n" + string.Join("\n", result.Warnings.Skip(1)) : ""));
        }
        catch (OperationCanceledException) when (Closed) { }
        catch (MusicProcessingStartedException)
        {
            if (Closed) return;
            PreserveDownloadRequest();
            if (_syncControl?.Interruption == SharedMusicInterruption.Paused) _verifyContent |= verify;
            _scanPending = true;
            Status("Aufbereitung läuft …", "Der Musikabgleich wird nach der Bearbeitung mit dem aktuellen Ordnerinhalt fortgesetzt.");
        }
        catch (Exception ex)
        {
            if (Closed) return;
            PreserveDownloadRequest();
            string message = SharedMusicSyncErrors.Describe(ex);
            _issues["general"] = new("general", "", "Musikabgleich", "", message, false, true);
            Status("Verbindung prüfen", message); ScheduleRetry(SharedMusicFailure.IsPermanent(ex));
        }
        finally
        {
            _activeRequest = null; _syncControl = null;
            if (!Closed) await PersistStateAsync();
            IsBusy = false;
            if (!Closed)
            {
                host.RefreshAvailability();
                ShowFeedState();
                ScheduleChanges();
            }
        }
        void PreserveDownloadRequest()
        {
            if (_syncControl?.Interruption == SharedMusicInterruption.Stopped) return;
            _restoreMissingPending |= restoreMissing;
            if (requestedDownloadIds is not null) _pendingDownloadIds.UnionWith(requestedDownloadIds);
            _pendingIssueKeys.UnionWith(retryKeys);
        }
    }

    public void Dispose()
    {
        if (_disposed) return;
        StopMonitoring();
        _debounceTimer?.Stop();
        _watcher?.Dispose();
        _disposed = true;
    }
}
