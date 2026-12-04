using System.IO;
using System.Text.Json;
using System.Text.Json.Nodes;
using MischWerk.Musikredaktion.Models;
using MischWerk.Musikredaktion.Services;

// Kostengrenzen des Musikabgleichs mit synthetischen Titeln und simulierter Cloud:
// vollständige Katalogabfragen, gezielte Nachlesungen, Storage-Auflistungen und
// Wiederholungen werden gezählt, nicht geschätzt.
internal static partial class Program
{
    sealed class InitialCatalogHook(Action action) : IProgress<SharedMusicSyncProgress>
    {
        bool done;
        public void Report(SharedMusicSyncProgress value)
        {
            if (done || value.InitialCatalog is null) return;
            done = true; action();
        }
    }

    static void ChangeCatalogTitle(PreviewBackend backend, string id, string title, DateTimeOffset? updatedAt = null)
    {
        var fields = JsonNode.Parse(backend.Documents["musikredaktion_catalog/" + id].GetProperty("fields").GetRawText())!.AsObject();
        fields["title"] = new JsonObject { ["stringValue"] = title };
        fields["updatedAt"] = new JsonObject { ["timestampValue"] = (updatedAt ?? DateTimeOffset.UtcNow).UtcDateTime.ToString("O") };
        backend.Put("musikredaktion_catalog/" + id, fields);
    }

    static void RewriteCatalogDocument(PreviewBackend backend, string id, Action<JsonObject>? change = null)
    {
        var fields = JsonNode.Parse(backend.Documents["musikredaktion_catalog/" + id].GetProperty("fields").GetRawText())!.AsObject();
        change?.Invoke(fields);
        // Wie syncSharedMusic: jede Änderung setzt updatedAt.
        fields["updatedAt"] = new JsonObject { ["timestampValue"] = DateTime.UtcNow.ToString("O") };
        backend.Put("musikredaktion_catalog/" + id, fields);
    }

