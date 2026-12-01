using System.IO;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Threading;
using MischWerk.Musikredaktion;
using MischWerk.Musikredaktion.Services;
using MischWerk.Musikredaktion.Views;

internal static partial class Program
{
    sealed class SyncNoticeCloser(DispatcherTimer timer) : IDisposable { public void Dispose() => timer.Stop(); }
    static IDisposable CloseSyncNotices(MainWindow window)
    {
        var timer = new DispatcherTimer { Interval = TimeSpan.FromMilliseconds(20) };
        timer.Tick += (_, _) => { foreach (var notice in Application.Current.Windows.OfType<NoticeWindow>().Where(item => item.Owner == window).ToArray()) notice.Close(); };
        timer.Start(); return new SyncNoticeCloser(timer);
    }
    static void WaitForMusicSync(MainWindow window) => PumpUntil(() => window.MusicSync.IsBusy is false && Field(window, "_isInitializing") is false,
        "Der Musikabgleich beendet seinen Lauf nicht.");

    static void SharedSyncControlsAudit()
    {
        FastSelectionWindowAudit();
        PersistentIssuesWindowAudit();
        SafePauseWindowAudit();
        PausedSelectionWindowAudit();
    }

    static void FastSelectionWindowAudit()
    {
        string root = Path.Combine(_root, "Schnelle-Titelauswahl"), source = Path.Combine(root, "Quelle");
        var backend = new PreviewBackend();
        TestAudio(source, "Gezielt wiederholen", "Testgenerator"); TestAudio(source, "Gesperrter Nachbar", "Testgenerator");
        using (var publisher = backend.Repository("editor", Path.Combine(root, "Quellprofil"))) Complete(publisher.SynchronizeMusicAsync(source));
        var window = PreviewWindow(backend, "future", Path.Combine(root, "Empfangsprofil"));
        ShowOffscreen(window); WaitForMusicSync(window);
        try
        {
            string folder = ((MusicFolderSettings)Field(window, "_folderSettings")!).MusicDirectory;
            string selected = Directory.GetFiles(folder, "Gezielt*.mp3").Single(), neighbor = Directory.GetFiles(folder, "Gesperrter*.mp3").Single();
            string selectedHash = Sha(selected), neighborHash = Sha(neighbor);
            File.Move(selected, Path.Combine(root, "Bewusst entfernt.mp3"));
            Complete(InvokeTask(window, "RefreshCloudDataAsync"));
            Click(window, "InventoryNavButton"); window.UpdateLayout();
            var box = VisualChildren<CheckBox>(Control<DataGrid>(window, "InventoryGrid")).Single(item => item.DataContext is MischWerk.Musikredaktion.Models.MusicEntry { Title: "Gezielt wiederholen" });
            box.IsChecked = true;
            using (var locked = new FileStream(neighbor, FileMode.Open, FileAccess.Read, FileShare.None))
            using (var timer = CloseSyncNotices(window))
            {
                Click(window, "MissingTitlesDownloadButton"); WaitForMusicSync(window);
                Check(File.Exists(selected) && Sha(selected) == selectedHash && Control<TextBlock>(window, "ConnectionBadgeText").Text == "Synchronisiert",
                    "Ein ausgewählter Download funktioniert bei vollständig gesperrtem unverändertem Nachbartitel ohne Vollprüfung");
            }
            Check(Sha(neighbor) == neighborHash, "Der schnelle Auswahlweg erhält alle Bytes des unveränderten Nachbartitels");
            window.Width = window.MinWidth; window.Height = window.MinHeight; window.UpdateLayout();
            foreach (string name in new[] { "PauseMusicSyncButton", "StopMusicSyncButton", "MusicSyncIssuesButton" })
            {
                var button = Control<Button>(window, name); var edge = button.TranslatePoint(new Point(button.ActualWidth, button.ActualHeight), window);
                Check(edge.X <= window.ActualWidth && edge.Y <= window.ActualHeight && button.ActualHeight > 0,
                    "Abgleichsteuerung bleibt bei minimaler Fenstergröße vollständig erreichbar: " + name);
            }
            Render(window, "musikredaktion-abgleichsteuerung");
        }
        finally { window.Close(); }
    }

