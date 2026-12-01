using System.IO;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Media;
using Aufbereitung;
using MischWerk.Musikredaktion.Views;

internal static partial class Program
{
    static bool HasOuterScroll(DependencyObject root) => VisualChildren<ScrollViewer>(root)
        .Any(scroll => scroll.IsVisible && scroll.ScrollableHeight > 1 && !IsListScroll(scroll, root));
    static bool IsListScroll(DependencyObject node, DependencyObject root)
    {
        for (DependencyObject? current = node; current is not null && current != root; current = VisualTreeHelper.GetParent(current))
            if (current is DataGrid or ListBox) return true;
        return false;
    }
    static void ScrollableLibraryAudit()
    {
        string root = Path.Combine(_root, "Große Scrollliste"), data = Path.Combine(root, "Laufstand");
        string first = TestAudio(Path.Combine(root, "Musik"), "Titel 0000", "Testensemble", null, 0);
        string music = Path.GetDirectoryName(first)!;
        using (var initial = new LibraryReviewQueue(music, data, "scrollen", null)) Complete(initial.StartAsync([]));
        var store = new LibraryReviewStore(Directory.GetFiles(data, "*.json").Single());
        var entries = Enumerable.Range(0, 3200).Select(index => new LibraryReviewEntry(index,
            index == 0 ? Path.GetFileName(first) : $"Titel {index:0000}.mp3", $"Titel {index:0000}", "Testensemble", "Dream Pop", 2007,
            Status: index == 0 ? "Wartet" : "Quelle pausiert", NamesVerified: index > 0, GenreVerified: index > 0, YearVerified: index > 0)).ToArray();
        store.Save(store.Load()! with { Entries = entries });
        using var queue = new LibraryReviewQueue(music, data, "scrollen", null);
        var release = new TaskCompletionSource(TaskCreationOptions.RunContinuationsAsynchronously);
        queue.Analyze = async (proposal, ct) =>
        {
            await release.Task.WaitAsync(ct); proposal.NameVerificationPending = false;
            proposal.Genres = ["Dream Pop"]; proposal.ReleaseYear = 2007; proposal.ReleaseYearConfirmed = true; proposal.ReleaseYearSource = YearSource.MusicBrainz;
        };
        var window = ReviewHost(queue);
        try
        {
            ShowOffscreen(window); Control<ComboBox>(window, "ResultFilter").SelectedIndex = 0; Complete(queue.StartAsync([])); RefreshTable(window);
            var grid = Control<DataGrid>(window, "ResultsGrid");
            Check(grid.Items.Count == 3200 && grid.EnableRowVirtualization && VisualChildren<DataGridRow>(grid).Count() < 80,
                "Die echte Prüfliste hält 3.200 Titel bereit und erzeugt nur sichtbare Zeilen");
            grid.SelectedIndex = 3199; grid.ScrollIntoView(grid.Items[3199]); RefreshTable(window);
            var scroll = VisualChildren<ScrollViewer>(grid).First(); double offset = scroll.VerticalOffset;
            Check(grid.ItemContainerGenerator.ContainerFromIndex(3199) is DataGridRow && offset > 0,
                "Der letzte von 3.200 Titeln ist ohne Seitenwechsel erreichbar");
            release.SetResult();
            PumpUntil(() => ((LibraryReviewEntry)grid.Items[0]).FullyVerified, "Das Hintergrundergebnis erscheint nicht.");
            Check(((LibraryReviewEntry)grid.SelectedItem).Id == 3199 && Math.Abs(scroll.VerticalOffset - offset) < 1,
                "Ein eintreffendes Rechercheergebnis erhält Auswahl und Scrollposition am Listenende");
            var search = Control<TextBox>(window, "SearchInput");
            Check(search.Tag?.ToString() == "Titel oder Interpret suchen …" && window.Content is LibraryReviewView,
                "Die Suche ist sichtbar beschriftet und die Prüfung ist als eingebettete Ansicht aufgebaut");
            search.Text = "Titel 3199"; RefreshTable(window);
            Check(grid.Items.Count == 1 && ((LibraryReviewEntry)grid.Items[0]).Id == 3199,
                "Die Suche durchsucht sämtliche 3.200 Titel unabhängig von der Scrollposition");
            Render(window, "bibliotheksprüfung-scrollliste");
        }
        finally { window.Close(); Complete(queue.StopAsync()); }
    }
}
