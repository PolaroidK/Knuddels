using System.IO;
using System.Windows;
using System.Windows.Automation.Peers;
using System.Windows.Controls;
using System.Windows.Media;
using System.Windows.Threading;
using Aufbereitung;
using MischWerk.Musikredaktion.Services;
using MischWerk.Musikredaktion.Views;
using MischWerk.MusikSchnitt.Ramp;

internal static partial class Program
{
    // Echte Ansichten und Dateischreibwege mit stillen synthetischen MP3s.
    // Die Recherche- und Modellantworten sind hier kontrollierte Testeingaben.
    static (Window Host, RampView Ramp, LibraryReviewQueue Review, string[] Files) QualityUiSetup()
    {
        string root = Path.Combine(_root, "Qualitätsansichten");
        string[] paths = Enumerable.Range(1, 8).Select(i => TestAudio(Path.Combine(root, "Musik"), "Prüftitel " + i.ToString("00"), "Testensemble", null, 0)).ToArray();
        var ramp = new RampView(); ramp.Queue.ResourcesAvailable = () => true;
        ramp.Queue.Analyze = async (_, ct) => { await Task.Delay(600, ct); return new("estimated", 1200, 5000, 5000, 960); };
        var queue = new LibraryReviewQueue(Path.GetDirectoryName(paths[0])!, Path.Combine(root, "Laufstand"), "synthetische-ui", null);
        queue.Analyze = async (track, ct) =>
        {
            await Task.Delay(1200, ct); track.NameVerificationPending = false;
            track.ConfirmedRecording = new(track.Title, track.Artist, track.Seconds, "f3333333-3333-3333-3333-333333333333", 100);
        };
        var panel = new DockPanel { Margin = new Thickness(20) };
        var reviewButton = new Button { Content = "Bibliotheksprüfung öffnen", Style = (Style)Application.Current.FindResource("QuietButton"), Margin = new Thickness(0, 0, 0, 12), HorizontalAlignment = HorizontalAlignment.Left };
        DockPanel.SetDock(reviewButton, Dock.Top); panel.Children.Add(reviewButton); panel.Children.Add(ramp);
        var host = new Window { Title = "MischWerk · isolierte Qualitätsprüfung", Width = 1100, Height = 760, MinWidth = 820, MinHeight = 600,
            Background = (Brush)Application.Current.FindResource("BrandCharcoal"), Foreground = (Brush)Application.Current.FindResource("BrandCream"), FontFamily = new FontFamily("Bahnschrift"), Content = panel };
        var review = new LibraryReviewView(queue) { Visibility = Visibility.Collapsed };
        panel.Children.Remove(ramp);
        var workspace = new Grid(); workspace.Children.Add(ramp); workspace.Children.Add(review); panel.Children.Add(workspace);
        reviewButton.Click += (_, _) => { bool showReview = review.Visibility != Visibility.Visible; review.Visibility = showReview ? Visibility.Visible : Visibility.Collapsed; ramp.Visibility = showReview ? Visibility.Collapsed : Visibility.Visible; };
        host.Closed += (_, _) => { review.Dispose(); ramp.Dispose(); queue.Dispose(); };
        return (host, ramp, queue, paths);
    }
    static void QualityPreview()
    {
        var app = new TestApp { ShutdownMode = ShutdownMode.OnExplicitShutdown };
        SynchronizationContext.SetSynchronizationContext(new DispatcherSynchronizationContext(app.Dispatcher));
        app.Resources.MergedDictionaries.Add(new ResourceDictionary { Source = new Uri("/MischWerk.Musikredaktion;component/Design/Colors.xaml", UriKind.Relative) });
        var setup = QualityUiSetup();
        setup.Host.Loaded += async (_, _) => { await setup.Ramp.RefreshAsync(Path.GetDirectoryName(setup.Files[0])!); await setup.Review.StartAsync(setup.Files); };
        setup.Host.Closed += (_, _) => app.Shutdown(); app.Run(setup.Host);
    }
    static void QualityUiAudit()
    {
        EmbeddedLibraryAudit();
        ScrollableLibraryAudit();
        var (host, ramp, queue, paths) = QualityUiSetup();
        var review = ReviewHost(queue);
        try
        {
            ShowOffscreen(host); RefreshTable(host);
            review.Owner = host;
            Check(Control<TextBlock>(ramp, "AnalysisStatus").Text.Contains("keine Titel"), "Leere Ramp-Ansicht meldet keine angeblich abgeschlossene Analyse");
            Complete(ramp.RefreshAsync(Path.GetDirectoryName(paths[0])!));
            PumpUntil(() => Control<DataGrid>(ramp, "RampGrid").Items.Count > 0, "Ramp-Liste wird nicht sichtbar.");
            Check(Control<TextBlock>(ramp, "AnalysisStatus").Text.Contains("ausgeschaltet"), "Ausgeschaltete Ramp-Automatik zeigt offene Analysen zutreffend an");
            var grid = Control<DataGrid>(ramp, "RampGrid"); grid.SelectedIndex = 0;
            string selected = ((RampRow)grid.SelectedItem).Path;
            ramp.Queue.Reanalyze([selected]);
            PumpUntil(() => ramp.Queue.Rows.Any(row => row.Status.Contains("läuft")), "Kontrollierte Ramp-Analyse startet nicht.");
            var time = Control<TextBox>(ramp, "RampTimeInput"); time.Text = "00:00.700";
            PumpUntil(() => ramp.Queue.Remaining == 0 && Control<TextBlock>(ramp, "AnalysisStatus").Text.Contains("7 Titel offen"), "Ramp-Fortschritt wird nicht aktualisiert.");
            Check(time.Text == "00:00.700", "Ein spätes automatisches Ergebnis überschreibt keine bereits eingegebene manuelle Ramp-Zeit");
            Click(ramp, "SaveRampButton");
            PumpUntil(() => ramp.Queue.Rows.Single(row => row.Path == selected).Ramp?.Origin == "manual", "Manuelle Ramp wird nicht gespeichert.");
            Check(RampFileStore.Read(selected, CancellationToken.None).Ramp?.RampMs == 700, "Ramp-Schaltfläche schreibt die tatsächlich eingegebene Marke in die synthetische MP3");
            using (var decoder = new NAudio.Wave.AudioFileReader(selected))
            {
                var samples = new byte[8192];
                Check(decoder.Read(samples, 0, samples.Length) > 0, "Die Vorhörquelle liefert tatsächlich dekodierte synthetische Audiodaten");
            }
            var nativeOutput = ramp.PlaybackDeviceFactory;
            ramp.PlaybackDeviceFactory = () => throw new IOException("Synthetischer Fehler beim Öffnen der Audioausgabe.");
            Click(ramp, "ListenButton");
            PumpUntil(() => Control<TextBlock>(ramp, "DetailStatus").Text.Contains("nicht wiedergegeben") && Field(ramp, "previewStop") is null,
                "Ein Ausgabefehler wird nicht geordnet abgeschlossen.");
            Check(!Control<Slider>(ramp, "PlaybackPosition").IsEnabled && Field(ramp, "reader") is null && Field(ramp, "previewFile") is null,
                "Ein Ausgabefehler hinterlässt weder aktive Wiedergabe noch offene Vorhördateien");
            ramp.PlaybackDeviceFactory = nativeOutput;
            Control<TextBlock>(ramp, "DetailStatus").Text = "";
            int outputDevices = NAudio.Wave.WaveOut.DeviceCount;
            Console.WriteLine($"Vorhörprobe: {outputDevices} Windows-Ausgabegeräte vorhanden.");
            if (outputDevices == 0)
            {
                Click(ramp, "ListenButton");
                PumpUntil(() => Control<TextBlock>(ramp, "DetailStatus").Text.Contains("nicht wiedergegeben"), "Fehlendes Ausgabegerät wird nicht verständlich gemeldet.");
                Check(!Control<Slider>(ramp, "PlaybackPosition").IsEnabled && Field(ramp, "reader") is null && Field(ramp, "previewFile") is null,
                    "Ohne Ausgabegerät bleibt die Wiedergabe gestoppt und gibt Leser sowie Vorhörkopie frei");
                Evidence("Vorhören", "Physische Audioausgabe", null,
                    "Kein Windows-Ausgabegerät vorhanden. Dekodierung, Fehlerbehandlung, Quellaustausch und Stopp werden mit kontrollierter Audioausgabe geprüft; hörbare Ausgabe bleibt gesondert.");
            }
            else
            {
                Click(ramp, "ListenButton");
                PumpUntil(() => Control<Slider>(ramp, "PlaybackPosition").IsEnabled, "Die native stille Vorhörprobe startet trotz vorhandenem Ausgabegerät nicht.");
                Check(Field(ramp, "reader") is not null, "Ein vorhandenes Windows-Ausgabegerät startet die echte stille Vorhörprobe");
                VisualChildren<Button>(ramp).Single(button => Equals(button.Content, "Stopp")).RaiseEvent(new RoutedEventArgs(Button.ClickEvent));
            }
            var probe = new DecodedAudioProbePlayer();
            ramp.PlaybackDeviceFactory = () => probe;
            Click(ramp, "ListenButton");
            PumpUntil(() => Control<Slider>(ramp, "PlaybackPosition").IsEnabled, "Stille synthetische Vorhörprobe startet nicht.");
            Check(probe.DecodedBytes > 0 && probe.PlaybackState == NAudio.Wave.PlaybackState.Playing,
                "Die kontrollierte Audioausgabe liest tatsächlich aus der privaten dekodierten Vorhörkopie");
            string before = Sha(selected), prepared = selected + ".prepared.mp3"; File.Copy(selected, prepared);
            using (var tags = TagLib.File.Create(prepared)) { tags.Tag.Comment = "Paralleler Abgleich während des Vorhörens"; tags.Save(); }
            Complete(MusicFileAccess.ReplacePreparedAsync(prepared, selected, before, CancellationToken.None));
            Check(Sha(selected) != before && Field(ramp, "reader") is not null, "Aktives Vorhören hält ausschließlich die private Kopie offen und lässt die Quelldatei austauschen");
            VisualChildren<Button>(ramp).Single(button => Equals(button.Content, "Stopp")).RaiseEvent(new RoutedEventArgs(Button.ClickEvent));
            Check(Field(ramp, "reader") is null && Field(ramp, "previewFile") is null, "Stopp gibt Vorhörgerät, Leser und temporäre Kopie frei");
            Render(host, "ramp-qualitätsansicht");

            ShowOffscreen(review); Complete(queue.StartAsync(paths));
            PumpUntil(() => Control<DataGrid>(review, "ResultsGrid").Items.Count > 0, "Die Prüfliste wird nicht sichtbar.");
            Click(review, "PauseButton");
            PumpUntil(() => queue.Paused && !queue.Running, "Bibliotheksprüfung pausiert nicht.");
            Check(queue.Status.Contains("pausiert") && Control<DataGrid>(review, "ResultsGrid").Items.Count > 0, "Die echte Fortschrittsansicht pausiert die Hintergrundrecherche und erhält die Ergebnisliste");
            Control<TextBox>(review, "SearchInput").Text = "Prüftitel 08"; RefreshTable(review);
            Check(Control<DataGrid>(review, "ResultsGrid").Items.Count == 1, "Bibliotheksprüfung filtert ihre Ergebnisse nach Titel ohne Dateien zu verändern");
            Control<TextBox>(review, "SearchInput").Clear();
            foreach (Window window in new[] { host, review })
            {
                foreach (var (width, height) in new[] { (1100d, 760d), (820d, 600d) })
                {
                    window.Width = width; window.Height = height; RefreshTable(window);
                    var controls = PublicControls(window).Where(control => control.IsEnabled).ToArray();
                    Evidence("Qualitätsansichten", window.GetType().Name + $" bei {width:0}", controls.All(control => !Outside(control, window))
                        && controls.All(control => !string.IsNullOrWhiteSpace(UIElementAutomationPeer.CreatePeerForElement(control)?.GetName())),
                        new { Controls = controls.Length, Outside = controls.Where(control => Outside(control, window)).Select(Describe).ToArray() });
                }
            }
            Render(review, "bibliotheksprüfung-qualitätsansicht");
        }
        finally { review.Close(); host.Close(); Complete(queue.StopAsync()); }
    }
}