    static void PersistentIssuesWindowAudit()
    {
        string root = Path.Combine(_root, "Dauerhafte-Fehlerübersicht"), source = Path.Combine(root, "Quelle"), profileRoot = Path.Combine(root, "Empfangsprofil");
        var backend = new PreviewBackend();
        for (int i = 0; i < 3; i++) TestAudio(source, "Fehlerübersicht " + i, "Testgenerator");
        using (var publisher = backend.Repository("editor", Path.Combine(root, "Quellprofil"))) Complete(publisher.SynchronizeMusicAsync(source));
        var window = PreviewWindow(backend, "future", profileRoot);
        ShowOffscreen(window); WaitForMusicSync(window);
        string folder = ((MusicFolderSettings)Field(window, "_folderSettings")!).MusicDirectory;
        string outside = Path.Combine(root, "Bewusst entfernt"); Directory.CreateDirectory(outside);
        foreach (string file in Directory.GetFiles(folder, "*.mp3")) File.Move(file, Path.Combine(outside, Path.GetFileName(file)));
        Complete(InvokeTask(window, "RefreshCloudDataAsync"));
        backend.CorruptDownloads = true;
        Click(window, "InventoryNavButton"); window.UpdateLayout();
        var all = Control<CheckBox>(window, "SelectAllDownloadsCheckBox"); all.IsChecked = true; all.RaiseEvent(new RoutedEventArgs(CheckBox.ClickEvent));
        using (var timer = CloseSyncNotices(window)) { Click(window, "MissingTitlesDownloadButton"); WaitForMusicSync(window); }
        Click(window, "PauseMusicSyncButton"); Complete(window.MusicSync.PersistStateAsync());
        Click(window, "MusicSyncIssuesButton");
        var issues = window.OpenMusicSyncIssues!;
        Check(Control<DataGrid>(issues, "IssuesGrid").Items.Count == 3 && !Control<Button>(issues, "RetrySelectedButton").IsEnabled,
            "Die erreichbare Fehlerübersicht zeigt alle drei fehlgeschlagenen Titel mit eigener Ursache und verlangt eine konkrete Wiederholauswahl");
        Control<DataGrid>(issues, "IssuesGrid").SelectedIndex = 0;
        Check(Control<TextBox>(issues, "IssueDetailText").Text.Contains("Prüfsumme") && Control<Button>(issues, "RetrySelectedButton").IsEnabled,
            "Die vollständige Ursache und der Dateiname sind lesbar und die ausgewählte Wiederholung wird bedienbar");
        Render(issues, "musikredaktion-offene-abgleiche");
        window.Close();
        window = PreviewWindow(backend, "future", profileRoot); ShowOffscreen(window); WaitForMusicSync(window);
        try
        {
            Check(window.MusicSync.Suspended is true && Directory.GetFiles(folder, "*.mp3").Length == 0,
                "Ein Neustart erhält die ausdrückliche Pause und beginnt keine wartenden Downloads");
            Click(window, "MusicSyncIssuesButton"); issues = window.OpenMusicSyncIssues!;
            Check(Control<DataGrid>(issues, "IssuesGrid").Items.Count == 3, "Die vollständige Fehlerübersicht bleibt nach einem Neustart erhalten");
            backend.CorruptDownloads = false;
            Control<DataGrid>(issues, "IssuesGrid").SelectedIndex = 0;
            Click(issues, "RetrySelectedButton");
            PumpUntil(() => Directory.GetFiles(folder, "*.mp3").Length == 1 && window.MusicSync.IsBusy is false, "Die gezielte Wiederholung aus der Fehlerübersicht endet nicht.");
            Check(Control<DataGrid>(issues, "IssuesGrid").Items.Count == 2 && Directory.GetFiles(folder, "*.mp3").Length == 1,
                "Wiederholen erledigt nur den ausgewählten Titel und erhält die beiden anderen offenen Fehler");
            Complete(InvokeTask(window, "RefreshCloudDataAsync"));
            Check(Control<DataGrid>(issues, "IssuesGrid").Items.Count == 2 && Control<TextBlock>(window, "ConnectionBadgeText").Text == "Teilweise synchronisiert",
                "Ein gewöhnlicher Hintergrundabgleich erklärt ungewählte fehlende Titel nicht fälschlich für erledigt");
            MusicQuietPeriod(5.5);
            Check(Directory.GetFiles(folder, "*.mp3").Length == 1 && window.MusicSync.RetryNeeded is false,
                "Nach gezieltem Erfolg lädt kein veralteter Wiederholungstimer ungewählte Titel zurück");
            Click(issues, "RetryAllButton");
            PumpUntil(() => Directory.GetFiles(folder, "*.mp3").Length == 3 && window.MusicSync.IsBusy is false, "Die übrigen Fehler werden nicht abgeschlossen.");
            Check(Control<DataGrid>(issues, "IssuesGrid").Items.Count == 0 && !Control<Button>(issues, "RetryAllButton").IsEnabled,
                "Alle wiederholen schließt die übrigen Titel ab und hinterlässt eine leere, konsistente Fehlerübersicht");
        }
        finally { window.Close(); }
    }

