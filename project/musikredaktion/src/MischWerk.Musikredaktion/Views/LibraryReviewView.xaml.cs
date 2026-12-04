using System.Collections.ObjectModel;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Threading;
using Aufbereitung;

namespace MischWerk.Musikredaktion.Views;

public partial class LibraryReviewView : UserControl, IDisposable
{
    LibraryReviewQueue? queue;
    readonly ObservableCollection<LibraryReviewEntry> page = [];
    readonly DispatcherTimer timer;
    bool closed;
    public event Action<string>? EditRequested;
    public event Action? UnifyRequested;
    public LibraryReviewView()
    {
        InitializeComponent(); ResultsGrid.ItemsSource = page;
        ResultFilter.ItemsSource = new[] { "Alle Ergebnisse", "Offene Prüfpunkte", "Korrigierte Titel", "Recherche nicht verfügbar" }; ResultFilter.SelectedIndex = 1;
        timer = new DispatcherTimer(DispatcherPriority.Background, Dispatcher) { Interval = TimeSpan.FromMilliseconds(250) };
        timer.Tick += (_, _) => { timer.Stop(); Refresh(); };
        Refresh();
    }
    public LibraryReviewView(LibraryReviewQueue queue) : this() => Bind(queue);
    public void Bind(LibraryReviewQueue? next)
    {
        if (queue is not null) queue.Changed -= QueueChanged;
        timer.Stop(); queue = next;
        if (queue is not null) queue.Changed += QueueChanged;
        Refresh();
    }
    public void Dispose() { closed = true; timer.Stop(); if (queue is not null) queue.Changed -= QueueChanged; }
    void QueueChanged() { if (!closed && !Dispatcher.HasShutdownStarted) Dispatcher.BeginInvoke(() => { if (!closed && !timer.IsEnabled) timer.Start(); }); }
    void Refresh()
    {
        if (ResultsGrid is null || ResultFilter is null) return;
        if (queue is null) { page.Clear(); StatusText.Text = "Noch keine Titel zur Prüfung geladen."; PauseButton.IsEnabled = RetryButton.IsEnabled = UnifyButton.IsEnabled = false; PageText.Text = ""; return; }
        int? selected = (ResultsGrid.SelectedItem as LibraryReviewEntry)?.Id;
        string query = SearchInput.Text.Trim();
        var rows = queue.Entries.Where(entry => query.Length == 0 || entry.Title.Contains(query, StringComparison.CurrentCultureIgnoreCase)
            || entry.Artist.Contains(query, StringComparison.CurrentCultureIgnoreCase)).Where(entry => ResultFilter.SelectedIndex switch
            { 1 => !entry.Confirmed, 2 => entry.Changed, 3 => entry.SourceUnavailable && !entry.Confirmed, _ => true }).ToArray();
        Services.ListRefresh.Update(page, rows, entry => entry.Id);
        ResultsGrid.SelectedItem = page.FirstOrDefault(entry => entry.Id == selected) ?? page.FirstOrDefault();
        StatusText.Text = queue.Status; ReviewProgress.Maximum = Math.Max(1, queue.Total); ReviewProgress.Value = queue.Total - queue.Open;
        PauseButton.Content = queue.Paused ? "Fortsetzen" : "Pausieren"; PauseButton.IsEnabled = queue.Running || queue.Paused;
        RetryButton.IsEnabled = !queue.Running && queue.Open > 0; UnifyButton.IsEnabled = true;
        PageText.Text = rows.Length == 0 && ResultFilter.SelectedIndex == 1 ? "Keine offenen Titel" : $"{rows.Length} Titel";
    }
    void Search_Changed(object sender, TextChangedEventArgs e) { Refresh(); }
    void Filter_Changed(object sender, SelectionChangedEventArgs e) { Refresh(); }
    void Selection_Changed(object sender, SelectionChangedEventArgs e) { if (EvidenceText is not null) EvidenceText.Text = (ResultsGrid.SelectedItem as LibraryReviewEntry)?.Evidence ?? ""; }
    async void Pause_Click(object sender, RoutedEventArgs e)
    { if (queue is not { } active) return; try { await Task.Run(() => active.SetPaused(!active.Paused)); Refresh(); } catch (System.IO.IOException error) { StatusText.Text = error.Message; } }
    async void Retry_Click(object sender, RoutedEventArgs e)
    { if (queue is not { } active) return; try { await Task.Run(active.RetryIncomplete); Refresh(); } catch (System.IO.IOException error) { StatusText.Text = error.Message; } }
    void Unify_Click(object sender, RoutedEventArgs e) => UnifyRequested?.Invoke();
    void Edit_Click(object sender, RoutedEventArgs e) { if (ResultsGrid.SelectedItem is LibraryReviewEntry entry) EditRequested?.Invoke(entry.RelativePath); }
}
