using System.Collections.ObjectModel;
using System.IO;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Input;
using MischWerk.MusikDownload;
using MischWerk.Musikredaktion.Services;

namespace MischWerk.Musikredaktion.Views;

public partial class MusikDownloadView : UserControl, IDisposable
{
    internal sealed record PreviewItem(string Title, string Artist, string Genre, string Status);
    readonly ObservableCollection<object> pageItems = [];
    readonly ObservableCollection<DownloadTrack> selectionItems = [];
    readonly List<PreviewItem> previewItems = [];
    string musicFolderPath = MusicFolderSettings.DefaultMusicFolderPath;
    public DownloadWorkspace? Workspace { get; private set; }
    public bool IsBusy => Workspace?.IsBusy == true;
    public event Action? MusicImported;
    public string MusicFolderPath
    {
        get => musicFolderPath;
        set { if (Workspace is not null) Workspace.MusicDirectory = value; musicFolderPath = value; MusicFolderText.Text = value; }
    }
    public MusikDownloadView()
    {
        InitializeComponent(); QueueGrid.ItemsSource = pageItems; SelectionGrid.ItemsSource = selectionItems;
        MusicFolderText.Text = musicFolderPath; RefreshPages(); RefreshSelection(); RefreshControls();
    }
    internal void Initialize(string storage, IDownloadBackend? backend = null)
    {
        Workspace?.Dispose(); previewItems.Clear();
        Workspace = new(backend ?? new DownloadBackend(Path.Combine(AppContext.BaseDirectory, "Download", "Werkzeuge"), storage), storage, musicFolderPath);
        Workspace.MusicImported += () => MusicImported?.Invoke();
        Workspace.PropertyChanged += (_, _) => RefreshControls();
        Workspace.Jobs.CollectionChanged += (_, e) =>
        {
            if (e.NewItems is not null) foreach (DownloadJob item in e.NewItems) item.PropertyChanged += (_, _) => RefreshControls();
            RefreshPages(); RefreshControls();
        };
        Workspace.Tracks.CollectionChanged += (_, e) =>
        {
            if (e.NewItems is not null) foreach (DownloadTrack item in e.NewItems) item.PropertyChanged += (_, _) => RefreshControls();
            RefreshSelection(); RefreshControls();
        };
        foreach (var item in Workspace.Jobs) item.PropertyChanged += (_, _) => RefreshControls();
        PreviewBadge.Visibility = Visibility.Visible; RefreshPages(); RefreshControls();
    }
    internal void SetPreviewItems(IEnumerable<PreviewItem> items) { previewItems.Clear(); previewItems.AddRange(items); RefreshPages(); RefreshControls(); }
    void RefreshPages()
    {
        if (QueuePageText is null) return;
        object[] all = Workspace is null ? previewItems.Cast<object>().ToArray() : Workspace.Jobs.Cast<object>().ToArray();
        ListRefresh.Update(pageItems, all);
        EmptyQueue.Visibility = all.Length == 0 ? Visibility.Visible : Visibility.Collapsed;
        QueuePageText.Text = $"{all.Length} Aufträge";
    }
    void RefreshSelection()
    {
        if (SelectionPageText is null) return;
        var all = Workspace?.Tracks.ToArray() ?? [];
        ListRefresh.Update(selectionItems, all);
        EmptySelection.Visibility = all.Length == 0 ? Visibility.Visible : Visibility.Collapsed;
        SelectionPageText.Text = $"{all.Length} Titel";
    }
    void RefreshControls()
    {
        if (ResumeButton is null) return;
        var w = Workspace;
        SourceStatusText.Text = w?.Status ?? "Vorschau";
        InspectLinkButton.IsEnabled = w is not null && !w.IsInspecting;
        InspectLinkButton.Content = w?.IsInspecting == true ? "Liest Links …" : "Links hinzufügen";
        PasteButton.IsEnabled = w is { IsInspecting: false };
        ResumeButton.IsEnabled = w is { IsRunning: false, IsInspecting: false } && w.Jobs.Any(j => j.State == QueueItemState.Pending);
        ResumeButton.Content = w?.Status == "Pausiert" ? "Fortsetzen" : "Downloads starten";
        PauseButton.IsEnabled = w?.IsRunning == true; CancelButton.IsEnabled = w?.IsBusy == true;
        RetryButton.IsEnabled = w is not null && w.Jobs.Any(j => j.CanRetry);
        RemoveCompletedButton.IsEnabled = w is not null && w.Jobs.Any(job => job.State == QueueItemState.Completed);
        if (RemoveSelectedButton is not null) RemoveSelectedButton.IsEnabled = w is not null && QueueGrid.SelectedItems.OfType<DownloadJob>().Any(job => job.State != QueueItemState.Active);
        SelectAllButton.IsEnabled = SelectNoneButton.IsEnabled = w is { IsInspecting: false } && w.Tracks.Any(t => t.Available);
        int selected = w?.Tracks.Count(t => t.Available && t.IsSelected) ?? 0;
        ImportSelectionButton.IsEnabled = w is { IsInspecting: false } && selected > 0;
        ImportSelectionButton.Content = selected > 0 ? $"{selected} Titel übernehmen" : "Auswahl übernehmen";
        CollectionTitle.Text = w?.AlbumTitle ?? "Titel aus Album oder Playlist";
        QueueSummary.Text = w is null ? previewItems.Count == 0 ? "Noch keine Downloads" : $"{previewItems.Count} synthetische Beispieltitel" :
            $"{w.Jobs.Count(j => j.State == QueueItemState.Completed)} fertig · {w.Jobs.Count(j => j.State is QueueItemState.Active or QueueItemState.Pending)} offen · {w.Status}";
        QueueSummary.ToolTip = QueueSummary.Text;
    }
    async void Inspect_Click(object sender, RoutedEventArgs e)
    {
        if (Workspace is null) return;
        await Workspace.AddSourceAsync(UrlInput.Text);
        if (Workspace.Tracks.Count > 0) DownloadTabs.SelectedIndex = 1;
        RefreshControls();
    }
    async void UrlInput_DoubleClick(object sender, MouseButtonEventArgs e)
    {
        if (e.ChangedButton != MouseButton.Left || Workspace is null || Workspace.IsInspecting) return;
        e.Handled = true;
        await OpenLinksWindowAsync(UrlInput.Text);
    }
    async Task OpenLinksWindowAsync(string initial)
    {
        var dialog = new DownloadLinksWindow(initial) { Owner = Window.GetWindow(this) };
        if (dialog.ShowDialog() != true || Workspace is null) return;
        await Workspace.AddSourceAsync(dialog.Links);
        UrlInput.Clear();
        if (Workspace.Tracks.Count > 0) DownloadTabs.SelectedIndex = 1;
        RefreshControls();
    }
    async void ImportSelection_Click(object sender, RoutedEventArgs e)
    {
        if (Workspace is null) return;
        SelectionGrid.CommitEdit(DataGridEditingUnit.Cell, true); SelectionGrid.CommitEdit(DataGridEditingUnit.Row, true);
        await Workspace.EnqueueSelectionAsync(); DownloadTabs.SelectedIndex = 0;
    }
    void Resume_Click(object sender, RoutedEventArgs e) => Workspace?.Resume();
    void Pause_Click(object sender, RoutedEventArgs e) => Workspace?.Pause();
    void Cancel_Click(object sender, RoutedEventArgs e) => Workspace?.CancelCurrent();
    void Retry_Click(object sender, RoutedEventArgs e) => Workspace?.RetryFailed();
    void RemoveCompleted_Click(object sender, RoutedEventArgs e) => Workspace?.RemoveCompleted();
    void RemoveSelected_Click(object sender, RoutedEventArgs e) => Workspace?.RemoveJobs(QueueGrid.SelectedItems.OfType<DownloadJob>().ToArray());
    void Queue_SelectionChanged(object sender, SelectionChangedEventArgs e) => RefreshControls();
    void SelectAll_Click(object sender, RoutedEventArgs e) => Workspace?.SelectAll(true);
    void SelectNone_Click(object sender, RoutedEventArgs e) => Workspace?.SelectAll(false);
    void UrlInput_TextChanged(object sender, TextChangedEventArgs e) { if (UrlHint is not null) UrlHint.Visibility = UrlInput.Text.Length == 0 ? Visibility.Visible : Visibility.Collapsed; }
    async void Paste_Click(object sender, RoutedEventArgs e)
    {
        try
        {
            if (Workspace is null || Workspace.IsInspecting || !System.Windows.Clipboard.ContainsText()) return;
            string text = System.Windows.Clipboard.GetText().Trim();
            if (text.Split((char[]?)null, StringSplitOptions.RemoveEmptyEntries).Length > 1) { await OpenLinksWindowAsync(text); return; }
            UrlInput.Text = text;
            await Workspace.AddSourceAsync(UrlInput.Text);
            if (Workspace.Tracks.Count > 0) DownloadTabs.SelectedIndex = 1;
            RefreshControls();
        }
        catch (System.Runtime.InteropServices.COMException) { UrlInput.ToolTip = "Die Zwischenablage ist gerade belegt. Den Link bitte direkt einfügen."; }
    }
    public void Dispose() => Workspace?.Dispose();
}