    static void SafePauseWindowAudit()
    {
        string root = Path.Combine(_root, "Pause-und-Abbruch-im-Fenster"), source = Path.Combine(root, "Quelle"), profileRoot = Path.Combine(root, "Empfangsprofil");
        var backend = new PreviewBackend();
        for (int i = 0; i < 6; i++)
        { string file = TestAudio(source, "Pausentitel " + i, "Testgenerator", "Soul", 1987); AddManualTestRamp(file); }
        using (var publisher = backend.Repository("editor", Path.Combine(root, "Quellprofil"))) Complete(publisher.SynchronizeMusicAsync(source));
        var release = new TaskCompletionSource(TaskCreationOptions.RunContinuationsAsynchronously);
        int started = 0;
        backend.BeforeStorageTransfer = _ => { Interlocked.Increment(ref started); return release.Task; };
        var window = PreviewWindow(backend, "future", profileRoot); ShowOffscreen(window);
        PumpUntil(() => started == 3, "Drei parallele Downloads werden nicht gestartet.");
        string folder = ((MusicFolderSettings)Field(window, "_folderSettings")!).MusicDirectory;
        Click(window, "PauseMusicSyncButton");
        Check(Control<TextBlock>(window, "MusicSyncControlText").Text.Contains("sicher abgeschlossen"), "Pause benennt den sicheren Abschluss der noch laufenden Titel");
        release.TrySetResult(); WaitForMusicSync(window);
        Check(Directory.GetFiles(folder, "*.mp3").Length == 3 && window.MusicSync.Suspended is true
            && Control<TextBlock>(window, "ConnectionBadgeText").Text == "Abgleich angehalten",
            "Die echte Pause beendet die drei laufenden Titel vollständig und hält die übrigen an");
        Complete(window.MusicSync.PersistStateAsync());
        var hashes = Directory.GetFiles(folder, "*.mp3").ToDictionary(file => Path.GetFileName(file)!, Sha);
        window.Close();
        backend.BeforeStorageTransfer = null;
        window = PreviewWindow(backend, "future", profileRoot); ShowOffscreen(window); WaitForMusicSync(window);
        try
        {
            Check(Directory.GetFiles(folder, "*.mp3").Length == 3 && window.MusicSync.Suspended is true,
                "Auch nach Fensterschluss und Neustart bleiben Pause und die drei vollständigen Titel erhalten");
            Click(window, "ResumeMusicSyncButton");
            PumpUntil(() => Directory.GetFiles(folder, "*.mp3").Length == 6 && window.MusicSync.IsBusy is false, "Fortsetzen holt die übrigen Titel nicht zurück.");
            Check(hashes.All(pair => Sha(Path.Combine(folder, pair.Key!)) == pair.Value), "Fortsetzen verändert keine bereits abgeschlossene Datei");
            foreach (string file in Directory.GetFiles(folder, "*.mp3"))
                Check(RampFileStore.Read(file, CancellationToken.None).Ramp is { Origin: "manual", RampMs: 500 }, "Auch nach UI-Pause und Fortsetzen ist die manuelle Ramp vorhanden");
            var settings = (MusicFolderSettings)Field(window, "_folderSettings")!; settings.Save();
            string settingsHash = Sha(settings.PersistencePath!);
            string sessionPath = Path.Combine(profileRoot, "future", "session.bin");
            new FirebaseSessionStore(sessionPath).Save(PreviewBackend.Configuration, PreviewBackend.SessionFor("future"));
            string sessionHash = Sha(sessionPath);
            string removed = Path.Combine(root, "Bewusst erneut entfernt"); Directory.CreateDirectory(removed);
            foreach (string file in Directory.GetFiles(folder, "*.mp3")) File.Move(file, Path.Combine(removed, Path.GetFileName(file)));
            Complete(InvokeTask(window, "RefreshCloudDataAsync"));
            release = new(TaskCreationOptions.RunContinuationsAsynchronously); started = 0;
            backend.BeforeStorageTransfer = _ => { Interlocked.Increment(ref started); return release.Task; };
            Click(window, "InventoryNavButton"); window.UpdateLayout();
            var all = Control<CheckBox>(window, "SelectAllDownloadsCheckBox"); all.IsChecked = true; all.RaiseEvent(new RoutedEventArgs(CheckBox.ClickEvent));
            Click(window, "MissingTitlesDownloadButton");
            PumpUntil(() => started == 3, "Die erneut gewählten Downloads starten nicht.");
            Click(window, "StopMusicSyncButton"); Complete(window.MusicSync.PersistStateAsync());
            release.TrySetResult(); WaitForMusicSync(window); backend.BeforeStorageTransfer = null;
            Check(window.MusicSync.Suspended is true && window.MusicSync.RestoreMissingPending is false
                && window.MusicSync.PendingDownloadIds.Count == 0,
                "Abbrechen hält den Abgleich an und verwirft nur offene Übertragungswünsche");
            MusicQuietPeriod(5.5);
            Check(Directory.GetFiles(folder, "*.mp3").Length == 3 && started == 3
                && !Directory.EnumerateFiles(folder, "*.mischwerk-tmp", SearchOption.AllDirectories).Any(),
                "Abbrechen während der Übertragung schließt nur laufende Titel ab und beginnt auch später keine verworfenen Downloads");
            using (var timer = CloseSyncNotices(window)) { Click(window, "ScanLibraryButton"); WaitForMusicSync(window); }
            Click(window, "PauseMusicSyncButton"); Complete(window.MusicSync.PersistStateAsync());
            backend.SetMusicAccess("future", false, false, false);
            string privatelyEdited = Directory.GetFiles(folder, "*.mp3").First();
            DateTime priorTime = File.GetLastWriteTimeUtc(privatelyEdited);
            using (var tags = TagLib.File.Create(privatelyEdited)) { tags.Tag.Performers = ["Private Bearbeitung"]; tags.Save(); }
            File.SetLastWriteTimeUtc(privatelyEdited, priorTime); string privateHash = Sha(privatelyEdited);
            MusicQuietPeriod(.3);
            string sharedSource = Path.Combine(source, Path.GetFileName(privatelyEdited));
            using (var tags = TagLib.File.Create(sharedSource)) { tags.Tag.Genres = ["Funk"]; tags.Tag.Year = 1990; tags.Save(); }
            using (var publisher = backend.Repository("editor", Path.Combine(root, "Quellprofil"))) Complete(publisher.SynchronizeMusicAsync(source));
            Click(window, "ResumeMusicSyncButton"); WaitForMusicSync(window);
            Check(Sha(privatelyEdited) == privateHash && Directory.GetFiles(folder, "*.mp3").Length == 6,
                "Fortsetzen berücksichtigt während der Pause gemeldete lokale Änderungen auch bei erhaltenem Dateidatum und schützt sie vor neuen Cloud-Tags");
            Check(Sha(settings.PersistencePath!) == settingsHash && Sha(sessionPath) == sessionHash && Directory.GetFiles(folder, "*.mp3").Length == 6,
                "Pause, Fortsetzen und Abbrechen erhalten Ordnereinstellungen, verschlüsselte Anmeldung und sämtliche Musikdateien");
        }
        finally { window.Close(); }
    }

