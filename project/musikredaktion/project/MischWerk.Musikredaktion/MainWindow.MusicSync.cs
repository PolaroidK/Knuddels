using System.Windows;
using System.Windows.Threading;
using MischWerk.Musikredaktion.Models;
using MischWerk.Musikredaktion.Services;
using MischWerk.Musikredaktion.Views;

namespace MischWerk.Musikredaktion;

// Anbindung des Fensters an den oberflächenfreien MusicSyncCoordinator:
// Statusanzeigen, Bedienelemente und Übernahme der Abgleichsergebnisse.
public partial class MainWindow : IMusicSyncHost
{
    sealed class DispatcherMusicSyncTimer : IMusicSyncTimer
    {
        readonly DispatcherTimer timer = new();
        public TimeSpan Interval { get => timer.Interval; set => timer.Interval = value; }
        public bool IsEnabled => timer.IsEnabled;
        public event EventHandler? Tick { add => timer.Tick += value; remove => timer.Tick -= value; }
        public void Start() => timer.Start();
        public void Stop() => timer.Stop();
    }

    MusicSyncCoordinator _sync = null!;
    MusicSyncIssuesWindow? _musicSyncIssuesWindow;
    internal MusicSyncCoordinator MusicSync => _sync;
    internal MusicSyncIssuesWindow? OpenMusicSyncIssues => _musicSyncIssuesWindow;

    void CreateMusicSync()
    {
        _sync = new(_repository, this, () => new DispatcherMusicSyncTimer(), action =>
        {
            if (_closed || Dispatcher.HasShutdownStarted) return;
            Dispatcher.BeginInvoke(action);
        });
        _sync.StatusChanged += status =>
        {
            if (status.Badge is not null) ConnectionBadgeText.Text = status.Badge;
            if (status.Footer is not null) FooterText.Text = status.Footer;
        };
        _sync.ControlsChanged += UpdateMusicSyncControls;
    }

    bool IMusicSyncHost.IsClosed => _closed;
    bool IMusicSyncHost.IsChangingFolder => _changingMusicFolder;
    bool IMusicSyncHost.IsToolBusy => AufbereitungWorkspaceView.IsBusy || MusikSchnittWorkspaceView.IsBusy;
    MusicFolderSettings IMusicSyncHost.FolderSettings => _folderSettings;
    string IMusicSyncHost.RenameFailure => _renameFailure;
    bool IMusicSyncHost.EnsureUsableMusicFolder() => HasUsableMusicFolder();
    int IMusicSyncHost.EntryCount => _entries.Count;
    void IMusicSyncHost.ReplaceCatalog(IReadOnlyList<MusicEntry> entries)
    {
        _entries.Clear(); foreach (var entry in entries) _entries.Add(entry);
        UpdateSummary();
    }
    void IMusicSyncHost.UpsertEntry(MusicEntry changed)
    {
        var previous = _entries.FirstOrDefault(entry => entry.DocumentId == changed.DocumentId);
        if (previous is not null) _entries[_entries.IndexOf(previous)] = changed; else _entries.Add(changed);
        UpdateSummary();
    }
    Task IMusicSyncHost.RefreshLibraryReviewInventoryAsync(IReadOnlySet<string>? changedPaths) => RefreshLibraryReviewInventoryAsync(changedPaths: changedPaths);
    async Task IMusicSyncHost.RefreshToolsAfterSyncAsync()
    {
        await AufbereitungWorkspaceView.RefreshSharedStateAsync();
        if (!_closed) _ = RampWorkspaceView.RefreshAsync(_folderSettings.MusicDirectory);
    }
    void IMusicSyncHost.ApplySyncResult(SharedMusicSyncResult result, IReadOnlySet<string>? requestedDownloadIds)
    {
        if (requestedDownloadIds is not null && result.ResolvedIssueKeys is { } completed)
            _selectedDownloadIds.ExceptWith(requestedDownloadIds.Where(id => completed.Contains("remote:" + id)));
        var visibility = result.IsAuthority ? Visibility.Collapsed : Visibility.Visible;
        MissingTitlesDownloadButton.Visibility = DownloadSelectionColumn.Visibility = DownloadSelectionActions.Visibility = visibility;
        SyncRemovalPolicyText.Text = result.IsAuthority
            ? "Diese Bibliothek bestimmt gemeinsame Entfernungen. Entfernte Titel verschwinden aus Cloud und allen synchronisierten Bibliotheken."
            : "Lokal entfernte Titel bleiben in der Cloud. Auswahl herunterladen holt markierte Titel zurück; Synchronisieren holt alle fehlenden Titel zurück.";
    }
    void IMusicSyncHost.ShowNotice(string title, string message) => new NoticeWindow(title, message) { Owner = this }.ShowDialog();
    void IMusicSyncHost.RefreshAvailability() => UpdateFolderAvailability();

    internal static string MusicSyncSummary(SharedMusicSyncResult result) => MusicSyncCoordinator.Summary(result);

    void UpdateMusicSyncControls()
    {
        if (MusicSyncControlsPanel is null) return;
        MusicSyncControlsPanel.Visibility = _sync.IsAvailable ? Visibility.Visible : Visibility.Collapsed;
        PauseMusicSyncButton.IsEnabled = _sync.CanPause;
        ResumeMusicSyncButton.Visibility = _sync.Suspended ? Visibility.Visible : Visibility.Collapsed;
        ResumeMusicSyncButton.IsEnabled = _sync.CanResume;
        StopMusicSyncButton.IsEnabled = _sync.CanStop;
        MusicSyncIssuesButton.Content = $"Offene Abgleiche ({_sync.Issues.Count})";
        MusicSyncControlText.Text = _sync.Suspended ? _sync.IsBusy ? "Laufende Titel werden sicher abgeschlossen …" : "Cloudabgleich angehalten" : "";
        _musicSyncIssuesWindow?.Update(_sync.Issues.ToArray(), _sync.IsBusy, _sync.Suspended);
    }

    async void PauseMusicSync_Click(object sender, RoutedEventArgs e) => await _sync.PauseAsync();
    async void StopMusicSync_Click(object sender, RoutedEventArgs e) => await _sync.StopAsync();
    async void ResumeMusicSync_Click(object sender, RoutedEventArgs e) => await _sync.ResumeAsync();
    void MusicSyncIssues_Click(object sender, RoutedEventArgs e)
    {
        if (_musicSyncIssuesWindow is null)
        {
            _musicSyncIssuesWindow = new(_sync.RetryIssuesAsync) { Owner = this };
            _musicSyncIssuesWindow.Closed += (_, _) => _musicSyncIssuesWindow = null;
        }
        UpdateMusicSyncControls(); _musicSyncIssuesWindow.Show(); _musicSyncIssuesWindow.Activate();
    }
}