    static async Task CatalogCostAuditAsync()
    {
        string root = Path.Combine(_root, "Kostengrenzen"), source = Path.Combine(root, "Hauptbibliothek"), target = Path.Combine(root, "Zweiter-PC");
        Directory.CreateDirectory(source); Directory.CreateDirectory(target);
        var backend = new PreviewBackend();
        backend.SetMusicAccess("editor", true, true, true, owner: true);
        var files = Enumerable.Range(1, 12).Select(index => TestAudio(source, $"Kostenprobe {index:00}", "Testgenerator")).ToArray();
        using var owner = backend.Repository("editor", Path.Combine(root, "Hauptprofil"));
        var published = await owner.SynchronizeMusicAsync(source);
        Check(published.Catalog.Count == 12 && published.Metrics is { FullCatalogLoads: >= 1 }, "Die synthetische Hauptbibliothek veröffentlicht zwölf Titel und meldet Messwerte");

        // Automatische Läufe ohne Änderungsstream: Änderungsabfrage statt vollständiger Abfragen.
        int pages = backend.CatalogReads;
        var plain = await owner.SynchronizeMusicAsync(source, verifyContent: false, fullCatalog: false);
        Check(plain.Metrics is { FullCatalogLoads: 0, ChangeQueries: 2, CountQueries: 2, StorageListings: 0, CatalogDocuments: 12, Mode: "aenderungen" }
            && backend.CatalogReads == pages,
            "Ohne Änderungsstream liest ein automatischer Lauf nur Änderungen seit dem lokalen Stand statt den Katalog bisher dreimal vollständig");
        var explicitRun = await owner.SynchronizeMusicAsync(source, verifyContent: false);
        Check(explicitRun.Metrics is { FullCatalogLoads: 1, ChangeQueries: 1 } && backend.CatalogReads - pages == 1,
            "Ein ausdrücklicher Abgleich fragt einmal vollständig ab; der Empfangsteil liest nur Änderungen nach");

        // Zweiter PC mit Änderungsstream: nur der allererste Lauf fragt vollständig ab.
        var feed = new TestCatalogFeed();
        string replicaProfile = Path.Combine(root, "Zweitprofil");
        var replica = backend.Repository("requester", replicaProfile, feed);
        replica.StartMusicUpdates(_ => { }, _ => { });
        for (int wait = 0; feed.Change is null && wait < 500; wait++) await Task.Delay(10);
        Check(feed.Change is not null && replica.CatalogCache.ChangesSince() is null, "Der simulierte Änderungsstream ist verbunden; ohne lokalen Katalog beobachtet er alle Dokumente");
        pages = backend.CatalogReads;
        var first = await replica.SynchronizeMusicAsync(target, fullCatalog: false);
        Check(first.Metrics is { FullCatalogLoads: 1, Mode: "vollstaendig" } && backend.CatalogReads - pages == 1 && Directory.GetFiles(target, "*.mp3").Length == 12,
            "Der erste Lauf ohne lokalen Katalog fragt genau einmal vollständig ab und überträgt alle Titel");
        Check(replica.CatalogCache.ChangesSince() is { } since && DateTimeOffset.UtcNow - since > TimeSpan.FromMinutes(9),
            "Danach beginnt ein neuer Änderungsstream erst beim gespeicherten Stand abzüglich zehn Minuten Überlappung");
        var quiet = await replica.SynchronizeMusicAsync(target, verifyContent: false, fullCatalog: false);
        Check(quiet.Metrics is { Mode: "gemeldet", FullCatalogLoads: 0, ChangeQueries: 0, TargetedReads: 0, CatalogDocuments: 12 } && quiet.Catalog.Count == 12,
            "Ein Lauf ohne gemeldete Änderung liest kein einziges Katalogdokument");
        Check(quiet.Catalog.All(entry => entry.AudioMetadata is null or { EnvelopeOmitted: true, Prefix: "", Suffix: "" }),
            "Anzeige und Suche erhalten schlanke Einträge ohne Tag-Hülle");

        // Eine gemeldete Änderung wird gezielt nachgelesen und vollständig übernommen.
        using (var tags = TagLib.File.Create(files[0])) { tags.Tag.Title = "Gemeldete Änderung"; tags.Save(); }
        await owner.SynchronizeMusicAsync(source, verifyContent: false, fullCatalog: false);
        string changedId = backend.Documents.Single(pair => pair.Key.StartsWith("musikredaktion_catalog/", StringComparison.Ordinal)
            && pair.Value.GetProperty("fields").GetProperty("title").GetProperty("stringValue").GetString() == "Gemeldete Änderung").Key.Split('/')[1];
        feed.Emit(backend, changedId);
        var delta = await replica.SynchronizeMusicAsync(target, verifyContent: false, fullCatalog: false);
        string received = Directory.GetFiles(target, "*.mp3").Single(path => TagLib.File.Create(path).Tag.Title == "Gemeldete Änderung");
        Check(delta.Metrics is { Mode: "gemeldet", FullCatalogLoads: 0, TargetedReads: 1 } && delta.MetadataUpdated == 1 && delta.Downloaded == 0 && File.Exists(received),
            "Eine gemeldete Tagänderung kostet eine gezielte Nachlesung und kommt ohne Audioübertragung an");

        // Während eines Laufs gemeldete Änderungen gehen nicht verloren.
        string duringId = published.Catalog.First(entry => entry.DocumentId != changedId).DocumentId;
        var during = await replica.SynchronizeMusicAsync(target, verifyContent: false, fullCatalog: false,
            progress: new InitialCatalogHook(() => { ChangeCatalogTitle(backend, duringId, "Während des Laufs geändert"); feed.Emit(backend, duringId); }));
        Check(during.Metrics is { FullCatalogLoads: 0, TargetedReads: 1 } && during.Catalog.Single(entry => entry.DocumentId == duringId).Title == "Während des Laufs geändert",
            "Eine während des Laufs gemeldete Änderung wird noch im selben Lauf gezielt nachgelesen");

        // Unterbrechung, Reset und Prüfabstand führen zur Änderungsabfrage, nicht zur vollständigen Abfrage.
        feed.State!(MusicFeedState.Reconnecting); feed.State(MusicFeedState.Connected);
        Check((await replica.SynchronizeMusicAsync(target, verifyContent: false, fullCatalog: false)).Metrics is { Mode: "aenderungen", FullCatalogLoads: 0, ChangeQueries: 1, CountQueries: 1 },
            "Nach einer Unterbrechung des Änderungsstreams holt eine Änderungsabfrage mit Zählprüfung die Lücke nach");
        feed.Change!(new("", 0, Reset: true));
        Check((await replica.SynchronizeMusicAsync(target, verifyContent: false, fullCatalog: false)).Metrics is { Mode: "aenderungen", FullCatalogLoads: 0 },
            "Ein Reset des Änderungsstreams oder eine Rechteänderung führt zu einer Änderungsabfrage");
        replica.CatalogCache.Clock = () => DateTimeOffset.UtcNow.AddHours(13);
        Check((await replica.SynchronizeMusicAsync(target, verifyContent: false, fullCatalog: false)).Metrics is { Mode: "aenderungen", FullCatalogLoads: 0 },
            "Spätestens nach zwölf Stunden prüft eine Änderungsabfrage mit Zählung den lokalen Katalog");
        replica.CatalogCache.MaximumTargetedReads = 2;
        foreach (var entry in published.Catalog.Take(3)) { RewriteCatalogDocument(backend, entry.DocumentId); feed.Emit(backend, entry.DocumentId); }
        Check((await replica.SynchronizeMusicAsync(target, verifyContent: false, fullCatalog: false)).Metrics is { Mode: "aenderungen", FullCatalogLoads: 0, TargetedReads: 0, ChangedDocuments: >= 3 },
            "Viele gleichzeitige Meldungen werden mit einer Änderungsabfrage statt vieler Einzelabrufe gelesen");
        replica.CatalogCache.MaximumTargetedReads = 250;
        // Täglicher Sicherheitsabgleich: Scheitert er offline, bleibt er fällig und wird beim nächsten Lauf nachgeholt.
        replica.CatalogCache.Clock = () => DateTimeOffset.UtcNow.AddHours(25);
        backend.FailCatalogList = true;
        bool offline = false;
        try { await replica.SynchronizeMusicAsync(target, verifyContent: false, fullCatalog: false); }
        catch (InvalidOperationException) { offline = true; }
        backend.FailCatalogList = false;
        Check(offline && replica.CatalogCache.Decide(false) == CatalogReadMode.Full,
            "Ein offline gescheiterter täglicher Sicherheitsabgleich bleibt fällig und rückt den Zeitpunkt nicht vor");
        Check((await replica.SynchronizeMusicAsync(target, verifyContent: false, fullCatalog: false)).Metrics is { Mode: "vollstaendig", FullCatalogLoads: 1 },
            "Einen Tag nach der letzten vollständigen Abfrage holt der nächste Lauf den Sicherheitsabgleich nach");
        Check((await replica.SynchronizeMusicAsync(target, verifyContent: false, fullCatalog: false)).Metrics is { FullCatalogLoads: 0 },
            "Nach erfolgreichem Sicherheitsabgleich laufen wieder Änderungsabfragen beziehungsweise gemeldete Nachlesungen");
        Check((await replica.SynchronizeMusicAsync(target, verifyContent: false, fullCatalog: true)).Metrics is { FullCatalogLoads: 1 },
            "Der ausdrückliche Abgleich fragt den Katalog weiterhin vollständig ab");

        // Ein gemeldetes gelöschtes Dokument verschwindet; eine nicht gemeldete harte Löschung erkennt die Zählprüfung.
        string deletedId = published.Catalog.Last().DocumentId;
        backend.Documents.TryRemove("musikredaktion_catalog/" + deletedId, out _);
        feed.Change!(new(deletedId, 0, Deleted: true));
        var deleted = await replica.SynchronizeMusicAsync(target, verifyContent: false, fullCatalog: false);
        Check(deleted.Metrics is { FullCatalogLoads: 0, TargetedReads: 1 } && deleted.Catalog.All(entry => entry.DocumentId != deletedId),
            "Ein gemeldetes gelöschtes Dokument wird gezielt bestätigt und nicht mehr angeboten");
        string silentId = published.Catalog.First(entry => entry.DocumentId != deletedId && entry.DocumentId != changedId && entry.DocumentId != duringId).DocumentId;
        backend.Documents.TryRemove("musikredaktion_catalog/" + silentId, out _);
        feed.State(MusicFeedState.Reconnecting); feed.State(MusicFeedState.Connected);
        var silent = await replica.SynchronizeMusicAsync(target, verifyContent: false, fullCatalog: false);
        Check(silent.Metrics is { FullCatalogLoads: 1, CountQueries: 1 } && silent.Catalog.All(entry => entry.DocumentId != silentId),
            "Eine außerhalb des Musikdienstes vorgenommene harte Löschung erkennt die Zählprüfung und gleicht vollständig ab");

        // Neustart mit vorhandenem lokalem Katalog und Änderungen während der Offlinezeit.
        replica.Dispose();
        using (var dueAfterRestart = backend.Repository("requester", replicaProfile))
        {
            dueAfterRestart.CatalogCache.Clock = () => DateTimeOffset.UtcNow.AddHours(50);
            Check(dueAfterRestart.CatalogCache.Decide(false) == CatalogReadMode.Full,
                "Der fällige tägliche Sicherheitsabgleich ist auch nach einem Neustart aus dem lokalen Katalog erkennbar");
        }
        string offlineId = published.Catalog.First(entry => entry.DocumentId != deletedId && entry.DocumentId != silentId).DocumentId;
        ChangeCatalogTitle(backend, offlineId, "Offline geändert");
        var restarted = backend.Repository("requester", replicaProfile);
        var afterRestart = await restarted.SynchronizeMusicAsync(target, verifyContent: false, fullCatalog: false);
        Check(afterRestart.Metrics is { Mode: "aenderungen", FullCatalogLoads: 0, ChangeQueries: >= 1 } && afterRestart.Downloaded == 0
            && afterRestart.Catalog.Single(entry => entry.DocumentId == offlineId).Title == "Offline geändert" && afterRestart.Catalog.Count == 10,
            "Nach einem Neustart verwendet die Musikredaktion den lokalen Katalog und holt nur die Offline-Änderungen nach");

        // Verspätet bestätigte Schreibvorgänge: syncSharedMusic setzt updatedAt vor dem Commit. Ein Zeitstempel
        // bis zehn Minuten vor dem gespeicherten Stand wird noch erfasst; ein älterer liegt außerhalb des
        // Vertrags (höchstens 120 Sekunden Funktionslaufzeit) und wird erst beim vollständigen Abgleich übernommen.
        var stand = new DateTimeOffset(restarted.CatalogCache.LocalStore.Read().MaxUpdatedAt, TimeSpan.Zero);
        var candidates = afterRestart.Catalog.Where(entry => entry.DocumentId != offlineId).Select(entry => entry.DocumentId).Take(2).ToArray();
        ChangeCatalogTitle(backend, candidates[0], "Verspätet bestätigt", stand.AddMinutes(-5));
        ChangeCatalogTitle(backend, candidates[1], "Außerhalb der Überlappung", stand.AddMinutes(-15));
        var late = await restarted.SynchronizeMusicAsync(target, verifyContent: false, fullCatalog: false);
        Check(late.Catalog.Single(entry => entry.DocumentId == candidates[0]).Title == "Verspätet bestätigt"
            && late.Catalog.Single(entry => entry.DocumentId == candidates[1]).Title != "Außerhalb der Überlappung",
            "Ein bis zu zehn Minuten verspätet bestätigter Schreibvorgang wird von der Änderungsabfrage erfasst; ein älterer Zeitstempel liegt außerhalb des Vertrags");
        var corrected = await restarted.SynchronizeMusicAsync(target, verifyContent: false);
        Check(corrected.Catalog.Single(entry => entry.DocumentId == candidates[1]).Title == "Außerhalb der Überlappung",
            "Der vollständige Abgleich übernimmt auch einen Zeitstempel außerhalb der Überlappung");

        // Rechteentzug: kein Katalogzugriff, der lokale Stand bleibt; nach Wiederfreigabe genügt die Änderungsabfrage.
        backend.SetMusicAccess("requester", true, true, true, enabled: false);
        var denied = await restarted.SynchronizeMusicAsync(target, verifyContent: false, fullCatalog: false);
        Check(denied.Catalog.Count == 0 && denied.Metrics is { FullCatalogLoads: 0, ChangeQueries: 0 },
            "Ohne Musikfreigabe wird der gemeinsame Katalog weder gelesen noch angezeigt");
        backend.SetMusicAccess("requester", true, true, true);
        Check((await restarted.SynchronizeMusicAsync(target, verifyContent: false, fullCatalog: false)).Metrics is { Mode: "aenderungen", FullCatalogLoads: 0, CatalogDocuments: 10 },
            "Nach erneuter Freigabe genügt die Änderungsabfrage gegen den erhaltenen lokalen Katalog");
        restarted.Dispose();

        // Unvollständiger und beschädigter lokaler Speicher führen zur vollständigen Abfrage.
        string database = Directory.GetFiles(replicaProfile, "musikkatalog-*.db").Single();
        using (var connection = new Microsoft.Data.Sqlite.SqliteConnection("Data Source=" + database + ";Pooling=False"))
        {
            connection.Open(); using var command = connection.CreateCommand();
            command.CommandText = "UPDATE meta SET value = '0' WHERE key = 'complete';"; command.ExecuteNonQuery();
        }
        using (var incomplete = backend.Repository("requester", replicaProfile))
            Check((await incomplete.SynchronizeMusicAsync(target, verifyContent: false, fullCatalog: false)).Metrics is { Mode: "vollstaendig", FullCatalogLoads: 1, CatalogDocuments: 10 },
                "Ein nicht als vollständig bestätigter lokaler Katalog wird vollständig neu geladen");
        foreach (string file in Directory.GetFiles(replicaProfile, "musikkatalog-*")) File.Delete(file);
        File.WriteAllText(database, "beschädigt – keine SQLite-Datei");
        using (var damaged = backend.Repository("requester", replicaProfile))
        {
            var rebuilt = await damaged.SynchronizeMusicAsync(target, verifyContent: false, fullCatalog: false);
            Check(rebuilt.Metrics is { Mode: "vollstaendig", FullCatalogLoads: 1, CatalogDocuments: 10 } && rebuilt.Downloaded == 0,
                "Ein beschädigter lokaler Katalog wird verworfen und vollständig neu aufgebaut, ohne Musikdateien erneut zu übertragen");
        }

        string log = File.ReadAllText(Path.Combine(replicaProfile, SharedMusicMetricsLog.FileName));
        Check(log.Contains("modus=gemeldet", StringComparison.Ordinal) && log.Contains("modus=aenderungen", StringComparison.Ordinal)
            && !log.Contains("Kostenprobe", StringComparison.Ordinal) && !log.Contains("Testgenerator", StringComparison.Ordinal) && !log.Contains("requester", StringComparison.Ordinal),
            "Das Messprotokoll enthält Zählerstände, aber keine Titel, Interpreten oder Kontokennungen");
        string bounded = Path.Combine(root, "Begrenztes-Protokoll");
        for (int line = 0; line < SharedMusicMetricsLog.MaximumLines + 5; line++) SharedMusicMetricsLog.Append(bounded, new(1, 0, 0, 0, 0, 0, 0, 0, 0, 0, "gemeldet"));
        Check(File.ReadAllLines(Path.Combine(bounded, SharedMusicMetricsLog.FileName)).Length == SharedMusicMetricsLog.MaximumLines,
            "Das Messprotokoll bleibt auf eine feste Zeilenzahl begrenzt");
        await RetryCostAuditAsync();
        await RemovedAudioCleanupAuditAsync();
    }

