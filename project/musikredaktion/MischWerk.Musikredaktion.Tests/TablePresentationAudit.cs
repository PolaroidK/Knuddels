using System.IO;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Controls.Primitives;
using System.Windows.Media;
using System.Windows.Threading;
using MischWerk.Musikredaktion;
using MischWerk.Musikredaktion.Views;

internal static partial class Program
{
    sealed class TableSample
    {
        public string Title { get; set; } = "Größe und Gefühl – ein langer Beispieltitel mit vollständigem Tooltip";
        public string Artist { get; set; } = "Beispielinterpret";
        public string TitleSelection { get => Title; set => Title = value; }
        public string ArtistSelection { get => Artist; set => Artist = value; }
        public bool TitleMissing => string.IsNullOrWhiteSpace(Title);
        public bool ArtistMissing => string.IsNullOrWhiteSpace(Artist);
        public bool ConfirmationSelected { get; set; }
        public DateTime AddedAtLocal => new(2026, 11, 15, 12, 30, 0);
        public string Genre => "Pop";
        public string GenreDisplay => Genre;
        public string YearDisplay => "1995";
        public int Year => 1995;
        public string Time => "00:18.400";
        public int? YearSelection { get; set; } = 1995;
        public string GenreSelection { get; set; } = "Pop";
        public string Status => "Wartet auf Downloads starten";
        public string State => "Angaben prüfen";
        public string Detail => "Angaben zur Aufbereitung offen";
        public bool IsSelected { get; set; }
        public bool IsDownloadSelected { get; set; }
        public bool Available => true;
        public bool Enabled { get; set; } = true;
        public string Name => Title;
        public string DurationText => "03:24";
        public string Summary => "Anfang und Ende prüfen";
        public string Position => "Anfang";
        public string TimeRange => "00:00 – 00:02";
        public string Category => "Stille";
    }

