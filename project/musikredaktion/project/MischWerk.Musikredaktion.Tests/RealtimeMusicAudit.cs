using System.IO;
using System.Windows.Controls;
using System.Windows.Threading;
using MischWerk.Musikredaktion;
using MischWerk.Musikredaktion.Models;
using MischWerk.Musikredaktion.Services;

internal static partial class Program
{
    static async Task RealtimeReplicaAuditAsync()
    {
        var backend=new PreviewBackend();
        string root=Path.Combine(_root,"Ressourcenschonende-Zweitkopie"),source=Path.Combine(root,"Hauptbibliothek"),target=Path.Combine(root,"Zweiter-PC");
        Directory.CreateDirectory(source);Directory.CreateDirectory(target);
        string first=TestAudio(source,"Erster Nachbartitel","Testgenerator"),second=TestAudio(source,"Unveränderter Nachbartitel","Testgenerator");
        using var owner=backend.Repository("editor",Path.Combine(root,"Hauptprofil"));
        using var replica=backend.Repository("requester",Path.Combine(root,"Zweitprofil"));
        await owner.SynchronizeMusicAsync(source);await replica.SynchronizeMusicAsync(target);
        using(var tags=TagLib.File.Create(first)){tags.Tag.Title="Neue verbindliche Angabe";tags.Save();}
        await owner.SynchronizeMusicAsync(source,verifyContent:false);
        SharedMusicSyncResult result;
        using(var locked=new FileStream(Path.Combine(target,Path.GetFileName(second)),FileMode.Open,FileAccess.Read,FileShare.None))
            result=await replica.SynchronizeMusicAsync(target,verifyContent:false);
        Check(result.MetadataUpdated==1&&result.Warnings.Count==0&&result.Downloaded==0&&result.Uploaded==0,
            "Auch ein anderer PC übernimmt eine einzelne verbindliche Tagänderung ohne Audio-Transfer und ohne Öffnen unveränderter Nachbardateien");
        using var confirmed=TagLib.File.Create(Path.Combine(target,Path.GetFileName(first)));
        Check(confirmed.Tag.Title=="Neue verbindliche Angabe","Die ressourcenschonende Zweitkopie behält den verbindlichen Tagstand der Hauptbibliothek");
    }

    sealed class TestCatalogFeed : IMusicCatalogListener
    {
        internal Action<MusicCatalogChange>? Change;
        internal Action<MusicFeedState>? State;
        internal int Starts, Stops;
        public async Task RunAsync(Action<MusicCatalogChange> changed, Action<MusicFeedState> state, CancellationToken ct)
        {
            Change = changed; State = state; Interlocked.Increment(ref Starts); state(MusicFeedState.Connected);
            try { await Task.Delay(Timeout.InfiniteTimeSpan, ct); }
            finally { Interlocked.Increment(ref Stops); }
        }
        internal void Emit(PreviewBackend backend, string id)
        {
            var document = backend.Documents["musikredaktion_catalog/" + id];
            Change!(new(id, DateTimeOffset.Parse(document.GetProperty("updateTime").GetString()!).UtcTicks));
        }
    }

    static void MusicQuietPeriod(double seconds)
    {
        var frame = new DispatcherFrame();
        var timer = new DispatcherTimer { Interval = TimeSpan.FromSeconds(seconds) };
        timer.Tick += (_, _) => { timer.Stop(); frame.Continue = false; };
        timer.Start(); Dispatcher.PushFrame(frame);
    }

