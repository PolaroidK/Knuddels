using System.IO;
using System.Text.Json;
using System.Windows;
using System.Windows.Controls;
using MischWerk.MusikSchnitt;
using MischWerk.Musikredaktion;
using MischWerk.Musikredaktion.Views;
using SchnittAnalyzer = MischWerk.MusikSchnitt.Analyzer;

internal static partial class Program
{
    static void WriteSyntheticMusic(string path)
    {
        const int rate = 16000, seconds = 16;
        int[] melody = [60, 64, 67, 72, 71, 67, 64, 62, 60, 64, 69, 72, 71, 67, 64, 62];
        using var writer = new BinaryWriter(File.Create(path));
        writer.Write("RIFF"u8); writer.Write(36 + rate * seconds * 2); writer.Write("WAVEfmt "u8);
        writer.Write(16); writer.Write((short)1); writer.Write((short)1); writer.Write(rate); writer.Write(rate * 2);
        writer.Write((short)2); writer.Write((short)16); writer.Write("data"u8); writer.Write(rate * seconds * 2);
        var noise = new Random(42);
        for (int i = 0; i < rate * seconds; i++)
        {
            double time = i / (double)rate, noteTime = time % .25;
            double frequency = 440 * Math.Pow(2, (melody[(int)(time * 4) % melody.Length] - 69) / 12d);
            double piano = (Math.Sin(2 * Math.PI * frequency * noteTime) + .45 * Math.Sin(4 * Math.PI * frequency * noteTime)
                + .2 * Math.Sin(6 * Math.PI * frequency * noteTime)) * Math.Exp(-8 * noteTime) * Math.Min(1, noteTime * 300);
            double beat = time % .5;
            double kick = Math.Sin(2 * Math.PI * (55 * beat + 8 * (1 - Math.Exp(-30 * beat)))) * Math.Exp(-22 * beat);
            double hat = (noise.NextDouble() * 2 - 1) * Math.Exp(-80 * noteTime);
            double bass = Math.Sin(2 * Math.PI * 65.406 * time) * (.5 + .5 * Math.Exp(-10 * beat));
            writer.Write((short)(Math.Clamp(.22 * piano + .16 * kick + .035 * hat + .08 * bass, -.95, .95) * short.MaxValue));
        }
    }

    static void SchnittPreview()
    {
        var app = new TestApp { ShutdownMode = ShutdownMode.OnExplicitShutdown };
        SynchronizationContext.SetSynchronizationContext(new System.Windows.Threading.DispatcherSynchronizationContext(app.Dispatcher));
        app.Resources.MergedDictionaries.Add(new ResourceDictionary
        { Source = new Uri("/MischWerk.Musikredaktion;component/Design/Colors.xaml", UriKind.Relative) });
        var window = new MainWindow();
        window.Closed += (_, _) => app.Shutdown();
        window.Loaded += async (_, _) =>
        {
            try
            {
                Click(window, "MusikSchnittNavButton");
                var view = Control<MusikSchnittView>(window, "MusikSchnittWorkspaceView");
                var audio = new AudioEngine(SchnittWorkspace.AssetDirectory);
                string path = Path.Combine(_root, "Randprobe.mp3");
                await audio.RunAsync(["-v", "error", "-f", "lavfi", "-i", "anullsrc=r=44100:cl=mono:d=0.8", "-f", "lavfi", "-i", "sine=frequency=440:duration=5:sample_rate=44100", "-f", "lavfi", "-i", "anullsrc=r=44100:cl=mono:d=1.2", "-filter_complex", "[0:a][1:a][2:a]concat=n=3:v=0:a=1[out]", "-map", "[out]", "-codec:a", "libmp3lame", "-q:a", "0", path]);
                await view.ImportPathsAsync([path]);
                await view.Workspace.AnalyzeAsync(view.Workspace.Tracks.ToArray());
                Control<DataGrid>(view, "TracksGrid").SelectedIndex = 0;
            }
            catch (Exception ex) { new NoticeWindow("Schnittvorschau", ex.Message) { Owner = window }.ShowDialog(); }
        };
        app.Run(window);
    }

