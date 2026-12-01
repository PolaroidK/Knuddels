using System.IO;
using System.Text.Json;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Input;
using System.Windows.Threading;
using MischWerk.MusikDownload;
using MischWerk.Musikredaktion;
using MischWerk.Musikredaktion.Views;

internal static partial class Program
{
    static void DownloadMetadataAcceptanceAudit()
    {
        // Vom Nutzer genannter Fall: nur Metadaten, kein Abruf dieses Videos im normalen Testlauf.
        var remix = MusicMetadataPolicy.Read(JsonSerializer.SerializeToElement(new
        {
            id = "qEE17TDeE50", title = "Taylor Swift - patient zero (gravagerz remix)",
            categories = new[] { "Entertainment" }, channel = "Gravagerz", is_live = false
        }));
        Check(remix.Artist == "Taylor Swift" && remix.Title == "patient zero (gravagerz remix)",
            "Der gemeldete Remix wird trotz Entertainment-Kategorie und fehlender Song-Tags mit erhaltenem Fassungsnamen angenommen");
        foreach (var categories in new[] { Array.Empty<string>(), new[] { "Gaming" }, new[] { "Entertainment" } })
        {
            var open = MusicMetadataPolicy.Read(JsonSerializer.SerializeToElement(new { id = "fixture0001", title = "Gewünschter Titel", channel = "Beliebiger Uploadkanal", categories }));
            Check(open.Title == "Gewünschter Titel" && open.Artist.Length == 0,
                "Ausgewählte Videos werden ohne Kategorie- oder Song-Tag-Sperre angenommen; unklare Interpreten bleiben offen: " + string.Join(',', categories));
        }
        bool liveRejected = false;
        try { MusicMetadataPolicy.Read(JsonSerializer.SerializeToElement(new { id = "fixture0001", title = "Laufender Stream", is_live = true })); }
        catch (DownloadException) { liveRejected = true; }
        Check(liveRejected, "Die technische Grenze für laufende Livestreams bleibt trotz aufgehobenem Kategoriefilter erhalten");
    }

    static void DownloadStartBoundaryAudit()
    {
        var backend = new SyntheticDownloadBackend();
        string root = Path.Combine(_root, "Ausdrücklicher-Downloadstart");
        using var queue = new DownloadWorkspace(backend, Path.Combine(root, "Profil"), Path.Combine(root, "Musik"));
        var release = new TaskCompletionSource(TaskCreationOptions.RunContinuationsAsynchronously);
        backend.TransferGate = release.Task;
        Complete(queue.AddSourceAsync("https://youtu.be/" + backend.FirstId));
        queue.Resume(); PumpUntil(() => queue.IsRunning, "Die explizit gestartete Warteschlange läuft nicht.");
        Complete(queue.AddSourceAsync("https://youtu.be/" + backend.SecondId));
        Check(queue.Jobs.Last().State == QueueItemState.Pending && backend.Transfers == 0,
            "Während eines laufenden Downloads neu hinzugefügte Titel bleiben zunächst in der Liste");
        release.TrySetResult(); Complete(queue.WaitForIdleAsync());
        Check(backend.Transfers == 1 && queue.Jobs.First().State == QueueItemState.Completed && queue.Jobs.Last().State == QueueItemState.Pending,
            "Der vorherige Start gilt ausschließlich für die damals vorhandenen Aufträge; neue Titel starten nicht automatisch mit");
        queue.RemoveJobs([queue.Jobs.First()]);
        queue.Resume(); Complete(queue.WaitForIdleAsync());
        Check(backend.Transfers == 2 && queue.Jobs.Single().State == QueueItemState.Completed,
            "Erst ein weiterer ausdrücklicher Start lädt den neu hinzugefügten Titel");
        var file = queue.Jobs.Single().Result!.OutputFile;
        string hash = Sha(file);
        queue.RemoveJobs(queue.Jobs.ToArray());
        Check(queue.Jobs.Count == 0 && File.Exists(file) && Sha(file) == hash,
            "Auswahl entfernen entfernt ausschließlich Aufträge und erhält die heruntergeladene Musik bytegleich");
        Complete(queue.AddSourceAsync("https://youtu.be/" + backend.RejectedId));
        Check(queue.Jobs.Single().State == QueueItemState.Pending && backend.Transfers == 2,
            "Auch ein Link ohne lesbare Titelvorschau bleibt bis zum ausdrücklichen Start in der Liste");
    }