    static void PausedSelectionWindowAudit()
    {
        string root = Path.Combine(_root, "Neue-Auswahl-nach-Vollprüfungspause"), source = Path.Combine(root, "Quelle");
        var backend = new PreviewBackend();
        for (int i = 0; i < 6; i++) TestAudio(source, "Auswahl nach Pause " + i, "Testgenerator");
        using (var publisher = backend.Repository("editor", Path.Combine(root, "Quellprofil"))) Complete(publisher.SynchronizeMusicAsync(source));
        var window = PreviewWindow(backend, "future", Path.Combine(root, "Empfangsprofil")); ShowOffscreen(window); WaitForMusicSync(window);
        try
        {
            string folder = ((MusicFolderSettings)Field(window, "_folderSettings")!).MusicDirectory;
            string outside = Path.Combine(root, "Bewusst entfernt"); Directory.CreateDirectory(outside);
            foreach (string file in Directory.GetFiles(folder, "*.mp3")) File.Move(file, Path.Combine(outside, Path.GetFileName(file)));
            Complete(InvokeTask(window, "RefreshCloudDataAsync"));
            int started = 0; var release = new TaskCompletionSource(TaskCreationOptions.RunContinuationsAsynchronously);
            backend.BeforeStorageTransfer = _ => { Interlocked.Increment(ref started); return release.Task; };
            Click(window, "ScanLibraryButton"); PumpUntil(() => started == 3, "Die ausdrückliche Vollprüfung startet nicht.");
            Click(window, "PauseMusicSyncButton"); release.TrySetResult(); WaitForMusicSync(window);
            Check(Directory.GetFiles(folder, "*.mp3").Length == 3 && window.MusicSync.RestoreMissingPending is true,
                "Eine pausierte Vollprüfung erhält ihren ausdrücklichen Wiederherstellungsauftrag");
            backend.BeforeStorageTransfer = null;
            Click(window, "InventoryNavButton"); window.UpdateLayout();
            var box = VisualChildren<CheckBox>(Control<DataGrid>(window, "InventoryGrid")).First(item => item.DataContext is MischWerk.Musikredaktion.Models.MusicEntry entry
                && !File.Exists(Path.Combine(folder, entry.DownloadFileName)));
            box.IsChecked = true;
            using (var locked = new FileStream(Directory.GetFiles(folder, "*.mp3").First(), FileMode.Open, FileAccess.Read, FileShare.None))
            using (var timer = CloseSyncNotices(window))
            { Click(window, "MissingTitlesDownloadButton"); WaitForMusicSync(window); }
            Check(Directory.GetFiles(folder, "*.mp3").Length == 4 && window.MusicSync.RestoreMissingPending is false && window.MusicSync.VerifyContentPending is false,
                "Eine neue Einzelauswahl ersetzt den pausierten Vollauftrag und lädt nur diesen Titel ohne erneute Nachbarprüfung");
        }
        finally { window.Close(); }
    }
}
