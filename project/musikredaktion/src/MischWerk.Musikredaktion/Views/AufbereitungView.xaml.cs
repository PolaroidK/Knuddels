using System.IO;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Data;
using System.Windows.Threading;
using Aufbereitung;

namespace MischWerk.Musikredaktion.Views;

public partial class AufbereitungView : UserControl
{
    AufbereitungWorkspace? workspace;
    bool initialized;
    bool importing;
    bool disposed, acquiringLease, processing, pageRefreshPending;
    public string MusicFolderPath { get; set; } = Services.MusicFolderSettings.DefaultMusicFolderPath;
    public Func<Task<IDisposable>>? FileProcessingLeaseFactory { get; set; }
    public event Action? MusicImported;
    public event Action? WorkStateChanged;
    public event Action<string>? MusicFileChanged;
    public async Task OpenReviewFileAsync(string path)
    {
        if (AppPaths.IsWorkingFile(path))
            throw new InvalidOperationException("Dieser veraltete Eintrag verweist auf eine temporäre Arbeitsdatei. Bitte den ursprünglichen Titel auswählen.");
        if (disposed || IsBusy || acquiringLease)
            throw new InvalidOperationException("Die Aufbereitung arbeitet gerade. Bitte den laufenden Vorgang beenden und den Titel danach erneut öffnen.");
        if (!initialized || !string.Equals(musicFolder, MusicFolderPath, StringComparison.OrdinalIgnoreCase))
            await LoadMusicFolderAsync(MusicFolderPath);
        if (workspace is null || IsBusy) throw new InvalidOperationException("Die Aufbereitung ist noch nicht bereit. Bitte den Titel anschließend erneut öffnen.");
        PreparationFilter.SelectedValue = PreparationReviewGroup.All;
        if (!File.Exists(path)) throw new FileNotFoundException("Die gewählte Datei wurde inzwischen verschoben. Bitte den aktuellen Titel erneut auswählen.", path);
        await workspace.AddAsync([path], explicitlySelected: true);
        RefreshPages();
        var selected = pageTracks.FirstOrDefault(track => string.Equals(track.Path, path, StringComparison.OrdinalIgnoreCase))
            ?? throw new IOException("Der Titel konnte nicht in die Arbeitsliste aufgenommen werden.");
        TracksGrid.SelectedItem = selected; TracksGrid.UpdateLayout(); TracksGrid.ScrollIntoView(selected); TracksGrid.Focus();
    }
    public event Func<IReadOnlyDictionary<string, string>, Task>? MusicFilesRenamed;
    string? musicFolder;
    readonly System.Collections.ObjectModel.ObservableCollection<Track> pageTracks = [];
    void RefreshPages()
    {
        if (TrackPageText is null || workspace is null) return;
        var selected = TracksGrid.SelectedItem;
        var work = FilteredTracks();
        Services.ListRefresh.Update(pageTracks, work, track => track.Path);
        TracksGrid.SelectedItem = selected is Track trackSelected
            ? pageTracks.FirstOrDefault(track => string.Equals(track.Path, trackSelected.Path, StringComparison.OrdinalIgnoreCase)) ?? pageTracks.FirstOrDefault()
            : pageTracks.FirstOrDefault();
        TrackPageText.Text = SelectedReviewGroup == PreparationReviewGroup.All ? $"{work.Length} Titel zur Aufbereitung"
            : $"{work.Length} von {workspace.WorkTrackCount} Titeln in dieser Gruppe";
        PreparationEmptyTitle.Text = workspace.WorkTrackCount == 0 ? "Keine ungeprüften Titel" : "Keine Titel in dieser Gruppe";
        PreparationEmptyHint.Text = workspace.WorkTrackCount == 0 ? "MP3 hier ablegen, um sie gezielt erneut hinzuzufügen"
            : "Wähle einen anderen Prüfgrund, um weitere offene Titel zu sehen.";
        RefreshSelectionControls();
    }
    public bool IsBusy => importing || processing || workspace?.IsBusy == true;
    public async Task RefreshSharedStateAsync()
    {
        if (workspace is null || IsBusy || CollectionViewSource.GetDefaultView(TracksGrid.ItemsSource) is System.ComponentModel.IEditableCollectionView { IsEditingItem: true }) return;
        var paths = await Task.Run(() => Services.SharedMusicFiles.Enumerate(MusicFolderPath));
        if (!disposed) await workspace.RefreshSharedStateAsync(paths);
    }
    public async Task LoadMusicFolderAsync(string path)
    {
        InitialPaths = [path];
        MusicFolderPath = path;
        if (!initialized) { musicFolder = path; await InitializeAsync(); return; }
        if (workspace is null || workspace.IsBusy) return;
        workspace.MusicFolderPath = path;
        workspace.DefectiveAudioSorter = new Services.DefectiveAudioSorter(path).TryRecycleAsync;
        await RefreshSharedStateAsync();
        if (!string.Equals(musicFolder, path, StringComparison.OrdinalIgnoreCase)) { workspace.Tracks.Clear(); musicFolder = path; }
        var known = workspace.Tracks.Select(t => Path.GetFullPath(t.Path)).ToHashSet(StringComparer.OrdinalIgnoreCase);
        var paths = await Task.Run(() => Services.SharedMusicFiles.Enumerate(path).Where(p => Path.GetExtension(p).Equals(".mp3", StringComparison.OrdinalIgnoreCase) && !known.Contains(Path.GetFullPath(p))).ToArray());
        if (!disposed) await workspace.AddAsync(paths, explicitlySelected: false);
    }

