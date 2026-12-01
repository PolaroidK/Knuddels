using System.IO;
using System.Windows;
using System.Windows.Threading;
using Aufbereitung;
using MischWerk.Musikredaktion.Models;
using MischWerk.Musikredaktion.Views;
using MischWerk.MusikDownload;

internal static partial class Program
{
    private static string AudioFixture
    {
        get
        {
            var path = Path.Combine(AppContext.BaseDirectory, "Fixtures", "testton.mp3");
            return File.Exists(path) ? path : throw new FileNotFoundException("Der versionierte synthetische Testton fehlt.", path);
        }
    }

    private static void ShowOffscreen(Window window)
    {
        window.ShowActivated = false;
        window.ShowInTaskbar = false;
        window.WindowStartupLocation = WindowStartupLocation.Manual;
        window.Left = -30000;
        window.Top = -30000;
        window.Show();
    }

    private static void CaptureScreenshots()
    {
        var output = TestPaths.Screenshots;
        var app = new TestApp { ShutdownMode = ShutdownMode.OnExplicitShutdown };
        SynchronizationContext.SetSynchronizationContext(new DispatcherSynchronizationContext(app.Dispatcher));
        app.Resources.MergedDictionaries.Add(new ResourceDictionary
        { Source = new Uri("/MischWerk.Musikredaktion;component/Design/Colors.xaml", UriKind.Relative) });
        var backend = new PreviewBackend();
        using (var service = backend.Repository("editor", Path.Combine(_root, "Vorbereitung")))
        {
            string shared = Path.Combine(_root, "Bild-Freigabe");
            foreach (var (title, artist, location) in new[]
            {
                ("Sonnenaufgang", "Beispielband", StorageLocation.MusicLibrary),
                ("Abendwind", "Testensemble", StorageLocation.AutoDj),
                ("Neue Wege", "Demointerpret", StorageLocation.MusicLibraryAndAutoDj),
            })
                TestAudio(shared, title, artist);
            Complete(service.SynchronizeMusicAsync(shared));
        }
        using var tone = TagLib.File.Create(AudioFixture);
        var window = PreviewWindow(backend, "requester", Path.Combine(_root, "Bildprofil"), tone.Properties.Duration.TotalSeconds);
        try
        {
            ShowOffscreen(window);
            PumpUntil(() => window.IsLoaded && window.MusicSync.IsBusy is false, "Screenshot-Vorschau lädt nicht.");
            Render(window, "musikredaktion-beispieltitel");
            Click(window, "AufbereitungNavButton");
            var view = Control<AufbereitungView>(window, "AufbereitungWorkspaceView");
            Complete(view.InitializeAsync());
            var file = AudioCopy(AudioFixture, Path.Combine(_root, "Bilddaten"), "Ohne Genre und Jahr");
            using (var tags = TagLib.File.Create(file)) { tags.Tag.Genres = []; tags.Tag.Year = 0; tags.Save(); }
            var workspace = (AufbereitungWorkspace)view.DataContext;
            PumpUntil(() => !workspace.IsBusy, "Die automatische Musikordner-Auswahl endet nicht.");
            var preparationImport = MischWerk.Musikredaktion.Services.MusicFolderImport.ImportAsync([file], view.MusicFolderPath);
            Complete(preparationImport);
            workspace.Tracks.Clear();
            Complete(workspace.AddAsync(preparationImport.GetAwaiter().GetResult()));
            Complete(workspace.CleanAsync());
            PumpUntil(() => VisualChildren<System.Windows.Controls.TextBlock>(view).Any(text => text.Text == "Fertig"),
                "Der abgeschlossene Bearbeitungsstand erscheint nicht in der Oberfläche.");
            Check(workspace.Tracks.Single().Completed && workspace.Tracks.Single().YearSelection == 1995,
                "Screenshot zeigt eine tatsächlich bereinigte synthetische MP3 mit bestätigten Metadaten");
            Render(window, "musikredaktion-aufbereitung");
            Click(window, "MusikSchnittNavButton");
            var cutView = Control<MusikSchnittView>(window, "MusikSchnittWorkspaceView");
            var audio = new MischWerk.MusikSchnitt.AudioEngine(MischWerk.MusikSchnitt.SchnittWorkspace.AssetDirectory);
            string boundary = Path.Combine(_root, "Randprobe.mp3");
            Complete(audio.RunAsync(["-v", "error", "-f", "lavfi", "-i", "anullsrc=r=44100:cl=mono:d=0.8", "-f", "lavfi", "-i", "sine=frequency=440:duration=5:sample_rate=44100", "-f", "lavfi", "-i", "anullsrc=r=44100:cl=mono:d=1.2", "-filter_complex", "[0:a][1:a][2:a]concat=n=3:v=0:a=1[out]", "-map", "[out]", "-codec:a", "libmp3lame", "-q:a", "0", boundary]));
            PumpUntil(() => !cutView.Workspace.IsBusy, "Die automatische Schnittliste lädt nicht.");
            var cutImport = MischWerk.Musikredaktion.Services.MusicFolderImport.ImportAsync([boundary], cutView.MusicFolderPath);
            Complete(cutImport);
            cutView.Workspace.Remove(cutView.Workspace.Tracks.ToArray());
            Complete(cutView.Workspace.AddAsync(cutImport.GetAwaiter().GetResult()));
            Complete(cutView.Workspace.AnalyzeAsync(cutView.Workspace.Tracks.ToArray()));
            Control<System.Windows.Controls.DataGrid>(cutView, "TracksGrid").SelectedIndex = 0;
            foreach (var cut in cutView.Workspace.Tracks.Single().Suggestions) cut.Enabled = true;
            Check(cutView.Workspace.Tracks.Single().Suggestions.Count == 2, "Schnitt-Screenshot zeigt tatsächlich analysierte stille Ränder eines synthetischen Testtons");
            Render(window, "musikredaktion-musikschnitt");
            Click(window, "MusikDownloadNavButton");
            var downloadView = Control<MusikDownloadView>(window, "MusikDownloadWorkspaceView");
            Render(window, "musikredaktion-download");
            foreach (var (title, artist, genre) in new[]
            {
                ("Sonnenaufgang", "Beispielband", "Pop"), ("Abendwind", "Testensemble", "House"),
                ("Neue Wege", "Demointerpret", "Rock"), ("Nachts am Meer", "Testgenerator", "")
            })
            {
                var metadata = new MusicMetadata("fixture0001", title, artist, genre);
                downloadView.Workspace!.Jobs.Add(new DownloadJob(new SavedQueueItem(Guid.NewGuid(),
                    new DownloadRequest("https://example.invalid/synthetische-musik", downloadView.MusicFolderPath, Music: metadata),
                    title, QueueItemState.Pending)));
            }
            Render(window, "musikredaktion-download-beispieltitel");
            Click(window, "InventoryNavButton"); window.UpdateLayout();
            var firstChoice = VisualChildren<System.Windows.Controls.CheckBox>(Control<System.Windows.Controls.DataGrid>(window, "InventoryGrid")).First();
            firstChoice.IsChecked = true;
            Render(window, "musikredaktion-titelauswahl");
            Click(window, "SettingsNavButton");
            Render(window, "musikredaktion-einstellungen");
            SharedSyncControlsAudit();
            // Erst nach allen erfolgreichen Aufnahmen die versionierten Bilder ersetzen.
            Directory.CreateDirectory(output);
            foreach (var name in new[] { "musikredaktion-beispieltitel", "musikredaktion-aufbereitung", "musikredaktion-musikschnitt", "musikredaktion-download", "musikredaktion-download-beispieltitel", "musikredaktion-titelauswahl", "musikredaktion-einstellungen", "musikredaktion-offene-abgleiche" })
            {
                string target = Path.Combine(output, name + ".png");
                if (File.Exists(target)) Microsoft.VisualBasic.FileIO.FileSystem.DeleteFile(target,
                    Microsoft.VisualBasic.FileIO.UIOption.OnlyErrorDialogs, Microsoft.VisualBasic.FileIO.RecycleOption.SendToRecycleBin);
                File.Copy(Path.Combine(_root, name + ".png"), target);
            }
            Console.WriteLine("Screenshots aktualisiert: " + output);
        }
        finally { window.Close(); app.Shutdown(); }
    }
}