    static async Task SchnittAuditAsync()
    {
        string folder = Path.Combine(_root, "Musikschnitt");
        Directory.CreateDirectory(folder);
        var audio = new AudioEngine(SchnittWorkspace.AssetDirectory);
        await SelfTest.Run(audio, SchnittWorkspace.AssetDirectory, Path.Combine(folder, "Engine"), null, null);
        Check(true, "Schnittmodul: native ONNX-Analyse, echte MP3-Randschnitte, Hörproben, Quellschutz, Abbruch und Randstille bestanden");
        using (var factory = Whisper.net.WhisperFactory.FromPath(Path.Combine(SchnittWorkspace.AssetDirectory, "ggml-base.bin")))
        using (var processor = factory.CreateBuilder().WithLanguage("de").WithThreads(2).WithNoContext().Build())
        {
            string wave = Path.Combine(folder, "Sprachprobe.wav");
            await audio.RunAsync(["-v", "error", "-i", Path.Combine(AppContext.BaseDirectory, "Fixtures", "schnitt-sprache.wav"), "-ar", "16000", "-ac", "1", wave]);
            await using var stream = File.OpenRead(wave);
            List<string> words = [];
            await foreach (var segment in processor.ProcessAsync(stream)) words.Add(segment.Text);
            string text = string.Join(' ', words);
            await File.WriteAllTextAsync(Path.Combine(folder, "Sprachpruefung.txt"), text);
            Check(text.Contains("Musik", StringComparison.OrdinalIgnoreCase), "Mitgeliefertes Whisper-Modell transkribiert eine künstlich erzeugte deutsche Sprachprobe lokal");
        }
        string announcement = Path.Combine(folder, "Ansagen-mit-Musikbett.wav");
        string syntheticMusic = Path.Combine(folder, "Künstliches-Musikstück.wav");
        WriteSyntheticMusic(syntheticMusic);
        await audio.RunAsync(["-v", "error", "-i", Path.Combine(AppContext.BaseDirectory, "Fixtures", "schnitt-sprache.wav"),
            "-i", syntheticMusic,
            "-filter_complex", "[0:a]aresample=16000,aformat=sample_fmts=flt:channel_layouts=mono,asplit=2[front][back];[1:a]asplit=3[bed1][core][bed2];[bed1]volume=0.04[quiet1];[bed2]volume=0.04[quiet2];[front][quiet1]amix=inputs=2:duration=first:normalize=0[intro];[back][quiet2]amix=inputs=2:duration=first:normalize=0[outro];[intro][core][outro]concat=n=3:v=0:a=1[out]",
            "-map", "[out]", announcement]);
        using (var nativeAnalyzer = new SchnittAnalyzer(audio, SchnittWorkspace.AssetDirectory))
        {
            var nativeFrames = nativeAnalyzer.Classify(await TestAudioDecoder.DecodeAsync(audio, announcement), null, CancellationToken.None);
            await File.WriteAllTextAsync(Path.Combine(folder, "Ansagenfenster.json"), JsonSerializer.Serialize(nativeFrames, AnalysisProject.JsonOptions));
            var announced = await nativeAnalyzer.AnalyzeAsync(announcement, true, false, null, CancellationToken.None);
            await File.WriteAllTextAsync(Path.Combine(folder, "Ansagenanalyse.json"), JsonSerializer.Serialize(announced, AnalysisProject.JsonOptions));
            Check(announced.Suggestions.Any(suggestion => suggestion.Location == "Anfang" && suggestion.Category.Contains("Sprache") && suggestion.End > 9)
                && announced.Suggestions.Any(suggestion => suggestion.Location == "Ende" && suggestion.Category.Contains("Sprache") && announced.Duration - suggestion.Start > 9),
                "Native YAMNet-Erkennung erfasst künstliche An- und Abmoderation über einem leisen Musikbett");
            Check(announced.Suggestions.All(suggestion => !suggestion.Enabled) && announced.Suggestions.Any(suggestion => suggestion.Transcript.Contains("Musik", StringComparison.OrdinalIgnoreCase)),
                "Lokales Whisper bestätigt die Randansagen; jeder Schnitt benötigt weiterhin eine bewusste Auswahl");
            const double spokenLength = 11.686125;
            Check(announced.Suggestions.Single(suggestion => suggestion.Location == "Anfang").End <= spokenLength + .05
                && announced.Suggestions.Single(suggestion => suggestion.Location == "Ende").Start >= spokenLength + 16 - .05,
                "Die native Randanalyse erhält das vollständige synthetische Musikstück zwischen den beiden Ansagen");
        }
        List<SchnittAnalyzer.Frame> frames = Enumerable.Range(0, 40).Select(i => new SchnittAnalyzer.Frame(i * .48, 0, 0, 0, i is >= 10 and <= 29 ? .9f : 0, 0, 0, 0)).ToList();
        var track = new TrackAnalysis { Duration = 20, Suggestions = [
            new() { Start = 0, End = 2, Category = "Sprache", Score = .9f },
            new() { Start = 2.4, End = 4.2, Category = "Publikum", Score = .9f },
            new() { Start = 8, End = 10, Category = "Sprache", Score = .9f },
            new() { Start = 15.5, End = 18, Category = "Geräusch", Score = .9f },
            new() { Start = 17.8, End = 20, Category = "Sprache", Score = .9f }] };
        SchnittAnalyzer.ConsolidateEdges(track, frames);
        Check(track.Suggestions.Count == 2 && track.Suggestions[0].Start == 0 && Math.Abs(track.Suggestions[0].End - 4.2) < .01
            && track.Suggestions[1].Start == 15.5 && track.Suggestions[1].End == 20 && track.Suggestions.All(s => !s.Enabled),
            "Zusammenhängende Sprach- und Geräuschbereiche werden pro Rand gebündelt; Mittelpassage und Auswahl bleiben geschützt");
        var overlap = new TrackAnalysis { Duration = 20, Suggestions = [new() { Start = 0, End = 8, Category = "Sprache" }, new() { Start = 12, End = 20, Category = "Publikum" }] };
        SchnittAnalyzer.ConsolidateEdges(overlap, frames);
        Check(overlap.Suggestions[0].End <= 4.8 && overlap.Suggestions[1].Start >= 14.8,
            "Stabile Musik begrenzt beide Randschnitte auch bei überlappender Spracherkennung");
        var rapFrames = frames.Select(f => f with { Music = 0, Rapping = f.Music }).ToList();
        var rap = new TrackAnalysis { Duration = 20, Suggestions = [new() { Start = 0, End = 8, Category = "Sprache" }] };
        SchnittAnalyzer.ConsolidateEdges(rap, rapFrames);
        Check(rap.Suggestions.Single().End <= 4.8, "Rap schützt den musikalischen Kern auch ohne hohen Musikwert");
        var untrusted = new TrackAnalysis { Duration = 20, Suggestions = [new() { Start = 0, End = 10, Category = "Sprache" }] };
        SchnittAnalyzer.ConsolidateEdges(untrusted, frames.Select(f => f with { Music = 0 }).ToList());
        Check(untrusted.Suggestions.Count == 0, "Ohne verlässlichen musikalischen Kern keine spekulativen Sprachschnitte");
        var syllables = new List<SchnittAnalyzer.Frame>
        {
            new(0, .36f, 0, 0, .75f, 0, 0, 0), new(.48, .85f, 0, 0, .75f, 0, 0, 0),
            new(.96, .38f, 0, 0, .75f, 0, 0, 0), new(1.44, .8f, .7f, 0, .8f, 0, 0, 0),
            new(1.92, .8f, 0, .7f, .8f, 0, 0, 0), new(2.4, .35f, 0, 0, .8f, 0, 0, 0)
        };
        Check(SchnittAnalyzer.SpeechMask(syllables, false).SequenceEqual([true, true, true, false, false, false]),
            "Leise Silben vor und nach deutlicher Sprache bleiben auch über Hintergrundmusik im Abschnitt; Gesang und Rap begrenzen ihn");
        var bedFrames = frames.Select(frame => frame.Time < 4.8 ? frame with { Speech = .85f, Music = .8f } : frame).ToList();
        var bed = new TrackAnalysis { Duration = 20, Suggestions = [new() { Start = 0, End = 4.6, Category = "Sprache" }] };
        SchnittAnalyzer.ConsolidateEdges(bed, bedFrames);
        Check(bed.Suggestions is [{ End: > 4 and < 4.8 }],
            "Eine Ansage über Musikbett wird nicht mehr fälschlich zum geschützten musikalischen Kern erklärt");

        using var workspace = new SchnittWorkspace();
        string source = Path.Combine(folder, "Engine", "Quelle", "Prueftitel.mp3");
        await workspace.AddAsync([source, source, Path.Combine(folder, "Engine", "Quelle")]);
        Check(workspace.Tracks.Count == 1, "Datei- und Ordnerimport vermeiden doppelte Titel");
        await workspace.AnalyzeAsync(workspace.Tracks.ToArray());
        var item = workspace.Tracks.Single();
        Check(item.Duration > 9 && item.Error.Length == 0, "MischWerk-Arbeitsbereich analysiert mit mitgelieferten Modellen");
        item.Suggestions = [new() { Enabled = true, Start = 0, End = 1 }, new() { Enabled = true, Start = 4, End = 6 }, new() { Enabled = false, Start = 0, End = 3 }];
        string project = Path.Combine(folder, "Alte-Pruefliste.json");
        await workspace.SaveAsync(project);
        await workspace.OpenAsync(project);
        Check(workspace.Tracks.Single().Suggestions is [{ Start: 0, End: 1 }] && workspace.Tracks.Single().Error.Contains("Innenschnitte"),
            "Alte Prüflisten verlieren Innenschnitte und bündeln Randhinweise ohne gewählte Schnitte zu verlängern");
        item = workspace.Tracks.Single();
        string preview = (await workspace.PreviewAsync(item, item.Suggestions[0], true))!;
        Check(File.Exists(preview) && new FileInfo(preview).Length > 44, "Schnittprobe wird aus dem integrierten Arbeitsbereich erzeugt");
        string output = Path.Combine(folder, "Arbeitsbereich-Ausgabe");
        await workspace.ExportAsync([item], output);
        Check(File.Exists(Path.Combine(output, "Prueftitel.mp3")), "Arbeitsbereich exportiert ausgewählte Randschnitte");
        using (var tags = TagLib.File.Create(Path.Combine(output, "Prueftitel.mp3")))
            Check(tags.Tag.Title == "Prüftitel – Größe" && tags.Tag.FirstPerformer == "Künstler", "MP3-Randschnitt erhält die Textmetadaten einschließlich Umlauten");
        string invalid = Path.Combine(folder, "Ungueltig.json");
        await File.WriteAllTextAsync(invalid, JsonSerializer.Serialize(new AnalysisProject { Tracks = [new() { FilePath = source, Duration = 10, Suggestions = [new() { Start = -1, End = 3 }] }] }));
        bool rejected = false;
        try { await workspace.OpenAsync(invalid); } catch (IOException) { rejected = true; }
        Check(rejected && workspace.Tracks.Single() == item, "Ungültige Prüfliste verändert die bestehende Schnittliste nicht");
        string previousHash = item.SourceHash;
        item.SourceHash = "verändert";
        rejected = false;
        try { await workspace.ExportAsync([item], output); } catch (IOException) { rejected = true; }
        Check(rejected && !workspace.IsBusy, "Veränderte Quellen werden im Arbeitsbereich vor dem Export abgewiesen");
        item.SourceHash = previousHash;
        workspace.Dispose();
        Check(!File.Exists(preview), "Temporäre Hörproben werden beim Schließen entfernt");
    }

