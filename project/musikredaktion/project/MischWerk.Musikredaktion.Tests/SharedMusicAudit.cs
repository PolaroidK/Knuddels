using System.IO;
using System.Reflection;
using System.Text.Json;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Media;
using MischWerk.Musikredaktion;
using MischWerk.Musikredaktion.Models;
using MischWerk.Musikredaktion.Services;
using MischWerk.Musikredaktion.Views;

internal static partial class Program
{
    static async Task SharedMusicAuditAsync()
    {
        var now = new DateTime(2026, 11, 9, 12, 0, 0, DateTimeKind.Utc);
        MusicEntry Freshness(DateTime added, DateTime? updated = null) => new() { Title = "Fristprobe", Artist = "Testgenerator", AddedAt = added, UpdatedAt = updated ?? now };
        Check(Freshness(now).IsRecentlyAdded(now) && Freshness(now.AddDays(-3).AddTicks(1)).IsRecentlyAdded(now),
            "Frisch hinzugefügt umfasst neue Titel bis unmittelbar vor Ablauf von 72 Stunden");
        Check(!Freshness(now.AddDays(-3)).IsRecentlyAdded(now) && !Freshness(now.AddDays(-4), now).IsRecentlyAdded(now),
            "Nach genau 72 Stunden endet die Frist; eine spätere Bearbeitung startet sie nicht neu");
        Check(!Freshness(DateTime.MinValue).IsRecentlyAdded(now) && !Freshness(now.AddSeconds(1)).IsRecentlyAdded(now),
            "Fehlende oder zukünftige Hinzufügedaten erscheinen nicht als frisch synchronisiert");
        Check(Freshness(now.AddHours(-71).ToLocalTime()).IsRecentlyAdded(now),
            "Die Drei-Tage-Frist wird unabhängig von lokaler Zeitzone als 72 Stunden berechnet");
        await SharedRemovalAuditAsync();
        var backend = new PreviewBackend();
        string root = Path.Combine(_root, "Gemeinsame-Musik"), first = Path.Combine(root, "Erster-PC"), second = Path.Combine(root, "Zweiter-PC");
        Directory.CreateDirectory(first); Directory.CreateDirectory(second);
        using var a = backend.Repository("requester", Path.Combine(root, "Profil-A"));
        using var b = backend.Repository("future", Path.Combine(root, "Profil-B"));
        string source = TestAudio(first, "Für alle", "Testgenerator");
        var published = await a.SynchronizeMusicAsync(first);
        Check(published.Uploaded == 1 && published.Warnings.Count == 0 && published.Catalog.Single().AddedAt != DateTime.MinValue,
            "Bisheriges Wunschkonto veröffentlicht Musik selbstständig im gemeinsamen Katalog");
        string id = published.Catalog.Single().DocumentId;
        DateTime added = published.Catalog.Single().AddedAt;
        string manifest = Directory.GetFiles(Path.Combine(root, "Profil-A"), "shared-music-*.json")
            .Single(path => !path.EndsWith(".local-exclusions.json", StringComparison.Ordinal));
        using (var heldManifest = new FileStream(manifest, FileMode.Open, FileAccess.Read, FileShare.Read))
        {
            var release = Task.Run(async () => { await Task.Delay(200); heldManifest.Dispose(); });
            var afterLock = await a.SynchronizeMusicAsync(first);
            await release;
            using var validManifest = JsonDocument.Parse(await File.ReadAllTextAsync(manifest));
            Check(afterLock.Catalog.Count == 1 && afterLock.Uploaded == 0 && validManifest.RootElement.TryGetProperty(id, out _),
                "Eine vorübergehend gesperrte lokale Bestandsdatei wird nach Freigabe atomar und ohne erneuten Audio-Upload gespeichert");
        }
        var received = await b.SynchronizeMusicAsync(second);
        Check(received.Downloaded == 1 && received.Uploaded == 0 && Sha(Directory.GetFiles(second).Single()) == Sha(source),
            "Auch eine künftige Rolle erhält gemeinsame Musik direkt im eigenen Musikordner");
        var repeated = await b.SynchronizeMusicAsync(second);
        Check(repeated.Uploaded == 0 && repeated.Downloaded == 0 && repeated.Catalog.Count == 1, "Wiederholter Abgleich erzeugt weder erneute Transfers noch Rückupload-Schleifen");
        using (var tags = TagLib.File.Create(source)) { tags.Tag.Title = "Für alle – bearbeitet"; tags.Save(); }
        var updated = await a.SynchronizeMusicAsync(first);
        Check(updated.Uploaded == 0 && updated.MetadataUpdated == 1 && updated.Catalog.Single().DocumentId == id && updated.Catalog.Single().AddedAt == added,
            "Reine Tagänderung aktualisiert denselben Titel ohne Audio-Upload und erhält das Hinzufügedatum");
        received = await b.SynchronizeMusicAsync(second);
        Check(received.Downloaded == 0 && received.MetadataUpdated == 1 && Sha(Directory.GetFiles(second).Single()) == Sha(source), "Geänderte Tags ersetzen ausschließlich die unveränderte verwaltete Fassung ohne Audio-Download");
        File.Delete(source);
        var restored = await a.SynchronizeMusicAsync(first, requestedDownloadIds: new HashSet<string> { id });
        Check(restored.Downloaded == 1 && restored.Catalog.Count == 1, "Ausdrückliches Wiederladen einer lokal fehlenden Fassung verändert den gemeinsamen Cloud-Bestand nicht");
        string personal = Path.Combine(second, Path.GetFileName(source));
        using (var tags = TagLib.File.Create(personal)) { tags.Tag.Title = "Zweite Bearbeitung"; tags.Save(); }
        using (var tags = TagLib.File.Create(source)) { tags.Tag.Title = "Erste Bearbeitung"; tags.Save(); }
        await a.SynchronizeMusicAsync(first);
        var conflict = await b.SynchronizeMusicAsync(second);
        Check(conflict.Catalog.Count == 1 && Directory.GetFiles(second, "*.mp3").Length == 1
            && conflict.Catalog.Single().Title == "Zweite Bearbeitung" && (await a.LoadSharedCatalogAsync()).Single().Title == "Zweite Bearbeitung"
            && conflict.Warnings.Count == 0,
            "Eine berechtigte lokale Bearbeitung wird auf den zu Laufbeginn aktuellen gemeinsamen Bestand übertragen");
        string untagged = Path.Combine(first, "Ohne Tags.mp3"); File.Copy(AudioFixture, untagged);
        using (var tags = TagLib.File.Create(untagged)) { tags.Tag.Clear(); tags.Save(); }
        var incomplete = await a.SynchronizeMusicAsync(first);
        Check(incomplete.Catalog.Any(e => e.Title == "Ohne Tags" && e.Artist == "Unbekannt"), "Auch Musik ohne Titel-Tags wird mit ihrem Dateinamen geteilt und bleibt aufbereitbar");
        Check(UserProfile.TryParseRole("presenter", out var future) && future == UserRole.Member && !UserProfile.TryParseRole("", out _),
            "Neue zugewiesene Rollen erhalten dieselben Musikfunktionen; leere Rollenprofile bleiben ungültig");

        string target = Path.Combine(root, "Neuer-Musikordner");
        Directory.CreateDirectory(target);
        string settingsPath = Path.Combine(root, "settings.json");
        var settings = new MusicFolderSettings(null, null, []) { MusicFolderPath = target, PersistencePath = settingsPath };
        settings.Save();
        Check(MusicFolderSettings.Load(settingsPath).MusicDirectory == target && !MusicFolderSettings.DefaultMusicFolderPath.Contains("Desktop", StringComparison.OrdinalIgnoreCase),
            "Persönlicher Musikordner bleibt gespeichert; Standard ist der Windows-Musikordner");
        var raceBackend = new PreviewBackend();
        string raceRoot = Path.Combine(root, "Gleichzeitiger-Cloud-Zugriff");
        using var raceRepository = raceBackend.Repository("requester", Path.Combine(root, "Race-Profil"));
        string raceSource = TestAudio(raceRoot, "Versionsschutz", "Testgenerator");
        var racePublished = await raceRepository.SynchronizeMusicAsync(raceRoot);
        string raceDocument = "musikredaktion_catalog/" + racePublished.Catalog.Single().DocumentId;
        using (var tags = TagLib.File.Create(raceSource)) { tags.Tag.Title = "Lokale neue Fassung"; tags.Save(); }
        string localHash = Sha(raceSource);
        raceBackend.BeforeCatalogWrite = () => raceBackend.Put(raceDocument, raceBackend.Documents[raceDocument].GetProperty("fields"));
        var raced = await raceRepository.SynchronizeMusicAsync(raceRoot);
        Check(raced.Uploaded == 0 && raced.Warnings.Count > 0 && Sha(raceSource) == localHash,
            "Firestore-Versionsprüfung verwirft ein veraltetes Schreiben und erhält die lokale Bearbeitung");
        string importSource = TestAudio(Path.Combine(root, "Externe-Dateien"), "Dateiablage", "Testgenerator");
        string importRoot = Path.Combine(root, "Import-Musikordner"); Directory.CreateDirectory(importRoot);
        string existingPath = Path.Combine(importRoot, Path.GetFileName(importSource));
        await File.WriteAllTextAsync(existingPath, "Bestehende eigene Datei");
        var imported = await MusicFolderImport.ImportAsync([importSource], importRoot);
        var repeatedImport = await MusicFolderImport.ImportAsync([importSource], importRoot);
        Check(imported.Single() == repeatedImport.Single() && Directory.GetFiles(importRoot).Length == 2
            && await File.ReadAllTextAsync(existingPath) == "Bestehende eigene Datei" && Sha(importSource) == Sha(imported.Single()),
            "Dateiablage erhält Quellen und Kollisionen; wiederholte Ablage erzeugt keine zusätzliche Kopie");
        string nestedSource = TestAudio(Path.Combine(root, "Externer-Ordner", "Unterordner"), "Verschachtelt", "Testgenerator");
        var folderImport = await MusicFolderImport.ImportAsync([Path.Combine(root, "Externer-Ordner")], importRoot);
        Check(folderImport.Single().StartsWith(Path.Combine(importRoot, "Externer-Ordner", "Unterordner"), StringComparison.OrdinalIgnoreCase)
            && File.Exists(nestedSource), "Ordnerablage übernimmt unterstützte Dateien mit Unterordnern in die feste Ablage");
    }

