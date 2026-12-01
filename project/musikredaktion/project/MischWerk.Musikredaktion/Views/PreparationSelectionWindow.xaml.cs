using System.IO;
using System.Windows;
using System.Windows.Controls;
using Aufbereitung;

namespace MischWerk.Musikredaktion.Views;

public partial class PreparationSelectionWindow : Window
{
    readonly Track[] tracks;
    readonly HashSet<string> selected = new(StringComparer.OrdinalIgnoreCase);
    bool refreshing;
    public IReadOnlyCollection<string> SelectedPaths => selected.ToArray();

    public PreparationSelectionWindow(IEnumerable<Track> tracks)
    {
        this.tracks = tracks.Where(track => File.Exists(track.Path)).OrderBy(track => track.Title, StringComparer.CurrentCultureIgnoreCase).ToArray();
        InitializeComponent();
        Loaded += (_, _) => SearchInput.Focus();
        Refresh();
    }

    void Refresh()
    {
        if (TitlesList is null) return;
        string query = SearchInput.Text.Trim();
        var matches = tracks.Where(track => query.Length == 0 || track.Title.Contains(query, StringComparison.CurrentCultureIgnoreCase)
            || track.Artist.Contains(query, StringComparison.CurrentCultureIgnoreCase)).ToArray();
        refreshing = true;
        try
        {
            TitlesList.ItemsSource = matches;
            foreach (Track track in TitlesList.Items) if (selected.Contains(track.Path)) TitlesList.SelectedItems.Add(track);
        }
        finally { refreshing = false; }
        PageText.Text = $"{matches.Length} Treffer";
        EmptyText.Visibility = matches.Length == 0 ? Visibility.Visible : Visibility.Collapsed;
    }

    void Search_Changed(object sender, TextChangedEventArgs e) { Refresh(); }
    void Selection_Changed(object sender, SelectionChangedEventArgs e)
    {
        if (refreshing) return;
        foreach (Track track in e.RemovedItems) selected.Remove(track.Path);
        foreach (Track track in e.AddedItems) selected.Add(track.Path);
        AddSelectionButton.IsEnabled = selected.Count > 0;
        AddSelectionButton.Content = selected.Count > 0 ? $"{selected.Count} Titel hinzufügen" : "Auswahl hinzufügen";
    }
    void Add_Click(object sender, RoutedEventArgs e) { if (selected.Count > 0) DialogResult = true; }
}
