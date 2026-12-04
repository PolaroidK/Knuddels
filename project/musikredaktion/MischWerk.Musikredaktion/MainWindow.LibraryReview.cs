using System.IO;
using Aufbereitung;
using MischWerk.Musikredaktion.Services;
using MischWerk.Musikredaktion.Views;

namespace MischWerk.Musikredaktion;

public partial class MainWindow
{
    LibraryReviewQueue? _libraryReview;
    MetadataUnification? _unification;
    UnificationWindow? _unificationWindow;
    string _reviewRoot = "";
    readonly SemaphoreSlim _reviewSetup = new(1, 1);
    public bool StartFullLibraryReview { get; set; }
    // Nur das reguläre Programm startet die Angleichung von selbst; isolierte Fenster nie.
    public bool AutomaticUnification { get; set; }

    async Task EnsureLibraryReviewAsync()
    {
        if (_isLocalPreview || _repository is null || _closed) return;
        await _reviewSetup.WaitAsync();
        try
        {
            string root = _folderSettings.MusicDirectory;
            if (_libraryReview is not null && _reviewRoot.Equals(root, StringComparison.OrdinalIgnoreCase)) return;
            await StopLibraryReviewAsync();
            var queue = await Task.Run(() => new LibraryReviewQueue(root, AppPaths.DataRoot, CurrentUserProfile!.UserId, _repository.IdentifyMusicAsync));
            if (_closed) { queue.Dispose(); return; }
            queue.Lease = ct => _repository.AcquireFileProcessingAsync(ct);
            queue.FileChanged = _sync.QueueConfirmedMusicPath;
            queue.Renamed = changes =>
            {
                try { _repository.RememberLocalRenames(root, changes); }
                catch (Exception error) when (error is IOException or UnauthorizedAccessException or System.Text.Json.JsonException or ArgumentException)
                {
                    _renameFailure = "Die Zuordnung der neu geprüften Titel konnte nicht gespeichert werden. Der Musikabgleich wurde zum Schutz des gemeinsamen Bestands angehalten.";
                    throw new IOException(_renameFailure, error);
                }
                return Task.CompletedTask;
            };
            _unification = await Task.Run(() => new MetadataUnification(root, AppPaths.DataRoot, CurrentUserProfile!.UserId));
            _unification.Lease = queue.Lease; _unification.FileChanged = queue.FileChanged; _unification.Renamed = queue.Renamed;
            _libraryReview = queue; _reviewRoot = root; queue.Changed += LibraryReviewChanged;
            LibraryReviewWorkspaceView.Bind(queue);
            LibraryReviewChanged();
        }
        finally { _reviewSetup.Release(); }
    }
    void LibraryReviewChanged()
    {
        if (_closed || Dispatcher.HasShutdownStarted) return;
        Dispatcher.BeginInvoke(() =>
        {
            if (!_closed && _libraryReview is { } queue) LibraryReviewNavStatus.Text = queue.Open == 0 ? "" : $"{queue.Open} offen";
        });
    }
    async Task ResumeLibraryReviewAsync()
    {
        await EnsureLibraryReviewAsync();
        bool hadRun = _libraryReview is { HasStarted: true };
        await RefreshLibraryReviewInventoryAsync(allFiles: true);
        if (hadRun && _libraryReview is { Open: > 0, Paused: false } queue) await queue.StartAsync([]);
        ResumeUnification();
        if (StartFullLibraryReview) { StartFullLibraryReview = false; await OpenLibraryReviewAsync(); }
    }
    async Task RefreshLibraryReviewInventoryAsync(bool allFiles = false, IReadOnlySet<string>? changedPaths = null)
    {
        if (_libraryReview is not { } queue || _closed || _changingMusicFolder || !Directory.Exists(_reviewRoot) || !_reviewRoot.Equals(_folderSettings.MusicDirectory, StringComparison.OrdinalIgnoreCase)) return;
        var known = queue.KnownPaths;
        string root = _reviewRoot;
        string[] files = await Task.Run(() => SharedMusicFiles.Enumerate(root)
            .Where(path => Path.GetExtension(path).Equals(".mp3", StringComparison.OrdinalIgnoreCase)
                && (allFiles || !known.Contains(path) || changedPaths?.Contains(path) == true)).ToArray());
        await queue.RefreshFilesAsync(files, removeMissing: allFiles);
        await Task.Run(queue.RefreshKnownConfirmations);
        if (!allFiles && files.Length > 0) ResumeUnification();
    }
    IEnumerable<string> UnificationFiles(string root) => SharedMusicFiles.Enumerate(root)
        .Where(path => Path.GetExtension(path).Equals(".mp3", StringComparison.OrdinalIgnoreCase) && !AppPaths.IsWorkingFile(path)).ToArray();
    // Die Suche läuft von selbst im Hintergrund, ohne eigenen Arbeitsschritt.
    void ResumeUnification()
    {
        if (!AutomaticUnification || _unification is not { UserPaused: false } run || _closed || !Directory.Exists(_reviewRoot)) return;
        string root = _reviewRoot;
        _ = Task.Run(() =>
        {
            try { run.Resume(UnificationFiles(root)); }
            catch (Exception error) when (error is IOException or UnauthorizedAccessException or ObjectDisposedException)
            { System.Diagnostics.Trace.TraceWarning("Angleichung nicht gestartet: {0}", error.Message); }
        });
    }
    async Task OpenLibraryReviewAsync()
    {
        try
        {
            await NavigateAsync(MainArea.LibraryReview);
            await EnsureLibraryReviewAsync();
            if (_libraryReview is not { } queue) return;
            await RefreshLibraryReviewInventoryAsync(allFiles: true);
            if (!queue.Paused) await queue.StartAsync([]);
        }
        catch (OperationCanceledException) when (_closed) { }
        catch (Exception error) when (error is IOException or UnauthorizedAccessException or InvalidOperationException)
        { if (!_closed) new NoticeWindow("Bibliotheksprüfung", error.Message) { Owner = this }.ShowDialog(); }
    }
    void OpenUnification()
    {
        if (_unificationWindow is not null) { _unificationWindow.Activate(); return; }
        if (_unification is not { } run) return;
        string root = _reviewRoot;
        _unificationWindow = new UnificationWindow(run, () => UnificationFiles(root)) { Owner = this };
        _unificationWindow.Closed += (_, _) => _unificationWindow = null;
        _unificationWindow.Show();
    }
    async void LibraryReviewEditRequested(string relative)
    {
        string root = _reviewRoot;
        if (!_folderSettings.MusicDirectory.Equals(root, StringComparison.OrdinalIgnoreCase)) return;
        try
        {
            await NavigateAsync(MainArea.Aufbereitung);
            await AufbereitungWorkspaceView.OpenReviewFileAsync(MusicFileAccess.SafeSharedPath(root, relative));
        }
        catch (Exception error) when (error is IOException or UnauthorizedAccessException or InvalidOperationException)
        { if (!_closed) { await NavigateAsync(MainArea.LibraryReview); new NoticeWindow("Titel nicht geöffnet", error.Message) { Owner = this }.ShowDialog(); } }
    }
    async Task StopLibraryReviewAsync()
    {
        LibraryReviewWorkspaceView.Bind(null);
        LibraryReviewNavStatus.Text = "";
        _unificationWindow?.Close();
        _unification?.Dispose(); _unification = null;
        if (_libraryReview is { } queue) { queue.Changed -= LibraryReviewChanged; await queue.StopAsync(); _libraryReview = null; }
        _reviewRoot = "";
    }
}