    static void SharedWindowAudit(TestApp app)
    {
        SharedDownloadSelectionAudit();
        var recentWindow = new MainWindow();
        Check(Control<TextBlock>(recentWindow, "ConnectionBadgeText").Text == "Lokale Vorschau",
            "Nur die ausdrücklich lokale Vorschau trägt den Vorschaustatus");
        ShowOffscreen(recentWindow);
        var recentEntries = (System.Collections.ObjectModel.ObservableCollection<MusicEntry>)Field(recentWindow, "_entries")!;
        recentEntries.Clear();
        var now = DateTime.UtcNow;
        recentEntries.Add(new() { Title = "Älterer Titel", Artist = "Testgenerator", AddedAt = now.AddDays(-4), UpdatedAt = now });
        recentEntries.Add(new() { Title = "Noch frisch", Artist = "Testgenerator", AddedAt = now.AddHours(-1) });
        recentEntries.Add(new() { Title = "Gerade frisch", Artist = "Testgenerator", AddedAt = now });
        Click(recentWindow, "RequesterNavButton");
        var recentGrid = Control<DataGrid>(recentWindow, "InventoryGrid");
        Check(recentGrid.Items.Cast<MusicEntry>().Select(e => e.Title).SequenceEqual(new[] { "Gerade frisch", "Noch frisch" }),
            "Frisch hinzugefügt filtert ältere Titel tatsächlich aus und zeigt neue Titel absteigend");
        Click(recentWindow, "InventoryNavButton");
        Check(recentGrid.Items.Count == 3, "Der vollständige Musikbestand enthält weiterhin auch ältere Titel");
        recentEntries.Clear();
        recentEntries.Add(new() { Title = "Läuft gerade ab", Artist = "Testgenerator", AddedAt = DateTime.UtcNow.AddDays(-3).AddMilliseconds(500) });
        Click(recentWindow, "RequesterNavButton");
        PumpUntil(() => recentGrid.Items.Count == 0, "Abgelaufener Titel bleibt ohne Cloud-Abgleich sichtbar.", 5);
        Check(true, "Die Drei-Tage-Ansicht entfernt abgelaufene Titel auch ohne Cloud-Verbindung automatisch");
        recentWindow.Close();
        var backend = new PreviewBackend();
        string root = Path.Combine(_root, "Gemeinsame-Oberfläche");
        foreach (string role in new[] { "editor", "requester", "future" })
        {
            string profile = Path.Combine(root, role), music = Path.Combine(profile, "Musik");
            Directory.CreateDirectory(music);
            var settings = new MusicFolderSettings(null, null, []) { MusicFolderPath = music, PersistencePath = Path.Combine(profile, "settings.json") };
            TestAudio(music, "Titel " + role, "Testgenerator");
            var window = new MainWindow(new UserProfile(role, role == "editor" ? UserRole.Editor : role == "requester" ? UserRole.Requester : UserRole.Member),
                PreviewBackend.SessionFor(role), backend.Repository(role, profile), backend.Identity(profile), settings);
            Check(Control<TextBlock>(window, "ConnectionBadgeText").Text == "Synchronisierung läuft …",
                "Angemeldete Ansicht zeigt vor dem ersten Abgleich keine lokale Vorschau: " + role);
            ShowOffscreen(window);
            PumpUntil(() => window.IsLoaded && window.MusicSync.IsBusy is false
                && Control<DataGrid>(window, "InventoryGrid").Items.Count > 0, "Gemeinsame Musikansicht lädt nicht.");
            Check(Control<TextBlock>(window, "ConnectionBadgeText").Text == "Synchronisiert",
                "Erfolgreicher Musikabgleich meldet den tatsächlichen Zustand: " + role);
            Check(System.Windows.Automation.AutomationProperties.GetName(Control<Button>(window, "RequesterNavButton")) == "Frisch hinzugefügt" && window.FindName("RedaktionNavButton") is null,
                "Alle Rollen starten mit Frisch hinzugefügt und ohne Redaktionsbereich: " + role);
            TestAudio(music, "Automatisch " + role, "Testgenerator");
            PumpUntil(() => backend.Documents.Values.Any(d => d.GetProperty("fields").TryGetProperty("title", out var title) && title.GetProperty("stringValue").GetString() == "Automatisch " + role),
                "Automatischer Upload eines neuen lokalen Titels fehlt.", 15);
            Check(true, "Ordnerüberwachung veröffentlicht neue Musik ohne Rollenbeschränkung: " + role);
            Click(window, "SettingsNavButton");
            Check(window.FindName("AdministrationTab") is null && window.FindName("PermissionsTab") is null,
                "Musikredaktion enthält für kein Konto Verwaltungsbereiche: " + role);
            Click(window, "AufbereitungNavButton");
            var preparation = Control<AufbereitungView>(window, "AufbereitungWorkspaceView");
            PumpUntil(() => preparation.DataContext is Aufbereitung.AufbereitungWorkspace w && !w.IsBusy && w.Tracks.Count > 0, "Musikordner wird nicht in die Aufbereitung geladen.");
            Check(true, "Aufbereitung lädt für jede Rolle aus demselben Musikordner: " + role);
            string outsidePreparation = TestAudio(Path.Combine(profile, "Dateiablage"), "Für Aufbereitung " + role, "Testgenerator");
            DropFiles(preparation, outsidePreparation);
            PumpUntil(() => !preparation.IsBusy, "Dateiablage in die Aufbereitung endet nicht.");
            string preparationTarget = Path.Combine(music, Path.GetFileName(outsidePreparation));
            Check(File.Exists(preparationTarget) && Sha(preparationTarget) == Sha(outsidePreparation)
                && ((Aufbereitung.AufbereitungWorkspace)preparation.DataContext).Tracks.All(t => t.Path.StartsWith(music + Path.DirectorySeparatorChar, StringComparison.OrdinalIgnoreCase)),
                "Aufbereitung verarbeitet abgelegte Dateien ausschließlich aus der festen Ablage: " + role);
            PumpUntil(() => backend.Documents.Values.Any(d => d.GetProperty("fields").TryGetProperty("title", out var title) && title.GetProperty("stringValue").GetString() == "Für Aufbereitung " + role),
                "Die in der Aufbereitung abgelegte Datei wird nicht automatisch geteilt.", 15);
            Check(true, "Dateiablage in der Aufbereitung löst automatisch die gemeinsame Synchronisierung aus: " + role);
            Click(window, "MusikSchnittNavButton");
            var cut = Control<MusikSchnittView>(window, "MusikSchnittWorkspaceView");
            PumpUntil(() => !cut.Workspace.IsBusy && cut.Workspace.Tracks.Count > 0, "Musikordner wird nicht in den Schnitt geladen.");
            string outsideCut = TestAudio(Path.Combine(profile, "Dateiablage"), "Für Schnitt " + role, "Testgenerator");
            DropFiles(cut, outsideCut);
            PumpUntil(() => !cut.IsBusy, "Dateiablage in den Musikschnitt endet nicht.");
            string cutTarget = Path.Combine(music, Path.GetFileName(outsideCut));
            Check(File.Exists(cutTarget) && Sha(cutTarget) == Sha(outsideCut)
                && cut.Workspace.Tracks.All(t => t.FilePath.StartsWith(music + Path.DirectorySeparatorChar, StringComparison.OrdinalIgnoreCase)),
                "Musikschnitt verarbeitet abgelegte Dateien ausschließlich aus der festen Ablage: " + role);
            PumpUntil(() => backend.Documents.Values.Any(d => d.GetProperty("fields").TryGetProperty("title", out var title) && title.GetProperty("stringValue").GetString() == "Für Schnitt " + role),
                "Die im Musikschnitt abgelegte Datei wird nicht automatisch geteilt.", 15);
            Check(true, "Dateiablage im Musikschnitt löst automatisch die gemeinsame Synchronisierung aus: " + role);
            Check(!HasOuterScroll(cut), "Schnittbereich hält die Arbeitsfläche fest; Titellisten dürfen scrollen: " + role);
            Render(window, "gemeinsam-" + role);
            window.Width = window.MinWidth; window.Height = window.MinHeight; window.UpdateLayout();
            Check(!HasOuterScroll(cut), "Schnittaktionen bleiben bei minimaler Fenstergröße außerhalb der Scrolllisten: " + role);
            var tabs = VisualChildren<TabControl>(cut).Single();
            tabs.SelectedIndex = 1; window.UpdateLayout();
            var times = Control<TextBox>(cut, "ToInput");
            Check(times.TranslatePoint(new Point(0, times.ActualHeight), cut).Y <= cut.ActualHeight,
                "Schnittmarken und Sekundenwerte bleiben im kleinen Fenster vollständig innerhalb der Arbeitsfläche: " + role);
            Click(window, "SettingsNavButton");
            string alternate = Path.Combine(profile, "Anderer-Musikordner"); Directory.CreateDirectory(alternate);
            PumpUntil(() => window.MusicSync.IsBusy is false, "Der laufende Abgleich endet vor dem Ordnerwechsel nicht.");
            Complete(InvokeTask(window, "SetMusicDirectoryAsync", alternate));
            Check(Control<TextBox>(window, "MusicFolderPathInput").Text == alternate && MusicFolderSettings.Load(settings.PersistencePath).MusicDirectory == alternate,
                "Jede Rolle kann ihren Musikordner im Einstellungstab dauerhaft ändern: " + role);
            window.Close();
        }
        string deniedProfile = Path.Combine(root, "Storage-Ablehnung");
        var deniedSettings = new MusicFolderSettings(null, null, []) { MusicFolderPath = Path.Combine(deniedProfile, "Musik"), PersistencePath = Path.Combine(deniedProfile, "settings.json") };
        backend.DenyStorageReads = true;
        var deniedWindow = new MainWindow(new UserProfile("requester", UserRole.Requester), PreviewBackend.SessionFor("requester"),
            backend.Repository("requester", deniedProfile), backend.Identity(deniedProfile), deniedSettings);
        ShowOffscreen(deniedWindow);
        PumpUntil(() => deniedWindow.IsLoaded && deniedWindow.MusicSync.IsBusy is false,
            "Die abgewiesene Storage-Verbindung bleibt hängen.");
        Check(Control<TextBlock>(deniedWindow, "ConnectionBadgeText").Text == "Verbindung prüfen"
            && Control<TextBlock>(deniedWindow, "FooterText").Text.Contains("Storage-Regeln verweigern den Zugriff"),
            "Ein tatsächlicher Storage-Fehler wird deutsch gemeldet und nicht als Vorschau dargestellt");
        backend.DenyStorageReads = false;
        var storageReady = new TaskCompletionSource(TaskCreationOptions.RunContinuationsAsynchronously);
        backend.BeforeStorageRead = storageReady.Task;
        var retry = InvokeTask(deniedWindow, "RefreshCloudDataAsync");
        Check(!retry.IsCompleted && Control<TextBlock>(deniedWindow, "ConnectionBadgeText").Text == "Synchronisierung läuft …",
            "Ein langsamer erneuter Abgleich ersetzt den alten Verbindungsfehler sofort durch den laufenden Zustand");
        storageReady.SetResult();
        Complete(retry);
        backend.BeforeStorageRead = null;
        Check(Control<TextBlock>(deniedWindow, "ConnectionBadgeText").Text == "Synchronisiert"
            && Control<DataGrid>(deniedWindow, "InventoryGrid").Items.Count > 0,
            "Nach behobenen Storage-Berechtigungen synchronisiert dieselbe angemeldete Ansicht wieder");
        deniedWindow.Close();
        var musicReady = new TaskCompletionSource(TaskCreationOptions.RunContinuationsAsynchronously);
        backend.BeforeStorageRead = musicReady.Task;
        string editorProfile = Path.Combine(root, "Titel-waehrend-Musikabgleich");
        var editorSettings = new MusicFolderSettings(null, null, []) { MusicFolderPath = Path.Combine(editorProfile, "Musik"), PersistencePath = Path.Combine(editorProfile, "settings.json") };
        TestAudio(editorSettings.MusicDirectory, "Noch während des Abgleichs", "Testgenerator");
        var editorWindow = new MainWindow(new UserProfile("editor", UserRole.Editor), PreviewBackend.SessionFor("editor"),
            backend.Repository("editor", editorProfile), backend.Identity(editorProfile), editorSettings);
        ShowOffscreen(editorWindow);
        PumpUntil(() => Control<DataGrid>(editorWindow, "InventoryGrid").Items.Count > 0, "Bereits vorhandene Cloud-Titel bleiben während des angehaltenen Downloads unsichtbar.");
        Check(Control<TextBlock>(editorWindow, "ConnectionBadgeText").Text == "Synchronisierung läuft …"
            && Control<TextBlock>(editorWindow, "FooterText").Text.Contains("Titel · lokal"),
            "Cloud-Titel und nachvollziehbare Zähler erscheinen bereits während des laufenden Abgleichs");
        PumpUntil(() => Control<DataGrid>(editorWindow, "InventoryGrid").Items.Cast<MusicEntry>().Any(entry => entry.Title == "Noch während des Abgleichs"),
            "Ein bereits hochgeladener Titel bleibt bis zum Ende des gesamten Abgleichs unsichtbar.");
        Check(editorWindow.MusicSync.IsBusy is true, "Neu veröffentlichte Titel erscheinen bereits vor Abschluss der übrigen Downloads in der Tabelle");
        musicReady.SetResult();
        backend.BeforeStorageRead = null;
        PumpUntil(() => editorWindow.MusicSync.IsBusy is false, "Der Musikabgleich endet nach Freigabe nicht.");
        editorWindow.Close();

    }

    static void DropFiles(FrameworkElement target, params string[] paths)
    {
        var constructor = typeof(DragEventArgs).GetConstructors(BindingFlags.Instance | BindingFlags.Public | BindingFlags.NonPublic)
            .Single(candidate => candidate.GetParameters().Length == 5);
        var args = (DragEventArgs)constructor.Invoke([new DataObject(DataFormats.FileDrop, paths), DragDropKeyStates.LeftMouseButton, DragDropEffects.Copy, target, new Point(40, 40)]);
        args.RoutedEvent = DragDrop.PreviewDropEvent; target.RaiseEvent(args);
        if (!args.Handled || args.Effects != DragDropEffects.Copy) throw new Exception("Dateiablage wurde nicht angenommen.");
    }
}