    static void RealtimeMusicWindowAudit()
    {
        var backend = new PreviewBackend();
        string root = Path.Combine(_root, "Änderungsgesteuerter-Abgleich"), folder = Path.Combine(root, "Musik");
        Directory.CreateDirectory(folder);
        string first = TestAudio(folder, "Erster", "Testgenerator"), other = TestAudio(folder, "Zweiter", "Testgenerator");
        var settings = new MusicFolderSettings(null, null, []) { MusicFolderPath = folder, PersistencePath = Path.Combine(root, "music-folders.json") };
        var feed = new TestCatalogFeed();
        var window = new MainWindow(new UserProfile("editor", UserRole.Editor), PreviewBackend.SessionFor("editor"),
            backend.Repository("editor", root, feed), backend.Identity(root), settings);
        ShowOffscreen(window);
        PumpUntil(() => window.MusicSync.SyncedOnce is true && window.MusicSync.IsBusy is false && feed.Starts == 1, "Der initiale Abgleich mit Änderungsverbindung wird nicht fertig.");
        int reads = backend.CatalogReads;
        foreach (string id in backend.Documents.Keys.Where(key=>key.StartsWith("musikredaktion_catalog/")).Select(key=>key.Split('/')[1])) feed.Emit(backend,id);
        MusicQuietPeriod(2.5);
        Check(backend.CatalogReads==reads && !Control<TextBlock>(window,"ConnectionBadgeText").Text.Contains("läuft"),
            "Unveränderte Anfangsmeldungen starten weder einen Katalogabruf noch eine sichtbare Synchronisierung");
        feed.State!(MusicFeedState.Reconnecting); MusicQuietPeriod(.1);
        Check(Control<TextBlock>(window,"ConnectionBadgeText").Text=="Verbindung unterbrochen" && backend.CatalogReads==reads,
            "Ein Verbindungsabbruch erhält den bestätigten Bestand und löst keinen Dateiscan aus");
        feed.State(MusicFeedState.Connected); MusicQuietPeriod(.1);
        Check(Control<TextBlock>(window,"ConnectionBadgeText").Text=="Synchronisiert" && backend.CatalogReads==reads,
            "Wiederverbinden ohne Änderung startet keinen erneuten Musikabgleich");
        string incoming = Path.Combine(root,"Anderer-PC");Directory.CreateDirectory(incoming);string remoteFile = TestAudio(incoming,"Neu aus der Cloud","Testgenerator");
        using var remote=backend.Repository("requester",Path.Combine(root,"Anderes-Profil"));
        var sent=remote.SynchronizeMusicAsync(incoming);Complete(sent);
        string remoteId=sent.Result.Catalog.Single(entry=>entry.Title=="Neu aus der Cloud").DocumentId;
        var downloadGate=new TaskCompletionSource(TaskCreationOptions.RunContinuationsAsynchronously);
        backend.BeforeStorageRead=downloadGate.Task;
        for(int count=0;count<25;count++)feed.Emit(backend,remoteId);
        PumpUntil(()=>window.MusicSync.IsBusy is true,"Die tatsächliche Cloudänderung startet keinen Abgleich.");
        feed.State(MusicFeedState.Reconnecting);MusicQuietPeriod(.1);downloadGate.TrySetResult();
        PumpUntil(()=>Directory.GetFiles(folder,"*.mp3").Length==3&&window.MusicSync.IsBusy is false,"Eine tatsächliche Cloudänderung kommt nicht automatisch an.");
        Check(Control<TextBlock>(window,"ConnectionBadgeText").Text=="Verbindung unterbrochen","Ein während des Downloads unterbrochener Änderungsstream bleibt nach dem Dateiabgleich sichtbar unterbrochen");
        feed.State(MusicFeedState.Connected);MusicQuietPeriod(.1);
        reads=backend.CatalogReads;int downloads=backend.Downloads;
        MusicQuietPeriod(3);
        Check(backend.CatalogReads==reads && backend.Downloads==downloads && Directory.GetFiles(folder,"*.mp3").Length==3,
            "Gebündelte Cloudmeldungen und eigene Downloadereignisse erzeugen keinen zweiten Katalogabruf oder Rückupload");
        string receivedFile = Path.Combine(folder, Path.GetFileName(remoteFile));
        long priorUploaded = backend.UploadedAudioBytes, priorDownloaded = backend.DownloadedAudioBytes;
        using (var tags = TagLib.File.Create(remoteFile))
        {
            tags.Tag.Title = "Gemeinsam korrigierter Titel"; tags.Tag.Performers = ["Gemeinsamer Künstler"];
            tags.Tag.Genres = ["Funk", "Soul"]; tags.Tag.Year = 1987; tags.Save();
        }
        var basis = RampFileStore.Read(remoteFile, CancellationToken.None);
        var ramp = RampFileStore.Automatic(basis, new("estimated", 500, 2000, 2000, 960)) with
        { State = "corrected", Origin = "manual", Method = "manual", ModelSha256 = null, AnalysisVersion = "manual-v1", UncertaintyMs = 0, Revision = 1 };
        var saved = Task.Run(() => RampFileStore.Apply(basis, ramp, CancellationToken.None)); Complete(saved);
        Check(saved.Result, "Eine bestehende gemeinsame Datei wird auf dem anderen PC mit neuen Tags und manueller Ramp bearbeitet");
        Complete(remote.SynchronizeMusicAsync(incoming));
        feed.Emit(backend, remoteId);
        PumpUntil(() =>
        {
            if (window.MusicSync.IsBusy is not false) return false;
            using var tags = TagLib.File.Create(receivedFile);
            return tags.Tag.Title == "Gemeinsam korrigierter Titel" && tags.Tag.Performers.SequenceEqual(["Gemeinsamer Künstler"])
                && tags.Tag.Genres.SequenceEqual(["Funk", "Soul"]) && tags.Tag.Year == 1987
                && RampTagCodec.Read(receivedFile, basis.AudioHash) is { RampMs: 500, Origin: "manual" };
        }, "Tags und Ramp der bestehenden Empfängerdatei werden nach dem Cloudsignal nicht automatisch übernommen.");
        Check(backend.UploadedAudioBytes == priorUploaded && backend.DownloadedAudioBytes == priorDownloaded
            && Directory.GetFiles(folder, "*.mp3").Length == 3,
            "Ohne Klick oder Auswahl übernimmt die laufende WPF-App neue Cloud-Tags und Ramp in vorhandene Titel ohne Audioübertragung oder Dubletten");
        long uploaded=backend.UploadedAudioBytes;
        using(var locked=new FileStream(other,FileMode.Open,FileAccess.Read,FileShare.None))
        {
            DateTime before=File.GetLastWriteTimeUtc(first);
            using(var tags=TagLib.File.Create(first)){tags.Tag.Title="Andere";tags.Save();}
            File.SetLastWriteTimeUtc(first,before);
            PumpUntil(()=>backend.Documents.Values.Any(doc=>doc.GetProperty("name").GetString()!.Contains("musikredaktion_catalog/")
                && doc.GetProperty("fields").TryGetProperty("title",out var value)&&value.GetProperty("stringValue").GetString()=="Andere")
                && window.MusicSync.IsBusy is false,"Lokale Tagänderung mit erhaltenem Dateidatum wird nicht übernommen.");
            Check(Control<TextBlock>(window,"ConnectionBadgeText").Text=="Synchronisiert" && backend.UploadedAudioBytes==uploaded,
                "Eine einzelne Tagänderung wird ohne Audio-Upload und ohne Lesen der gesperrten unveränderten Nachbardatei abgeglichen");
        }
        string changedId=backend.Documents.First(pair=>pair.Key.StartsWith("musikredaktion_catalog/")
            &&pair.Value.GetProperty("fields").GetProperty("title").GetProperty("stringValue").GetString()=="Andere").Key.Split('/')[1];
        for(int count=0;count<10;count++)feed.Emit(backend,changedId);
        reads=backend.CatalogReads;MusicQuietPeriod(3);
        Check(backend.CatalogReads==reads,"Nach einer tatsächlichen lokalen Änderung kehrt der Abgleich ohne Kontrollschleife in Ruhe zurück");
        Check(MainWindow.MusicSyncSummary(new(0,0,[],[])).EndsWith("Auf aktuellem Stand")
            && !MainWindow.MusicSyncSummary(new(0,0,[],[])).Contains("hochgeladen"),"Ein unveränderter Bestand zeigt keine dauernden Null-Übertragungszähler");
        window.Close();PumpUntil(()=>feed.Stops==1,"Der Änderungsstream bleibt nach Fensterschluss aktiv.");
        Check(feed.Starts==1 && feed.Stops==1,"Fensterschluss beendet die einzige Änderungsverbindung und hinterlässt keinen Abfragetimer");
    }

