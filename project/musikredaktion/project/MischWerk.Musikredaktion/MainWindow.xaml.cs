using System.Collections.ObjectModel;
using System.ComponentModel;
using System.IO;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Media;
using System.Windows.Threading;
using Microsoft.Win32;
using MischWerk.Musikredaktion.Models;
using MischWerk.Musikredaktion.Services;
using MischWerk.Musikredaktion.Views;

namespace MischWerk.Musikredaktion;

public partial class MainWindow : Window
{
    sealed class EmptyProcessingLease : IDisposable { public void Dispose() { } }
    enum MainArea { Recent, Inventory, MusikDownload, LibraryReview, Aufbereitung, MusikSchnitt, Ramp, Settings }
    readonly HashSet<string> _selectedDownloadIds = new(StringComparer.Ordinal);
    readonly ObservableCollection<MusicEntry> _entries = [];
    readonly ObservableCollection<MusicEntry> _pageEntries = [];
    readonly bool _isLocalPreview;
    readonly FirebaseMusicRepository? _repository;
    readonly FirebaseIdentityClient? _identityClient;
    MainArea _activeMainArea;
    MusicFolderSettings _folderSettings;
    DispatcherTimer? _recentExpiryTimer;
    bool _changingMusicFolder, _importingMusic;
    bool _isInitializing, _closed;
    string _searchText = "", _renameFailure = "";
    public UserProfile? CurrentUserProfile { get; }
    public FirebaseSession? FirebaseSession { get; }
    internal string DefaultMusicFolderForReset { get; set; } = MusicFolderSettings.DefaultMusicFolderPath;