    public string[] InitialPaths { get; set; } = [];
    public bool InitializeOnLoad { get; set; } = true;
    public Func<IReadOnlyCollection<string>, Task<string>>? ProcessedFileSubmitter { get; set; }
    public Func<Track, CancellationToken, Action<string>?, Task<List<Recording>>>? AudioLookup { get; set; }
    internal Func<AufbereitungWorkspace>? WorkspaceFactory { get; set; }

    public AufbereitungView()
    {
        InitializeComponent();
    }

    public async Task InitializeAsync()
    {
        if (initialized) return;
        initialized = true;
        workspace = WorkspaceFactory?.Invoke() ?? new AufbereitungWorkspace(ProcessedFileSubmitter, AudioLookup);
        workspace.MusicFolderPath = MusicFolderPath;
        workspace.DefectiveAudioSorter = new Services.DefectiveAudioSorter(MusicFolderPath).TryRecycleAsync;
        workspace.PropertyChanged += WorkspaceStateChanged;
        workspace.MetadataConfirmed += MetadataConfirmed;
        DataContext = workspace;
        TracksGrid.ItemsSource = pageTracks;
        workspace.Tracks.CollectionChanged += (_, _) => SchedulePageRefresh();
        await workspace.InitializeAsync(InitialPaths);
        RefreshPages();
    }

    void SchedulePageRefresh()
    {
        if (pageRefreshPending || disposed) return;
        pageRefreshPending = true;
        Dispatcher.BeginInvoke(DispatcherPriority.Background, new Action(() =>
        {
            pageRefreshPending = false;
            if (!disposed) RefreshPages();
        }));
    }

    void WorkspaceStateChanged(object? sender, System.ComponentModel.PropertyChangedEventArgs e)
    {
        if (e.PropertyName == nameof(AufbereitungWorkspace.IsBusy)) { WorkStateChanged?.Invoke(); RefreshSelectionControls(); }
        if (e.PropertyName == nameof(AufbereitungWorkspace.WorkTrackCount) && workspace?.IsBusy == false) RefreshPages();
    }
    void MetadataConfirmed(string path) => MusicFileChanged?.Invoke(path);
    public void Dispose()
    { disposed = true; if (workspace is not null) { workspace.PropertyChanged -= WorkspaceStateChanged;
        workspace.MetadataConfirmed -= MetadataConfirmed; workspace.Dispose(); } }

    async void AufbereitungView_Loaded(object sender, RoutedEventArgs e)
    { if (InitializeOnLoad) await InitializeAsync(); }

    async void AddPreparation_Click(object sender, RoutedEventArgs e)
    {
        if (workspace is null || IsBusy) return;
        var selection = new PreparationSelectionWindow(workspace.Tracks) { Owner = Window.GetWindow(this) };
        if (selection.ShowDialog() != true) return;
        PreparationFilter.SelectedValue = PreparationReviewGroup.All;
        await workspace.AddAsync(selection.SelectedPaths);
        var work = workspace.WorkTracks.ToArray();
        int index = Array.FindIndex(work, track => selection.SelectedPaths.Contains(track.Path, StringComparer.OrdinalIgnoreCase));
        RefreshPages();
        if (index >= 0) { TracksGrid.SelectedItem = work[index]; TracksGrid.ScrollIntoView(work[index]); }
    }

    async void Clean_Click(object sender, RoutedEventArgs e)
    {
        if (workspace is null || acquiringLease || disposed) return;
        if (workspace.IsBusy) workspace.Cancel();
        else
        {
            if (!CommitTagEdits()) return;
            await TrackProcessingAsync(workspace.CleanAsync);
        }
    }

    async void RetryFailed_Click(object sender, RoutedEventArgs e)
    {
        if (workspace is not null && CommitTagEdits()) await TrackProcessingAsync(workspace.RetryFailedAsync);
    }

    async void ConfirmMetadata_Click(object sender, RoutedEventArgs e)
    {
        if (workspace is null || IsBusy) return;
        bool hadMarks = pageTracks.Any(track => track.ConfirmationSelected);
        if (!CommitTagEdits()) return;
        var selected = FilteredTracks().Where(track => track.ConfirmationSelected).ToArray();
        if (selected.Length > 0) await TrackProcessingAsync(() => workspace.ConfirmMetadataAsync(selected));
        else if (!hadMarks && TracksGrid.SelectedItem is Track track && PreparationReviewGroups.Matches(track, SelectedReviewGroup))
            await TrackProcessingAsync(() => workspace.ConfirmMetadataAsync(track));
        else RefreshPages();
    }

