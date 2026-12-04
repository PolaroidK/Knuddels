using System.Diagnostics;
using System.IO;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Controls.Primitives;
using System.Windows.Threading;
using System.Windows.Media;
using Aufbereitung;
using Track = Aufbereitung.Track;
using MischWerk.Musikredaktion.Views;

internal static partial class Program
{
    static void PreparationCompactLayoutAudit()
    {
        string root = Path.Combine(_root, "Aufbereitung im Hauptfenster");
        TestAudio(Path.Combine(root, "editor", "Musik"), "Kompakte Prüfung", "Testensemble", "Pop-Rock", 2012);
        var host = PreviewWindow(new PreviewBackend(), "editor", root);
        try
        {
            ShowOffscreen(host);
            var view = Control<AufbereitungView>(host, "AufbereitungWorkspaceView");
            Click(host, "AufbereitungNavButton");
            PumpUntil(() => view.DataContext is AufbereitungWorkspace work && !view.IsBusy && work.Tracks.Count == 1,
                "Das isolierte Hauptfenster lädt den Layout-Prüftitel nicht.");
            PreparationLayoutAudit(host, view);
        }
        finally { host.Close(); }
    }

    static async Task BulkPreparationFailureAuditAsync()
    {
        string root = Path.Combine(_root, "Mehrfachbestätigung mit Fehler");
        string[] paths = Enumerable.Range(1, 4).Select(i => TestAudio(root, "Fehlerprobe " + i, "Testensemble", "Pop-Rock", 2012)).ToArray();
        using var workspace = new AufbereitungWorkspace(null, EmptyBrainz(), new AppSettings(),
            audioLookup: (_, _, _) => throw new Exception("Eine Bestätigung darf keine Recherche starten."));
        await workspace.AddAsync(paths);
        var tracks = paths.Select(path => workspace.Tracks.Single(track => track.Path == path)).ToArray();
        foreach (var track in tracks) { track.ConfirmationSelected = true; track.NameVerificationPending = true; }
        using (var tags = TagLib.File.Create(paths[0])) { tags.Tag.Title = "Parallel geändert"; tags.Tag.Album = "Fremde Angaben erhalten"; tags.Save(); }
        File.Delete(paths[1]);
        string unselectedHash = Sha(paths[3]);
        await workspace.ConfirmMetadataAsync(tracks.Take(3));
        Check(tracks[0].MetadataReviewed && tracks[2].MetadataReviewed && !tracks[1].MetadataReviewed
            && tracks[1].ConfirmationSelected && !tracks[0].ConfirmationSelected && !tracks[2].ConfirmationSelected,
            "Ein fehlender Titel bleibt markiert und offen; die übrige Mehrfachbestätigung wird vollständig verarbeitet");
        Check(!tracks[3].MetadataReviewed && Sha(paths[3]) == unselectedHash
            && workspace.Status.Contains("2 von 3 bestätigt") && workspace.Status.Contains("1 nicht bestätigt"),
            "Die Sammelbestätigung nennt Teilerfolge und Fehler und verändert keinen ungewählten Titel");
        var stored = ProcessingCache.Load(AppPaths.DataRoot);
        Check(stored.Find(tracks[0].OriginalHash)?.MetadataReviewed == true && stored.Find(tracks[2].OriginalHash)?.MetadataReviewed == true,
            "Erfolgreiche Teilbestätigungen sind auch nach dem Neuladen dauerhaft vorhanden");
        using (var tags = TagLib.File.Create(tracks[0].Path))
            Check(tags.Tag.Title == "Fehlerprobe 1" && tags.Tag.Album == "Fremde Angaben erhalten",
                "Die Bestätigung speichert die angezeigten Angaben auch nach erneutem Einlesen und erhält parallele fremde Tags");

        string[] cancelPaths = Enumerable.Range(1, 3).Select(i => TestAudio(root, "Abbruchprobe " + i, "Testensemble", "Rock", 2001)).ToArray();
        using var cancelling = new AufbereitungWorkspace(null, EmptyBrainz(), new AppSettings());
        await cancelling.AddAsync(cancelPaths);
        var pending = cancelPaths.Select(path => cancelling.Tracks.Single(track => track.Path == path)).ToArray();
        foreach (var track in pending) track.ConfirmationSelected = true;
        string untouched = Sha(cancelPaths[1]);
        cancelling.MetadataConfirmed += _ => cancelling.Cancel();
        await cancelling.ConfirmMetadataAsync(pending);
        Check(pending[0].MetadataReviewed && pending.Skip(1).All(track => !track.MetadataReviewed && track.ConfirmationSelected)
            && Sha(cancelPaths[1]) == untouched && cancelling.Status.Contains("angehalten"),
            "Abbruch erhält die fertige Bestätigung und lässt die übrigen markierten Titel unverändert offen");
    }

