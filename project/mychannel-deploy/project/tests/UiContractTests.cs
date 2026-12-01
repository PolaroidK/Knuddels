using System.IO;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Media;
using System.Windows.Media.Imaging;
using MyChannelDeploy;
using MyChannelDeploy.Core;

internal static class UiContractTests
{
    internal static void Run(string? previewDirectory = null)
    {
        Exception? failure = null;
        var thread = new Thread(() =>
        {
            var app = new Application { ShutdownMode = ShutdownMode.OnExplicitShutdown };
            var root = Path.Combine(Path.GetTempPath(), "mychannel-ui-" + Guid.NewGuid().ToString("N"));
            Directory.CreateDirectory(root);
            try
            {
                app.Resources = new ResourceDictionary { Source = new Uri("/MyChannel Deploy;component/Theme.xaml", UriKind.Relative) };
                var source = Path.Combine(root, "ftp.md");
                File.WriteAllText(source, $"# Konten\n## Konto\n- **Entwickler-Nick:** `Testnick`\n- **FTP-Nutzer:** `synthetisch`\n- **FTP-Passwort:** `nur-synthetisch`\n- **FTP-Server (LIVE):** `ftp://example.invalid/`\n# Projekte\n## Projektzuordnung: Test-App\n- **Entwickler-Nick:** `Testnick`\n- **Projektordner:** `{root}`\n- **Quellordner:** `{Path.Combine(root, "Test-App")}`\n- **Freigabedatei:** `{Path.Combine(root, "ready.json")}`\n- **Appname:** `Test-App`\n- **FTP-Zielverzeichnis:** `OFFEN`\n- **Überwachung:** `aktiviert`\n");
                var store = new ImportStore(Path.Combine(root, "imports.v1"));
                var reads = 0;
                Task<IReadOnlyList<string>> Targets(FtpProfile profile, CancellationToken token)
                { reads++; return Task.FromResult<IReadOnlyList<string>>(["/ftp/test-app"]); }
                var window = Create(store, source, Targets);
                window.Dispatcher.BeginInvoke(new Action(() =>
                {
                    try
                    {
                        WaitForOperation(window);
                        Check(window.ProjectsBox.Items.Count == 1 && window.ProfilesBox.Items.Count == 1, "Projekt und Konto müssen vorbefüllt sein.");
                        CheckSelection(window.ProjectsBox, "Test-App"); CheckSelection(window.ProfilesBox, "Konto");
                        CheckFrame(window);
                        Capture(window, previewDirectory, "import", root);
                        Check(window.ProfilesBox.SelectedItem!.ToString() == "Konto", "Profiltexte dürfen niemals Zugangsdaten enthalten.");
                        Check(window.AutomaticBox.IsChecked == false, "Der erste Import darf einen alten Aktivierungswert nicht übernehmen.");
                        Click(window, "FTP-Zielordner laden"); WaitForOperation(window);
                        window.TargetsBox.SelectedItem = "/ftp/test-app";
                        window.AutomaticBox.IsChecked = true;
                        Click(window, "Ziel speichern und übernehmen"); WaitForOperation(window);
                        Check(store.Load()?.Projects.Single().AutomaticUpload == true, window.StatusText.Text);
                    }
                    catch (Exception e) { failure = e; window.Close(); }
                }));
                window.ShowDialog();
                if (failure is not null) throw failure;
                Check(reads == 2 && new MarkdownImport(source).Source.Projects.Single().Target == "/ftp/test-app", "Ziel muss vor Anzeige und Speichern geprüft und zurückgeschrieben werden.");
                window = Create(store, source, Targets);
                window.Dispatcher.BeginInvoke(new Action(() => { WaitForOperation(window); Click(window, "Quelle pausiert übernehmen"); WaitForOperation(window); }));
                window.ShowDialog();
                Check(store.Load()?.Projects.Single().AutomaticUpload == false && !new MarkdownImport(source).Source.Projects.Single().AutomaticUpload,
                    "Pause muss ohne weitere Verbindung im Speicher und in der Quelle stehen. " + window.StatusText.Text);
                Check(reads == 2, "Pausieren benötigt keinen FTP-Zugriff.");
                File.AppendAllText(source, "\n## Unvollständiges Konto\n- **Entwickler-Nick:** `Anderer Nick`\n- **FTP-Passwort:** _offen_\n");
                store.Save(new MarkdownImport(source).Source);
                var profiles = new ProfileStore(Path.Combine(root, "profiles.v1"));
                profiles.Save([new FtpProfile("Manuelles Konto", "example.invalid", 21, "test", "nur-synthetisch")]);
                var deployments = new DeploymentStore(Path.Combine(root, "projects.v1"));
                deployments.Save(new([], [new("Manuelle App", Path.Combine(root, "Manuell"), "Manuelles Konto", "/ftp/manuell", false)]));
                var manager = Offscreen(new ProfileManagerWindow(profiles, store, deployments)); manager.Show(); WaitForOperation(manager); manager.UpdateLayout();
                Check(manager.ProfileList.Items.Count == 3, "Manuelle, importierte und unvollständige Profile müssen gemeinsam sichtbar sein.");
                manager.ProfileList.SelectedIndex = 1;
                Check(manager.NameBox.Text == "Konto" && !manager.DeleteButton.IsEnabled && Equals(manager.SaveButton.Content, "In ftp.md speichern"), "Der Import muss mit Quelle und Rückschreibaktion angezeigt werden.");
                manager.PasswordBox.Password = "geändert-synthetisch";
                Click(manager, "In ftp.md speichern"); WaitForOperation(manager);
                Check(new MarkdownImport(source).Source.Profiles.Single().Password == "geändert-synthetisch", manager.StatusText.Text);
                Check(profiles.Load().Count == 1 && !store.Load()!.Projects.Single().AutomaticUpload, "Ein Profilimport darf keine manuelle Kopie erzeugen und bleibt nach Änderung pausiert.");
                CheckFrame(manager);
                Capture(manager, previewDirectory, "profile", root); manager.Close();
                var manual = Offscreen(new DeploymentEditorWindow(deployments.LoadManual().Deployments.Single(), store: deployments, imports: store, profiles: profiles, targets: Targets));
                manual.Dispatcher.BeginInvoke(new Action(() =>
                {
                    try { WaitForOperation(manual); manual.RootBox.Text = "/ftp/manuell-neu"; Click(manual, "Zuordnung speichern"); WaitForOperation(manual); }
                    catch (Exception error) { failure = error; manual.Close(); }
                }));
                manual.ShowDialog(); if (failure is not null) throw failure;
                Check(deployments.LoadManual().Deployments.Single().Root == "/ftp/manuell-neu" && reads == 2,
                    "Manuelle dist-Zuordnungen müssen ohne FTP-Zugriff weiter bearbeitbar sein.");
                var imported = store.Load()!; var project = imported.Projects.Single();
                var definition = new DeploymentDefinition(project.Name, project.Project, project.Profile!, project.Target, false,
                    project.UploadDirectory, project.ReadyFile, project.AppName, source, imported.Sha256);
                var blocked = Offscreen(new DeploymentEditorWindow(definition, store: deployments, imports: store, profiles: profiles,
                    targets: (_, _) => Task.FromResult<IReadOnlyList<string>>([])));
                blocked.Show(); WaitForOperation(blocked); blocked.UpdateLayout();
                blocked.AutomaticUploadBox.IsChecked = true;
                var before = File.ReadAllBytes(source);
                Click(blocked, "In ftp.md speichern"); WaitForOperation(blocked);
                Check(File.ReadAllBytes(source).SequenceEqual(before) && blocked.StatusText.Text.Contains("nicht gefunden"),
                    "Ein fehlendes Serverziel muss die Aktivierung vor dem Rückschreiben blockieren.");
                CheckFrame(blocked);
                blocked.Close();
                var editor = Offscreen(new DeploymentEditorWindow(definition, store: deployments, imports: store, profiles: profiles, targets: Targets));
                editor.Dispatcher.BeginInvoke(new Action(() =>
                {
                    try
                    {
                        WaitForOperation(editor);
                        Check(editor.NameBox.Text == "Test-App" && editor.ReadyBox.Text == project.ReadyFile && editor.NameBox.IsReadOnly,
                            "Importierte Zuordnungen müssen mit allen Feldern vorbefüllt sein.");
                        editor.RootBox.Text = "/ftp/test-app"; editor.AppNameBox.Text = "Neue Test-App";
                        editor.AutomaticUploadBox.IsChecked = true;
                        Capture(editor, previewDirectory, "zuordnung", root);
                        Click(editor, "In ftp.md speichern"); WaitForOperation(editor);
                        Check(store.Load()!.Projects.Single().AppName == "Neue Test-App" && store.Load()!.Projects.Single().AutomaticUpload,
                            editor.StatusText.Text);
                    }
                    catch (Exception error) { failure = error; editor.Close(); }
                }));
                editor.ShowDialog(); if (failure is not null) throw failure;
                File.AppendAllText(source, $"\n## Projektzuordnung: Offene App\n- **Entwickler-Nick:** `Testnick`\n- **Projektordner:** `{Path.Combine(root, "Offen")}`\n");
                store.Save(new MarkdownImport(source).Source);
                var assignments = Offscreen(new DeploymentManagerWindow(deployments, store, profiles)); assignments.Show(); WaitForOperation(assignments); assignments.UpdateLayout();
                Check(assignments.Deployments.Count == 3 && assignments.Deployments.Any(d => d.Definition.Name == "Offene App" && d.Status != "Aktiviert"),
                    "Auch unvollständige importierte Zuordnungen müssen zusammen mit manuellen Einträgen sichtbar sein.");
                Check(assignments.DeploymentGrid.HeadersVisibility == DataGridHeadersVisibility.Column && assignments.DeploymentGrid.RowHeaderWidth == 0,
                    "Die Übersicht darf keine weißen Zeilenköpfe zeigen.");
                var selectedRow = (DataGridRow)assignments.DeploymentGrid.ItemContainerGenerator.ContainerFromIndex(0);
                Check(selectedRow.Background is SolidColorBrush selectedBrush && selectedBrush.Color == Color.FromRgb(37, 72, 100),
                    "Auch die inaktive Auswahl muss einen dunklen Hintergrund behalten.");
                CheckFrame(assignments); CheckHeaders(assignments.DeploymentGrid);
                Capture(assignments, previewDirectory, "zuordnungen", root); assignments.Close();
                var dashboard = Offscreen(new MainWindow(preview: true)); dashboard.PopulatePreview(); dashboard.Show(); dashboard.UpdateLayout();
                Check(double.IsNaN(dashboard.ActivitiesGrid.RowHeight), "Verlaufseinträge benötigen automatische Zeilenhöhe.");
                var historyText = Visuals<TextBlock>(dashboard.ActivitiesGrid).Single(t => t.Text == dashboard.Activities[0].Summary);
                Check(historyText.TextWrapping == TextWrapping.Wrap && historyText.ActualHeight > 25,
                    "Lange Vorgänge müssen vollständig auf mehrere Zeilen umbrechen.");
                Check(dashboard.StatusText.TranslatePoint(new Point(), dashboard).X > 25,
                    "Der Verlaufsstatus muss mit ausreichendem Innenabstand im Panel liegen.");
                CheckFrame(dashboard); CheckHeaders(dashboard.DeploymentOverviewGrid); CheckHeaders(dashboard.ActivitiesGrid);
                dashboard.Close();
                ResponsivenessTests.Run(root, source, store, profiles, deployments);
            }
            catch (Exception e) { failure = e; }
            finally { app.Shutdown(); TestWorkspace.Recycle(root); }
        });
        thread.SetApartmentState(ApartmentState.STA); thread.Start();
        if (!thread.Join(TimeSpan.FromSeconds(20))) throw new InvalidOperationException("Isolierter WPF-Test beendet sich nicht.");
        if (failure is not null) throw new InvalidOperationException("Isolierter WPF-Importtest fehlgeschlagen.", failure);
        Console.WriteLine("PASS: Echter WPF-Import, Namensanzeige, alle Profile und Zuordnungen sowie gezieltes Rückschreiben ohne Desktopübernahme");
    }
    internal static void WaitForOperation(Window window)
    {
        window.Dispatcher.Invoke(() => { }, System.Windows.Threading.DispatcherPriority.ContextIdle);
        WaitForTask(window switch
        {
            ImportWindow import => import.PendingOperation,
            ProfileManagerWindow profiles => profiles.PendingOperation,
            DeploymentEditorWindow editor => editor.PendingOperation,
            DeploymentManagerWindow manager => manager.PendingOperation,
            _ => Task.CompletedTask,
        });
    }
    internal static void WaitForTask(Task task)
    {
        if (!task.IsCompleted)
        {
            var frame = new System.Windows.Threading.DispatcherFrame();
            var dispatcher = System.Windows.Threading.Dispatcher.CurrentDispatcher;
            var timer = new System.Windows.Threading.DispatcherTimer { Interval = TimeSpan.FromSeconds(8) };
            var timedOut = false;
            timer.Tick += (_, _) => { timedOut = true; frame.Continue = false; };
            timer.Start();
            _ = task.ContinueWith(_ => dispatcher.BeginInvoke(new Action(() => frame.Continue = false)), TaskScheduler.Default);
            System.Windows.Threading.Dispatcher.PushFrame(frame); timer.Stop();
            Check(!timedOut, "Die isolierte UI-Operation wird nicht beendet.");
        }
        task.GetAwaiter().GetResult();
    }
    private static ImportWindow Create(ImportStore store, string source, Func<FtpProfile, CancellationToken, Task<IReadOnlyList<string>>> targets) =>
        new(store, source, targets) { WindowStartupLocation = WindowStartupLocation.Manual, Left = -32000, Top = -32000, ShowActivated = false, ShowInTaskbar = false };
    internal static T Offscreen<T>(T window) where T : Window
    { window.WindowStartupLocation = WindowStartupLocation.Manual; window.Left = -32000; window.Top = -32000; window.ShowActivated = false; window.ShowInTaskbar = false; return window; }
    private static IEnumerable<T> Visuals<T>(DependencyObject parent) where T : DependencyObject
    {
        for (var index = 0; index < VisualTreeHelper.GetChildrenCount(parent); index++)
        {
            var child = VisualTreeHelper.GetChild(parent, index);
            if (child is T item) yield return item;
            foreach (var descendant in Visuals<T>(child)) yield return descendant;
        }
    }
    private static void CheckFrame(Window window)
    {
        window.UpdateLayout();
        var frame = (FrameworkElement)VisualTreeHelper.GetChild(window, 0);
        var close = window.Template.FindName("CloseButton", window) as FrameworkElement
            ?? throw new InvalidOperationException("Der gemeinsame Fensterrahmen fehlt: " + window.Title);
        var buttons = (FrameworkElement)window.Template.FindName("TitleButtons", window);
        var title = (TextBlock)window.Template.FindName("TitleText", window);
        Check(close.TranslatePoint(new Point(close.ActualWidth, 0), frame).X >= frame.ActualWidth - 2,
            "Schließen muss ganz rechts in der Titelleiste liegen: " + window.Title);
        Check(SystemCommands.MinimizeWindowCommand.CanExecute(null, window) && SystemCommands.CloseWindowCommand.CanExecute(null, window),
            "Die Schaltflächen der Titelleiste müssen bedienbar sein: " + window.Title);
        Check(title.Text == window.Title && title.TranslatePoint(new Point(title.ActualWidth, 0), frame).X <= buttons.TranslatePoint(new Point(), frame).X,
            "Der Fenstertitel muss links neben den Schaltflächen stehen: " + window.Title);
    }
    private static void CheckHeaders(DataGrid grid)
    {
        // Sternbreiten berechnet WPF erst im nächsten Dispatcher-Durchlauf.
        grid.Dispatcher.Invoke(() => { }, System.Windows.Threading.DispatcherPriority.ContextIdle); grid.UpdateLayout();
        var headers = Visuals<System.Windows.Controls.Primitives.DataGridColumnHeader>(grid).Where(h => h.Column is not null).ToList();
        Check(headers.Count == grid.Columns.Count, "Alle Spaltenüberschriften müssen angezeigt werden.");
        foreach (var header in headers)
        {
            var text = Visuals<TextBlock>(header).Single(t => t.Text == (string)header.Column.Header);
            var needed = new FormattedText(text.Text, System.Globalization.CultureInfo.CurrentCulture, FlowDirection.LeftToRight,
                new Typeface(text.FontFamily, text.FontStyle, text.FontWeight, text.FontStretch), text.FontSize, Brushes.Black, 1);
            var top = text.TranslatePoint(new Point(), header);
            var clipped = false;
            for (DependencyObject node = text; node != header; node = VisualTreeHelper.GetParent(node))
                clipped |= node is FrameworkElement element && System.Windows.Controls.Primitives.LayoutInformation.GetLayoutClip(element) is not null;
            Check(!clipped && text.ActualHeight >= needed.Height - 1 && text.ActualWidth >= needed.WidthIncludingTrailingWhitespace - 1
                    && top.Y >= 0 && top.Y + text.ActualHeight <= header.ActualHeight,
                $"Die Spaltenüberschrift „{text.Text}“ darf nicht beschnitten sein.");
        }
    }
    private static void CheckSelection(ComboBox box, string name)
    {
        box.ApplyTemplate(); box.UpdateLayout();
        var presenter = Visuals<ContentPresenter>(box).Single(p => Equals(p.Content, box.SelectionBoxItem));
        presenter.ApplyTemplate(); presenter.UpdateLayout();
        Check(Visuals<TextBlock>(presenter).Select(t => t.Text).SequenceEqual([name]), "Die geschlossene Auswahl darf nur den Namen anzeigen.");
    }
    private static void Capture(Window window, string? output, string name, string root)
    {
        if (output is null) return;
        // Nur synthetische Anzeigen; persönliche temporäre Pfade erscheinen nicht in Vorschauen.
        var labels = Visuals<TextBlock>(window).Where(t => t.Text.Contains(root)).Select(t => (Label: t, t.Text)).ToList();
        var boxes = Visuals<TextBox>(window).Where(t => t.Text.Contains(root)).Select(t => (Box: t, t.Text)).ToList();
        var checks = Visuals<CheckBox>(window).Select(c => (Box: c, c.IsChecked)).ToList();
        foreach (var (label, text) in labels) label.Text = text.Replace(root, @"C:\Beispiele");
        foreach (var (box, text) in boxes) box.Text = text.Replace(root, @"C:\Beispiele");
        var content = (FrameworkElement)VisualTreeHelper.GetChild(window, 0);
        var size = new Size(window.Width, window.Height);
        content.Measure(size); content.Arrange(new Rect(size)); content.UpdateLayout();
        window.Dispatcher.Invoke(() => { }, System.Windows.Threading.DispatcherPriority.ContextIdle); content.UpdateLayout();
        var bitmap = new RenderTargetBitmap((int)size.Width, (int)size.Height, 96, 96, PixelFormats.Pbgra32);
        bitmap.Render(content); var encoder = new PngBitmapEncoder(); encoder.Frames.Add(BitmapFrame.Create(bitmap));
        Directory.CreateDirectory(output); using (var stream = File.Create(Path.Combine(output, name + ".png"))) encoder.Save(stream);
        foreach (var (label, text) in labels) label.Text = text;
        foreach (var (box, text) in boxes) box.Text = text;
        foreach (var (box, value) in checks) box.IsChecked = value;
    }
    internal static void Click(DependencyObject parent, string text)
    {
        Button? Find(DependencyObject node)
        {
            if (node is Button button && Equals(button.Content, text)) return button;
            foreach (var child in LogicalTreeHelper.GetChildren(node).OfType<DependencyObject>()) if (Find(child) is { } found) return found;
            return null;
        }
        (Find(parent) ?? throw new InvalidOperationException("Bedienelement fehlt: " + text)).RaiseEvent(new RoutedEventArgs(Button.ClickEvent));
    }
    private static void Check(bool value, string error) { if (!value) throw new InvalidOperationException(error); }
}
