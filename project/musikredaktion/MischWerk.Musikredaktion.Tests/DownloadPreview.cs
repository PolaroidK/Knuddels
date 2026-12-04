using System.IO;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Threading;
using MischWerk.Musikredaktion;
using MischWerk.Musikredaktion.Services;
using MischWerk.Musikredaktion.Views;

internal static partial class Program
{
    // Reine Layoutvorschau: kein Transport, keine realen Links und keine Mediendateien.
    static void DownloadPreview(bool capture)
    {
        var app = new TestApp { ShutdownMode = ShutdownMode.OnExplicitShutdown };
        SynchronizationContext.SetSynchronizationContext(new DispatcherSynchronizationContext(app.Dispatcher));
        app.Resources.MergedDictionaries.Add(new ResourceDictionary
        { Source = new Uri("/MischWerk.Musikredaktion;component/Design/Colors.xaml", UriKind.Relative) });
        var window = new MainWindow();
        var view = Control<MusikDownloadView>(window, "MusikDownloadWorkspaceView");
        view.MusicFolderPath = MusicFolderSettings.DefaultMusicFolderPath;
        if (!capture)
        {
            window.Loaded += (_, _) => { Click(window, "MusikDownloadNavButton"); AddDownloadPreviewItems(view); };
            window.Closed += (_, _) => app.Shutdown();
            app.Run(window);
            return;
        }
        try
        {
            ShowOffscreen(window);
            Click(window, "MusikDownloadNavButton");
            Render(window, "musikredaktion-download");
            AddDownloadPreviewItems(view);
            Render(window, "musikredaktion-download-beispieltitel");
            window.Width = window.MinWidth; window.Height = window.MinHeight;
            window.UpdateLayout();
            var tabs = Control<TabControl>(view, "DownloadTabs");
            foreach (int tab in new[] { 0, 1 })
            {
                tabs.SelectedIndex = tab; window.UpdateLayout();
                if (HasOuterScroll(view))
                    throw new InvalidOperationException("Die Download-Vorschau darf auch im kleinen Fenster keine vertikal scrollende Arbeitsfläche enthalten.");
                string name = "musikredaktion-download-kompakt-" + tab;
                Render(window, name);
            }
            string output = TestPaths.Screenshots;
            Directory.CreateDirectory(output);
            foreach (string name in new[] { "musikredaktion-download", "musikredaktion-download-beispieltitel" })
                File.Copy(Path.Combine(_root, name + ".png"), Path.Combine(output, name + ".png"), true);
            Console.WriteLine("Download-Vorschau bei normaler und minimaler Fenstergröße gerendert: " + _root);
        }
        finally { window.Close(); app.Shutdown(); }
    }

    static void AddDownloadPreviewItems(MusikDownloadView view) => view.SetPreviewItems([
        new("Sonnenaufgang", "Beispielband", "Pop", "Beispiel · wartet"),
        new("Abendwind", "Testensemble", "House", "Beispiel · wartet"),
        new("Neue Wege", "Demointerpret", "Rock", "Beispiel · wartet"),
        new("Nachts am Meer", "Testgenerator", "", "Beispiel · wartet")]);
}
