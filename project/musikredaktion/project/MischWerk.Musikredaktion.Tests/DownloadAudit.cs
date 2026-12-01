using System.IO;
using System.Text.Json;
using System.Windows.Controls;
using MischWerk.MusikDownload;
using MischWerk.Musikredaktion;
using MischWerk.Musikredaktion.Models;
using MischWerk.Musikredaktion.Services;
using MischWerk.Musikredaktion.Views;
using DownloadEncoder = MischWerk.MusikDownload.AudioEncoder;

internal static partial class Program
{
    static string SyntheticDownloadId() => Guid.NewGuid().ToString("N")[..11];
    static async Task OnlinePlaylistAuditAsync(string input)
    {
        string tools = Path.Combine(AppContext.BaseDirectory, "Download", "Werkzeuge");
        var source = YouTubeUrl.Parse(input);
        var collection = await new AlbumService(tools, Path.Combine(_root, "Online-Playlist")).LoadAsync(input);
        Check(collection.Tracks.Any(track => track.Available), "Der ausdrücklich übergebene Playlist-Link liefert eine echte Titelauswahl");
        if (source.Id.StartsWith("RD", StringComparison.Ordinal))
            Check(collection.Tracks.Count <= AlbumService.MaximumMixTracks && collection.Tracks.Any(track => track.VideoId == YouTubeUrl.Parse(source.SingleVideoUrl!).Id),
                "Der echte Radio-Mix behält das Startvideo und bleibt auf die angekündigte Auswahl begrenzt");
        await File.WriteAllTextAsync(Path.Combine(_root, "Online-Playlist.json"), JsonSerializer.Serialize(collection));
        Console.WriteLine($"Online-Titelauswahl: {collection.Tracks.Count} Titel. Ausgaben: {_root}");
    }
    static async Task OnlineDownloadAuditAsync(string url)
    {
        string root = Path.Combine(_root, "Live-Download"), output = Path.Combine(root, "Musik"); Directory.CreateDirectory(root);
        var service = new DownloadService(Path.Combine(AppContext.BaseDirectory, "Download", "Werkzeuge"), Path.Combine(root, "Zustand"));
        object gate = new(); DownloadPhase? phase = null;
        service.Log += line => { lock (gate) File.AppendAllText(Path.Combine(root, "Ablauf.log"), line + Environment.NewLine); };
        using var timeout = new CancellationTokenSource(TimeSpan.FromMinutes(5));
        try
        {
            var result = await service.DownloadAsync(new(url, output), new Progress<DownloadProgress>(value =>
            {
                lock (gate) if (phase != value.Phase) { phase = value.Phase; Console.WriteLine(value.Phase + ": " + value.Message); }
            }), timeout.Token);
            using var file = TagLib.File.Create(result.OutputFile);
            Check(result.Verified && file.Properties.AudioBitrate == 320, "Live-Abruf liefert eine vollständig geprüfte MP3 mit 320 kbit/s");
            Check(file.Tag.Title == result.Title && file.Tag.FirstPerformer == result.Artist, "Live-Abruf übernimmt Titel und Interpret als MP3-Tags");
            Check(file.Tag.Genres.All(Aufbereitung.AufbereitungWorkspace.Genres.Contains), "Live-Abruf schreibt ausschließlich erlaubte MischWerk-Genres");
            Check(Path.GetFileName(result.OutputFile).Contains(" - ", StringComparison.Ordinal) && result.OutputFile.StartsWith(output + Path.DirectorySeparatorChar), "Live-Abruf verwendet Titel - Interpret im isolierten Testordner");
            Console.WriteLine("Live-Download erfolgreich: " + result.OutputFile);
        }
        catch (DownloadException ex)
        {
            await File.WriteAllTextAsync(Path.Combine(root, "Fehler.txt"), ex.Message + "\n" + ex.Diagnostic);
            Console.WriteLine("Live-Diagnose: " + root); throw;
        }
    }
    static void WindowsAndDownload()
    {
        var app = new TestApp { ShutdownMode = System.Windows.ShutdownMode.OnExplicitShutdown };
        SynchronizationContext.SetSynchronizationContext(new System.Windows.Threading.DispatcherSynchronizationContext(app.Dispatcher));
        app.Resources.MergedDictionaries.Add(new System.Windows.ResourceDictionary { Source = new Uri("/MischWerk.Musikredaktion;component/Design/Colors.xaml", UriKind.Relative) });
        try { DownloadWindowAudit(); } finally { app.Shutdown(); }
    }
    static async Task DownloadEngineAuditAsync()
    {
        string tools = Path.Combine(AppContext.BaseDirectory, "Download", "Werkzeuge");
        new DownloadService(tools, _root).CheckTools();
        string folder = Path.Combine(_root, "Download-Kodierung"); Directory.CreateDirectory(folder);
        string id = SyntheticDownloadId(), url = "https://www.youtube.com/watch?v=" + id;
        Check(YouTubeUrl.Normalize("https://youtu.be/" + id) == url, "Download erkennt einen einzelnen YouTube-Link ohne fremde Parameter");
        var mix = YouTubeUrl.Parse(url + "&list=RD" + id + "&start_radio=1");
        Check(mix.Kind == SourceKind.Playlist && mix.SingleVideoUrl == url && mix.Url == url + "&list=RD" + id
            && YouTubeUrl.Parse(mix.Url).Url == mix.Url && YouTubeUrl.Normalize(mix.Url) == url,
            "Radio-Mixe bleiben mit Startvideo auflösbar und erlauben weiterhin den gezielten Einzelabruf");
        var clean = MusicMetadataPolicy.Read(JsonSerializer.SerializeToElement(new { id, title = "Testband - Größe &amp; Gefühl (Official Video)", categories = new[] { "Music" } }));
        Check(clean.Title == "Größe & Gefühl" && clean.Artist == "Testband", "Direkter Download trennt Künstler und Titel und bereinigt HTML, Leerzeichen und Videozusätze mit echten Umlauten");
        Check(MusicMetadataPolicy.CleanTitle("  Größe   und Gefühl (Radio Edit) [Official Video]  ") == "Größe und Gefühl (Radio Edit)"
            && MusicMetadataPolicy.CleanArtist("Die Ärzte (Projekt) - Topic") == "Die Ärzte (Projekt)"
            && MusicMetadataPolicy.CleanTitle("Neue Wege (Live)") == "Neue Wege (Live)",
            "Saubere Schreibweise erhält Radio Edit, Live-Fassung und echte Namensbestandteile statt pauschal alle Klammern zu löschen");
        bool rejected = false;
        try { YouTubeUrl.Parse("https://youtube.com.example.invalid/watch?v=" + id); } catch (DownloadException) { rejected = true; }
        Check(rejected, "Download weist fremde und ähnlich benannte Domains ab");
        var metadata = MusicMetadataPolicy.Read(JsonSerializer.SerializeToElement(new { id, title = "Prüftitel", artist = "Testgenerator", categories = new[] { "Music" }, genre = "house music" }));
        Check(metadata.Genre == "house music", "Download erhält die tatsächlich gelesene freie Genrebezeichnung");
        var missing = MusicMetadataPolicy.Read(JsonSerializer.SerializeToElement(new { id, title = "Prüftitel", artist = "Testgenerator", categories = new[] { "Music" }, genre = "Kein bekanntes Genre" }));
        Check(missing.Genre == "Kein bekanntes Genre", "Eine Genrebezeichnung außerhalb der Vorschlagsliste bleibt beim Download erhalten");
        var otherCategory = MusicMetadataPolicy.Read(JsonSerializer.SerializeToElement(new { id, title = "Prüftitel", track = "Song", artist = "Testgenerator", categories = new[] { "Gaming" } }));
        Check(otherCategory.Title == "Song" && otherCategory.Artist == "Testgenerator", "Die ausdrückliche Titelauswahl bleibt trotz einer abweichenden YouTube-Kategorie erhalten");
        DownloadMetadataAcceptanceAudit();
        var runner = new ProcessRunner();
        foreach (double amplitude in new[] { .01, .5 })
        {
            string input = Path.Combine(folder, amplitude.ToString(System.Globalization.CultureInfo.InvariantCulture) + ".wav"), encoded = input + ".mp3";
            string signal = "aevalsrc=" + amplitude.ToString(System.Globalization.CultureInfo.InvariantCulture) + "*sin(2*PI*440*t):s=44100:d=2";
            int code = await runner.RunAsync(Path.Combine(tools, "ffmpeg.exe"), ["-v", "error", "-f", "lavfi", "-i", signal, "-y", input], (_, _) => { }, default);
            if (code != 0) throw new Exception("Synthetische Download-Audioprobe konnte nicht erzeugt werden.");
            await new DownloadEncoder(tools).ConvertAsync(input, encoded, 320, metadata, 2);
            using var tags = TagLib.File.Create(encoded);
            Check(tags.Properties.AudioBitrate == 320 && tags.Tag.Title == metadata.Title && tags.Tag.FirstPerformer == metadata.Artist
                && tags.Tag.Genres.SequenceEqual([metadata.Genre!]) && string.IsNullOrEmpty(tags.Tag.Album) && string.IsNullOrEmpty(tags.Tag.Comment),
                "Download kodiert tatsächlich 320 kbit/s und schreibt nur die vereinbarten Musik-Tags: " + amplitude);
            string raw = encoded + ".raw";
            await runner.RunAsync(Path.Combine(tools, "ffmpeg.exe"), ["-v", "error", "-i", encoded, "-ac", "1", "-f", "f32le", "-y", raw], (_, _) => { }, default);
            byte[] pcm = await File.ReadAllBytesAsync(raw);
            double rms = Math.Sqrt(Enumerable.Range(4410, pcm.Length / 4 - 8820).Average(i => Math.Pow(BitConverter.ToSingle(pcm, i * 4), 2)));
            double db = 20 * Math.Log10(rms / (amplitude / Math.Sqrt(2)));
            Check(Math.Abs(db) < .6, "Leise und laute Quellen behalten ihre Lautstärke ohne Gain-Anpassung: " + amplitude);
        }
        string mp3 = Directory.GetFiles(folder, "*.mp3").First(), target = Path.Combine(folder, "Musik");
        var multiple = MusicMetadataPolicy.Read(JsonSerializer.SerializeToElement(new { id, title = "Mehrere Genres", artist = "Testgenerator", genres = new[] { "Dream Pop", "Nü Jazz / Ätherklänge", "Stil; als Eigenname" } }));
        string multiplePath = Path.Combine(folder, "Mehrfachgenres.mp3");
        multiple = JsonSerializer.Deserialize<MusicMetadata>(JsonSerializer.Serialize(multiple))!;
        await new DownloadEncoder(tools).ConvertAsync(mp3, multiplePath, 320, multiple, 2);
        using (var multipleTags = TagLib.File.Create(multiplePath))
            Check(Aufbereitung.GenreTagCodec.Read(multipleTags, multiplePath).SequenceEqual(["Dream Pop", "Nü Jazz / Ätherklänge", "Stil; als Eigenname"]),
                "Download erhält mehrere freie Genrewerte und ihre Satzzeichen auch nach Warteschlangen-Rundlauf und tatsächlicher MP3-Kodierung");
        string unknownArtistFile = Path.Combine(folder, "Offener-Interpret.mp3");
        await new DownloadEncoder(tools).ConvertAsync(mp3, unknownArtistFile, 320, new MusicMetadata(id, "Offene Angaben", ""), 2);
        using (var unknownTags = TagLib.File.Create(unknownArtistFile))
            Check(unknownTags.Tag.Title == "Offene Angaben" && unknownTags.Tag.Performers.Length == 0 && unknownTags.Properties.AudioBitrate == 320,
                "Fehlender Interpret blockiert die geprüfte MP3-Ausgabe nicht und wird nicht durch einen erfundenen Uploadkanal ersetzt");
        string first = OutputNames.Publish(mp3, target, "Prüftitel", "Testgenerator"), second = OutputNames.Publish(mp3, target, "Prüftitel", "Testgenerator");
        Check(Path.GetFileName(first) == "Prüftitel - Testgenerator.mp3" && Path.GetFileName(second) == "Prüftitel - Testgenerator (2).mp3"
            && Sha(first) == Sha(mp3) && !Directory.GetFiles(target, "*.tmp").Any(), "Download veröffentlicht Titel - Interpret atomar und ohne Überschreiben");
        string longName = OutputNames.Publish(mp3, target, new string('T', 200), new string('I', 200));
        Check(Path.GetFileName(longName).StartsWith("TT", StringComparison.Ordinal) && Path.GetFileName(longName).Contains(" - II", StringComparison.Ordinal),
            "Auch überlange Titel verdrängen den Interpreten nicht aus dem Dateinamen");
        var completed = new CompletedStore(Path.Combine(folder, "Wiedererkennung"));
        var request = new DownloadRequest(url, target, Music: metadata);
        var result = new DownloadResult(id, metadata.Title, first, 2, new FileInfo(first).Length, true, Artist: metadata.Artist, Genre: metadata.Genre);
        await completed.RememberAsync(request, result, default);
        Check((await completed.FindAsync(request, default))?.Reused == true, "Wiederholter Download erkennt ausschließlich unveränderte geprüfte Dateien wieder");
        File.AppendAllText(first, "Änderung");
        Check(await completed.FindAsync(request, default) is null, "Lokal bearbeitete Downloads werden nicht als unveränderte Datei wiederverwendet");
        rejected = false;
        try { await new DownloadEncoder(tools).ConvertAsync(mp3, Path.Combine(folder, "Falsche-Qualität.mp3"), 192, metadata); } catch (DownloadException) { rejected = true; }
        Check(rejected && !File.Exists(Path.Combine(folder, "Falsche-Qualität.mp3")), "Auch unterhalb der Oberfläche sind andere Bitraten ausgeschlossen");
    }