    static async Task RetryCostAuditAsync()
    {
        Check(MusicSyncCoordinator.RetryDelay(0) == TimeSpan.FromSeconds(5) && MusicSyncCoordinator.RetryDelay(5) == TimeSpan.FromSeconds(120)
            && MusicSyncCoordinator.RetryDelay(MusicSyncCoordinator.QuickRetries) == MusicSyncCoordinator.SlowRetryInterval
            && MusicSyncCoordinator.RetryDelay(500) == TimeSpan.FromMinutes(30),
            "Automatische Neuversuche: sechs schnelle bis 120 Sekunden, danach nur noch alle 30 Minuten statt endlos alle zwei Minuten");
        string root = Path.Combine(_root, "Kostengrenzen-Wiederholung"), source = Path.Combine(root, "Quelle");
        var backend = new PreviewBackend();
        TestAudio(source, "Dauerhaft kaputt", "Testgenerator"); TestAudio(source, "Vorübergehend gestört", "Testgenerator");
        IReadOnlyList<MusicEntry> catalog;
        using (var publisher = backend.Repository("editor", Path.Combine(root, "Quellprofil"))) catalog = (await publisher.SynchronizeMusicAsync(source)).Catalog;
        string broken = catalog.Single(entry => entry.Title == "Dauerhaft kaputt").DocumentId;
        RewriteCatalogDocument(backend, broken, fields => fields["downloadSize"] = new JsonObject { ["integerValue"] = "0" });
        using var reader = backend.Repository("requester", Path.Combine(root, "Leseprofil"));
        string target = Path.Combine(root, "Ziel"); Directory.CreateDirectory(target);
        var permanent = await reader.SynchronizeMusicAsync(target);
        var issue = permanent.Issues!.Single(item => item.DocumentId == broken);
        Check(!permanent.RetryNeeded && !issue.AutomaticRetry && issue.IsDownload && issue.Message.Contains("Dauerhaft kaputt", StringComparison.Ordinal)
            && Directory.GetFiles(target, "*.mp3").Length == 1,
            "Ein unbrauchbarer Katalogeintrag bleibt als offener Titel sichtbar, startet aber keinen zeitgesteuerten Neuversuch; die übrigen Titel kommen an");
        backend.CorruptDownloads = true;
        string second = Path.Combine(root, "Ziel-Zwei"); Directory.CreateDirectory(second);
        using var other = backend.Repository("future", Path.Combine(root, "Drittprofil"));
        var transient = await other.SynchronizeMusicAsync(second);
        Check(transient.RetryNeeded && transient.Issues!.Any(item => item.AutomaticRetry && item.Title == "Vorübergehend gestört"),
            "Eine fehlerhafte Übertragung bleibt ein vorübergehender Fehler mit begrenztem automatischem Neuversuch");
        backend.CorruptDownloads = false;
    }