    static void RealtimeIdleAudit()
    {
        var backend=new PreviewBackend();var feed=new TestCatalogFeed();
        string root=Path.Combine(_root,"Ruhender-Abgleich"),folder=Path.Combine(root,"Musik");Directory.CreateDirectory(folder);
        string file=TestAudio(folder,"Ruheprobe","Testgenerator");
        using (var seed = backend.Repository("editor", root)) Complete(seed.SynchronizeMusicAsync(folder));
        var basis = RampFileStore.Read(file, CancellationToken.None);
        var ramp = RampFileStore.Automatic(basis, new("estimated", 500, 2000, 2000, 960)) with
        { State = "corrected", Origin = "manual", Method = "manual", ModelSha256 = null, AnalysisVersion = "manual-v1", UncertaintyMs = 0, Revision = 3 };
        var savedRamp = Task.Run(() => RampFileStore.Apply(basis, ramp, CancellationToken.None)); Complete(savedRamp);
        Check(savedRamp.Result, "Die Ruheprüfung beginnt mit einer offenen manuellen Ramp und lokalem Revisionszähler 0");
        var settings=new MusicFolderSettings(null,null,[]){MusicFolderPath=folder,PersistencePath=Path.Combine(root,"music-folders.json")};
        var window=new MainWindow(new UserProfile("editor",UserRole.Editor),PreviewBackend.SessionFor("editor"),
            backend.Repository("editor",root,feed),backend.Identity(root),settings);ShowOffscreen(window);
        PumpUntil(()=>window.MusicSync.SyncedOnce is true&&window.MusicSync.IsBusy is false&&feed.Starts==1,"Ruheprüfung startet nicht.");
        Check(backend.Documents.Values.Any(document => document.GetProperty("fields").TryGetProperty("ramp", out _))
            && window.MusicSync.RetryNeeded is false, "Die Oberfläche überträgt die berechtigte Ramp und beendet den Wiederholungsplan");
        int reads=backend.CatalogReads;
        MusicQuietPeriod(3);
        Check(backend.CatalogReads == reads, "Eigene Dateiereignisse nach Ramp-Bestätigung lösen keinen weiteren Katalogabruf aus");
        string summary=Control<TextBlock>(window,"FooterText").Text;
        using(var locked=new FileStream(file,FileMode.Open,FileAccess.Read,FileShare.None))MusicQuietPeriod(65);
        Check(backend.CatalogReads==reads&&Control<TextBlock>(window,"FooterText").Text==summary
            &&Control<TextBlock>(window,"ConnectionBadgeText").Text=="Synchronisiert", "65 Sekunden nach Ramp-Übertragung: kein Katalogabruf, kein Dateiscan, keine wiederkehrende Konfliktmeldung");
        window.Close();PumpUntil(()=>feed.Stops==1,"Änderungsstream der Ruheprüfung bleibt aktiv.");
    }

