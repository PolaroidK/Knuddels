using System.Collections.ObjectModel;
using System.ComponentModel;
using System.IO;
using System.Text;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Threading;
using Aufbereitung;
using Microsoft.Win32;

namespace MischWerk.Musikredaktion.Views;

public sealed class UnificationRow(UnificationEntry entry, bool selected) : INotifyPropertyChanged
{
    bool selected = selected;
    public UnificationEntry Entry { get; } = entry;
    public string Title => Entry.Title.Length > 0 ? Entry.Title : Path.GetFileNameWithoutExtension(Entry.RelativePath);
    public string Artist => Entry.Artist;
    public string Genre => Entry.Genre;
    public string NewTitle { get; set; } = entry.NewTitle;
    public string NewArtist { get; set; } = entry.NewArtist;
    public string NewGenre { get; set; } = entry.NewGenre;
    public string Status => Entry.Status;
    public bool CanApply => Entry is { Status: UnificationEntry.Proposal, Changes: true };
    public bool Selected
    {
        get => selected && CanApply;
        set { selected = value; PropertyChanged?.Invoke(this, new(nameof(Selected))); }
    }
    public event PropertyChangedEventHandler? PropertyChanged;
}

public partial class UnificationWindow : Window
{
    readonly MetadataUnification run;
    readonly Func<IEnumerable<string>> files;
    readonly ObservableCollection<UnificationRow> rows = [];
    readonly HashSet<string> selected = new(StringComparer.OrdinalIgnoreCase);
    readonly DispatcherTimer timer;
    bool busy, closed, refreshing;

    public UnificationWindow(MetadataUnification run, Func<IEnumerable<string>> files)
    {
        this.run = run; this.files = files;
        InitializeComponent();
        MaxWidth = Math.Max(MinWidth, SystemParameters.WorkArea.Width); MaxHeight = Math.Max(MinHeight, SystemParameters.WorkArea.Height);
        ResultFilter.ItemsSource = new[] { "Vorschläge", "Zu prüfen", "Unverändert", "Übernommen", "Alle Titel" };
        ResultsGrid.ItemsSource = rows;
        SourceText.Text = "Quellen: MusicBrainz, Wikidata" + (run.DiscogsAvailable ? " und der lokale Discogs-Auszug." : ". Der lokale Discogs-Auszug fehlt in dieser Ausgabe.");
        timer = new DispatcherTimer(DispatcherPriority.Background, Dispatcher) { Interval = TimeSpan.FromMilliseconds(700) };
        timer.Tick += (_, _) => { timer.Stop(); Refresh(); };
        run.Changed += RunChanged;
        Closed += (_, _) => { closed = true; timer.Stop(); run.Changed -= RunChanged; };
        AutomaticCheck.IsChecked = run.Automatic || !run.Entries.Any(entry => entry.Status == UnificationEntry.Applied);
        ResultFilter.SelectedIndex = 0;
    }
    // Vor der ersten Übernahme ist der Haken nur eine Vorwahl; es wird noch nichts geschrieben.
    void Automatic_Click(object sender, RoutedEventArgs e)
    { if (run.Automatic || run.Entries.Any(entry => entry.Status == UnificationEntry.Applied)) run.Automatic = AutomaticCheck.IsChecked == true; }

    void RunChanged() { if (!closed && !Dispatcher.HasShutdownStarted) Dispatcher.BeginInvoke(() => { if (!closed && !timer.IsEnabled) timer.Start(); }); }

    // Während einer Eingabe bleibt die Tabelle stehen; sonst ginge der Text verloren.
    bool Editing => ResultsGrid.IsKeyboardFocusWithin && System.Windows.Input.Keyboard.FocusedElement is System.Windows.Controls.TextBox;