    static void TablePresentationAudit()
    {
        // Echte Spaltendefinitionen mit neutralen Daten, ohne Arbeitsbereichsaktionen.
        var definitions = new MainWindow();
        var download = Control<MusikDownloadView>(definitions, "MusikDownloadWorkspaceView");
        var preparation = Control<AufbereitungView>(definitions, "AufbereitungWorkspaceView");
        var cutting = Control<MusikSchnittView>(definitions, "MusikSchnittWorkspaceView");
        using var ramp = new RampView();
        using var reviewQueue = new Aufbereitung.LibraryReviewQueue(Path.Combine(_root, "Tabellenmusik"), Path.Combine(_root, "Tabellenprüfung"), "synthetisch", null);
        var review = new LibraryReviewView(reviewQueue);
        var sources = new[]
        {
            ("Bestand und frisch hinzugefügt", Control<DataGrid>(definitions, "InventoryGrid")),
            ("Download-Warteschlange", Control<DataGrid>(download, "QueueGrid")),
            ("Playlist-Titelauswahl", Control<DataGrid>(download, "SelectionGrid")),
            ("Aufbereitung", Control<DataGrid>(preparation, "TracksGrid")),
            ("Schnittliste", Control<DataGrid>(cutting, "TracksGrid")),
            ("Schnittmarken", Control<DataGrid>(cutting, "CutsGrid")),
            ("Ramp", Control<DataGrid>(ramp, "RampGrid")),
            ("Bibliotheksprüfung", Control<DataGrid>(review, "ResultsGrid"))
        };
        var host = new Window { Width = 1000, Height = 340, FontFamily = definitions.FontFamily, ShowInTaskbar = false };
        try
        {
            foreach (var (area, source) in sources)
            {
                var grid = new DataGrid { Style = source.Style, RowHeight = source.RowHeight, ColumnHeaderHeight = source.ColumnHeaderHeight, IsReadOnly = source.IsReadOnly,
                    HeadersVisibility = source.HeadersVisibility, ItemsSource = Enumerable.Range(0, 24).Select(_ => new TableSample()).ToArray() };
                if (source.RowStyle is not null) grid.RowStyle = source.RowStyle;
                if (source.CellStyle is not null) grid.CellStyle = source.CellStyle;
                if (source.ColumnHeaderStyle is not null) grid.ColumnHeaderStyle = source.ColumnHeaderStyle;
                foreach (var column in source.Columns)
                {
                    DataGridColumn copy = column switch
                    {
                        DataGridTextColumn text => new DataGridTextColumn { Binding = text.Binding, ElementStyle = text.ElementStyle, EditingElementStyle = text.EditingElementStyle },
                        DataGridTemplateColumn template => new DataGridTemplateColumn { CellTemplate = template.CellTemplate, CellEditingTemplate = template.CellEditingTemplate },
                        _ => throw new InvalidOperationException("Ungeprüfter Spaltentyp: " + column.GetType().Name)
                    };
                    copy.Header = column.Header; copy.Width = column.Width; copy.MinWidth = column.MinWidth;
                    if (column.CellStyle is not null) copy.CellStyle = column.CellStyle;
                    copy.IsReadOnly = column.IsReadOnly; grid.Columns.Add(copy);
                }
                host.Content = grid; if (!host.IsVisible) ShowOffscreen(host);
                foreach (double width in new[] { 1000d, 640d })
                {
                    host.Width = width; grid.SelectedIndex = -1; RefreshTable(host);
                    var rows = VisualChildren<DataGridRow>(grid).Where(row => row.IsVisible).ToArray();
                    var cells = rows.SelectMany(row => VisualChildren<DataGridCell>(row)).Where(cell => cell.Content is FrameworkElement && cell.ActualWidth > 0).ToArray();
                    var centers = cells.Select(cell => { var content = (FrameworkElement)cell.Content;
                        return Math.Abs(content.TranslatePoint(new Point(0, content.ActualHeight / 2), cell).Y - cell.ActualHeight / 2); }).ToArray();
                    Evidence("Tabellengestaltung", area + $": Zentrierung bei {width:0}", centers.Length > 0 && centers.All(delta => delta <= 1), new { Cells = centers.Length, MaximumDeviation = centers.DefaultIfEmpty().Max() });
                    Evidence("Tabellengestaltung", area + $": wechselnde Zeilen bei {width:0}", rows.Length >= 3 && TableStripes(grid, rows), new { Rows = rows.Length });
                    var texts = cells.Select(cell => cell.Content).OfType<TextBlock>().ToArray();
                    Evidence("Tabellengestaltung", area + $": vollständige Tooltips bei {width:0}", texts.All(text => text.TextTrimming == TextTrimming.CharacterEllipsis && Equals(text.ToolTip, text.Text)), new { Texts = texts.Length });
                    if (grid.HeadersVisibility == DataGridHeadersVisibility.Column)
                    {
                        var offsets = grid.Columns.OfType<DataGridTextColumn>().Select(column =>
                        {
                            var header = VisualChildren<DataGridColumnHeader>(grid).Single(item => item.Column == column);
                            var label = VisualChildren<TextBlock>(header).First(); var text = (TextBlock)column.GetCellContent(grid.Items[0]);
                            return label.TranslatePoint(new Point(), grid).X - text.TranslatePoint(new Point(), grid).X;
                        }).ToArray();
                        Evidence("Tabellengestaltung", area + $": bündige Spalten bei {width:0}", offsets.All(delta => Math.Abs(delta) <= 1), offsets);
                    }
                }
                grid.SelectedIndex = 1; RefreshTable(host);
                var selected = (DataGridRow)grid.ItemContainerGenerator.ContainerFromIndex(1);
                var selectedCell = VisualChildren<DataGridCell>(selected).First(); selectedCell.Focus(); RefreshTable(host);
                Evidence("Tabellengestaltung", area + ": Auswahl und Tastaturfokus", selected.IsSelected && !TableStripes(grid, [selected])
                    && VisualChildren<Border>(selectedCell).Any(border => border.Name == "CellFocus" && border.IsVisible)
                    && TableContrast(selectedCell.Foreground, selected.Background) >= 4.5, new { Contrast = TableContrast(selectedCell.Foreground, selected.Background), selected.IsSelected, Background = selected.Background.ToString(), Foreground = selectedCell.Foreground.ToString(), Focused = selectedCell.IsKeyboardFocusWithin, FocusBorder = VisualChildren<Border>(selectedCell).Any(border => border.Name == "CellFocus" && border.IsVisible), Stripe = TableStripes(grid, [selected]) });
                var editable = grid.Columns.OfType<DataGridTextColumn>().FirstOrDefault(column => !column.IsReadOnly);
                if (!grid.IsReadOnly && editable is not null)
                {
                    grid.CurrentCell = new DataGridCellInfo(grid.Items[1], editable); grid.BeginEdit(); RefreshTable(host);
                    var editor = VisualChildren<TextBox>(selected).FirstOrDefault();
                    Evidence("Tabellengestaltung", area + ": Texteingabe bleibt bedienbar", editor is { ActualHeight: > 0 } && editor.ActualHeight <= grid.RowHeight
                        && editor.VerticalContentAlignment == VerticalAlignment.Center, new { Height = editor?.ActualHeight }); grid.CancelEdit();
                }
                foreach (var choice in grid.Columns.OfType<DataGridTemplateColumn>().Where(column => column.CellEditingTemplate is not null))
                {
                    grid.CurrentCell = new DataGridCellInfo(grid.Items[1], choice); grid.BeginEdit(); RefreshTable(host);
                    if (VisualChildren<TextBox>(selected).FirstOrDefault() is { } freeText)
                    {
                        freeText.Text = "Nü Jazz / Ätherklänge";
                        freeText.GetBindingExpression(TextBox.TextProperty)?.UpdateSource(); RefreshTable(host);
                        var textSample = (TableSample)grid.Items[1];
                        string storedText = choice.Header?.ToString() switch { "Titel" => textSample.TitleSelection, "Interpret" => textSample.ArtistSelection, _ => textSample.GenreSelection };
                        Evidence("Tabellengestaltung", area + ": " + choice.Header + " vollständig bearbeitbar", storedText == freeText.Text
                            && freeText.ActualHeight <= grid.RowHeight && freeText.VerticalContentAlignment == VerticalAlignment.Center,
                            new { freeText.Text, freeText.ActualHeight });
                        grid.CancelEdit(); continue;
                    }
                    var editor = VisualChildren<ComboBox>(selected).Single();
                    var value = VisualChildren<TextBlock>(editor).FirstOrDefault(text => text.Text == editor.SelectedItem?.ToString());
                    double required = value is null ? double.PositiveInfinity : new FormattedText(value.Text,
                        System.Globalization.CultureInfo.CurrentCulture, value.FlowDirection,
                        new Typeface(value.FontFamily, value.FontStyle, value.FontWeight, value.FontStretch), value.FontSize,
                        value.Foreground, VisualTreeHelper.GetDpi(value).PixelsPerDip).Width;
                    Evidence("Tabellengestaltung", area + ": " + choice.Header + " vollständig bearbeitbar", value is not null && value.ActualWidth >= required
                        && editor.ActualHeight <= grid.RowHeight, new { editor.ActualWidth, RequiredTextWidth = required, VisibleTextWidth = value?.ActualWidth });
                    Render(host, "tabellen-editor-" + choice.Header);
                    editor.IsDropDownOpen = true; RefreshTable(host);
                    var popup = (Popup)editor.Template.FindName("PART_Popup", editor);
                    int options = VisualChildren<ComboBoxItem>(popup.Child).Count();
                    editor.SelectedIndex = (editor.SelectedIndex + 1) % editor.Items.Count; RefreshTable(host);
                    var sample = (TableSample)grid.Items[1];
                    string? stored = Equals(choice.Header, "Jahr") ? sample.YearSelection?.ToString() : sample.GenreSelection;
                    Evidence("Tabellengestaltung", area + ": " + choice.Header + " Auswahlliste und Übernahme", popup.IsOpen && options > 0
                        && stored == editor.SelectedItem?.ToString(), new { Options = options, Stored = stored });
                    editor.IsDropDownOpen = false; grid.CancelEdit();
                }
                grid.SelectedIndex = -1; grid.ScrollIntoView(grid.Items[grid.Items.Count - 1]); RefreshTable(host);
                var recycled = VisualChildren<DataGridRow>(grid).Where(row => row.IsVisible).ToArray();
                Evidence("Tabellengestaltung", area + ": Farbwechsel nach Zeilenwiederverwendung", recycled.Length > 0 && TableStripes(grid, recycled), recycled.Select(row => new { Index = row.GetIndex(), row.IsSelected, row.IsMouseOver, Background = row.Background.ToString() }));
                grid.ScrollIntoView(grid.Items[0]); RefreshTable(host); Render(host, "tabellen-" + Array.IndexOf(sources, (area, source))); host.Content = null;
            }
        }
        finally { host.Close(); review.Dispose(); definitions.Close(); }
    }
    static void RefreshTable(Window host) { host.UpdateLayout(); host.Dispatcher.Invoke(() => { }, DispatcherPriority.ApplicationIdle); host.UpdateLayout(); }
    static bool TableStripes(DataGrid grid, IEnumerable<DataGridRow> rows)
    {
        var ordered = rows.OrderBy(row => row.GetIndex()).ToArray();
        var colors = ordered.Select(row => ((SolidColorBrush)row.Background).Color).ToArray();
        var allowed = new[] { "BrandSurface", "TableRowAlternate" }.Select(key => ((SolidColorBrush)grid.FindResource(key)).Color).ToArray();
        return colors.All(allowed.Contains) && Enumerable.Range(1, ordered.Length - 1).All(index =>
            ordered[index].GetIndex() != ordered[index - 1].GetIndex() + 1 || colors[index] != colors[index - 1]);
    }
    static double TableContrast(Brush foreground, Brush background)
    {
        static double Luminance(Brush brush)
        {
            static double Channel(byte value) { double level = value / 255d; return level <= .04045 ? level / 12.92 : Math.Pow((level + .055) / 1.055, 2.4); }
            var color = ((SolidColorBrush)brush).Color; return .2126 * Channel(color.R) + .7152 * Channel(color.G) + .0722 * Channel(color.B);
        }
        double a = Luminance(foreground), b = Luminance(background); return (Math.Max(a, b) + .05) / (Math.Min(a, b) + .05);
    }
}
