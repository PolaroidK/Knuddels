using System.IO;
using System.Net;
using System.Net.Http;
using System.Reflection;
using System.Text;
using System.Text.Json;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Media;
using System.Windows.Media.Imaging;
using System.Windows.Threading;
using Aufbereitung;
using MischWerk.Musikredaktion;
using MischWerk.Musikredaktion.Models;
using MischWerk.Musikredaktion.Services;
using MischWerk.Musikredaktion.Views;

// Echte WPF-Fenster, Dateiablage und anschließende Fensterprüfungen des Gesamtlaufs.
internal static partial class Program
{
    private static void WindowsAndDrops()
    {
        var app = new TestApp();
        SynchronizationContext.SetSynchronizationContext(new DispatcherSynchronizationContext(app.Dispatcher));
        app.Resources.MergedDictionaries.Add(new ResourceDictionary
        { Source = new Uri("/MischWerk.Musikredaktion;component/Design/Colors.xaml", UriKind.Relative) });
        app.ShutdownMode = ShutdownMode.OnExplicitShutdown;
        using var identity = new FirebaseIdentityClient(Options);
        var login = new LoginWindow(identity); login.Show(); login.UpdateLayout();
        Check(login.ActualWidth == 420 && login.ActualHeight < 450, "Anmeldung ist kompakt und hat keine feste leere Höhe");
        Render(login, "anmeldung"); login.Close();
        var notice = new NoticeWindow("Abgleich fehlgeschlagen", "Der Musikbestand konnte nicht vollständig abgeglichen werden.");
        notice.Show(); notice.UpdateLayout();
        Check(notice.ActualWidth == 420 && notice.ActualHeight < 230, "Hinweisdialog passt seine Höhe an den Text an");
        Render(notice, "hinweis"); notice.Close();
        var longNotice = new NoticeWindow("Abgleich fehlgeschlagen", string.Join('\n', Enumerable.Repeat("Firebase: Ein ausführlicher Fehlerhinweis zum Bestandsabgleich.", 100)));
        longNotice.Show(); longNotice.UpdateLayout();
        Check(longNotice.ActualHeight <= SystemParameters.WorkArea.Height && longNotice.FindName("MessageText") is TextBlock { ActualHeight: > 1000 }, "Lange Fehlermeldungen bleiben scrollbar und innerhalb des Bildschirms");
        longNotice.Close();
        var main = new MainWindow(); main.Show(); main.UpdateLayout();
        Check(main.ActualWidth <= 1180 && main.ActualHeight <= 720 && main.MinWidth <= 960, "Hauptfenster startet kleiner und lässt sich weiter verkleinern");
        Render(main, "hauptfenster");
        ((Button)main.FindName("AufbereitungNavButton")).RaiseEvent(new RoutedEventArgs(Button.ClickEvent));
        main.UpdateLayout();
        Render(main, "aufbereitung");
        var view = (AufbereitungView)main.FindName("AufbereitungWorkspaceView");
        var dropFile = Path.Combine(_root, "drop.mp3");
        var frame = new byte[417]; frame[0] = 0xff; frame[1] = 0xfb; frame[2] = 0x90;
        using (var audio = File.Create(dropFile)) for (var index = 0; index < 200; index++) audio.Write(frame);
        using (var tags = TagLib.File.Create(dropFile))
        { tags.GetTag(TagLib.TagTypes.Id3v2, true); tags.Tag.Title = "Testtitel"; tags.Tag.Performers = ["Testinterpret"]; tags.Tag.Genres = ["House"]; tags.Tag.Year = 1995; tags.Save(); }
        var data = new DataObject(DataFormats.FileDrop, new[] { dropFile });
        var constructor = typeof(DragEventArgs).GetConstructors(BindingFlags.Instance | BindingFlags.Public | BindingFlags.NonPublic)
            .Single(candidate => candidate.GetParameters().Length == 5);
        var args = (DragEventArgs)constructor.Invoke([data, DragDropKeyStates.LeftMouseButton, DragDropEffects.Copy, view, new Point(100, 100)]);
        args.RoutedEvent = DragDrop.PreviewDragOverEvent;
        view.RaiseEvent(args);
        Check(args.Handled && args.Effects == DragDropEffects.Copy, "Aufbereitung akzeptiert MP3-Dateien beim Ziehen und fängt DragOver vor dem Hauptfenster ab");
        var dropped = (DragEventArgs)constructor.Invoke([data, DragDropKeyStates.LeftMouseButton, DragDropEffects.Copy, view, new Point(100, 100)]);
        dropped.RoutedEvent = DragDrop.PreviewDropEvent;
        view.RaiseEvent(dropped);
        Check(dropped.Handled, "Drop ist bereits vor dem asynchronen Einlesen abgefangen");
        var workspace = (AufbereitungWorkspace)view.DataContext;
        var deadline = DateTime.UtcNow.AddSeconds(10);
        while (view.IsBusy && DateTime.UtcNow < deadline)
            view.Dispatcher.Invoke(() => { }, DispatcherPriority.ApplicationIdle);
        if (workspace.Tracks.Count != 1 || workspace.Status.StartsWith("Nicht abgeschlossen", StringComparison.Ordinal))
            Console.WriteLine("Drop-Diagnose: " + workspace.Status + " · Zeilen: " + workspace.Tracks.Count);
        Check(workspace.Tracks is [{ Title: "Testtitel", Genre: "House", YearSelection: 1995 }]
            && !workspace.Status.StartsWith("Nicht abgeschlossen", StringComparison.Ordinal), "Abgelegte MP3 erscheint mit ihren Metadaten in der lokalen Aufbereitung");
        PreparationLayoutAudit(main, view);
        Control<DataGrid>(view, "TracksGrid").SelectedIndex = 0;
        Control<Button>(view, "ConfirmMetadataButton").RaiseEvent(new RoutedEventArgs(Button.ClickEvent));
        PumpUntil(() => !view.IsBusy && workspace.Tracks.Single().MetadataReviewed, "Die Bestätigung über die Oberfläche endet nicht.");
        Check(workspace.Tracks.Single().State == "Fertig" && !workspace.Tracks.Single().NameVerificationPending
            && workspace.Tracks.Single().ReleaseYearSource == YearSource.Manual,
            "Der tatsächliche Bestätigungsknopf speichert den ausgewählten Titel dauerhaft als geprüft");
        PumpUntil(() => Control<DataGrid>(view, "TracksGrid").Items.Count == 0, "Geprüfter Titel bleibt in der Arbeitsliste.");
        Check(workspace.WorkTrackCount == 0, "Nach Bestätigung verschwindet der Titel sofort aus der sichtbaren Arbeitsliste");
        BulkPreparationWindowAudit(); ManualMetadataWindowAudit(); PreparationSelectionAudit();
        Render(main, "aufbereitung-mit-titel");
        SchnittWindowAudit(main);
        var invalid = new DataObject(DataFormats.FileDrop, new[] { Path.Combine(_root, "datei.txt") });
        var rejected = (DragEventArgs)constructor.Invoke([invalid, DragDropKeyStates.LeftMouseButton, DragDropEffects.Copy, view, new Point(100, 100)]);
        rejected.RoutedEvent = DragDrop.PreviewDragOverEvent; view.RaiseEvent(rejected);
        Check(rejected.Handled && rejected.Effects == DragDropEffects.None, "Nicht unterstützte Dateien werden beim Ziehen abgewiesen");
        main.Close();
        SharedWindowAudit(app);
        SharedSyncControlsAudit();
        MusicOnlyWindowAudit();
        RealtimeMusicWindowAudit();
        PreparationConfirmationWindowAudit();
        RealtimeRetryWindowAudit();
        ResponsivenessWindowAudit();
        StandardsFolderWindowAudit();
        DownloadWindowAudit();
        MusicSettingsButtonAudit();
        TrayMenuAudit();
        typeof(App).GetMethod("OpenMainWindow", BindingFlags.Instance | BindingFlags.NonPublic)!
            .Invoke(app, [null, null, true, null]);
        var trayWindow = app.MainWindow;
        trayWindow.Close();
        Check(!trayWindow.IsVisible && trayWindow.IsLoaded, "X blendet das Hauptfenster aus und lässt die App im Tray weiterlaufen");
        trayWindow.Show();
        Check(trayWindow.IsVisible, "Das ausgeblendete Tray-Fenster kann wieder geöffnet werden");
        typeof(App).GetField("_allowClose", BindingFlags.Instance | BindingFlags.NonPublic)!.SetValue(app, true);
        app.Shutdown();
    }
}