    void Refresh()
    {
        if (ResultsGrid is null || closed || ResultFilter.SelectedIndex < 0) return;
        StatusText.Text = run.Status;
        StartButton.Content = run.Running ? "Anhalten" : run.Entries.Length > 0 ? "Suche fortsetzen" : "Suche starten";
        StartButton.IsEnabled = ExportButton.IsEnabled = !busy;
        if (Editing) { timer.Start(); return; }
        string query = SearchInput.Text.Trim();
        var all = run.Entries;
        var visible = all.Where(entry => ResultFilter.SelectedIndex switch
        {
            0 => entry.Status == UnificationEntry.Proposal, 1 => entry.Status is UnificationEntry.Review or UnificationEntry.Failed,
            2 => entry.Status == UnificationEntry.Unchanged, 3 => entry.Status == UnificationEntry.Applied, _ => true
        }).Where(entry => query.Length == 0 || entry.Title.Contains(query, StringComparison.CurrentCultureIgnoreCase) || entry.Artist.Contains(query, StringComparison.CurrentCultureIgnoreCase)).ToArray();
        string? current = (ResultsGrid.SelectedItem as UnificationRow)?.Entry.RelativePath;
        refreshing = true;
        try
        {
            if (rows.Count != visible.Length || !rows.Select(row => row.Entry).SequenceEqual(visible))
            {
                foreach (var old in rows) old.PropertyChanged -= Row_PropertyChanged;
                rows.Clear();
                foreach (var entry in visible)
                {
                    var row = new UnificationRow(entry, selected.Contains(entry.RelativePath));
                    row.PropertyChanged += Row_PropertyChanged; rows.Add(row);
                }
                ResultsGrid.SelectedItem = rows.FirstOrDefault(row => row.Entry.RelativePath == current) ?? rows.FirstOrDefault();
            }
        }
        finally { refreshing = false; }
        ShowReason(); ShowSelection(all);
    }
    void ShowSelection(UnificationEntry[]? all = null)
    {
        var possible = (all ?? run.Entries).Where(entry => entry.Status == UnificationEntry.Proposal && entry.Changes).Select(entry => entry.RelativePath).ToHashSet(StringComparer.OrdinalIgnoreCase);
        selected.IntersectWith(possible);
        CountText.Text = $"{rows.Count} Titel in der Liste · {selected.Count} ausgewählt";
        ApplyButton.IsEnabled = !busy && selected.Count > 0;
        ApplyButton.Content = selected.Count > 0 ? $"{selected.Count} Titel übernehmen" : "Auswahl übernehmen";
        SelectAllButton.IsEnabled = !busy && possible.Count > 0;
        SelectAllButton.Content = possible.Count > 0 && selected.Count == possible.Count ? "Auswahl aufheben" : "Alle Vorschläge auswählen";
    }
    void Row_PropertyChanged(object? sender, PropertyChangedEventArgs e)
    {
        if (refreshing || sender is not UnificationRow row) return;
        if (row.Selected) selected.Add(row.Entry.RelativePath); else selected.Remove(row.Entry.RelativePath);
        ShowSelection();
    }
    void ShowReason() => ReasonText.Text = (ResultsGrid.SelectedItem as UnificationRow)?.Entry.Summary ?? "";
    void Filter_Changed(object sender, RoutedEventArgs e) => Refresh();
    void Row_Changed(object sender, SelectionChangedEventArgs e) => ShowReason();
    void Cell_Edited(object? sender, DataGridCellEditEndingEventArgs e)
    {
        if (e.EditAction != DataGridEditAction.Commit || e.Row.Item is not UnificationRow row) return;
        Dispatcher.BeginInvoke(() =>
        {
            try { run.Edit(row.Entry.RelativePath, row.NewTitle, row.NewArtist, row.NewGenre); }
            catch (Exception error) when (error is IOException or UnauthorizedAccessException) { StatusText.Text = error.Message; }
        }, DispatcherPriority.Background);
    }
    void SelectAll_Click(object sender, RoutedEventArgs e)
    {
        var possible = run.Entries.Where(entry => entry.Status == UnificationEntry.Proposal && entry.Changes).Select(entry => entry.RelativePath).ToArray();
        bool clear = selected.Count == possible.Length;
        selected.Clear(); if (!clear) selected.UnionWith(possible);
        refreshing = true;
        try { foreach (var row in rows) row.Selected = selected.Contains(row.Entry.RelativePath); }
        finally { refreshing = false; }
        ShowSelection();
    }
    async void Start_Click(object sender, RoutedEventArgs e)
    {
        try
        {
            if (run.Running) await Task.Run(() => run.SetPaused(true));
            else await Task.Run(() => run.Start(files()));
        }
        catch (Exception error) when (error is IOException or UnauthorizedAccessException) { new NoticeWindow("Suche nicht gestartet", error.Message) { Owner = this }.ShowDialog(); }
        Refresh();
    }
    async void Apply_Click(object sender, RoutedEventArgs e)
    {
        if (busy || selected.Count == 0) return;
        busy = true; ShowSelection(); StartButton.IsEnabled = ExportButton.IsEnabled = false;
        try
        {
            var chosen = selected.ToArray();
            var result = await Task.Run(() => run.Apply(chosen));
            if (result.Applied > 0) run.Automatic = AutomaticCheck.IsChecked == true;
            if (!closed) new NoticeWindow("Angleichung", $"{result.Applied} Titel übernommen" + (result.Skipped > 0 ? $", {result.Skipped} nicht geändert." : ".")
                + (result.Error is { } problem ? Environment.NewLine + problem : "")) { Owner = this }.ShowDialog();
        }
        catch (Exception error) when (error is IOException or UnauthorizedAccessException or OperationCanceledException) { if (!closed) StatusText.Text = error.Message; }
        finally { busy = false; if (!closed) Refresh(); }
    }
    void Export_Click(object sender, RoutedEventArgs e)
    {
        var dialog = new SaveFileDialog { Title = "Vorher-/Nachher-Liste speichern", Filter = "CSV-Datei|*.csv", FileName = "MischWerk Angleichung.csv" };
        if (dialog.ShowDialog(this) != true) return;
        try { File.WriteAllText(dialog.FileName, MetadataUnification.Table(run.Entries), new UTF8Encoding(true)); }
        catch (Exception error) when (error is IOException or UnauthorizedAccessException) { new NoticeWindow("Liste nicht gespeichert", error.Message) { Owner = this }.ShowDialog(); }
    }
}
