using System.Collections.ObjectModel;
using System.Globalization;
using System.IO;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Threading;
using MischWerk.Musikredaktion.Services;
using NAudio.Wave;

namespace MischWerk.Musikredaktion.Views;

public partial class RampView : UserControl, IDisposable
{
    internal RampAnalysisQueue Queue { get; } = new() { AutomaticEnabled = false };
    readonly ObservableCollection<RampRow> page = [];
    readonly DispatcherTimer refreshTimer;
    readonly DispatcherTimer playbackTimer;
    AudioFileReader? reader;
    IWavePlayer? player;
    internal Func<IWavePlayer> PlaybackDeviceFactory { get; set; } = () => new WaveOut();
    CancellationTokenSource? previewStop;
    string? previewFile;
    bool disposed, pendingRefresh, saving, updatingPosition, updatingTime, editingTime;
    string? selectedPath;
    string? selectedAudioHash;
    public bool AutomaticAnalysisEnabled { get => Queue.AutomaticEnabled; set => Queue.AutomaticEnabled = value; }
    public Func<CancellationToken, Task<IDisposable>>? FileProcessingLeaseFactory { get => Queue.Lease; set => Queue.Lease = value; }
    public event Action<string>? MusicFileChanged;
    public RampView()
    {
        InitializeComponent(); RampGrid.ItemsSource = page;
        editingTime = false;
        StatusFilter.ItemsSource = new[] { "Alle Titel", "Offene Analysen", "Unsichere Ergebnisse", "Automatisch geschätzt", "Manuell korrigiert" };
        StatusFilter.SelectedIndex = 0;
        playbackTimer = new DispatcherTimer(DispatcherPriority.Background, Dispatcher) { Interval = TimeSpan.FromMilliseconds(150) };
        playbackTimer.Tick += (_, _) =>
        {
            if (reader is null) return;
            updatingPosition = true; PlaybackPosition.Value = reader.CurrentTime.TotalSeconds; updatingPosition = false;
            PlaybackTime.Text = RampTime.Format((long)reader.CurrentTime.TotalMilliseconds);
        };
        refreshTimer = new DispatcherTimer(DispatcherPriority.Background, Dispatcher) { Interval = TimeSpan.FromMilliseconds(250) };
        refreshTimer.Tick += (_, _) => { refreshTimer.Stop(); pendingRefresh = false; if (!disposed) RefreshPage(); };
        Queue.Changed += QueueChanged;
        Queue.FileChanged += path => { if (!disposed) MusicFileChanged?.Invoke(path); };
        RefreshPage();
    }
    public async Task RefreshAsync(string root)
    {
        try { await Queue.RefreshAsync(root); }
        catch (OperationCanceledException) when (disposed) { }
        catch (Exception ex) when (ex is IOException or UnauthorizedAccessException)
        { if (!disposed) DetailStatus.Text = "Der Musikordner ist gerade nicht vollständig lesbar. Die vorhandenen Marken bleiben erhalten."; }
    }
    void QueueChanged()
    {
        if (disposed || Dispatcher.HasShutdownStarted) return;
        Dispatcher.BeginInvoke(() => { if (!disposed && !pendingRefresh) { pendingRefresh = true; refreshTimer.Start(); } });
    }
    void RefreshPage()
    {
        if (PageText is null) return;
        string? selected = (RampGrid.SelectedItem as RampRow)?.Path;
        string query = SearchInput.Text.Trim();
        var rows = Queue.Rows.Where(row => query.Length == 0 || row.Title.Contains(query, StringComparison.CurrentCultureIgnoreCase)
            || row.Artist.Contains(query, StringComparison.CurrentCultureIgnoreCase)).Where(row => StatusFilter.SelectedIndex switch
            {
                1 => row.Ramp is null, 2 => row.Ramp?.State is "uncertain" or "candidate" or "not-detected-in-scan" or "unavailable",
                3 => row.Ramp?.State == "estimated", 4 => row.Ramp?.Origin == "manual", _ => true
            }).ToArray();
        ListRefresh.Update(page, rows, row => row.Path);
        RampGrid.SelectedItem = page.FirstOrDefault(row => row.Path == selected) ?? page.FirstOrDefault();
        ListenButton.IsEnabled = SaveRampButton.IsEnabled = ReanalyzeButton.IsEnabled = page.Count > 0 && !saving;
        if (page.Count == 0) { selectedPath = null; StopPlayback(); SelectedTitle.Text = "Keine passenden Titel vorhanden."; }
        PageText.Text = $"{rows.Length} Titel";
        PauseAnalysisButton.Content = Queue.Paused ? "Analyse fortsetzen" : "Analyse pausieren";
        AnalysisStatus.Text = AnalysisSummary(Queue.Rows.ToArray(), Queue.Paused, Queue.AutomaticEnabled, Queue.Remaining);
    }
    internal static string AnalysisSummary(RampRow[] rows, bool paused, bool enabled, int remaining)
    {
        if (rows.Length == 0) return "Noch keine Titel zur Ramp-Prüfung vorhanden";
        if (paused) return $"Analyse pausiert · {remaining} Titel offen";
        if (remaining > 0) return $"Lokale Hintergrundanalyse · {remaining} Titel offen";
        int open = rows.Count(row => RampAnalysisQueue.NeedsAnalysis(row.Ramp));
        if (open > 0) return enabled ? $"{open} Titel noch nicht analysiert · Ergebnisse und Fehler in der Liste prüfen"
            : $"Automatische Analyse ausgeschaltet · {open} Titel offen";
        int unavailable = rows.Count(row => row.Ramp?.State == "unavailable");
        return unavailable > 0 ? $"Prüflauf beendet · Analyse für {unavailable} Titel nicht verfügbar"
            : "Alle verfügbaren Titel geprüft · neue Titel werden automatisch erkannt";
    }
    void Search_Changed(object sender, TextChangedEventArgs e) { RefreshPage(); }
    void Filter_Changed(object sender, SelectionChangedEventArgs e) { RefreshPage(); }
    async void Pause_Click(object sender, RoutedEventArgs e) => await Task.Run(() => Queue.SetPaused(!Queue.Paused));
    void Selection_Changed(object sender, SelectionChangedEventArgs e)
    {
        if (RampGrid.SelectedItem is not RampRow row) return;
        SelectedTitle.Text = row.Title + " · " + row.Artist;
        if (selectedPath == row.Path)
        {
            if (!editingTime && reader is null) { selectedAudioHash = row.AudioHash; SetTime(row.Ramp?.RampMs ?? 0); }
            return;
        }
        selectedPath = row.Path;
        selectedAudioHash = row.AudioHash; editingTime = false;
        StopPlayback(); SelectedTitle.Text = row.Title + " · " + row.Artist;
        SetTime(row.Ramp?.RampMs ?? 0);
        DetailStatus.Text = row.Ramp?.State == "not-detected-in-scan"
            ? "Im analysierten Ausschnitt wurde keine Stimme erkannt. Das ist kein Nachweis für einen vollständig instrumentalen Titel."
            : row.Ramp?.Origin == "manual" ? "Deine manuelle Korrektur bleibt bei automatischen Analysen erhalten."
            : "Die automatische Marke ist eine Schätzung. Unsichere Ergebnisse erzeugen keinen Countdown für freie Sprechzeit.";
    }
    async void Listen_Click(object sender, RoutedEventArgs e)
    {
        if (RampGrid.SelectedItem is not RampRow row) return;
        StopPlayback();
        using var stop = new CancellationTokenSource(); previewStop = stop;
        string copy = Path.Combine(Path.GetTempPath(), "MischWerk", "Vorhören", Guid.NewGuid().ToString("N") + ".mp3");
        try
        {
            Directory.CreateDirectory(Path.GetDirectoryName(copy)!);
            await using (var input = new FileStream(row.Path, FileMode.Open, FileAccess.Read, FileShare.Read | FileShare.Delete, 131072, true))
            await using (var output = new FileStream(copy, FileMode.CreateNew, FileAccess.Write, FileShare.None, 131072, true))
                await input.CopyToAsync(output, stop.Token);
            string? audioHash = await Task.Run(() => SharedAudioMetadata.AudioIdentity(copy, stop.Token), stop.Token);
            stop.Token.ThrowIfCancellationRequested();
            if (disposed || selectedPath != row.Path) return;
            previewFile = copy; selectedAudioHash = audioHash;
            if (audioHash != row.AudioHash) { editingTime = false; SetTime(0); DetailStatus.Text = "Die Audiospur wurde inzwischen geändert. Bitte die Position erneut prüfen."; }
            reader = new AudioFileReader(copy);
            long start = ParseTime(RampTimeInput.Text) is { } time ? Math.Max(0, time - 3000) : 0;
            reader.CurrentTime = TimeSpan.FromMilliseconds(Math.Min(start, reader.TotalTime.TotalMilliseconds));
            player = PlaybackDeviceFactory(); player.Init(reader); player.Play();
            PlaybackPosition.Maximum = reader.TotalTime.TotalSeconds; PlaybackPosition.IsEnabled = true; playbackTimer.Start();
        }
        catch (OperationCanceledException) when (stop.IsCancellationRequested) { }
        catch (Exception ex) when (ex is IOException or NAudio.MmException or ArgumentException)
        { StopPlayback(); DetailStatus.Text = "Der Titel kann gerade nicht wiedergegeben werden. Bitte erneut versuchen."; }
        finally
        {
            if (ReferenceEquals(previewStop, stop)) previewStop = null;
            if (previewFile != copy && File.Exists(copy)) try { File.Delete(copy); } catch (IOException) { }
        }
    }
    void Stop_Click(object sender, RoutedEventArgs e) => StopPlayback();
    void Position_Changed(object sender, RoutedPropertyChangedEventArgs<double> e)
    { if (!updatingPosition && reader is not null) reader.CurrentTime = TimeSpan.FromSeconds(Math.Clamp(e.NewValue, 0, reader.TotalTime.TotalSeconds)); }
    void Mark_Click(object sender, RoutedEventArgs e) { if (reader is not null) RampTimeInput.Text = RampTime.Format((long)reader.CurrentTime.TotalMilliseconds); }
    void Time_Changed(object sender, TextChangedEventArgs e) { if (!updatingTime) editingTime = true; }
    void SetTime(long milliseconds) { updatingTime = true; RampTimeInput.Text = RampTime.Format(milliseconds); updatingTime = false; }
    async void Save_Click(object sender, RoutedEventArgs e)
    {
        if (saving || RampGrid.SelectedItem is not RampRow row) return;
        if (ParseTime(RampTimeInput.Text) is not { } ms) { DetailStatus.Text = "Bitte eine Zeit wie 00:18.400 eingeben."; return; }
        StopPlayback(); saving = true; SaveRampButton.IsEnabled = false;
        try
        {
            await Queue.SaveManualAsync(row.Path, ms, expectedAudioHash: selectedAudioHash);
            editingTime = false; DetailStatus.Text = "Ramp gespeichert. Die manuelle Korrektur bleibt geschützt.";
        }
        catch (Exception ex) when (ex is IOException or UnauthorizedAccessException or InvalidOperationException)
        { DetailStatus.Text = ex.Message; }
        finally { saving = false; SaveRampButton.IsEnabled = true; }
    }
    void Reanalyze_Click(object sender, RoutedEventArgs e)
    {
        if (RampGrid.SelectedItem is not RampRow row) return;
        Queue.Reanalyze([row.Path]);
        DetailStatus.Text = row.Ramp?.Origin == "manual" ? "Die manuelle Ramp bleibt erhalten. Du kannst die Zeit direkt korrigieren."
            : "Der ausgewählte Titel ist zur erneuten Analyse vorgemerkt.";
    }
    internal static long? ParseTime(string text)
    {
        return RampTime.Parse(text);
    }
    void StopPlayback()
    {
        previewStop?.Cancel(); playbackTimer?.Stop(); player?.Stop(); player?.Dispose(); player = null; reader?.Dispose(); reader = null;
        if (previewFile is { } copy) { previewFile = null; try { File.Delete(copy); } catch (IOException) { } }
        if (PlaybackPosition is not null) { updatingPosition = true; PlaybackPosition.Value = 0; updatingPosition = false; PlaybackPosition.IsEnabled = false; PlaybackTime.Text = "00:00.000"; }
    }
    public void Dispose() { disposed = true; refreshTimer.Stop(); Queue.Changed -= QueueChanged; StopPlayback(); Queue.Dispose(); }
}
