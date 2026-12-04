using System.IO;
using System.Text.Json;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Threading;
using MischWerk.Musikredaktion;
using MischWerk.Musikredaktion.Models;
using MischWerk.Musikredaktion.Views;
using MischWerk.Musikredaktion.Services;

internal static partial class Program
{
    static void SharedDownloadSelectionAudit()
    {
        string root = Path.Combine(_root, "Download-Auswahl");
        var backend = new PreviewBackend();
        string source = Path.Combine(root, "Quelle");
        TestAudio(source, "Auswahl A", "Testgenerator"); TestAudio(source, "Auswahl B", "Testgenerator");
        using (var service = backend.Repository("editor", Path.Combine(root, "Quellprofil"))) Complete(service.SynchronizeMusicAsync(source));
        var window = PreviewWindow(backend, "future", Path.Combine(root, "Benutzer"));
        ShowOffscreen(window);
        PumpUntil(() => window.IsLoaded && window.MusicSync.IsBusy is false && Field(window, "_isInitializing") is false, "Die Auswahlansicht lädt nicht.");
        string folder = ((MusicFolderSettings)Field(window, "_folderSettings")!).MusicDirectory;
        string outside = Path.Combine(root, "Ausserhalb"); Directory.CreateDirectory(outside);
        foreach (string file in Directory.GetFiles(folder)) File.Move(file, Path.Combine(outside, Path.GetFileName(file)));
        Complete(InvokeTask(window, "RefreshCloudDataAsync"));
        Click(window, "InventoryNavButton"); window.UpdateLayout();
        var boxes = VisualChildren<CheckBox>(Control<DataGrid>(window, "InventoryGrid")).ToArray();
        Check(boxes.Length == 2 && !Control<Button>(window, "MissingTitlesDownloadButton").IsEnabled && Directory.GetFiles(folder).Length == 0,
            "Kästchen stehen bei den Titeln bereit; ohne Auswahl wird keine lokale Fassung zurückgeladen");
        boxes.Single(box => ((MusicEntry)box.DataContext).Title == "Auswahl A").IsChecked = true;
        Check(Control<Button>(window, "MissingTitlesDownloadButton").IsEnabled,
            "Ein angekreuzter Titel aktiviert Auswahl herunterladen");
        window.Width = window.MinWidth; window.Height = window.MinHeight; window.UpdateLayout();
        var button = Control<Button>(window, "MissingTitlesDownloadButton");
        Check(button.TranslatePoint(new Point(button.ActualWidth, 0), window).X <= Control<TextBox>(window, "SearchInput").TranslatePoint(new Point(0, 0), window).X,
            "Die Auswahlaktion überlappt auch bei minimaler Fensterbreite nicht mit der Suche");
        var timer = new DispatcherTimer { Interval = TimeSpan.FromMilliseconds(20) };
        timer.Tick += (_, _) => { foreach (var notice in Application.Current.Windows.OfType<NoticeWindow>().Where(item => item.Owner == window).ToArray()) notice.Close(); };
        timer.Start(); Click(window, "MissingTitlesDownloadButton");
        PumpUntil(() => window.MusicSync.IsBusy is false, "Der ausgewählte Download endet nicht."); timer.Stop();
        Check(Directory.GetFiles(folder).Length == 1 && Directory.GetFiles(folder).Single().Contains("Auswahl A"),
            "Der tatsächliche Auswahlknopf lädt ausschließlich den angekreuzten Titel und lässt den anderen lokal entfernt");
        var all = Control<CheckBox>(window, "SelectAllDownloadsCheckBox");
        Check(TableContrast(all.Foreground, window.Background) >= 4.5,
            "Die Schrift von Alle auswählen ist auf dem dunklen Hintergrund deutlich lesbar");
        all.IsChecked = true; all.RaiseEvent(new RoutedEventArgs(CheckBox.ClickEvent));
        Check(Control<DataGrid>(window, "InventoryGrid").Items.OfType<MusicEntry>().All(entry => entry.IsDownloadSelected),
            "Alle auswählen markiert sämtliche angezeigten Titel unabhängig von der Zeilenauswahl");
        all.IsChecked = false; all.RaiseEvent(new RoutedEventArgs(CheckBox.ClickEvent));
        Check(!Control<Button>(window, "MissingTitlesDownloadButton").IsEnabled,
            "Alle auswählen lässt sich vollständig wieder aufheben");
        Control<TextBox>(window, "SearchInput").Text = "Auswahl B";
        all.IsChecked = true; all.RaiseEvent(new RoutedEventArgs(CheckBox.ClickEvent));
        Control<TextBox>(window, "SearchInput").Clear();
        Check(Control<DataGrid>(window, "InventoryGrid").Items.OfType<MusicEntry>().Single(entry => entry.IsDownloadSelected).Title == "Auswahl B"
            && all.IsChecked is null, "Alle auswählen berücksichtigt die Suche und zeigt nach dem Filterwechsel eine Teilauswahl");
        all.IsChecked = true; all.RaiseEvent(new RoutedEventArgs(CheckBox.ClickEvent));
        timer.Start(); Click(window, "MissingTitlesDownloadButton");
        PumpUntil(() => window.MusicSync.IsBusy is false, "Der Download der Gesamtauswahl endet nicht."); timer.Stop();
        Check(Directory.GetFiles(folder, "*.mp3").Length == 2 && !Control<Button>(window, "MissingTitlesDownloadButton").IsEnabled,
            "Auswahl herunterladen stellt die gesamte Auswahl ohne doppelte vorhandene Titel wieder her");
        foreach (string file in Directory.GetFiles(folder, "*.mp3")) File.Move(file, Path.Combine(outside, "Nochmals-" + Path.GetFileName(file)));
        timer.Start(); Click(window, "ScanLibraryButton");
        PumpUntil(() => window.MusicSync.IsBusy is false, "Das manuelle Wiederherstellen endet nicht."); timer.Stop();
        Check(Directory.GetFiles(folder, "*.mp3").Length == 2, "Der tatsächliche Synchronisieren-Knopf holt lokal entfernte Titel auch ohne Auswahl zurück");
        Render(window, "musikredaktion-download-auswahl"); window.Close();
    }

