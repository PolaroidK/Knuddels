using System.IO;
using System.Reflection;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Media;
using System.Windows.Threading;
using Aufbereitung;
using MischWerk.Musikredaktion;
using MischWerk.Musikredaktion.Models;
using MischWerk.Musikredaktion.Services;
using MischWerk.Musikredaktion.Views;

internal static partial class Program
{
    private static T Control<T>(FrameworkElement owner, string name) where T : class =>
        owner.FindName(name) as T ?? (owner is ContentControl { Content: FrameworkElement content } ? content.FindName(name) as T : null) ?? throw new Exception("Steuerelement fehlt: " + name);

    private static void Click(FrameworkElement owner, string name) => Control<Button>(owner, name).RaiseEvent(new RoutedEventArgs(Button.ClickEvent));

    private static object? Field(object target, string name) => target.GetType().GetField(name, BindingFlags.Instance | BindingFlags.NonPublic)!.GetValue(target);

    private static Task InvokeTask(object target, string method, params object[] args) =>
        (Task)target.GetType().GetMethod(method, BindingFlags.Instance | BindingFlags.NonPublic)!.Invoke(target, args)!;

    private static void PumpUntil(Func<bool> ready, string reason, double seconds = 20)
    {
        var deadline = DateTime.UtcNow.AddSeconds(seconds);
        while (!ready() && DateTime.UtcNow < deadline)
            Dispatcher.CurrentDispatcher.Invoke(() => { }, DispatcherPriority.ApplicationIdle);
        if (!ready()) throw new TimeoutException(reason);
    }

    private static void Complete(Task task)
    {
        PumpUntil(() => task.IsCompleted, "Asynchroner Vorschauvorgang wurde nicht abgeschlossen.", 45);
        task.GetAwaiter().GetResult();
    }

    private static MainWindow PreviewWindow(PreviewBackend backend, string role, string root, double? metadataSeconds = null)
    {
        var folder = Path.Combine(root, role);
        var settings = new MusicFolderSettings(null, null, [])
        { PersistencePath = Path.Combine(folder, "Ordner.json"), MusicFolderPath = Path.Combine(folder, "Musik") };
        var repository = backend.Repository(role, folder);
        var main = new MainWindow(new UserProfile(role, role == "editor" ? UserRole.Editor : UserRole.Requester),
            PreviewBackend.SessionFor(role), repository, backend.Identity(folder), settings);
        main.Title = "VORSCHAU · " + (role == "editor" ? "Redaktion" : "Wunschkonto");
        Control<TextBlock>(main, "ModeBadgeText").Text = "Funktionsvorschau";
        var view = Control<AufbereitungView>(main, "AufbereitungWorkspaceView");
        view.WorkspaceFactory = () => new AufbereitungWorkspace(view.ProcessedFileSubmitter,
            new MusicBrainz(new Handler(_ => Task.FromResult(Json(new { recordings = new[]
            {
                new Dictionary<string, object>
                {
                    ["id"] = "f3333333-3333-3333-3333-333333333333", ["title"] = "Ohne Genre und Jahr",
                    ["artist-credit"] = new[] { new { name = "Testgenerator" } }, ["length"] = (metadataSeconds ?? 200 * 1152.0 / 44100) * 1000,
                    ["score"] = 100, ["first-release-date"] = "1995", ["genres"] = new[] { new { name = "house", count = 4 } },
                }
            } })))), new AppSettings());
        return main;
    }

    private static IEnumerable<T> VisualChildren<T>(DependencyObject root) where T : DependencyObject
    {
        for (var i = 0; i < VisualTreeHelper.GetChildrenCount(root); i++)
        {
            var child = VisualTreeHelper.GetChild(root, i);
            if (child is T found) yield return found;
            foreach (var descendant in VisualChildren<T>(child)) yield return descendant;
        }
    }

