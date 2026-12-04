using System.IO;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Controls.Primitives;
using Aufbereitung;
using MischWerk.Musikredaktion.Views;

internal static partial class Program
{
    private static void PreparationSelectionAudit()
    {
        var window = new Window { Width = 960, Height = 560, Left = -6000, Top = -6000, ShowInTaskbar = false };
        var view = new AufbereitungView(); window.Content = view;
        var file = TestAudio(System.IO.Path.Combine(_root, "Plus-Auswahl"), "Größe und Gefühl", "Prüfkünstler");
        view.InitialPaths = [System.IO.Path.GetDirectoryName(file)!];
        view.MusicFolderPath = System.IO.Path.GetDirectoryName(file)!;
        try
        {
            ShowOffscreen(window); Complete(view.InitializeAsync());
            var work = (AufbereitungWorkspace)view.DataContext;
            PumpUntil(() => !view.IsBusy && work.Tracks.Count == 1, "Aufbereitung lädt den Prüftitel nicht.");
            Complete(work.ConfirmMetadataAsync(work.Tracks.Single()));
            Check(work.WorkTrackCount == 0 && Control<DataGrid>(view, "TracksGrid").Items.Count == 0,
                "Geprüfte Titel bleiben auch in der WPF-Ansicht aus der Arbeitsliste ausgeblendet");
            file = work.Tracks.Single().Path;
            string before = Sha(file); Complete(view.OpenReviewFileAsync(file)); window.UpdateLayout();
            var opened = Control<DataGrid>(view, "TracksGrid");
            Check(opened.SelectedItem is Aufbereitung.Track { MetadataReviewed: true } chosen && chosen.Path == file
                && opened.ItemContainerGenerator.ContainerFromItem(chosen) is DataGridRow && Sha(file) == before,
                "In Aufbereitung öffnen nimmt auch den bestätigten Titel ausdrücklich auf, wählt ihn sichtbar aus und erhält Musik und Prüfstand");
            Complete(work.ConfirmMetadataAsync(work.WorkTracks.Single()));
            PumpUntil(() => opened.Items.Count == 0, "Die erneute Bestätigung entfernt die ausdrückliche Auswahl nicht.");
            window.Dispatcher.BeginInvoke(new Action(() =>
            {
                var picker = System.Windows.Application.Current.Windows.OfType<PreparationSelectionWindow>().Single();
                Control<TextBox>(picker, "SearchInput").Text = "Prüfkünstler";
                var list = Control<ListBox>(picker, "TitlesList");
                Check(list.Items.Count == 1 && ((Aufbereitung.Track)list.Items[0]).Title == "Größe und Gefühl",
                    "Plus öffnet die gezielte Suche; Künstlername mit Umlauten findet den geprüften Titel");
                Render(picker, "aufbereitung-titelsuche");
                list.SelectedIndex = 0; Click(picker, "AddSelectionButton");
            }), System.Windows.Threading.DispatcherPriority.ApplicationIdle);
            Click(view, "AddPreparationButton");
            PumpUntil(() => !view.IsBusy && work.WorkTrackCount == 1, "Gezielte Plus-Auswahl erscheint nicht.");
            Check(Control<DataGrid>(view, "TracksGrid").Items.Count == 1 && work.WorkTracks.Single().MetadataReviewed,
                "Plus fügt ausschließlich den gewählten geprüften Titel erneut hinzu und erhält seinen Prüfstand");
            UnificationWindowAudit(window);
        }
        finally { view.Dispose(); window.Close(); }
    }

    private static void UnificationWindowAudit(Window owner)
    {
        string root = Path.Combine(_root, "Angleichungsfenster"), music = Path.Combine(root, "Musik"); Directory.CreateDirectory(music);
        string file = AudioCopy(AudioFixture, music, "Titel");
        using (var tags = TagLib.File.Create(file)) { tags.Tag.Title = "Größe und Gefühl (radio edit)"; tags.Tag.Performers = ["Prüfkünstler"]; tags.Tag.Genres = ["Pop"]; tags.Save(); }
        using var run = new Aufbereitung.MetadataUnification(music, root, "Fenster",
            (tracks, _) => Task.FromResult(tracks.Select(_ => new Aufbereitung.SongEvidence { Found = true, MusicBrainz = ["schlager", "pop"], Wikidata = ["schlager"] }).ToArray()), null);
        var dialog = new UnificationWindow(run, () => [file]) { Owner = owner };
        dialog.Show();
        try
        {
            Check(!Control<Button>(dialog, "ApplyButton").IsEnabled && Control<DataGrid>(dialog, "ResultsGrid").Items.Count == 0, "Die Angleichung beginnt ohne Vorschlag und ohne Schreibmöglichkeit");
            Click(dialog, "StartButton");
            PumpUntil(() => Control<DataGrid>(dialog, "ResultsGrid").Items.Count == 1, "Der Vorschlag erscheint nicht.");
            var row = (UnificationRow)Control<DataGrid>(dialog, "ResultsGrid").Items[0];
            Check(row is { NewTitle: "Größe und Gefühl", NewGenre: "Schlager", Genre: "Pop", Selected: false } && !Control<Button>(dialog, "ApplyButton").IsEnabled,
                "Vorher und Nachher stehen nebeneinander; nichts ist vorausgewählt");
            Render(dialog, "angleichung-vorschlaege");
            Click(dialog, "SelectAllButton");
            Check(Control<Button>(dialog, "ApplyButton").IsEnabled && row.Selected, "Alle Vorschläge lassen sich gemeinsam auswählen");
            dialog.Width = 820; Render(dialog, "angleichung-schmal");
        }
        finally { dialog.Close(); }
    }