    static async Task SharedRemovalAuditAsync()
    {
        string root = Path.Combine(_root, "Gemeinsames-Entfernen");
        string ownerFolder = Path.Combine(root, "Bibliothek"), otherFolder = Path.Combine(root, "Anderes-Konto"), outside = Path.Combine(root, "Bewusst-Ausserhalb");
        Directory.CreateDirectory(ownerFolder); Directory.CreateDirectory(otherFolder); Directory.CreateDirectory(outside);
        var backend = new PreviewBackend();
        backend.SetMusicAccess("editor", publish: true, metadata: true, audio: true, owner: true);
        using var owner = backend.Repository("editor", Path.Combine(root, "Hauptprofil"));
        using var other = backend.Repository("requester", Path.Combine(root, "Nebenprofil"));
        string original = TestAudio(ownerFolder, "Gemeinsam entfernen", "Testgenerator");
        string originalHash = Sha(original);
        var published = await owner.SynchronizeMusicAsync(ownerFolder);
        var entry = published.Catalog.Single();
        await other.SynchronizeMusicAsync(otherFolder);
        string copy = Directory.GetFiles(otherFolder).Single();
        string moved = Path.Combine(outside, Path.GetFileName(original));
        File.Move(original, moved);
        var removed = await owner.SynchronizeMusicAsync(ownerFolder);
        Check(removed.Removed == 1 && removed.Catalog.Count == 0 && backend.Objects.IsEmpty,
            "Entfernen aus der maßgeblichen Bibliothek entfernt den gemeinsamen Titel und seine Cloud-Audiodatei");
        Check(File.Exists(moved) && Sha(moved) == originalHash && !File.Exists(original),
            "Eine bewusst außerhalb abgelegte Datei bleibt unverändert und wird nicht zurückgeladen");
        await other.SynchronizeMusicAsync(otherFolder);
        Check(!File.Exists(copy) && (await other.LoadSharedCatalogAsync()).Count == 0,
            "Das andere Konto übernimmt die gemeinsame Entfernung und verschiebt die unveränderte lokale Kopie in den Papierkorb");
        File.Copy(moved, copy);
        var repeated = await other.SynchronizeMusicAsync(otherFolder);
        Check(repeated.Uploaded == 0 && repeated.Catalog.Count == 1 && backend.Objects.IsEmpty && File.Exists(copy) && Sha(copy) == originalHash,
            "Eine nach Entfernung neu hinzugelegte private Kopie bleibt erhalten und belebt den entfernten Cloudtitel nicht wieder");
        File.Move(copy, Path.Combine(outside, "Bewusst private Kopie.mp3"));
        File.Copy(moved, original);
        using (var tags = TagLib.File.Create(original)) { tags.Tag.Title = "Bewusst neuer Titel"; tags.Save(); }
        var restored = await owner.SynchronizeMusicAsync(ownerFolder);
        Check(restored.Uploaded == 1 && restored.Catalog.Count == 1,
            "Ein bewusst neuer Titel wird veröffentlicht; der alte Löschvermerk wird nicht aufgehoben");
        await other.SynchronizeMusicAsync(otherFolder);
        var processingLease = await owner.AcquireFileProcessingAsync();
        var duringProcessing = owner.SynchronizeMusicAsync(ownerFolder);
        Check(!duringProcessing.IsCompleted, "Ein laufender Datei-Austausch sperrt den Abgleich bis zum abgeschlossenen Bearbeitungsschritt");
        using (var tags = TagLib.File.Create(original)) { tags.Tag.Comment = "Isolierte gleichzeitige Bereinigung"; tags.Save(); }
        string processingName = Path.Combine(ownerFolder, "Nach Bearbeitung.mp3");
        File.Move(original, processingName);
        owner.RememberLocalRenames(ownerFolder, new Dictionary<string, string> { [original] = processingName });
        processingLease.Dispose();
        var afterProcessing = await duringProcessing;
        Check(afterProcessing.Removed == 0 && afterProcessing.Catalog.Single().DocumentId == restored.Catalog.Single().DocumentId
            && File.Exists(processingName) && !File.Exists(original),
            "Synchronisieren während der Bereinigung erhält Titelkennung und neue Fassung und erzeugt keine falsche gemeinsame Entfernung");
        original = processingName;
        await other.SynchronizeMusicAsync(otherFolder);
        copy = Path.Combine(otherFolder, Path.GetFileName(original));
        string stableId = restored.Catalog.Single().DocumentId;
        string oldObject = afterProcessing.Catalog.Single().DownloadObjectPath;
        using (var tags = TagLib.File.Create(original)) { tags.Tag.Title = "Sauberer Titel"; tags.Tag.Performers = ["Bereinigter Interpret"]; tags.Tag.Genres = ["House"]; tags.Tag.Year = 2026; tags.Save(); }
        string cleanName = Path.Combine(ownerFolder, "Sauberer Titel - Bereinigter Interpret.mp3");
        File.Move(original, cleanName);
        var metadataUpdate = await owner.SynchronizeMusicAsync(ownerFolder);
        Check(metadataUpdate.Catalog.Count == 1 && metadataUpdate.Catalog.Single().DocumentId == stableId
            && metadataUpdate.Catalog.Single().Title == "Sauberer Titel" && metadataUpdate.Catalog.Single().DownloadObjectPath.StartsWith("musikredaktion_downloads/" + stableId + "/")
            && backend.Objects.ContainsKey(oldObject) && backend.Objects.Count == 1 && metadataUpdate.Uploaded == 0 && metadataUpdate.MetadataUpdated == 1,
            "Metadatenänderung mit Umbenennen behält Titelkennung und vorhandene Audiodaten ohne erneuten Upload");
        await other.SynchronizeMusicAsync(otherFolder);
        string cleanCopy = Path.Combine(otherFolder, Path.GetFileName(cleanName));
        Check(File.Exists(cleanCopy) && !File.Exists(copy) && Sha(cleanCopy) == Sha(cleanName),
            "Das andere Konto erhält die bereinigten Metadaten und den bereinigten Dateinamen ohne doppelte alte Fassung");
        copy = cleanCopy; original = cleanName;
        string replacement = Path.Combine(outside, "Arbeitsfassung.mp3");
        File.Copy(original, replacement);
        using (var tags = TagLib.File.Create(replacement)) { tags.Tag.Title = "Noch sauberer"; tags.Save(); }
        File.Replace(replacement, original, null);
        string replacedName = Path.Combine(ownerFolder, "Noch sauberer.mp3");
        File.Move(original, replacedName);
        owner.RememberLocalRenames(ownerFolder, new Dictionary<string, string> { [original] = replacedName });
        var replaced = await owner.SynchronizeMusicAsync(ownerFolder);
        Check(replaced.Catalog.Single().DocumentId == stableId && replaced.Removed == 0 && backend.Objects.Count == 1,
            "Auch das Ersetzen und Umbenennen durch die Aufbereitung bleibt über den Änderungsnachweis derselbe gemeinsame Titel");
        await other.SynchronizeMusicAsync(otherFolder);
        copy = Path.Combine(otherFolder, Path.GetFileName(replacedName)); original = replacedName;
        File.Move(original, Path.Combine(ownerFolder, "Nur innerhalb umbenannt.mp3"));
        Check((await owner.SynchronizeMusicAsync(ownerFolder)).Removed == 0 && backend.Objects.Count == 1,
            "Umbenennen oder Verschieben innerhalb des gewählten Ordners löst keine gemeinsame Entfernung aus");
        File.Move(copy, Path.Combine(outside, "Nur-im-Nebenkonto-verschoben.mp3"));
        var locallyRemoved = await other.SynchronizeMusicAsync(otherFolder);
        Check(locallyRemoved.Downloaded == 0 && locallyRemoved.LocallyExcluded == 1 && backend.Objects.Count == 1 && !File.Exists(copy),
            "Bei anderen Konten bleibt Entfernen lokal; die Cloud bleibt erhalten und es erfolgt kein automatisches Zurückladen");
        copy = Path.Combine(otherFolder, "Nur innerhalb umbenannt.mp3");
        Check((await other.SynchronizeMusicAsync(otherFolder, requestedDownloadIds: new HashSet<string> { stableId })).Downloaded == 1 && File.Exists(copy),
            "Fehlende lokale Fassungen lassen sich ausdrücklich erneut herunterladen");
        TestAudio(otherFolder, "Von anderem Konto hinzugefügt", "Testgenerator");
        Check((await other.SynchronizeMusicAsync(otherFolder)).Uploaded == 1,
            "Auch andere Konten können weiterhin eigene Titel für alle hinzufügen");
        var received = await owner.SynchronizeMusicAsync(ownerFolder);
        Check(received.Downloaded == 1 && received.Removed == 0 && received.Catalog.Count == 2,
            "Neue Beiträge anderer Konten werden zuerst in die maßgebliche Bibliothek übernommen");
        string futureFolder = Path.Combine(root, "Kuenftige-Rolle");
        using var future = backend.Repository("future", Path.Combine(root, "Zukunftsprofil"));
        await future.SynchronizeMusicAsync(futureFolder);
        foreach (string file in Directory.GetFiles(futureFolder)) File.Move(file, Path.Combine(outside, "Zukunft-" + Path.GetFileName(file)));
        var futureLocal = await future.SynchronizeMusicAsync(futureFolder);
        Check(futureLocal.Downloaded == 0 && futureLocal.LocallyExcluded == 2 && backend.Objects.Count == 2,
            "Auch künftige Konten und Rollen entfernen ausschließlich ihre lokalen Fassungen");
        var futureSelection = await future.SynchronizeMusicAsync(futureFolder, requestedDownloadIds: new HashSet<string> { received.Catalog[0].DocumentId });
        Check(futureSelection.Downloaded == 1 && futureSelection.LocallyExcluded == 1 && Directory.GetFiles(futureFolder).Length == 1,
            "Auch künftige Rollen laden ausschließlich die ausgewählten lokalen Fassungen erneut");
        string unreachable = ownerFolder + "-nicht-erreichbar";
        if (!Path.GetFullPath(unreachable).StartsWith(Path.GetFullPath(root) + Path.DirectorySeparatorChar, StringComparison.OrdinalIgnoreCase))
            throw new Exception("Ungültiger isolierter Prüfpfad.");
        Directory.Move(ownerFolder, unreachable);
        bool missingRejected = false;
        try { await owner.SynchronizeMusicAsync(ownerFolder); } catch (DirectoryNotFoundException) { missingRejected = true; }
        Check(missingRejected && backend.Objects.Count == 2 && !Directory.Exists(ownerFolder),
            "Ein nicht erreichbarer Hauptordner löst keine Massenentfernung und keine leere Ersatzanlage aus");
        Directory.Move(unreachable, ownerFolder);

        // Die Übernahme neuer Beiträge in den Betreiberstand abschließen, bevor der gezielte Upload-Konflikt beginnt.
        await owner.SynchronizeMusicAsync(ownerFolder);

        string lateFile = TestAudio(ownerFolder, "Während Upload verschoben", "Testgenerator");
        backend.BeforeCatalogWrite = () => File.Move(lateFile, Path.Combine(outside, Path.GetFileName(lateFile)));
        var late = await owner.SynchronizeMusicAsync(ownerFolder);
        Check(late.Removed == 1 && late.Catalog.All(item => item.Title != "Während Upload verschoben") && !File.Exists(lateFile),
            "Eine während eines langen Abgleichs verschobene Datei wird vor dem Download erneut geprüft und nicht zurückgeholt");

        // Ein inzwischen geänderter Cloud-Eintrag darf nicht anhand einer veralteten Fassung entfernt werden.
        string known = Directory.GetFiles(ownerFolder).First();
        var beforeConflict = await owner.SynchronizeMusicAsync(ownerFolder);
        string knownHash = Sha(known);
        var knownEntry = beforeConflict.Catalog.Single(item => item.EffectiveSha256 == knownHash);
        File.Move(known, Path.Combine(outside, "Konflikt-" + Path.GetFileName(known)));
        backend.BeforeCatalogWrite = () =>
        {
            var doc = backend.Documents["musikredaktion_catalog/" + knownEntry.DocumentId];
            backend.Put("musikredaktion_catalog/" + knownEntry.DocumentId, doc.GetProperty("fields"));
        };
        bool conflictRejected = false;
        try { await owner.SynchronizeMusicAsync(ownerFolder); } catch (Exception ex) when (ex.GetType().Name == "FirebaseWriteException") { conflictRejected = true; }
        Check(conflictRejected && backend.Objects.ContainsKey(knownEntry.DownloadObjectPath)
            && (await owner.LoadSharedCatalogAsync()).Any(item => item.DocumentId == knownEntry.DocumentId),
            "Gleichzeitige Cloud-Änderungen verhindern die Entfernung anhand einer alten Fassung");
    }
}