    sealed class SyntheticDownloadBackend : IDownloadBackend
    {
        public string FirstId { get; } = SyntheticDownloadId();
        public string SecondId { get; } = SyntheticDownloadId();
        public string RejectedId { get; } = SyntheticDownloadId();
        public bool Hold;
        public bool FailNext;
        public bool InteractiveScenario;
        public bool PagedAlbum;
        int attempts;
        public int Transfers;
        public Task? TransferGate;
        public Task<MusicMetadata> InspectAsync(string url, CancellationToken token)
        {
            token.ThrowIfCancellationRequested(); string id = YouTubeUrl.Parse(url).Id;
            if (id == RejectedId) throw new DownloadException("Kein Musiktitel", isNonMusic: true);
            return Task.FromResult(new MusicMetadata(id, "Heruntergeladen " + id, "Testgenerator", "House"));
        }
        public Task<AlbumCollection> LoadAlbumAsync(string url, CancellationToken token) => Task.FromResult(new AlbumCollection("synthetisch", "Testalbum", "Testgenerator", url,
            PagedAlbum ? Enumerable.Range(1, 8).Select(i => new AlbumTrack(i, i == 8 ? RejectedId : SyntheticDownloadId(), "Auswahl " + i, "Testgenerator", 2, true)).ToArray()
                : new[] { new AlbumTrack(1, SecondId, "Zweiter Titel", "Testgenerator", 2, true), new AlbumTrack(2, RejectedId, "Keine Musik", "Testgenerator", 2, true) }));
        public async Task<DownloadResult> DownloadAsync(DownloadRequest request, IProgress<DownloadProgress> progress, CancellationToken token)
        {
            if (InteractiveScenario)
            {
                int attempt = ++attempts;
                if (attempt <= 2) await Task.Delay(Timeout.Infinite, token);
                if (attempt == 3) throw new DownloadException("Simulierter Übertragungsfehler");
            }
            if (Hold) await Task.Delay(Timeout.Infinite, token);
            if (TransferGate is { } gate) await gate.WaitAsync(token);
            if (FailNext) { FailNext = false; throw new DownloadException("Simulierter Übertragungsfehler"); }
            token.ThrowIfCancellationRequested(); Transfers++;
            var music = request.Music!;
            string source = TestAudio(Path.Combine(_root, "Synthetischer-Download", Guid.NewGuid().ToString("N")), music.Title, music.Artist);
            string path = OutputNames.Publish(source, request.OutputDirectory, music.Title, music.Artist);
            return new(music.VideoId, music.Title, path, 2, new FileInfo(path).Length, true, Artist: music.Artist, Genre: music.Genre);
        }
    }

