using System.Windows;
using System.Windows.Controls;
using Aufbereitung;
using MischWerk.Musikredaktion;
using MischWerk.Musikredaktion.Views;

internal static partial class Program
{
    // Eigener unsichtbarer Testhost für die echte eingebettete Ansicht.
    static Window ReviewHost(LibraryReviewQueue queue)
    {
        var view = new LibraryReviewView(queue);
        var host = new Window { Width = 1100, Height = 720, Content = view, FontFamily = view.FontFamily, Background = view.Background, Foreground = view.Foreground, ShowInTaskbar = false };
        host.Closed += (_, _) => view.Dispose(); return host;
    }
    static void EmbeddedLibraryAudit()
    {
        var main = new MainWindow();
        try
        {
            ShowOffscreen(main); int windows = Application.Current.Windows.Count;
            var reviewButton = Control<Button>(main, "LibraryReviewNavButton");
            var reviewStatus = Control<TextBlock>(main, "LibraryReviewNavStatus");
            var reviewLabel = ((StackPanel)reviewStatus.Parent).Children.OfType<TextBlock>().First();
            reviewStatus.Text = "1 offen"; RefreshTable(main);
            bool hasOpenCount = reviewStatus.IsVisible;
            reviewStatus.Text = ""; RefreshTable(main);
            double labelCenter = reviewLabel.TransformToAncestor(reviewButton).Transform(new Point(0, reviewLabel.ActualHeight / 2)).Y;
            Check(hasOpenCount && reviewStatus.Visibility == Visibility.Collapsed && Math.Abs(labelCenter - reviewButton.ActualHeight / 2) < 1,
                "Bibliotheksnavigation zeigt offene Anzahl und zentriert die Beschriftung ohne Status wie die übrigen Einträge");
            Click(main, "LibraryReviewNavButton");
            PumpUntil(() => Control<LibraryReviewView>(main, "LibraryReviewWorkspaceView").IsVisible, "Die integrierte Bibliotheksprüfung wird nicht sichtbar.");
            var navigation = (StackPanel)Control<Button>(main, "LibraryReviewNavButton").Parent;
            Check(navigation.Children.IndexOf(Control<Button>(main, "MusikDownloadNavButton"))
                    < navigation.Children.IndexOf(Control<Button>(main, "LibraryReviewNavButton"))
                && navigation.Children.IndexOf(Control<Button>(main, "LibraryReviewNavButton"))
                    < navigation.Children.IndexOf(Control<Button>(main, "AufbereitungNavButton"))
                && Application.Current.Windows.Count == windows,
                "Bibliotheksprüfung liegt zwischen Herunterladen und Aufbereitung und öffnet kein zusätzliches Fenster");
            main.Width = 960; main.Height = 560; RefreshTable(main);
            Check(PublicControls(main).Where(control => control.IsEnabled).All(control => !Outside(control, main)),
                "Der neue Bibliotheksbereich und seine Navigation bleiben im kleinen Hauptfenster vollständig bedienbar");
            Render(main, "bibliotheksprüfung-hauptbereich");
        }
        finally { main.Close(); }
    }
}
