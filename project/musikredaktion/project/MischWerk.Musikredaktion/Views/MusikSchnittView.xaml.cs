using System.ComponentModel;
using System.Globalization;
using System.IO;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Input;
using System.Windows.Media;
using Microsoft.Win32;
using MischWerk.MusikSchnitt;

namespace MischWerk.Musikredaktion.Views;

public partial class MusikSchnittView : UserControl, IDisposable
{
    public SchnittWorkspace Workspace { get; } = new();
    readonly MediaPlayer player = new();
    TrackAnalysis? Current => TracksGrid.SelectedItem as TrackAnalysis;
    CutSuggestion? Selected => CutsGrid.SelectedItem as CutSuggestion;
    readonly List<CutSuggestion> observed = [];
    bool disposed;
    bool importing;
    bool playing;
    public bool IsBusy => importing || Workspace.IsBusy;
    public string MusicFolderPath { get; set; } = Services.MusicFolderSettings.DefaultMusicFolderPath;
    public Func<Task<IDisposable>>? FileProcessingLeaseFactory { get; set; }
    public event Action? MusicImported;
    public event Action? WorkStateChanged;
    readonly System.Collections.ObjectModel.ObservableCollection<TrackAnalysis> pageTracks = [];
    void RefreshPages()
    {
        if (TrackPageText is null) return;
        string? path = Current?.FilePath;
        Services.ListRefresh.Update(pageTracks, Workspace.Tracks.ToArray(), track => track.FilePath);
        TracksGrid.SelectedItem = pageTracks.FirstOrDefault(t => t.FilePath == path) ?? pageTracks.FirstOrDefault();
        TrackPageText.Text = $"{Workspace.Tracks.Count} Titel";
    }
    string? musicFolder;
    public async Task LoadMusicFolderAsync(string path)
    {
        MusicFolderPath = path;
        if (!Workspace.CanEdit) return;
        if (!string.Equals(musicFolder, path, StringComparison.OrdinalIgnoreCase)) { Workspace.Remove(Workspace.Tracks.ToArray()); musicFolder = path; }
        var known = Workspace.Tracks.Select(t => Path.GetFullPath(t.FilePath)).ToHashSet(StringComparer.OrdinalIgnoreCase);
        var paths = await Task.Run(() => Services.SharedMusicFiles.Enumerate(path).Where(p => SchnittWorkspace.Extensions.Contains(Path.GetExtension(p)) && !known.Contains(Path.GetFullPath(p))).ToArray());
        if (disposed) return;
        await Workspace.AddAsync(paths);
        if (TracksGrid.SelectedItem is null && Workspace.Tracks.Count > 0) TracksGrid.SelectedIndex = 0;
        BindTrack();
    }

    public MusikSchnittView()
    {
        InitializeComponent(); DataContext = Workspace;
        TracksGrid.ItemsSource = pageTracks;
        Workspace.Tracks.CollectionChanged += (_, _) => RefreshPages();
        RefreshPages();
        Waveform.RangeSelected += AddManual;
        Waveform.CutAdjusted += cut => { UpdateLocation(cut); ShowTimes(); RefreshCuts(); };
        Waveform.InvalidRange += () => Workspace.Status = "Zum Markieren vom linken oder rechten Wellenformrand ziehen. Der Mittelteil bleibt geschützt.";
        player.MediaFailed += (_, e) => { StopAudio(); Workspace.Status = "Hörprobe konnte nicht abgespielt werden: " + e.ErrorException.Message; };
        player.MediaEnded += (_, _) => { bool wasPlaying = playing; StopAudio(); if (wasPlaying) Workspace.Status = "Wiedergabe beendet."; };
        Workspace.PropertyChanged += (_, e) => { RefreshActionButtons(); if (e.PropertyName == nameof(SchnittWorkspace.IsBusy)) WorkStateChanged?.Invoke(); };
        IsVisibleChanged += (_, _) => { if (!IsVisible) StopAudio(); };
        RefreshActionButtons();
    }