    public MainWindow() : this(null, null, true) { }
    public MainWindow(UserProfile profile, FirebaseSession session, FirebaseOptions options)
        : this(profile, session, new FirebaseMusicRepository(options, session), new FirebaseIdentityClient(options))
    { RampWorkspaceView.AutomaticAnalysisEnabled = true; }
    internal MainWindow(UserProfile profile, FirebaseSession session, FirebaseMusicRepository repository,
        FirebaseIdentityClient identityClient, MusicFolderSettings? settings = null)
        : this(profile, session, false)
    {
        _repository = repository; _identityClient = identityClient; _sync.AttachRepository(repository);
        AufbereitungWorkspaceView.AudioLookup = repository.IdentifyMusicAsync;
        RampWorkspaceView.FileProcessingLeaseFactory = ct => repository.AcquireFileProcessingAsync(ct);
        RampWorkspaceView.MusicFileChanged += _sync.QueueMusicPath;
        if (settings is not null) _folderSettings = settings with { MusicFolderPath = settings.MusicFolderPath ?? MusicFolderSettings.DefaultMusicFolderPath };
        MusicFolderPathInput.Text = _folderSettings.IsUsable ? _folderSettings.MusicDirectory : "";
        ConfigureToolFolders();
        Loaded += MainWindow_Loaded;
        string downloadRoot = _folderSettings.PersistencePath is { } statePath
            ? Path.Combine(Path.GetDirectoryName(statePath)!, "Downloads")
            : Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "MischWerk", "Musikredaktion", "Downloads",
                Convert.ToHexString(System.Security.Cryptography.SHA256.HashData(System.Text.Encoding.UTF8.GetBytes(profile.UserId)))[..20]);
        MusikDownloadWorkspaceView.Initialize(downloadRoot);
        UpdateVisibleViews();
    }
    MainWindow(UserProfile? profile, FirebaseSession? session, bool preview)
    {
        _isLocalPreview = preview; CurrentUserProfile = profile; FirebaseSession = session;
        _folderSettings = preview ? new(null, null, []) { MusicFolderPath = Path.Combine(Path.GetTempPath(), "MischWerk", "Vorschau", Guid.NewGuid().ToString("N")) } : MusicFolderSettings.Load();
        if (preview) _folderSettings = _folderSettings with { PersistencePath = Path.Combine(_folderSettings.MusicDirectory, "music-folders.json") };
        InitializeComponent();
        CreateMusicSync();
        var area = SystemParameters.WorkArea;
        MinWidth = Math.Min(MinWidth, Math.Max(1, area.Width - 32)); MinHeight = Math.Min(MinHeight, Math.Max(1, area.Height - 32));
        Width = Math.Min(Width, Math.Max(1, area.Width - 32)); Height = Math.Min(Height, Math.Max(1, area.Height - 32));
        InventoryGrid.ItemsSource = _pageEntries;
        AufbereitungWorkspaceView.MusicImported += MusicImported;
        AufbereitungWorkspaceView.WorkStateChanged += _sync.ProcessingFinished;
        AufbereitungWorkspaceView.MusicFileChanged += _sync.QueueConfirmedMusicPath;
        LibraryReviewWorkspaceView.EditRequested += LibraryReviewEditRequested;
        LibraryReviewWorkspaceView.UnifyRequested += OpenUnification;
        MusikSchnittWorkspaceView.WorkStateChanged += _sync.ProcessingFinished;
        AufbereitungWorkspaceView.FileProcessingLeaseFactory = () =>
        {
            if (_changingMusicFolder || !_folderSettings.IsUsable) throw new InvalidOperationException("Bitte zuerst einen gültigen Musikordner wählen.");
            return _repository is null ? Task.FromResult<IDisposable>(new EmptyProcessingLease()) : _repository.AcquireFileProcessingAsync(_sync.StopToken);
        };
        AufbereitungWorkspaceView.MusicFilesRenamed += async changes =>
        {
            string root = _folderSettings.MusicDirectory;
            try { await Task.Run(() => _repository?.RememberLocalRenames(root, changes)); }
            catch (Exception ex) when (ex is IOException or UnauthorizedAccessException or System.Text.Json.JsonException or ArgumentException)
            { _renameFailure = "Die Zuordnung der bereinigten Titel konnte nicht gespeichert werden. Der Musikabgleich wurde zum Schutz des gemeinsamen Bestands angehalten."; }
        };
        MusikSchnittWorkspaceView.MusicImported += MusicImported;
        MusikSchnittWorkspaceView.FileProcessingLeaseFactory = AufbereitungWorkspaceView.FileProcessingLeaseFactory;
        MusikDownloadWorkspaceView.MusicImported += MusicImported;
        MusicFolderPathInput.Text = _folderSettings.IsUsable ? _folderSettings.MusicDirectory : "";
        ConfigureToolFolders();
        SignOutButton.Visibility = preview ? Visibility.Collapsed : Visibility.Visible;
        if (preview)
        {
            ConnectionBadgeText.Text = "Lokale Vorschau";
            _entries.Add(new() { Title = "Sonnenaufgang", Artist = "Beispielband", Status = EntryStatus.Available, AddedAt = DateTime.UtcNow, UpdatedAt = DateTime.UtcNow });
            FooterText.Text = "Lokale Vorschau mit künstlichen Beispieldaten. Keine Anmeldung oder Cloud-Übertragung.";
        }
        else { ModeBadgeText.Text = session?.Email ?? "Angemeldet"; FooterText.Text = "Gemeinsame Musik wird geladen …"; }
        Closed += (_, _) => { _closed = true; _unification?.Dispose(); _libraryReview?.Dispose(); LibraryReviewWorkspaceView.Dispose(); StopMusicChangeMonitoring(); _recentExpiryTimer?.Stop(); RampWorkspaceView.Dispose(); AufbereitungWorkspaceView.Dispose(); MusikSchnittWorkspaceView.Dispose(); MusikDownloadWorkspaceView.Dispose(); _repository?.Dispose(); _identityClient?.Dispose(); };
        UpdateVisibleViews();
    }
    void StopMusicChangeMonitoring()
    {
        AufbereitungWorkspaceView.WorkStateChanged -= _sync.ProcessingFinished;
        AufbereitungWorkspaceView.MusicFileChanged -= _sync.QueueConfirmedMusicPath;
        MusikSchnittWorkspaceView.WorkStateChanged -= _sync.ProcessingFinished;
        _sync.Dispose();
    }
    void ConfigureToolFolders()
    {
        // In der angemeldeten App lädt erst die bewusste Navigation die Aufbereitung.
        AufbereitungWorkspaceView.InitializeOnLoad = _isLocalPreview;
        MusikDownloadWorkspaceView.MusicFolderPath = _folderSettings.MusicDirectory;
        AufbereitungWorkspaceView.MusicFolderPath = _folderSettings.MusicDirectory;
        MusikSchnittWorkspaceView.MusicFolderPath = _folderSettings.MusicDirectory;
        UpdateFolderAvailability();
    }
    void UpdateFolderAvailability()
    {
        bool ready = !_changingMusicFolder && _folderSettings.IsUsable;
        LibraryReviewWorkspaceView.IsEnabled = MusikDownloadWorkspaceView.IsEnabled = AufbereitungWorkspaceView.IsEnabled = MusikSchnittWorkspaceView.IsEnabled = ready;
        SendMusicButton.IsEnabled = ready;
        ScanLibraryButton.IsEnabled = ready && !_sync.IsBusy;
        MissingTitlesDownloadButton.IsEnabled = ready && !_sync.IsBusy && _selectedDownloadIds.Count > 0;
        SelectAllDownloadsCheckBox.IsEnabled = ready && !_sync.IsBusy && _pageEntries.Any(entry => entry.HasDownload);
        ChooseMusicFolderButton.IsEnabled = ResetMusicFolderButton.IsEnabled = !_isInitializing && !_sync.MusicIsBusy && !_importingMusic && !MusikDownloadWorkspaceView.IsBusy;
        UpdateMusicSyncControls();
    }
    bool HasUsableMusicFolder()
    {
        if (_folderSettings.IsUsable) return true;
        ConnectionBadgeText.Text = "Musikordner prüfen";
        SettingsStatusText.Text = FooterText.Text = _folderSettings.LoadError;
        return false;
    }
    async void MusicImported() => await RefreshCloudDataAsync();
    async void MainWindow_Loaded(object sender, RoutedEventArgs e)
    {
        _isInitializing = true;
        _sync.IsBusy = true; UpdateFolderAvailability();
        try
        {
            if (!HasUsableMusicFolder()) { _activeMainArea = MainArea.Settings; UpdateVisibleViews(); return; }
            // Ausschließlich der gewählte Ordner ist eine Quelle; keine automatische Altordner-Übernahme.
            AufbereitungWorkspaceView.InitialPaths = [_folderSettings.MusicDirectory];
            await _sync.InitializeStateAsync();
            await _sync.StartFolderWatchersAsync();
            if (_closed) return;
            _sync.IsBusy = false;
            if (_sync.Suspended && _sync.IsAvailable) await _sync.LoadSuspendedCatalogAsync();
            else await RefreshCloudDataAsync();
            _sync.StartMonitoring();
            await ResumeLibraryReviewAsync();
        }
        catch (Exception ex) { FooterText.Text = ex.Message; SettingsStatusText.Text = ex.Message; }
        finally { _isInitializing = false; _sync.IsBusy = false; if (!_closed) UpdateFolderAvailability(); }
    }
    async Task RefreshCloudDataAsync() => await _sync.ScanAsync(false);
    async void DownloadMissingTitles_Click(object sender, RoutedEventArgs e)
    {
        if (_selectedDownloadIds.Count > 0) await _sync.ScanAsync(true, new HashSet<string>(_selectedDownloadIds));
    }
    void DownloadSelection_Changed(object sender, RoutedEventArgs e)
    {
        if (sender is not CheckBox { DataContext: MusicEntry entry } box) return;
        if (box.IsChecked == true) _selectedDownloadIds.Add(entry.DocumentId); else _selectedDownloadIds.Remove(entry.DocumentId);
        MissingTitlesDownloadButton.IsEnabled = !_sync.IsBusy && _selectedDownloadIds.Count > 0;
        UpdateDownloadSelection();
    }
    void SelectAllDownloads_Click(object sender, RoutedEventArgs e)
    {
        bool selected = SelectAllDownloadsCheckBox.IsChecked == true;
        foreach (var entry in _pageEntries.Where(entry => entry.HasDownload))
        {
            if (selected) _selectedDownloadIds.Add(entry.DocumentId); else _selectedDownloadIds.Remove(entry.DocumentId);
            entry.IsDownloadSelected = selected;
        }
        UpdateDownloadSelection();
        UpdateFolderAvailability();
    }
    void UpdateDownloadSelection()
    {
        var entries = _pageEntries.Where(entry => entry.HasDownload).ToArray();
        int selected = entries.Count(entry => _selectedDownloadIds.Contains(entry.DocumentId));
        SelectAllDownloadsCheckBox.IsChecked = selected == 0 ? false : selected == entries.Length ? true : null;
    }
    async void ScanLibrary_Click(object sender, RoutedEventArgs e) => await _sync.ScanAsync(true);
    void SearchInput_TextChanged(object sender, TextChangedEventArgs e) { _searchText = SearchInput.Text.Trim(); if (SearchHintText is not null) SearchHintText.Visibility = _searchText.Length == 0 ? Visibility.Visible : Visibility.Collapsed; UpdateSummary(); }
    void UpdateSummary()
    {
        if (CatalogPageText is null) return;
        _recentExpiryTimer?.Stop();
        var now = DateTime.UtcNow;
        var filtered = _entries.Where(e => _searchText.Length == 0 || e.Title.Contains(_searchText, StringComparison.CurrentCultureIgnoreCase) || e.Artist.Contains(_searchText, StringComparison.CurrentCultureIgnoreCase));
        if (_activeMainArea == MainArea.Recent) filtered = filtered.Where(e => e.IsRecentlyAdded(now));
        var ordered = (_activeMainArea == MainArea.Recent ? filtered.OrderByDescending(e => e.AddedAtLocal).ThenBy(e => e.Title) : filtered.OrderBy(e => e.Title).ThenBy(e => e.Artist)).ToArray();
        if (_activeMainArea == MainArea.Recent && ordered.Length > 0)
        {
            if (_recentExpiryTimer is null)
            {
                _recentExpiryTimer = new DispatcherTimer();
                _recentExpiryTimer.Tick += (_, _) => UpdateSummary();
            }
            // Auch ohne Cloud-Verbindung verschwinden abgelaufene Titel aus dieser Ansicht.
            _recentExpiryTimer.Interval = TimeSpan.FromTicks(Math.Max(TimeSpan.TicksPerMillisecond, (ordered.Min(e => e.AddedAt.ToUniversalTime()).AddDays(3) - DateTime.UtcNow).Ticks));
            _recentExpiryTimer.Start();
        }
        foreach (var entry in ordered) entry.IsDownloadSelected = _selectedDownloadIds.Contains(entry.DocumentId);
        ListRefresh.Update(_pageEntries, ordered, entry => entry.DocumentId);
        UpdateDownloadSelection();
        UpdateFolderAvailability();
        CatalogPageText.Text = $"{ordered.Length} Titel";
    }
    void UpdateVisibleViews()
    {
        if (SettingsPanel is null) return;
        bool catalog = _activeMainArea is MainArea.Recent or MainArea.Inventory;
        CatalogPanel.Visibility = PageActionsGrid.Visibility = catalog ? Visibility.Visible : Visibility.Collapsed;
        SettingsPanel.Visibility = _activeMainArea == MainArea.Settings ? Visibility.Visible : Visibility.Collapsed;
        MusikDownloadWorkspaceView.Visibility = _activeMainArea == MainArea.MusikDownload ? Visibility.Visible : Visibility.Collapsed;
        LibraryReviewWorkspaceView.Visibility = _activeMainArea == MainArea.LibraryReview ? Visibility.Visible : Visibility.Collapsed;
        AufbereitungWorkspaceView.Visibility = _activeMainArea == MainArea.Aufbereitung ? Visibility.Visible : Visibility.Collapsed;
        MusikSchnittWorkspaceView.Visibility = _activeMainArea == MainArea.MusikSchnitt ? Visibility.Visible : Visibility.Collapsed;
        RampWorkspaceView.Visibility = _activeMainArea == MainArea.Ramp ? Visibility.Visible : Visibility.Collapsed;
        PageTitle.Text = _activeMainArea switch { MainArea.Recent => "Frisch hinzugefügt", MainArea.Inventory => "Musikbestand", MainArea.MusikDownload => "Musik herunterladen", MainArea.LibraryReview => "Bibliotheksprüfung", MainArea.Aufbereitung => "Aufbereitung", MainArea.MusikSchnitt => "Musik schneiden", MainArea.Ramp => "Ramp", _ => "Einstellungen" };
        HeaderSubtitle.Text = _activeMainArea switch { MainArea.Recent => "Titel der letzten 3 Tage · neueste zuerst", MainArea.Inventory => "Deine Musikbibliothek", MainArea.MusikDownload => "YouTube und YouTube Music · einzelne Titel, Alben und Playlists", MainArea.Settings => "Ein Musikordner auf diesem PC · gemeinsame Musik für alle", _ => _folderSettings.MusicDirectory };
        SetSelectedNavigation(RequesterNavButton, _activeMainArea == MainArea.Recent); SetSelectedNavigation(InventoryNavButton, _activeMainArea == MainArea.Inventory);
        SetSelectedNavigation(MusikDownloadNavButton, _activeMainArea == MainArea.MusikDownload);
        SetSelectedNavigation(LibraryReviewNavButton, _activeMainArea == MainArea.LibraryReview);
        SetSelectedNavigation(AufbereitungNavButton, _activeMainArea == MainArea.Aufbereitung); SetSelectedNavigation(MusikSchnittNavButton, _activeMainArea == MainArea.MusikSchnitt); SetSelectedNavigation(SettingsNavButton, _activeMainArea == MainArea.Settings);
        SetSelectedNavigation(RampNavButton, _activeMainArea == MainArea.Ramp);
        UpdateSummary();
    }
    async Task NavigateAsync(MainArea area)
    {
        _activeMainArea = area; UpdateVisibleViews();
        try
        {
            if (!_isLocalPreview && !_changingMusicFolder && _folderSettings.IsUsable && area == MainArea.Aufbereitung) await AufbereitungWorkspaceView.LoadMusicFolderAsync(_folderSettings.MusicDirectory);
            if (!_isLocalPreview && !_changingMusicFolder && _folderSettings.IsUsable && area == MainArea.MusikSchnitt) await MusikSchnittWorkspaceView.LoadMusicFolderAsync(_folderSettings.MusicDirectory);
            if (!_isLocalPreview && !_changingMusicFolder && _folderSettings.IsUsable && area == MainArea.Ramp) await RampWorkspaceView.RefreshAsync(_folderSettings.MusicDirectory);
        }
        catch (Exception ex) { FooterText.Text = ex.Message; }
    }
    async void ShowRequesterArea_Click(object sender, RoutedEventArgs e) => await NavigateAsync(MainArea.Recent);
    async void ShowInventory_Click(object sender, RoutedEventArgs e) => await NavigateAsync(MainArea.Inventory);
    async void ShowMusikDownload_Click(object sender, RoutedEventArgs e) => await NavigateAsync(MainArea.MusikDownload);
    async void ShowLibraryReview_Click(object sender, RoutedEventArgs e) => await OpenLibraryReviewAsync();
    async void ShowAufbereitung_Click(object sender, RoutedEventArgs e) => await NavigateAsync(MainArea.Aufbereitung);
    async void ShowMusikSchnitt_Click(object sender, RoutedEventArgs e) => await NavigateAsync(MainArea.MusikSchnitt);
    async void ShowRamp_Click(object sender, RoutedEventArgs e) => await NavigateAsync(MainArea.Ramp);
    async void ShowSettings_Click(object sender, RoutedEventArgs e) => await NavigateAsync(MainArea.Settings);
    async void FolderSettings_Click(object sender, RoutedEventArgs e)
    {
        var dialog = new OpenFolderDialog { Title = "Deinen gemeinsamen MischWerk-Musikordner wählen", InitialDirectory = _folderSettings.MusicDirectory };
        if (dialog.ShowDialog(this) == true) await SetMusicDirectoryAsync(dialog.FolderName);
    }
    async void ResetMusicFolder_Click(object sender, RoutedEventArgs e) => await SetMusicDirectoryAsync(DefaultMusicFolderForReset);
    async Task SetMusicDirectoryAsync(string path)
    {
        if (_isInitializing || _sync.MusicIsBusy || _importingMusic || MusikDownloadWorkspaceView.IsBusy) { SettingsStatusText.Text = "Bitte den laufenden Vorgang zuerst beenden."; return; }
        _changingMusicFolder = true; _sync.IsBusy = true; UpdateFolderAvailability();
        bool changed = false;
        try
        {
            await RampWorkspaceView.Queue.ResetFolderAsync();
            await StopLibraryReviewAsync();
            var settings = await MusicFolderChange.PersistAsync(_folderSettings, path, _sync.StopToken);
            if (_closed) return;
            _folderSettings = settings;
            MusicFolderPathInput.Text = settings.MusicDirectory; ConfigureToolFolders();
            SettingsStatusText.Text = "Musikordner gespeichert.";
            _sync.ResetForFolderChange();
            _selectedDownloadIds.Clear();
            await _sync.InitializeStateAsync();
            await _sync.StartFolderWatchersAsync(); changed = true;
        }
        catch (OperationCanceledException) when (_closed) { }
        catch (Exception ex) { if (!_closed) SettingsStatusText.Text = ex.Message; }
        finally { _changingMusicFolder = false; _sync.IsBusy = false; if (!_closed) { UpdateFolderAvailability(); _sync.ScheduleChanges(); await RampWorkspaceView.RefreshAsync(_folderSettings.MusicDirectory); } }
        if (changed) { await RefreshCloudDataAsync(); _sync.StartMonitoring(); }
    }
    async void SendMusic_Click(object sender, RoutedEventArgs e)
    {
        var dialog = new OpenFileDialog { Title = "Musik zum gemeinsamen Ordner hinzufügen", Multiselect = true, InitialDirectory = _folderSettings.MusicDirectory, Filter = "Audiodateien|*.mp3;*.aac;*.flac;*.m4a;*.mp4;*.wma;*.wav;*.aif;*.aiff;*.ogg;*.opus;*.ape;*.mpc;*.wv;*.tta;*.dsf;*.dff;*.mka" };
        if (dialog.ShowDialog(this) == true) await SubmitMusicFilesAsync(dialog.FileNames);
    }
    async Task SubmitMusicFilesAsync(IReadOnlyCollection<string> paths)
    {
        if (_changingMusicFolder || _importingMusic || !HasUsableMusicFolder()) return;
        _importingMusic = true;
        try { await MusicFolderImport.ImportAsync(paths, _folderSettings.MusicDirectory); await RefreshCloudDataAsync(); }
        catch (Exception ex) { new NoticeWindow("Musik hinzufügen", ex.Message) { Owner = this }.ShowDialog(); }
        finally { _importingMusic = false; }
    }
    void MainWindow_DragEnter(object sender, DragEventArgs e) => SetMusicDropEffect(e);
    void MainWindow_DragOver(object sender, DragEventArgs e) => SetMusicDropEffect(e);
    void SetMusicDropEffect(DragEventArgs e) { e.Handled = true; e.Effects = _activeMainArea is MainArea.Recent or MainArea.Inventory && e.Data.GetData(DataFormats.FileDrop) is string[] p && p.Any(SharedMusicFiles.IsAudio) ? DragDropEffects.Copy : DragDropEffects.None; }
    async void MainWindow_Drop(object sender, DragEventArgs e)
    {
        e.Handled = true;
        if (_activeMainArea is MainArea.Recent or MainArea.Inventory && e.Data.GetData(DataFormats.FileDrop) is string[] paths) await SubmitMusicFilesAsync(paths);
    }
    void SignOut_Click(object sender, RoutedEventArgs e) => ((App)System.Windows.Application.Current).SignOut(this);
    void MinimizeWindow_Click(object sender, RoutedEventArgs e) => WindowState = WindowState.Minimized;
    void ToggleMaximize_Click(object sender, RoutedEventArgs e) { WindowState = WindowState == WindowState.Maximized ? WindowState.Normal : WindowState.Maximized; MaximizeButton.Content = WindowState == WindowState.Maximized ? "❐" : "□"; }
    void CloseWindow_Click(object sender, RoutedEventArgs e) => Close();
    void SetSelectedNavigation(Button button, bool selected) { button.Background = (Brush)FindResource(selected ? "BrandSurfaceRaised" : "BrandCharcoal"); button.Foreground = (Brush)FindResource(selected ? "BrandGold" : "BrandMuted"); }
}
