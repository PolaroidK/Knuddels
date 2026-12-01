using System.Windows;
using System.Windows.Controls;
using System.Collections.ObjectModel;
using MischWerk.Musikredaktion.Services;

namespace MischWerk.Musikredaktion.Views;

public partial class MusicSyncIssuesWindow : Window
{
    readonly Func<IReadOnlyList<SharedMusicSyncIssue>, Task> retry;
    readonly ObservableCollection<SharedMusicSyncIssue> rows = [];
    bool busy;
    public MusicSyncIssuesWindow(Func<IReadOnlyList<SharedMusicSyncIssue>, Task> retry)
    {
        this.retry = retry; InitializeComponent(); IssuesGrid.ItemsSource = rows;
        MaxWidth = Math.Max(1, SystemParameters.WorkArea.Width - 32);
        MaxHeight = Math.Max(1, SystemParameters.WorkArea.Height - 32);
        Width = Math.Min(Width, MaxWidth); Height = Math.Min(Height, MaxHeight);
        MinWidth = Math.Min(MinWidth, MaxWidth); MinHeight = Math.Min(MinHeight, MaxHeight);
    }
    internal void Update(IReadOnlyList<SharedMusicSyncIssue> issues, bool isBusy, bool suspended)
    {
        var selected = IssuesGrid.SelectedItems.OfType<SharedMusicSyncIssue>().Select(issue => issue.Key).ToHashSet(StringComparer.Ordinal);
        busy = isBusy;
        ListRefresh.Update(rows, issues, issue => issue.Key);
        foreach (var issue in issues.Where(issue => selected.Contains(issue.Key) && !IssuesGrid.SelectedItems.Contains(issue))) IssuesGrid.SelectedItems.Add(issue);
        IssueSummaryText.Text = issues.Count == 0 ? "Keine offenen Abgleiche" : $"{issues.Count} offene Abgleiche · Zum Wiederholen einen oder mehrere Titel markieren.";
        RetryStatusText.Text = busy ? "Musikabgleich läuft …" : suspended ? "Abgleich angehalten. Wiederholen startet nur die gewählten Vorgänge." : "Musikdateien bleiben bei Fehlern erhalten.";
        UpdateActions();
    }
    void UpdateActions()
    {
        RetrySelectedButton.IsEnabled = !busy && IssuesGrid.SelectedItems.Count > 0;
        RetryAllButton.IsEnabled = !busy && IssuesGrid.Items.Count > 0;
        IssueDetailText.Text = IssuesGrid.SelectedItem is SharedMusicSyncIssue issue
            ? issue.Title + (issue.RelativePath.Length == 0 ? "" : "\n" + issue.RelativePath) + "\n" + issue.Message : "";
    }
    void Selection_Changed(object sender, SelectionChangedEventArgs e) { if (RetrySelectedButton is not null) UpdateActions(); }
    async Task RetryAsync(IReadOnlyList<SharedMusicSyncIssue> selection)
    {
        if (busy || selection.Count == 0) return;
        busy = true; UpdateActions();
        try { await retry(selection); }
        catch (Exception ex) { RetryStatusText.Text = ex.Message; }
        finally { busy = false; UpdateActions(); }
    }
    async void RetrySelected_Click(object sender, RoutedEventArgs e) => await RetryAsync(IssuesGrid.SelectedItems.OfType<SharedMusicSyncIssue>().ToArray());
    async void RetryAll_Click(object sender, RoutedEventArgs e) => await RetryAsync(IssuesGrid.Items.OfType<SharedMusicSyncIssue>().ToArray());
    void Close_Click(object sender, RoutedEventArgs e) => Close();
}