    static void BulkPreparationWindowAudit()
    {
        string root = Path.Combine(_root, "469 Titel gemeinsam bestätigen");
        string[] paths = Enumerable.Range(1, 469).Select(i => TestAudio(root, "Prüftitel " + i.ToString("000"), "Testensemble", "Pop-Rock", 2012)).ToArray();
        string missingGenre = TestAudio(root, "Genre fehlt", "Testensemble", null, 2012);
        string missingYear = TestAudio(root, "Jahr fehlt", "Testensemble", "Rock", 0);
        string missingName = TestAudio(root, "Interpret fehlt", "Testensemble", "Rock", 2001);
        string errorPath = TestAudio(root, "Tagfehler", "Testensemble", "Rock", 2001);
        var view = new AufbereitungView { InitializeOnLoad = false, InitialPaths = [root], MusicFolderPath = root,
            WorkspaceFactory = () => new AufbereitungWorkspace(null, EmptyBrainz(), new AppSettings(),
                audioLookup: (_, _, _) => throw new Exception("Die Sammelbestätigung darf nicht recherchieren.")) };
        var host = new Window { Width = 1100, Height = 680, MinWidth = 960, Content = view,
            Background = (Brush)Application.Current.FindResource("BrandBlack"), Foreground = (Brush)Application.Current.FindResource("BrandCream"),
            FontFamily = new FontFamily("Bahnschrift") };
        try
        {
            ShowOffscreen(host); Complete(view.InitializeAsync());
            var workspace = (AufbereitungWorkspace)view.DataContext;
            foreach (var track in workspace.Tracks) { track.Completed = true; track.NameVerificationPending = true; }
            var missing = workspace.Tracks.Single(track => track.Path == missingName); missing.ArtistSelection = ""; missing.TitleSelection = "";
            var failed = workspace.Tracks.Single(track => track.Path == errorPath);
            failed.Outcome = new(StepResult.Error("Synthetischer Tagfehler"), StepResult.Skip("Kein Gain"), StepResult.Skip("Kein Umbenennen"), false);
            var filter = Control<ComboBox>(view, "PreparationFilter");
            var all = Control<CheckBox>(view, "SelectAllPreparationCheckBox");
            var grid = Control<DataGrid>(view, "TracksGrid");
            void SelectAll() => all.RaiseEvent(new RoutedEventArgs(ButtonBase.ClickEvent));
            filter.SelectedValue = PreparationReviewGroup.NamesAndVersion;
            host.UpdateLayout();
            var selected = workspace.Tracks.Where(track => paths.Contains(track.Path)).ToArray();
            Check(grid.Items.Count == 469 && grid.Items.Cast<Track>().All(track => paths.Contains(track.Path)),
                "Die Gruppe Namen/Fassung enthält genau 469 sonst vollständige Titel und keine fehlenden Angaben oder Fehler");
            SelectAll();
            Check(selected.All(track => track.ConfirmationSelected) && workspace.Tracks.Except(selected).All(track => !track.ConfirmationSelected)
                && all.IsChecked == true && Control<Button>(view, "ConfirmMetadataButton").Content.ToString() == "469 Titel bestätigen",
                "Alle auswählen markiert die gesamte Gruppe einschließlich nicht sichtbarer Scrollzeilen und nennt die Anzahl am Bestätigungsknopf");
            Check(VisualChildren<DataGridRow>(grid).Count() < 100 && selected.Length == 469,
                "Die Mehrfachauswahl benötigt keine 469 dargestellten Zeilen und erhält die Virtualisierung");
            var first = (Track)grid.Items[0]; grid.ScrollIntoView(first); grid.UpdateLayout();
            var checkbox = VisualChildren<CheckBox>(grid.Columns[0].GetCellContent(first)).Single();
            checkbox.IsChecked = false; checkbox.RaiseEvent(new RoutedEventArgs(ButtonBase.ClickEvent));
            Check(!first.ConfirmationSelected && all.IsChecked is null && Control<TextBlock>(view, "PreparationSelectionText").Text == "468 ausgewählt",
                "Ein einzelnes Häkchen lässt sich abwählen und die Gesamtauswahl zeigt den Teilzustand");
            filter.SelectedValue = PreparationReviewGroup.MissingMetadata;
            Check(grid.Items.Count == 2 && workspace.Tracks.All(track => !track.ConfirmationSelected),
                "Der Gruppenwechsel zeigt fehlendes Genre oder Jahr und nimmt keine versteckte alte Auswahl mit");
            filter.SelectedValue = PreparationReviewGroup.MissingNames;
            Check(grid.Items.Count == 1 && ReferenceEquals(grid.Items[0], missing), "Fehlende Titel oder Interpreten besitzen eine eigene Gruppe");
            filter.SelectedValue = PreparationReviewGroup.ProcessingErrors;
            Check(grid.Items.Count == 1 && ReferenceEquals(grid.Items[0], failed), "Verarbeitungsfehler werden getrennt von der Namensprüfung angezeigt");
            filter.SelectedValue = PreparationReviewGroup.All; host.UpdateLayout();
            foreach (var pair in new[] { (Path: missingGenre, Column: "Genre"), (Path: missingYear, Column: "Jahr"),
                (Path: missingName, Column: "Titel"), (Path: missingName, Column: "Interpret") })
            {
                var track = workspace.Tracks.Single(track => track.Path == pair.Path);
                grid.ScrollIntoView(track); grid.UpdateLayout();
                var text = VisualChildren<TextBlock>(grid.Columns.Single(column => Equals(column.Header, pair.Column)).GetCellContent(track)).Single();
                Check(((SolidColorBrush)text.Foreground).Color == ((SolidColorBrush)Application.Current.FindResource("BrandError")).Color
                    && !string.IsNullOrWhiteSpace(text.Text), "Fehlende Angabe wird mit lesbarem roten Hinweis dargestellt: " + pair.Column);
            }
            Control<TextBlock>(view, "SelectedTrackDetails").Text = "Synthetische Beispiele · Fehlende Angaben sind rot hervorgehoben";
            Render(host, "aufbereitung-fehlende-angaben");
            filter.SelectedValue = PreparationReviewGroup.NamesAndVersion; SelectAll();
            foreach (double width in new[] { 1100d, 960d })
            {
                host.Width = width; host.UpdateLayout();
                var button = Control<Button>(view, "ConfirmMetadataButton");
                Check(filter.ActualHeight >= 30 && button.ActualHeight >= 40
                    && button.TranslatePoint(new Point(button.ActualWidth, 0), view).X <= view.ActualWidth,
                    $"Gruppenauswahl und Sammelbestätigung sind bei Fensterbreite {width:0} vollständig bedienbar");
            }
            host.Width = 1100; host.UpdateLayout();
            Control<TextBlock>(view, "SelectedTrackDetails").Text = "469 synthetische Titel · Angaben vor gemeinsamer Bestätigung prüfen";
            Render(host, "aufbereitung-mehrfachbestaetigung");
            var before = workspace.Tracks.Except(selected).ToDictionary(track => track.Path, track => Sha(track.Path));
            string audio = Mp3Tags.AudioHash(selected[0].Path);
            int confirmed = 0, pulses = 0;
            workspace.MetadataConfirmed += _ => confirmed++;
            var timer = new DispatcherTimer(TimeSpan.FromMilliseconds(20), DispatcherPriority.Background, (_, _) => pulses++, host.Dispatcher);
            var elapsed = Stopwatch.StartNew();
            try
            {
                timer.Start(); Click(view, "ConfirmMetadataButton");
                PumpUntil(() => !view.IsBusy && confirmed == 469, "Die Sammelbestätigung der 469 Titel wird nicht fertig.", 90);
            }
            finally { timer.Stop(); }
            Check(confirmed == 469 && selected.All(track => track.MetadataReviewed && !track.ConfirmationSelected)
                && workspace.WorkTrackCount == 4 && before.All(pair => Sha(pair.Key) == pair.Value),
                "Ein Klick bestätigt alle 469 markierten Titel dauerhaft und erhält sämtliche ungewählten Dateien");
            var cache = ProcessingCache.Load(AppPaths.DataRoot);
            Check(selected.All(track => cache.Find(track.OriginalHash) is { MetadataReviewed: true, GainRevision: 0 }
                && Mp3Tags.AudioHash(track.Path) == audio),
                "Alle 469 Bestätigungen überstehen das Neuladen, erhalten die Audiospur und erfinden keinen Gainstand");
            using (var read = TagLib.File.Create(selected[0].Path))
                Check(GenreTagCodec.Read(read, selected[0].Path).SequenceEqual(["Pop-Rock"]) && read.Tag.Year == 2012,
                    "Die Sammelbestätigung erhält die angezeigten Genres und Jahre in den echten MP3-Tags");
            Check(pulses > 0 && grid.Items.Count == 0 && Control<TextBlock>(view, "PreparationEmptyTitle").Text == "Keine Titel in dieser Gruppe",
                "Die Oberfläche bleibt während der Sammelbestätigung bedienbar und die erledigte Gruppe wird leer angezeigt");
            Console.WriteLine($"469 Bestätigungen: {elapsed.Elapsed.TotalSeconds:0.00} Sekunden · {pulses} UI-Takte");
        }
        finally { view.Dispose(); host.Close(); }
    }
}