    private static void InteractivePreview()
    {
        var app = new TestApp();
        app.Resources.MergedDictionaries.Add(new ResourceDictionary { Source = new Uri("/MischWerk.Musikredaktion;component/Design/Colors.xaml", UriKind.Relative) });
        app.ShutdownMode = ShutdownMode.OnExplicitShutdown;
        var backend = new PreviewBackend();
        var root = Path.Combine(_root, "Interaktive-Vorschau");
        var approved = Path.Combine(root, "Freigabe");
        var testFiles = Path.Combine(root, "Testdateien");
        var file = TestAudio(approved, "Vorschau-Titel", "Testgenerator");
        TestAudio(testFiles, "Ohne Genre und Jahr", "Testgenerator", null, 0);
        TestAudio(testFiles, "Zum Ablegen", "Testgenerator", "Rock", 2001);
        using (var service = backend.Repository("editor", Path.Combine(root, "Vorbereitung")))
        {
            var scan = new MusicLibraryScanner().ScanAsync(approved, null).GetAwaiter().GetResult();
            service.SynchronizeMusicAsync(approved).GetAwaiter().GetResult();
        }
        var controls = new Window
        {
            Title = "MischWerk · isolierte Funktionsvorschau", Width = 620, Height = 250,
            WindowStartupLocation = WindowStartupLocation.CenterScreen, Background = Brushes.Black, Foreground = Brushes.White,
        };
        var panel = new StackPanel { Margin = new Thickness(20) };
        panel.Children.Add(new TextBlock { Text = "Isolierte Funktionsvorschau", FontSize = 22 });
        panel.Children.Add(new TextBlock { Text = "Alle Konten, Cloud-Dateien und Antworten sind simuliert.\nTestdateien liegen unter build/musikredaktion-regression.", Margin = new Thickness(0, 10, 0, 16) });
        var row = new StackPanel { Orientation = Orientation.Horizontal };
        var windows = new Dictionary<string, MainWindow>();
        var trays = new List<TrayService>();
        var exiting = false;
        app.SignOutHandler = window =>
        {
            window.Hide();
            MessageBox.Show(controls, "Die simulierte Sitzung wurde beendet. Über die Vorschau-Steuerung kannst du das Testkonto wieder öffnen.", "Vorschau-Abmeldung");
        };
        foreach (var (label, role) in new[] { ("Verwaltungskonto öffnen", "editor"), ("Benutzerkonto öffnen", "requester") })
        {
            var button = new Button { Content = label, Padding = new Thickness(12), Margin = new Thickness(0, 0, 10, 0) };
            button.Click += (_, _) =>
            {
                if (!windows.TryGetValue(role, out var window))
                {
                    window = PreviewWindow(backend, role, root);
                    windows.Add(role, window);
                    var ownedWindow = window;
                    var allowClose = false;
                    window.Closing += (_, args) => { if (!exiting && !allowClose) { args.Cancel = true; ownedWindow.Hide(); } };
                    var tray = new TrayService(() => { ownedWindow.Show(); ownedWindow.Activate(); },
                        () => { allowClose = true; ownedWindow.Close(); }, true, new MemoryAutostart());
                    trays.Add(tray);
                    window.Closed += (_, _) => { windows.Remove(role); trays.Remove(tray); tray.Dispose(); };
                }
                window.Show(); window.Activate();
            };
            row.Children.Add(button);
        }
        var filesButton = new Button { Content = "Testdateien öffnen", Padding = new Thickness(12) };
        filesButton.Click += (_, _) => System.Diagnostics.Process.Start(new System.Diagnostics.ProcessStartInfo(testFiles) { UseShellExecute = true });
        row.Children.Add(filesButton);
        panel.Children.Add(row); controls.Content = panel;
        controls.Closed += (_, _) =>
        {
            exiting = true;
            foreach (var window in windows.Values.ToArray()) window.Close();
            foreach (var tray in trays) tray.Dispose();
            app.Shutdown();
        };
        File.WriteAllText(Path.Combine(_root, "Vorschau-Pfad.txt"), root);
        app.Run(controls);
    }
}