    static void DownloadLinksDialogAudit(MainWindow window)
    {
        var view = Control<MusikDownloadView>(window, "MusikDownloadWorkspaceView");
        var input = Control<TextBox>(view, "UrlInput");
        Check(!input.AcceptsReturn && input.VerticalContentAlignment == VerticalAlignment.Center,
            "Das normale Linkfeld ist einzeilig und vertikal zentriert");
        int before = view.Workspace!.Jobs.Count;
        string first = "https://youtu.be/" + SyntheticDownloadId(), second = "https://youtu.be/" + SyntheticDownloadId();
        window.Dispatcher.BeginInvoke(DispatcherPriority.Background, new Action(() =>
        {
            var dialog = Application.Current.Windows.OfType<DownloadLinksWindow>().Single();
            Click(dialog, "AcceptLinksButton");
            Check(dialog.IsVisible && Control<TextBlock>(dialog, "ValidationText").Text.Length > 0,
                "Das Mehrfachlinkfenster erklärt eine leere Eingabe und bleibt zur Korrektur geöffnet");
            Control<TextBox>(dialog, "LinksInput").Text = first + Environment.NewLine + second;
            Render(dialog, "download-mehrere-links");
            Click(dialog, "AcceptLinksButton");
        }));
        input.Clear();
        input.RaiseEvent(new MouseButtonEventArgs(Mouse.PrimaryDevice, Environment.TickCount, MouseButton.Left) { RoutedEvent = System.Windows.Controls.Control.PreviewMouseDoubleClickEvent });
        PumpUntil(() => !view.Workspace.IsInspecting && view.Workspace.Jobs.Count == before + 2, "Doppelklick übernimmt die beiden Links nicht.");
        Check(view.Workspace.Jobs.TakeLast(2).All(job => job.State == QueueItemState.Pending) && !view.Workspace.IsRunning,
            "Doppelklick öffnet das eigene Mehrfachlinkfenster; Übernehmen fügt beide Links hinzu und startet keinen Download");
        window.Dispatcher.BeginInvoke(DispatcherPriority.Background, new Action(() =>
        {
            var dialog = Application.Current.Windows.OfType<DownloadLinksWindow>().Single();
            Control<TextBox>(dialog, "LinksInput").Text = "https://youtu.be/" + SyntheticDownloadId();
            Click(dialog, "CancelLinksButton");
        }));
        input.RaiseEvent(new MouseButtonEventArgs(Mouse.PrimaryDevice, Environment.TickCount, MouseButton.Left) { RoutedEvent = System.Windows.Controls.Control.PreviewMouseDoubleClickEvent });
        Check(view.Workspace.Jobs.Count == before + 2, "Abbrechen im Mehrfachlinkfenster verändert keine Aufträge");
        var queueGrid = Control<DataGrid>(view, "QueueGrid"); queueGrid.SelectedIndex = queueGrid.Items.Count - 1;
        Click(view, "RemoveSelectedButton");
        Check(view.Workspace.Jobs.Count == before + 1 && !view.Workspace.IsRunning,
            "Ausgewählte wartende Titel lassen sich vor dem Start über die Oberfläche aussortieren");

        var badge = Control<Border>(window, "ConnectionBadge");
        var status = Control<TextBlock>(window, "ConnectionBadgeText");
        string original = status.Text;
        foreach (string text in new[] { "Synchronisiert", "Synchronisierung läuft …", "Verbindung unterbrochen" })
        {
            status.Text = text; window.UpdateLayout();
            var center = status.TranslatePoint(new Point(status.ActualWidth / 2, status.ActualHeight / 2), badge);
            Check(Math.Abs(center.X - badge.ActualWidth / 2) <= 1 && Math.Abs(center.Y - badge.ActualHeight / 2) <= 1,
                "Der Verbindungsstatus steht waagerecht und senkrecht mittig: " + text);
        }
        status.Text = original;
    }
}