    async Task TrackProcessingAsync(Func<Task> action)
    {
        if (workspace is null || IsBusy || disposed) return;
        processing = acquiringLease = true;
        RefreshSelectionControls();
        try
        {
            using var lease = FileProcessingLeaseFactory is null ? null : await FileProcessingLeaseFactory();
            if (disposed) return;
            acquiringLease = false;
            var originalPaths = workspace.Tracks.ToDictionary(track => track, track => track.Path);
            try { await action(); }
            finally
            {
                var candidates = originalPaths.Where(pair => !pair.Value.Equals(pair.Key.Path, StringComparison.OrdinalIgnoreCase)).ToArray();
                var renamed = await Task.Run(() => candidates.Where(pair => File.Exists(pair.Key.Path))
                    .ToDictionary(pair => pair.Value, pair => pair.Key.Path, StringComparer.OrdinalIgnoreCase));
                if (renamed.Count > 0 && MusicFilesRenamed is { } handlers)
                    foreach (Func<IReadOnlyDictionary<string, string>, Task> handler in handlers.GetInvocationList()) await handler(renamed);
                if (!disposed) MusicImported?.Invoke();
            }
        }
        catch (OperationCanceledException) when (disposed) { }
        catch (Exception ex) { if (!disposed) new NoticeWindow("Aufbereitung", ex.Message) { Owner = Window.GetWindow(this) }.ShowDialog(); }
        finally { processing = acquiringLease = false; if (!disposed) { RefreshPages(); WorkStateChanged?.Invoke(); } }
    }

    void TracksGrid_SelectionChanged(object sender, SelectionChangedEventArgs e)
    {
        if (TracksGrid.SelectedItem is Track track)
            SelectedTrackDetails.Text = string.IsNullOrWhiteSpace(track.Reason) ? track.Path : $"{track.Path} · {track.Reason}";
        else SelectedTrackDetails.Text = "";
        RefreshSelectionControls();
    }

    void TracksGrid_CellEditEnding(object sender, DataGridCellEditEndingEventArgs e)
    {
        if (e.EditAction != DataGridEditAction.Commit) return;
        // Vor dem Entfernen des Editors übernehmen, auch wenn der Start per
        // Tastatur erfolgt und das Textfeld noch keinen Fokuswechsel hatte.
        UpdateTextSources(e.EditingElement);
    }

    bool CommitTagEdits() => TracksGrid.CommitEdit(DataGridEditingUnit.Cell, true)
        && TracksGrid.CommitEdit(DataGridEditingUnit.Row, true);

    static void UpdateTextSources(DependencyObject element)
    {
        if (element is TextBox text) text.GetBindingExpression(TextBox.TextProperty)?.UpdateSource();
        for (int i = 0; i < System.Windows.Media.VisualTreeHelper.GetChildrenCount(element); i++)
        {
            UpdateTextSources(System.Windows.Media.VisualTreeHelper.GetChild(element, i));
        }
    }

    void AufbereitungView_DragEnter(object sender, DragEventArgs e)
    {
        e.Effects = !IsBusy && workspace is not null && GetDroppedPaths(e.Data).Length > 0
            && e.AllowedEffects.HasFlag(DragDropEffects.Copy)
            ? DragDropEffects.Copy : DragDropEffects.None;
        e.Handled = true;
    }

    async void AufbereitungView_Drop(object sender, DragEventArgs e)
    {
        // Vor dem ersten await abfangen: Dateien werden einmalig in den gemeinsamen Musikordner kopiert.
        e.Handled = true;
        e.Effects = DragDropEffects.None;
        if (workspace is null || IsBusy || !e.AllowedEffects.HasFlag(DragDropEffects.Copy)) return;
        var paths = GetDroppedPaths(e.Data);
        if (paths.Length == 0) return;
        e.Effects = DragDropEffects.Copy;
        try
        {
            await ImportPathsAsync(paths);
        }
        catch (Exception ex)
        {
            new NoticeWindow("Dateiablage nicht abgeschlossen", ex.Message) { Owner = Window.GetWindow(this) }.ShowDialog();
        }
    }

    public async Task ImportPathsAsync(IEnumerable<string> paths)
    {
        if (IsBusy) return;
        await InitializeAsync();
        importing = true; IsEnabled = false;
        try
        {
            var imported = await Services.MusicFolderImport.ImportAsync(paths, MusicFolderPath,
                include: p => Path.GetExtension(p).Equals(".mp3", StringComparison.OrdinalIgnoreCase));
            await workspace!.AddAsync(imported);
            await LoadMusicFolderAsync(MusicFolderPath);
            RefreshPages();
        }
        finally { importing = false; IsEnabled = true; WorkStateChanged?.Invoke(); MusicImported?.Invoke(); }
    }

    private static string[] GetDroppedPaths(IDataObject data) =>
        data.GetDataPresent(DataFormats.FileDrop) && data.GetData(DataFormats.FileDrop) is string[] paths
            ? paths.Where(path => Directory.Exists(path)
                || File.Exists(path) && Path.GetExtension(path).Equals(".mp3", StringComparison.OrdinalIgnoreCase)).ToArray()
            : [];
}