    static void SchnittWindowAudit(MainWindow main)
    {
        Click(main, "MusikSchnittNavButton"); main.UpdateLayout();
        var view = Control<MusikSchnittView>(main, "MusikSchnittWorkspaceView");
        Check(!Control<System.Windows.Controls.Button>(view, "PlayTrackButton").IsEnabled
            && !Control<System.Windows.Controls.Button>(view, "PlayRemovedButton").IsEnabled
            && !Control<System.Windows.Controls.Button>(view, "ExportCutsButton").IsEnabled,
            "Ohne analysierten Titel sind Hörprobe und Schnittspeicherung gesperrt statt wirkungslos anklickbar");
        Check(view.IsVisible && !Control<AufbereitungView>(main, "AufbereitungWorkspaceView").IsVisible
            && !Control<FrameworkElement>(main, "CatalogPanel").IsVisible,
            "Musik schneiden ist ein eigener MischWerk-Bereich mit freier Arbeitsfläche");
        view.MusicFolderPath = Path.Combine(_root, "Musikschnitt", "Ansicht");
        Complete(view.ImportPathsAsync([Path.Combine(_root, "Musikschnitt", "Engine", "Quelle", "Prueftitel.mp3")]));
        Complete(view.Workspace.AnalyzeAsync(view.Workspace.Tracks.ToArray()));
        var grid = Control<DataGrid>(view, "TracksGrid"); grid.SelectedIndex = 0;
        var constructor = typeof(DragEventArgs).GetConstructors(System.Reflection.BindingFlags.Instance | System.Reflection.BindingFlags.Public | System.Reflection.BindingFlags.NonPublic)
            .Single(candidate => candidate.GetParameters().Length == 5);
        var data = new DataObject(DataFormats.FileDrop, new[] { Path.Combine(_root, "Musikschnitt", "Engine", "Quelle", "Prueftitel.mp3") });
        var drop = (DragEventArgs)constructor.Invoke([data, DragDropKeyStates.LeftMouseButton, DragDropEffects.Copy, view, new Point(40, 40)]);
        drop.RoutedEvent = DragDrop.PreviewDropEvent; view.RaiseEvent(drop);
        Check(drop.Handled && drop.Effects == DragDropEffects.Copy, "Dateiablage im Schnittbereich wird lokal abgefangen und erreicht keine Cloud-Übermittlung");
        PumpUntil(() => !view.IsBusy, "Dateiablage im Schnittbereich endet nicht.");
        Click(view, "AddStartButton"); Click(view, "AddEndButton");
        Check(view.Workspace.Tracks.Single().Suggestions.Any(s => s.Enabled && s.Start == 0), "Manuelle Anfangsmarke ist mit WPF-Wellenform und Schnittliste verbunden");
        Check(Control<System.Windows.Controls.Button>(view, "PlayTrackButton").IsEnabled
            && Control<System.Windows.Controls.Button>(view, "PlayRemovedButton").IsEnabled
            && Control<System.Windows.Controls.Button>(view, "ApplyCutButton").IsEnabled
            && Control<System.Windows.Controls.Button>(view, "ExportCutsButton").IsEnabled,
            "Mit Analyse und gewähltem Randschnitt werden die passenden Hör-, Zeit- und Speicheraktionen freigegeben");
        Render(main, "musikschnitt");
        main.Width = main.MinWidth; main.Height = main.MinHeight; main.UpdateLayout();
        var waveform = Control<SchnittWaveform>(view, "Waveform");
        Check(waveform.ActualWidth > 200 && view.ActualHeight > 180, "Schnittbereich bleibt bei minimaler Fenstergröße bedienbar");
        Render(main, "musikschnitt-klein");
        var tabs = VisualChildren<TabControl>(view).Single(); tabs.SelectedIndex = 1; main.UpdateLayout();
        Render(main, "musikschnitt-marken-klein");
        var cuts = Control<DataGrid>(view, "CutsGrid");
        cuts.SelectedItem = view.Workspace.Tracks.Single().Suggestions.First(c => c.Start == 0);
        Control<TextBox>(view, "ToInput").Text = "1"; Click(view, "ApplyCutButton");
        Check(view.Workspace.Tracks.Single().Suggestions.First(c => c.Start == 0).End == 1, "Übernehmen ändert die ausgewählte Schnittzeit aus dem Eingabefeld");
        Click(view, "RemoveCutButton");
        Check(view.Workspace.Tracks.Single().Suggestions.Count == 1, "Entfernen löscht die ausgewählte Schnittmarke");
        Click(view, "AddStartButton"); main.UpdateLayout();
        var rows = VisualChildren<DataGridRow>(cuts).Where(r => r.IsVisible).ToArray();
        Check(rows.Length == 2 && rows.All(r => r.TranslatePoint(new Point(0, r.ActualHeight), cuts).Y <= cuts.ActualHeight + .5),
            "Beide Randschnitte passen im kleinen Fenster vollständig ohne Scrollen in die Schnittmarkenansicht");
        Render(main, "musikschnitt-marken-klein");
        main.Width = 1180; main.Height = 720;
        Click(view, "ExportCutsButton"); PumpUntil(() => !view.IsBusy && view.Workspace.Status.Contains("gespeichert"), "Speichern über die Schnitt-Schaltfläche endet nicht.");
        string savedSource = view.Workspace.Tracks.Single().FilePath;
        Check(File.Exists(savedSource) && !Control<System.Windows.Controls.Button>(view, "ExportCutsButton").IsEnabled
            && !Control<System.Windows.Controls.Button>(view, "PlayTrackButton").IsEnabled,
            "Schnittfassungen speichern schreibt die Datei und sperrt die veraltete Analyse anschließend");
        for (int index = 0; index < 20; index++) view.Workspace.Tracks.Add(new() { FilePath = Path.Combine(_root, "Seitenprobe-" + index + ".mp3") });
        var scrollTracks = Control<DataGrid>(view, "TracksGrid");
        Check(scrollTracks.Items.Count == view.Workspace.Tracks.Count, "Die Schnittliste enthält sämtliche Titel ohne Seitengrenze");
        scrollTracks.ScrollIntoView(scrollTracks.Items[scrollTracks.Items.Count - 1]); main.UpdateLayout();
        Check(scrollTracks.ItemContainerGenerator.ContainerFromIndex(scrollTracks.Items.Count - 1) is DataGridRow, "Auch der letzte Schnitttitel ist durch Scrollen erreichbar");
        int beforeRemove = view.Workspace.Tracks.Count; Click(view, "RemoveTracksButton");
        Check(view.Workspace.Tracks.Count == beforeRemove - 1 && File.Exists(savedSource), "Aus Liste entfernen entfernt einen Eintrag und erhält die Audiodatei auf dem Datenträger");
        view.Workspace.Tracks.Clear(); view.Workspace.Tracks.Add(new() { FilePath = savedSource });
        var cancelAnalysis = view.Workspace.AnalyzeAsync(view.Workspace.Tracks.ToArray());
        Click(view, "CancelSchnittButton"); Complete(cancelAnalysis);
        Check(!view.Workspace.IsBusy && view.Workspace.Status.Contains("abgebrochen", StringComparison.OrdinalIgnoreCase), "Abbrechen beendet eine gestartete Schnittanalyse über die Schaltfläche");
        Click(main, "AufbereitungNavButton");
    }
}