    async Task ExecuteAsync(Func<Task> action)
    {
        if (disposed || IsBusy) return;
        StopAudio();
        try { await action(); }
        catch (Exception ex)
        {
            if (!disposed) new NoticeWindow("Musik schneiden", ex.Message) { Owner = Window.GetWindow(this) }.ShowDialog();
        }
        finally { if (!disposed) { if (TracksGrid.SelectedItem is null && Workspace.Tracks.Count > 0) TracksGrid.SelectedIndex = 0; BindTrack(); } }
    }
    async void AnalyzeAll_Click(object sender, RoutedEventArgs e) => await ExecuteAsync(() => Workspace.AnalyzeAsync(Workspace.Tracks.ToArray()));
    async void AnalyzeSelection_Click(object sender, RoutedEventArgs e) => await ExecuteAsync(() => Workspace.AnalyzeAsync(TracksGrid.SelectedItems.Cast<TrackAnalysis>().ToArray()));
    async void Tracks_DoubleClick(object sender, MouseButtonEventArgs e)
    {
        if (Current is { } track) await ExecuteAsync(() => Workspace.AnalyzeAsync([track]));
    }
    void Tracks_SelectionChanged(object sender, SelectionChangedEventArgs e) { StopAudio(); BindTrack(); }
    void Cuts_SelectionChanged(object sender, SelectionChangedEventArgs e) { StopAudio(); ShowTimes(); }
    void BindTrack()
    {
        var selected = Selected;
        foreach (var cut in observed) cut.PropertyChanged -= CutChanged;
        observed.Clear();
        Waveform.Track = Current; TrackTitle.Text = Current?.Name ?? "Musik schneiden";
        CutsGrid.ItemsSource = Current?.Suggestions.ToArray();
        if (Current is { } track)
        {
            foreach (var cut in track.Suggestions) { cut.PropertyChanged += CutChanged; observed.Add(cut); }
            CutsGrid.SelectedItem = track.Suggestions.Contains(selected!) ? selected : track.Suggestions.FirstOrDefault();
        }
        ShowTimes(); RefreshCuts();
    }
    void CutChanged(object? sender, PropertyChangedEventArgs e) { Current?.Refresh(); Waveform.InvalidateVisual(); RefreshActionButtons(); }
    void RefreshActionButtons()
    {
        if (PlayTrackButton is null) return;
        bool ready = Workspace.CanEdit && Current is { Duration: > 0 };
        PlayTrackButton.IsEnabled = ready;
        PlayRemovedButton.IsEnabled = PlayAfterButton.IsEnabled = ready && Selected is not null;
        StopPlaybackButton.IsEnabled = playing;
        AddStartButton.IsEnabled = AddEndButton.IsEnabled = ready && Current!.Duration > 1;
        ApplyCutButton.IsEnabled = RemoveCutButton.IsEnabled = FromInput.IsEnabled = ToInput.IsEnabled = ready && Selected is not null;
        RemoveTracksButton.IsEnabled = Workspace.CanEdit && TracksGrid.SelectedItems.Count > 0;
        ExportCutsButton.IsEnabled = Workspace.CanEdit && TracksGrid.SelectedItems.Cast<TrackAnalysis>().Any(t => t.Duration > 0 && t.Suggestions.Any(c => c.Enabled));
    }
    void ShowTimes()
    {
        Waveform.SelectedCut = Selected;
        FromInput.Text = Selected?.Start.ToString("0.000", CultureInfo.CurrentCulture) ?? "";
        ToInput.Text = Selected?.End.ToString("0.000", CultureInfo.CurrentCulture) ?? "";
        Details.Text = Selected is { } cut ? cut.Reason + (string.IsNullOrWhiteSpace(cut.Transcript) ? "" : "\nErkannter Text: " + cut.Transcript) : Current?.Error ?? "";
        Waveform.InvalidateVisual();
        RefreshActionButtons();
    }
    void RefreshCuts() { CutsGrid.Items.Refresh(); Current?.Refresh(); Waveform.InvalidateVisual(); }
    void UpdateLocation(CutSuggestion cut)
    {
        cut.Location = cut.Start <= .005 ? "Anfang" : "Ende";
        cut.ReviewRequired = cut.Category != "Stille"; cut.Refresh();
    }
    static bool TryTime(string text, out double value) => double.TryParse(text, NumberStyles.Float, CultureInfo.CurrentCulture, out value)
        || double.TryParse(text, NumberStyles.Float, CultureInfo.InvariantCulture, out value);
    void ApplyTimes_Click(object sender, RoutedEventArgs e)
    {
        if (Selected is not { } cut || Current is not { } track || !Workspace.CanEdit) return;
        if (!TryTime(FromInput.Text, out double start) || !TryTime(ToInput.Text, out double end)) { Workspace.Status = "Bitte gültige Sekundenwerte eingeben."; return; }
        try
        {
            CutPlan.Normalize(track.Duration, [new() { Enabled = true, Start = start, End = end }]);
            cut.Start = start; cut.End = end; UpdateLocation(cut); ShowTimes(); RefreshCuts();
        }
        catch (InvalidOperationException ex) { Workspace.Status = ex.Message; }
    }
    void AddManual(double start, double end)
    {
        if (!Workspace.CanEdit || Current is not { Duration: > 0 } track) return;
        try
        {
            CutPlan.Normalize(track.Duration, [new() { Enabled = true, Start = start, End = end }]);
            bool leading = start <= .005;
            var cut = track.Suggestions.FirstOrDefault(c => leading ? c.Start <= .005 : c.End >= track.Duration - .005);
            if (cut is null)
            {
                cut = new() { Category = "Eigener Schnitt", Reason = "Manuell markierter Randbereich. Vor dem Speichern anhören.", ReviewRequired = true };
                track.Suggestions.Add(cut);
            }
            cut.Start = start; cut.End = end; cut.Enabled = true; UpdateLocation(cut);
            BindTrack(); CutsGrid.SelectedItem = cut; ShowTimes();
        }
        catch (InvalidOperationException ex) { Workspace.Status = ex.Message; }
    }
    void AddStart_Click(object sender, RoutedEventArgs e) { if (Current is { Duration: > 1 } track) AddManual(0, Math.Min(2, track.Duration - .6)); }
    void AddEnd_Click(object sender, RoutedEventArgs e) { if (Current is { Duration: > 1 } track) AddManual(Math.Max(.6, track.Duration - 2), track.Duration); }
    void RemoveCut_Click(object sender, RoutedEventArgs e) { if (Workspace.CanEdit && Current is { } track && Selected is { } cut) { track.Suggestions.Remove(cut); BindTrack(); } }
    void RemoveTracks_Click(object sender, RoutedEventArgs e) { StopAudio(); Workspace.Remove(TracksGrid.SelectedItems.Cast<TrackAnalysis>().ToArray()); BindTrack(); }
    async Task PlayAsync(bool whole, bool after)
    {
        if (Current is not { Duration: > 0 } track || !whole && Selected is null) return;
        var cut = Selected;
        string? file = null;
        await ExecuteAsync(async () =>
        {
            file = await Workspace.PreviewAsync(track, whole ? null : cut, after);
        });
        if (file is not null && !disposed && IsVisible) { playing = true; player.Open(new Uri(file)); player.Play(); RefreshActionButtons(); }
    }
    async void PlayTrack_Click(object sender, RoutedEventArgs e) => await PlayAsync(true, false);
    async void PlayRemoved_Click(object sender, RoutedEventArgs e) => await PlayAsync(false, false);
    async void PlayAfter_Click(object sender, RoutedEventArgs e) => await PlayAsync(false, true);
    void StopAudio() { bool wasPlaying = playing; player.Stop(); player.Close(); playing = false; RefreshActionButtons(); if (wasPlaying) Workspace.Status = "Wiedergabe angehalten."; }
    void Stop_Click(object sender, RoutedEventArgs e) => StopAudio();
    void Cancel_Click(object sender, RoutedEventArgs e) { Workspace.Cancel(); StopAudio(); }
    async void Export_Click(object sender, RoutedEventArgs e)
    {
        var tracks = TracksGrid.SelectedItems.Cast<TrackAnalysis>().ToArray();
        if (tracks.Length == 0) { Workspace.Status = "Bitte die gewünschten Titel in der Schnittliste auswählen."; return; }
        await ExecuteAsync(async () =>
        {
            using var lease = FileProcessingLeaseFactory is null ? null : await FileProcessingLeaseFactory();
            if (disposed) return;
            await Services.SchnittExport.ExportPreservingStateAsync(Workspace, tracks, MusicFolderPath, Aufbereitung.AppPaths.DataRoot);
        });
        if (!disposed) MusicImported?.Invoke();
    }
    async void Save_Click(object sender, RoutedEventArgs e)
    {
        await ExecuteAsync(async () =>
        {
            var dialog = new SaveFileDialog { Title = "MischWerk-Prüfliste speichern", Filter = "Schnitt-Prüfliste|*.json", FileName = "Musikschnitt.json", InitialDirectory = SchnittWorkspace.ProjectDirectory() };
            if (dialog.ShowDialog(Window.GetWindow(this)) == true) await Workspace.SaveAsync(dialog.FileName);
        });
    }
    async void Open_Click(object sender, RoutedEventArgs e)
    {
        await ExecuteAsync(async () =>
        {
            var dialog = new OpenFileDialog { Title = "Schnitt-Prüfliste öffnen", Filter = "Schnitt-Prüfliste|*.json", InitialDirectory = SchnittWorkspace.ProjectDirectory() };
            if (dialog.ShowDialog(Window.GetWindow(this)) == true)
            {
                await Workspace.OpenAsync(dialog.FileName);
                string root = Path.GetFullPath(MusicFolderPath).TrimEnd(Path.DirectorySeparatorChar) + Path.DirectorySeparatorChar;
                foreach (var track in Workspace.Tracks)
                    if (!Path.GetFullPath(track.FilePath).StartsWith(root, StringComparison.OrdinalIgnoreCase))
                        track.FilePath = Path.Combine(root, Path.GetFileName(track.FilePath));
            }
        });
    }
    void Files_DragOver(object sender, DragEventArgs e)
    {
        e.Handled = true;
        e.Effects = !IsBusy && Workspace.CanEdit && e.Data.GetData(DataFormats.FileDrop) is string[] paths
            && paths.Any(p => Directory.Exists(p) || File.Exists(p) && SchnittWorkspace.Extensions.Contains(Path.GetExtension(p)))
            && e.AllowedEffects.HasFlag(DragDropEffects.Copy) ? DragDropEffects.Copy : DragDropEffects.None;
    }
    async void Files_Drop(object sender, DragEventArgs e)
    {
        e.Handled = true; e.Effects = DragDropEffects.None;
        if (IsBusy || !Workspace.CanEdit || !e.AllowedEffects.HasFlag(DragDropEffects.Copy) || e.Data.GetData(DataFormats.FileDrop) is not string[] paths) return;
        e.Effects = DragDropEffects.Copy;
        try { await ImportPathsAsync(paths); }
        catch (Exception ex) { new NoticeWindow("Dateiablage nicht abgeschlossen", ex.Message) { Owner = Window.GetWindow(this) }.ShowDialog(); }
    }
    public async Task ImportPathsAsync(IEnumerable<string> paths)
    {
        if (disposed || IsBusy) return;
        StopAudio(); importing = true; IsEnabled = false;
        try
        {
            await Services.MusicFolderImport.ImportAsync(paths, MusicFolderPath,
                include: p => SchnittWorkspace.Extensions.Contains(Path.GetExtension(p)));
            await LoadMusicFolderAsync(MusicFolderPath);
        }
        finally { importing = false; IsEnabled = true; WorkStateChanged?.Invoke(); MusicImported?.Invoke(); }
    }
    void View_Unloaded(object sender, RoutedEventArgs e) => StopAudio();
    public void Dispose()
    {
        if (disposed) return;
        disposed = true; StopAudio();
        foreach (var cut in observed) cut.PropertyChanged -= CutChanged;
        observed.Clear(); Workspace.Dispose();
    }
}