    static void DownloadWindowAudit()
    {
        string root = Path.Combine(_root, "Download-Oberfläche"), music = Path.Combine(root, "Musik");
        var backend = new PreviewBackend(); var downloads = new SyntheticDownloadBackend();
        var settings = new MusicFolderSettings(null, null, []) { MusicFolderPath = music, PersistencePath = Path.Combine(root, "settings.json") };
        var window = new MainWindow(new UserProfile("requester", UserRole.Requester), PreviewBackend.SessionFor("requester"), backend.Repository("requester", root), backend.Identity(root), settings);
        var view = Control<MusikDownloadView>(window, "MusikDownloadWorkspaceView"); view.Initialize(Path.Combine(root, "Downloads"), downloads);
        ShowOffscreen(window); PumpUntil(() => window.IsLoaded && window.MusicSync.IsBusy is false, "Download-Fenster lädt nicht.");
        Click(window, "MusikDownloadNavButton");
        var workspace = view.Workspace!;
        Control<TextBox>(view, "UrlInput").Text = "https://youtu.be/" + downloads.FirstId;
        Click(view, "InspectLinkButton");
        PumpUntil(() => !workspace.IsInspecting && workspace.Jobs.Count == 1, "Link wird nicht übernommen.");
        Check(!workspace.IsRunning && downloads.Transfers == 0 && workspace.Jobs[0].State == QueueItemState.Pending,
            "Links hinzufügen startet keinen versteckten Download; der Auftrag wartet sichtbar auf Downloads starten");
        Click(view, "ResumeButton");
        PumpUntil(() => workspace.Jobs.Count == 1 && workspace.Jobs[0].State == QueueItemState.Completed, "Download aus der Oberfläche endet nicht.");
        PumpUntil(() => backend.Documents.Values.Any(d => d.GetProperty("fields").TryGetProperty("title", out var title) && title.GetProperty("stringValue").GetString() == "Heruntergeladen " + downloads.FirstId), "Fertiger Download wird nicht automatisch geteilt.");
        Check(workspace.Jobs[0].Result!.OutputFile.StartsWith(music + Path.DirectorySeparatorChar) && downloads.Transfers == 1,
            "Ein Mitglied startet einen Download über die Oberfläche; fertige Musik landet im festen Ordner und im gemeinsamen Cloud-Bestand");
        Control<TextBox>(view, "UrlInput").Text = "https://www.youtube.com/playlist?list=" + Guid.NewGuid().ToString("N");
        Click(view, "InspectLinkButton");
        PumpUntil(() => workspace.Tracks.Count == 2, "Playlist wird nicht angezeigt.");
        Click(view, "ImportSelectionButton");
        PumpUntil(() => !workspace.IsBusy && workspace.Jobs.Count == 3, "Albumauswahl endet nicht.");
        Check(downloads.Transfers == 1 && workspace.Jobs.Count(j => j.State == QueueItemState.Pending) == 2,
            "Playlist-Auswahl wird ohne vollständige Vorprüfung sofort übernommen und wartet auf den ausdrücklichen Start");
        Click(view, "ResumeButton"); Complete(workspace.WaitForIdleAsync());
        Check(downloads.Transfers == 2 && !workspace.Tracks[1].Available && workspace.Tracks[1].Detail == "Kein Musiktitel",
            "Ein ungeeigneter Playlist-Titel bleibt als Fehler sichtbar; die übrigen Titel werden geladen");
        window.Width = window.MinWidth; window.Height = window.MinHeight; window.UpdateLayout();
        foreach (int index in new[] { 0, 1 })
        {
            Control<TabControl>(view, "DownloadTabs").SelectedIndex = index; window.UpdateLayout();
            Check(Control<DataGrid>(view, index == 0 ? "QueueGrid" : "SelectionGrid").VerticalScrollBarVisibility == ScrollBarVisibility.Auto, "Die Titelliste im Download-Bereich ist scrollbar: Reiter " + index);
        }
        downloads.PagedAlbum = true;
        Control<TextBox>(view, "UrlInput").Text = "https://www.youtube.com/playlist?list=" + Guid.NewGuid().ToString("N"); Click(view, "InspectLinkButton");
        PumpUntil(() => workspace.Tracks.Count == 8 && !workspace.IsInspecting, "Mehrseitige Albumliste erscheint nicht.");
        var selectionGrid = Control<DataGrid>(view, "SelectionGrid");
        Check(selectionGrid.Items.Count == 8, "Alle Playlist-Titel stehen ohne Seitenwechsel in der scrollbaren Auswahl");
        selectionGrid.ScrollIntoView(selectionGrid.Items[7]); window.UpdateLayout();
        Check(selectionGrid.ItemContainerGenerator.ContainerFromIndex(7) is DataGridRow, "Der letzte Playlist-Titel ist durch Scrollen erreichbar");
        Click(view, "SelectNoneButton");
        Check(workspace.Tracks.All(t => !t.IsSelected) && !Control<System.Windows.Controls.Button>(view, "ImportSelectionButton").IsEnabled,
            "Keine hebt sämtliche Auswahlen auf und sperrt den Download ohne Auswahl");
        Click(view, "SelectAllButton"); Click(view, "ImportSelectionButton");
        PumpUntil(() => !workspace.IsBusy && workspace.Jobs.Count == 11, "Mehrseitige Auswahl wird nicht übernommen.");
        Click(view, "ResumeButton"); Complete(workspace.WaitForIdleAsync());
        Check(workspace.Jobs.Count(j => j.State == QueueItemState.Completed) == 9 && workspace.Jobs.Count(j => j.State == QueueItemState.Failed) == 2,
            "Alle übernimmt Titel über sämtliche Seiten; einzelne Fehler blockieren die übrigen Downloads nicht");
        var queueGrid = Control<DataGrid>(view, "QueueGrid");
        Check(queueGrid.Items.Count == workspace.Jobs.Count, "Die scrollbare Warteschlange enthält sämtliche Aufträge");
        queueGrid.ScrollIntoView(queueGrid.Items[queueGrid.Items.Count - 1]); window.UpdateLayout();
        Check(queueGrid.ItemContainerGenerator.ContainerFromIndex(queueGrid.Items.Count - 1) is DataGridRow, "Der letzte Downloadauftrag ist durch Scrollen erreichbar");
        downloads.Hold = true; Control<TextBox>(view, "UrlInput").Text = "https://youtu.be/" + downloads.FirstId; Click(view, "InspectLinkButton");
        PumpUntil(() => !workspace.IsInspecting, "Linkeinlesen endet nicht."); Click(view, "ResumeButton");
        PumpUntil(() => workspace.IsRunning, "Pausenprobe startet nicht."); Click(view, "PauseButton");
        PumpUntil(() => !workspace.IsRunning, "Pause über die Oberfläche endet nicht.");
        Check(workspace.Status == "Pausiert" && Control<System.Windows.Controls.Button>(view, "ResumeButton").IsEnabled, "Pause aktiviert Fortsetzen mit richtigem Status in der Oberfläche");
        downloads.Hold = false; Click(view, "ResumeButton"); PumpUntil(() => !workspace.IsRunning, "Fortsetzen über die Oberfläche endet nicht.");
        Check(workspace.Jobs.Last().State == QueueItemState.Completed, "Fortsetzen in der Oberfläche beendet den pausierten Auftrag");
        downloads.Hold = true; Click(view, "InspectLinkButton"); PumpUntil(() => !workspace.IsInspecting, "Linkeinlesen endet nicht."); Click(view, "ResumeButton"); PumpUntil(() => workspace.IsRunning, "Abbruchprobe startet nicht."); Click(view, "CancelButton");
        PumpUntil(() => !workspace.IsRunning, "Abbrechen über die Oberfläche endet nicht.");
        Check(workspace.Jobs.Last().State == QueueItemState.Cancelled && workspace.Status == "Downloads abgebrochen", "Abbrechen zeigt einen wirklichen Abbruch statt einer Erfolgsmeldung");
        downloads.Hold = false; downloads.FailNext = true; Click(view, "RetryButton");
        Check(!workspace.IsRunning && workspace.Jobs.Last().State == QueueItemState.Pending, "Erneut einreihen startet den Download nicht selbstständig");
        Click(view, "ResumeButton"); PumpUntil(() => !workspace.IsRunning, "Fehlerprobe endet nicht.");
        Check(workspace.Jobs.Last().State == QueueItemState.Failed, "Erneut versuchen bleibt nach einem Übertragungsfehler bedienbar");
        Click(view, "RetryButton"); Click(view, "ResumeButton"); PumpUntil(() => !workspace.IsRunning, "Wiederholung über die Oberfläche endet nicht.");
        Check(workspace.Jobs.Last().State == QueueItemState.Completed, "Erneut versuchen beendet den Auftrag nach behobenem Fehler erfolgreich");
        var completedAudio = workspace.Jobs.Where(job => job.State == QueueItemState.Completed).Select(job => job.Result!.OutputFile).Distinct().ToDictionary(file => file, Sha);
        Click(view, "RemoveCompletedButton");
        Check(workspace.Jobs.All(job => job.State != QueueItemState.Completed) && !Control<System.Windows.Controls.Button>(view, "RemoveCompletedButton").IsEnabled
            && completedAudio.All(pair => File.Exists(pair.Key) && Sha(pair.Key) == pair.Value),
            "Fertige entfernen funktioniert über die Oberfläche und erhält alle Musikdateien");
        DownloadLinksDialogAudit(window);
        window.Close();
        string state = Path.Combine(root, "Pausierte-Aufträge"), oldRoot = Path.Combine(root, "Alt"), newRoot = Path.Combine(root, "Neu");
        downloads.Hold = true;
        using (var paused = new DownloadWorkspace(downloads, state, oldRoot))
        {
            Complete(paused.AddSourceAsync("https://youtu.be/" + downloads.FirstId));
            paused.Resume();
            bool blocked = false;
            try { paused.MusicDirectory = newRoot; } catch (InvalidOperationException) { blocked = true; }
            Check(blocked && paused.MusicDirectory == oldRoot, "Während eines Downloads lässt sich die Zielablage nicht unter dem laufenden Auftrag ändern");
            paused.Pause(); Complete(paused.WaitForIdleAsync());
            Check(paused.Jobs.Single().State == QueueItemState.Pending, "Pause bricht den laufenden Abruf ab und erhält den Auftrag zum Fortsetzen");
        }
        downloads.Hold = false;
        using var restored = new DownloadWorkspace(downloads, state, newRoot);
        Check(!restored.IsRunning && restored.Jobs.Single().Request.OutputDirectory == newRoot, "Wiederhergestellte Aufträge warten und verwenden den aktuell eingestellten Musikordner");
        restored.Resume(); Complete(restored.WaitForIdleAsync());
        Check(restored.Jobs.Single().State == QueueItemState.Completed && Directory.GetFiles(newRoot, "*.mp3").Length == 1 && !Directory.Exists(oldRoot),
            "Fortsetzen nach Neustart schreibt ausschließlich in den neuen Musikordner");
        downloads.FailNext = true;
        Complete(restored.AddSourceAsync("https://youtu.be/" + downloads.SecondId)); restored.Resume(); Complete(restored.WaitForIdleAsync());
        Check(restored.Jobs.Last().State == QueueItemState.Failed, "Fehlgeschlagene Downloads bleiben sichtbar und wiederholbar");
        restored.RetryFailed(); restored.Resume(); Complete(restored.WaitForIdleAsync());
        Check(restored.Jobs.Last().State == QueueItemState.Completed, "Erneut versuchen führt einen fehlgeschlagenen Auftrag tatsächlich erneut aus");
        var multiBackend = new SyntheticDownloadBackend();
        using var multi = new DownloadWorkspace(multiBackend, Path.Combine(root, "Mehrere-Links"), Path.Combine(root, "Mehrfach-Musik"));
        Complete(multi.AddSourceAsync("https://youtu.be/" + multiBackend.FirstId + "\r\nhttps://example.invalid/video\nhttps://www.youtube.com/watch?v="
            + multiBackend.SecondId + " https://www.youtube.com/watch?v=" + multiBackend.FirstId));
        Check(multi.Jobs.Count == 2 && multi.Jobs.All(job => job.State == QueueItemState.Pending) && multiBackend.Transfers == 0
            && multi.Status.Contains("1 Link(s) fehlgeschlagen"),
            "Mehrere URLs werden einzeln und ohne Doppelauftrag übernommen; ein ungültiger Link blockiert keinen gültigen und startet keine Übertragung");
        multi.Resume(); Complete(multi.WaitForIdleAsync());
        Check(multi.Jobs.All(job => job.State == QueueItemState.Completed) && multiBackend.Transfers == 2,
            "Downloads starten verarbeitet die gemeinsam eingefügten URLs vollständig");
        string[] downloadedFiles = Directory.GetFiles(multi.MusicDirectory, "*.mp3");
        var downloadedHashes = downloadedFiles.ToDictionary(file => file, Sha);
        using (var afterRestart = new DownloadWorkspace(multiBackend, Path.Combine(root, "Mehrere-Links"), multi.MusicDirectory))
            Check(afterRestart.Jobs.Count == 0, "Fertige Downloads erscheinen nach einem Neustart nicht erneut in der Warteschlange");
        multi.Jobs.Add(new(new(Guid.NewGuid(), new("https://youtu.be/" + SyntheticDownloadId(), multi.MusicDirectory), "Noch offen", QueueItemState.Pending)));
        multi.Jobs.Add(new(new(Guid.NewGuid(), new("https://youtu.be/" + SyntheticDownloadId(), multi.MusicDirectory), "Fehlgeschlagen", QueueItemState.Failed)));
        multi.RemoveCompleted();
        Check(multi.Jobs.Count == 2 && multi.Jobs.Any(job => job.State == QueueItemState.Pending) && multi.Jobs.Any(job => job.State == QueueItemState.Failed),
            "Fertige entfernen erhält offene und fehlgeschlagene Downloadaufträge");
        Check(downloadedHashes.All(pair => File.Exists(pair.Key) && Sha(pair.Key) == pair.Value),
            "Das Entfernen fertiger Listeneinträge verändert und löscht keine heruntergeladene Musikdatei");
        using var afterRemoval = new DownloadWorkspace(multiBackend, Path.Combine(root, "Mehrere-Links"), multi.MusicDirectory);
        Check(afterRemoval.Jobs.Count == 2, "Nach dem Entfernen bleiben ausschließlich offene und fehlgeschlagene Aufträge gespeichert");
        DownloadStartBoundaryAudit();
    }
}