    private static void PreparationLayoutAudit(Window window, AufbereitungView view)
    {
        var workspace = (AufbereitungWorkspace)view.DataContext;
        var track = workspace.Tracks.Single();
        var grid = Control<DataGrid>(view, "TracksGrid");
        string previous = track.MetadataLookupStatus;
        double previousWidth = window.Width;
        try
        {
            track.MetadataLookupStatus = "Kein sicher passender Treffer. Titel, Interpret und Fassung prüfen.";
            track.Refresh();
            foreach (double width in new[] { 1180.0, window.MinWidth })
            {
                window.Width = width;
                window.UpdateLayout();
                window.Dispatcher.Invoke(() => { }, System.Windows.Threading.DispatcherPriority.ApplicationIdle);
                grid.UpdateLayout();
                var status = (TextBlock)grid.Columns.Single(column => Equals(column.Header, "Status")).GetCellContent(track);
                var title = VisualChildren<TextBlock>(grid.Columns.Single(column => Equals(column.Header, "Titel")).GetCellContent(track)).Single();
                var details = Control<TextBlock>(view, "SelectedResearchDetails");
                PumpUntil(() => details.Text == track.MetadataLookupStatus,
                    "Der vollständige Recherchehinweis folgt der ausgewählten Zeile nicht.");
                grid.UpdateLayout();
                double statusCenter = status.TranslatePoint(new Point(0, status.ActualHeight / 2), grid).Y;
                double titleCenter = title.TranslatePoint(new Point(0, title.ActualHeight / 2), grid).Y;
                Check(status.ActualHeight > 0 && title.ActualHeight > 0 && Math.Abs(statusCenter - titleCenter) <= 1,
                    $"Status und Titel stehen bei Fensterbreite {width:0} tatsächlich auf gleicher Höhe");
                Check(status.TextTrimming == TextTrimming.CharacterEllipsis && status.TextWrapping == TextWrapping.NoWrap
                    && Equals(status.ToolTip, status.Text) && details.Visibility == Visibility.Visible,
                    $"Status behält bei Fensterbreite {width:0} Kürzung und Tooltip; Recherche bleibt vollständig in den Details");
                var genre = grid.Columns.Single(column => Equals(column.Header, "Genre"));
                var year = grid.Columns.Single(column => Equals(column.Header, "Jahr"));
                var statusColumn = grid.Columns.Single(column => Equals(column.Header, "Status"));
                Check(grid.Columns.Count == 6 && grid.Columns[0].Header.Equals("✓") && !grid.Columns.Any(column => Equals(column.Header, "Dateiname") || Equals(column.Header, "Recherche"))
                    && year.ActualWidth <= 64 && genre.ActualWidth >= 150 && statusColumn.ActualWidth >= genre.ActualWidth,
                    $"Aufbereitung verteilt bei Fensterbreite {width:0} den Platz auf Titel, Interpret, Genre, Jahr und Status (Spalten={grid.Columns.Count}, Jahr={year.ActualWidth:R}, Genre={genre.ActualWidth:R}, Status={statusColumn.ActualWidth:R})");
                var headerPositions = grid.Columns.Skip(1).Select(column =>
                {
                    var header = VisualChildren<DataGridColumnHeader>(grid).Single(item => item.Column == column);
                    var label = VisualChildren<TextBlock>(header).First(text => text.Text == column.Header.ToString());
                    var content = column.GetCellContent(track);
                    var text = content as TextBlock ?? VisualChildren<TextBlock>(content).Single();
                    return (Left: label.TranslatePoint(new Point(), grid).X,
                        CellLeft: text.TranslatePoint(new Point(), grid).X,
                        Center: label.TranslatePoint(new Point(0, label.ActualHeight / 2), grid).Y);
                }).ToArray();
                Check(headerPositions.All(position => Math.Abs(position.Left - position.CellLeft) <= 1)
                    && headerPositions.Max(position => position.Center) - headerPositions.Min(position => position.Center) <= 1,
                    $"Alle Aufbereitungsüberschriften stehen bei Fensterbreite {width:0} auf gleicher Höhe und bündig zu ihren Zelltexten");
                var confirm = Control<Button>(view, "ConfirmMetadataButton");
                var retry = Control<Button>(view, "RetryPreparationButton");
                Check(confirm.IsVisible && confirm.ActualHeight >= 40 && retry.TranslatePoint(new Point(retry.ActualWidth, 0), view).X <= view.ActualWidth,
                    $"Angaben bestätigen und Wiederholen bleiben bei Fensterbreite {width:0} vollständig erreichbar");
            }
        }
        finally
        {
            window.Width = previousWidth;
            track.MetadataLookupStatus = previous;
            track.Refresh();
        }
    }
}