    static async Task RemovedAudioCleanupAuditAsync()
    {
        string root = Path.Combine(_root, "Kostengrenzen-Aufräumen"), source = Path.Combine(root, "Bibliothek"), outside = Path.Combine(root, "Ausserhalb");
        Directory.CreateDirectory(outside);
        var backend = new PreviewBackend();
        backend.SetMusicAccess("editor", true, true, true, owner: true);
        var files = Enumerable.Range(1, 3).Select(index => TestAudio(source, $"Aufräumprobe {index}", "Testgenerator")).ToArray();
        using var owner = backend.Repository("editor", Path.Combine(root, "Hauptprofil"));
        var published = await owner.SynchronizeMusicAsync(source);
        File.Move(files[0], Path.Combine(outside, Path.GetFileName(files[0])));
        var removed = await owner.SynchronizeMusicAsync(source, verifyContent: false, fullCatalog: false);
        Check(removed.Removed == 1 && removed.Metrics is { StorageListings: 1, FullCatalogLoads: 0 } && backend.Objects.Count == 2,
            "Ein neuer Löschvermerk wird gezielt nachgelesen und einmal aufgeräumt, ohne vollständige Katalogabfrage");
        var calm = await owner.SynchronizeMusicAsync(source, verifyContent: false, fullCatalog: false);
        Check(calm.Metrics is { StorageListings: 0 }, "Ein bereits aufgeräumter Löschvermerk löst keine weitere Storage-Auflistung aus");

        // Unterbrochenes Aufräumen setzt der nächste Lauf fort.
        backend.DenyStorageReads = true;
        File.Move(files[1], Path.Combine(outside, Path.GetFileName(files[1])));
        bool interrupted = false;
        try { await owner.SynchronizeMusicAsync(source, verifyContent: false, fullCatalog: false); }
        catch (InvalidOperationException) { interrupted = true; }
        backend.DenyStorageReads = false;
        Check(interrupted && backend.Objects.Count == 2, "Ein verweigertes Auflisten bricht das Aufräumen ab, ohne etwas als erledigt zu merken");
        var resumed = await owner.SynchronizeMusicAsync(source, verifyContent: false, fullCatalog: false);
        Check(resumed.Metrics is { StorageListings: 1 } && backend.Objects.Count == 1,
            "Der nächste Lauf räumt nur den unterbrochenen Löschvermerk auf");

        // Ein erneut gesetzter Vermerk und ein ausdrücklicher Abgleich räumen erneut auf; aktive Titel nie.
        string again = published.Catalog.Single(entry => entry.Title == "Aufräumprobe 1").DocumentId;
        RewriteCatalogDocument(backend, again);
        backend.Objects["musikredaktion_downloads/" + again + "/" + new string('a', 64)] = [1, 2, 3];
        var renewed = await owner.SynchronizeMusicAsync(source, verifyContent: false, fullCatalog: false);
        Check(renewed.Metrics is { StorageListings: 1 } && !backend.Objects.Keys.Any(key => key.Contains(again, StringComparison.Ordinal)) && backend.Objects.Count == 1,
            "Ein neu gesetzter Löschvermerk wird wieder aufgeräumt, der aktive Titel bleibt unberührt");
        File.WriteAllText(Path.Combine(root, "Hauptprofil", "removed-audio-cleanup.json"), "{ beschädigt");
        var damaged = await owner.SynchronizeMusicAsync(source, verifyContent: false, fullCatalog: false);
        Check(damaged.Metrics is { StorageListings: 2 } && backend.Objects.Count == 1,
            "Ein beschädigter Aufräumvermerk kostet nur ein erneutes Auflisten und löscht keine aktive Datei");
        var full = await owner.SynchronizeMusicAsync(source, verifyContent: false);
        Check(full.Metrics is { StorageListings: 2 } && backend.Objects.Count == 1,
            "Der ausdrückliche Vollabgleich räumt alle Löschvermerke erneut auf und erhält die aktive Datei");
    }
}
