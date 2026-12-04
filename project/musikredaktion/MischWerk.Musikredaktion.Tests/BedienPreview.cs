using System.IO;
using System.Text.Json;
using System.Windows;
using System.Windows.Threading;
using MischWerk.Musikredaktion.Services;

internal static partial class Program
{
    static void BedienPreview()
    {
        var app = new TestApp { ShutdownMode = ShutdownMode.OnExplicitShutdown };
        SynchronizationContext.SetSynchronizationContext(new DispatcherSynchronizationContext(app.Dispatcher));
        app.Resources.MergedDictionaries.Add(new ResourceDictionary { Source = new Uri("/MischWerk.Musikredaktion;component/Design/Colors.xaml", UriKind.Relative) });
        var backend = new PreviewBackend();
        string root = Path.Combine(_root, "Bedienprüfung");
        var window = PreviewWindow(backend, "requester", root);
        window.Title = "MischWerk · Bedienprüfung";
        string music = ((MusicFolderSettings)Field(window, "_folderSettings")!).MusicDirectory;
        for (int i = 1; i <= 16; i++) TestAudio(music, "Prüftitel " + i.ToString("00"), "Testgenerator");
        string outside = TestAudio(Path.Combine(root, "Dateiablage"), "Zusätzlicher Titel", "Testgenerator");
        var download = new SyntheticDownloadBackend { InteractiveScenario = true };
        Control<MischWerk.Musikredaktion.Views.MusikDownloadView>(window, "MusikDownloadWorkspaceView").Initialize(Path.Combine(root, "Downloads"), download);
        app.SignOutHandler = current => current.Close();
        File.WriteAllText(TestPaths.BuildPath("bedien-vorschau.json"), JsonSerializer.Serialize(new
        {
            Root = root, OutsideFile = outside,
            SingleUrl = "https://www.youtube.com/watch?v=" + download.FirstId,
            AlbumUrl = "https://www.youtube.com/playlist?list=" + Guid.NewGuid().ToString("N")
        }));
        window.Closed += (_, _) => app.Shutdown();
        app.Run(window);
    }

    static void ClientConfigurationAudit()
    {
        string root = Path.Combine(_root, "Anmeldung-Neuinstallation"), local = Path.Combine(root, "Benutzer", "firebase-config.json"), app = Path.Combine(root, "Programm");
        Directory.CreateDirectory(Path.Combine(app, "Einrichtung"));
        File.WriteAllText(Path.Combine(app, "Einrichtung", "firebase-client.json"), JsonSerializer.Serialize(new FirebaseOptions("synthetisch", "Prüfprojekt", "(default)")));
        Check(FirebaseOptions.LoadForApplication(local, app)?.ProjectId == "Prüfprojekt", "Frische Installation lädt die mitgelieferte Client-Verbindung ohne manuelle Benutzereinrichtung");
        Directory.CreateDirectory(Path.GetDirectoryName(local)!);
        File.WriteAllText(local, JsonSerializer.Serialize(new FirebaseOptions("synthetisch", "Lokale-Auswahl", "(default)")));
        Check(FirebaseOptions.LoadForApplication(local, app)?.ProjectId == "Lokale-Auswahl", "Vorhandene lokale Verbindungseinstellungen behalten Vorrang bei einem Update");
        File.WriteAllText(local, "{}"); bool rejected = false;
        try { FirebaseOptions.LoadForApplication(local, app); } catch (InvalidDataException) { rejected = true; }
        Check(rejected, "Eine unvollständige Verbindung wird ausdrücklich erkannt und nicht als gültige Anmeldung behandelt");
    }

    static void MusicSettingsButtonAudit()
    {
        var backend = new PreviewBackend();
        var window = PreviewWindow(backend, "editor", Path.Combine(_root, "Musikeinstellungen"));
        ShowOffscreen(window);
        PumpUntil(() => window.IsLoaded && window.MusicSync.IsBusy is false && Control<System.Windows.Controls.Button>(window, "ResetMusicFolderButton").IsEnabled, "Musikeinstellungen laden nicht.");
        window.UpdateLayout();
        string[] navigation = ["RequesterNavButton", "InventoryNavButton", "MusikDownloadNavButton", "LibraryReviewNavButton", "AufbereitungNavButton", "MusikSchnittNavButton", "SettingsNavButton"];
        Check(navigation.All(name => VisualChildren<System.Windows.Shapes.Path>(Control<System.Windows.Controls.Button>(window, name))
            .Single() is var icon && Math.Abs(icon.ActualWidth - 16) < .01 && Math.Abs(icon.ActualHeight - 16) < .01), "Alle Navigationssymbole werden tatsächlich als einheitliche 16-mal-16-Pixel-Vektoren dargestellt");
        window.DefaultMusicFolderForReset = Path.Combine(_root, "Musikeinstellungen", "Isolierter-Standard-Musikordner");
        Click(window, "SettingsNavButton");
        Click(window, "ResetMusicFolderButton");
        PumpUntil(() => Control<System.Windows.Controls.TextBox>(window, "MusicFolderPathInput").Text == window.DefaultMusicFolderForReset && window.MusicSync.IsBusy is false,
            "Standardordner-Schaltfläche setzt den Musikordner nicht zurück.");
        Check(Control<MischWerk.Musikredaktion.Views.MusikDownloadView>(window, "MusikDownloadWorkspaceView").MusicFolderPath == window.DefaultMusicFolderForReset
            && Control<MischWerk.Musikredaktion.Views.AufbereitungView>(window, "AufbereitungWorkspaceView").MusicFolderPath == window.DefaultMusicFolderForReset,
            "Standardordner-Schaltfläche stellt die gemeinsame Ablage für Download und Aufbereitung wieder her, hier vollständig isoliert");
        Click(window, "MaximizeButton"); Check(window.WindowState == WindowState.Maximized, "Maximieren-Schaltfläche vergrößert das Fenster");
        Click(window, "MaximizeButton"); Check(window.WindowState == WindowState.Normal, "Wiederherstellen-Schaltfläche stellt die vorherige Fenstergröße wieder her");
        VisualChildren<System.Windows.Controls.Button>(window).Single(b => System.Windows.Automation.AutomationProperties.GetName(b) == "Minimieren")
            .RaiseEvent(new RoutedEventArgs(System.Windows.Controls.Button.ClickEvent));
        Check(window.WindowState == WindowState.Minimized, "Minimieren-Schaltfläche minimiert das Fenster tatsächlich");
        window.WindowState = WindowState.Normal;
        var app = (TestApp)Application.Current; var previous = app.SignOutHandler; bool signedOut = false;
        app.SignOutHandler = current => { signedOut = true; current.Close(); };
        Click(window, "SignOutButton"); Check(signedOut, "Abmelden-Schaltfläche führt den vorgesehenen Abmeldepfad aus");
        app.SignOutHandler = previous;
    }
}