    static void RealtimeRetryWindowAudit()
    {
        var backend=new PreviewBackend();var feed=new TestCatalogFeed();
        string root=Path.Combine(_root,"Gezielter-Fehlerneuversuch"),remoteFolder=Path.Combine(root,"Quelle"),folder=Path.Combine(root,"Musik");
        Directory.CreateDirectory(remoteFolder);Directory.CreateDirectory(folder);TestAudio(remoteFolder,"Verbindungsprobe","Testgenerator");
        using(var publisher=backend.Repository("requester",Path.Combine(root,"Quellprofil")))Complete(publisher.SynchronizeMusicAsync(remoteFolder));
        backend.CorruptDownloads=true;
        var settings=new MusicFolderSettings(null,null,[]){MusicFolderPath=folder,PersistencePath=Path.Combine(root,"music-folders.json")};
        var window=new MainWindow(new UserProfile("editor",UserRole.Editor),PreviewBackend.SessionFor("editor"),
            backend.Repository("editor",root,feed),backend.Identity(root),settings);
        window.MusicSync.RequestContentVerification();
        ShowOffscreen(window);
        PumpUntil(()=>window.MusicSync.RetryNeeded is true&&feed.Starts==1,"Der unterbrochene Download wird nicht erkannt.");
        Check(window.MusicSync.VerifyContentPending is false,"Auch eine fehlgeschlagene ausdrückliche Vollprüfung erzwingt keine weitere Vollprüfung im automatischen Neuversuch");
        // Das Anfangssignal darf einmal einen bereits gescheiterten Vorgang wieder aufnehmen.
        MusicQuietPeriod(2.5);
        int reads=backend.CatalogReads;
        MusicQuietPeriod(1);
        Check(backend.CatalogReads==reads,"Temporäre eigene Dateien erzeugen bei einem Fehler keine schnelle Wiederholungsschleife");
        backend.CorruptDownloads=false;
        PumpUntil(()=>Control<TextBlock>(window,"ConnectionBadgeText").Text=="Synchronisiert"&&Directory.GetFiles(folder,"*.mp3").Length==1,
            "Nach dem gezielten Fehlerneuversuch wird die Datei nicht automatisch übernommen.");
        reads=backend.CatalogReads;MusicQuietPeriod(3);
        Check(backend.CatalogReads==reads,"Ein erfolgreicher Fehlerneuversuch beendet den Wiederholungsplan vollständig");
        window.Close();PumpUntil(()=>feed.Stops==1,"Fehlerprüfungsstream bleibt aktiv.");
    }
}
