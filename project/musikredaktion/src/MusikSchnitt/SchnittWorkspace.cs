using System.Collections.ObjectModel;
using System.ComponentModel;
using System.Text.Json;

namespace MischWerk.MusikSchnitt;

public sealed class SchnittWorkspace : INotifyPropertyChanged, IDisposable
{
    public static string AssetDirectory => Path.Combine(AppContext.BaseDirectory, "Schnitt", "Modelle");
    public static readonly HashSet<string> Extensions = new(StringComparer.OrdinalIgnoreCase)
        { ".mp3", ".wav", ".flac", ".m4a", ".ogg", ".aac" };
    public ObservableCollection<TrackAnalysis> Tracks { get; } = [];
    public event PropertyChangedEventHandler? PropertyChanged;
    readonly AudioEngine audio;
    readonly Analyzer analyzer;
    readonly string tempFolder = Path.Combine(Path.GetTempPath(), "MischWerk", "MusikSchnitt", Guid.NewGuid().ToString("N"));
    CancellationTokenSource? cancellation;
    bool disposed, cleaned;
    public bool IsBusy { get; private set; }
    public bool CanEdit => !IsBusy && !disposed;
    public bool CanAnalyze => CanEdit && Tracks.Count > 0;
    public bool RecognizeSpeech { get; set; } = true;
    public bool Sensitive { get; set; }
    string status = "Dateien hinzufügen oder hier ablegen. Der Mittelteil bleibt geschützt.";
    public string Status { get => status; set { status = value; Refresh(); } }

    public SchnittWorkspace(string? assets = null)
    {
        var root = assets ?? AssetDirectory;
        audio = new AudioEngine(root);
        analyzer = new Analyzer(audio, root);
    }

    void Refresh() => PropertyChanged?.Invoke(this, new PropertyChangedEventArgs(null));
    public void Cancel() => cancellation?.Cancel();

    async Task WorkAsync(Func<CancellationToken, Task> action)
    {
        ObjectDisposedException.ThrowIf(disposed, this);
        if (IsBusy) return;
        IsBusy = true;
        cancellation = new();
        Refresh();
        try { await action(cancellation.Token); }
        catch (OperationCanceledException) { Status = "Abgebrochen. Bereits fertige Ergebnisse bleiben erhalten."; }
        catch (Exception ex) { Status = ex.Message; throw; }
        finally
        {
            cancellation.Dispose(); cancellation = null;
            IsBusy = false; Refresh();
            if (disposed) Cleanup();
        }
    }

    public Task AddAsync(IEnumerable<string> paths) => WorkAsync(async ct =>
    {
        var input = paths.ToArray();
        var files = await Task.Run(() =>
        {
            HashSet<string> found = new(StringComparer.OrdinalIgnoreCase);
            foreach (string path in input)
            {
                ct.ThrowIfCancellationRequested();
                var candidates = Directory.Exists(path)
                    ? Directory.EnumerateFiles(path, "*", new EnumerationOptions { RecurseSubdirectories = true, IgnoreInaccessible = true, AttributesToSkip = FileAttributes.ReparsePoint })
                    : [path];
                foreach (string candidate in candidates)
                {
                    ct.ThrowIfCancellationRequested();
                    if (File.Exists(candidate) && Extensions.Contains(Path.GetExtension(candidate))) found.Add(Path.GetFullPath(candidate));
                    if (found.Count > 10000) throw new IOException("Bitte höchstens 10.000 Dateien auf einmal hinzufügen.");
                }
            }
            return found;
        }, ct);
        var known = Tracks.Select(t => t.FilePath).ToHashSet(StringComparer.OrdinalIgnoreCase);
        int count = 0;
        foreach (string file in files)
            if (known.Add(file)) { Tracks.Add(new() { FilePath = file }); count++; }
        Status = $"{count} Dateien hinzugefügt · insgesamt {Tracks.Count}";
    });

    public Task AnalyzeAsync(IEnumerable<TrackAnalysis> selection)
    {
        var queue = selection.Where(Tracks.Contains).Distinct().ToArray();
        bool speech = RecognizeSpeech, sensitive = Sensitive;
        return WorkAsync(async ct =>
        {
            int failed = 0;
            for (int n = 0; n < queue.Length; n++)
            {
                ct.ThrowIfCancellationRequested();
                var item = queue[n];
                int number = n + 1;
                var progress = new Progress<string>(message => { if (IsBusy) Status = $"{number}/{queue.Length} · {item.Name} · {message}"; });
                try
                {
                    var result = await Task.Run(() => analyzer.AnalyzeAsync(item.FilePath, speech, sensitive, progress, ct), ct);
                    Tracks[Tracks.IndexOf(item)] = result;
                }
                catch (OperationCanceledException) { throw; }
                catch (Exception ex)
                {
                    item.Suggestions.Clear(); item.Peaks = []; item.Duration = 0; item.SourceHash = "";
                    item.Status = "Fehler"; item.Error = ex.Message; item.Refresh(); failed++;
                }
            }
            Status = $"{queue.Length} Dateien geprüft · {failed} Fehler.";
        });
    }

    public Task ExportAsync(IEnumerable<TrackAnalysis> selection, string outputFolder, bool replaceMp3Sources = false)
    {
        var queue = selection.Where(Tracks.Contains).Distinct().ToArray();
        string TargetFolder(TrackAnalysis track)
        {
            if (!replaceMp3Sources || !Path.GetExtension(track.FilePath).Equals(".mp3", StringComparison.OrdinalIgnoreCase)) return outputFolder;
            string root = Path.GetFullPath(outputFolder).TrimEnd(Path.DirectorySeparatorChar) + Path.DirectorySeparatorChar;
            if (!Path.GetFullPath(track.FilePath).StartsWith(root, StringComparison.OrdinalIgnoreCase))
                throw new IOException("Die MP3 liegt außerhalb des eingestellten Musikordners.");
            return Path.GetDirectoryName(track.FilePath)!;
        }
        return WorkAsync(async ct =>
        {
            if (queue.Length == 0) throw new InvalidOperationException("Bitte Titel für den Export auswählen.");
            HashSet<string> destinations = new(StringComparer.OrdinalIgnoreCase);
            var sources = Tracks.Select(t => Path.GetFullPath(t.FilePath)).ToHashSet(StringComparer.OrdinalIgnoreCase);
            foreach (var track in queue)
            {
                if (CutPlan.Normalize(track.Duration, track.Suggestions).Count == 0)
                    throw new InvalidOperationException($"Für „{track.Name}“ ist kein Randschnitt ausgewählt.");
                string destination = AudioEngine.ExportDestination(track.FilePath, TargetFolder(track));
                if (!destinations.Add(destination)) throw new IOException("Mehrere Titel hätten denselben Ausgabenamen. Bitte getrennt exportieren.");
                if (sources.Contains(destination) && !string.Equals(destination, Path.GetFullPath(track.FilePath), StringComparison.OrdinalIgnoreCase))
                    throw new IOException("Eine Ausgabe würde eine andere geladene Quelldatei ersetzen. Bitte einen anderen Zielordner wählen.");
                if (!string.Equals(await Format.HashAsync(track.FilePath, ct), track.SourceHash, StringComparison.OrdinalIgnoreCase))
                    throw new IOException($"„{track.Name}“ wurde verändert. Bitte erneut analysieren.");
            }
            int count = 0;
            foreach (var track in queue)
            {
                Status = $"Schnitt speichern: {track.Name} · {count}/{queue.Length} fertig";
                string output = await audio.ExportAsync(track, TargetFolder(track), ct);
                if (string.Equals(Path.GetFullPath(output), Path.GetFullPath(track.FilePath), StringComparison.OrdinalIgnoreCase))
                {
                    track.Suggestions.Clear(); track.Peaks = []; track.Duration = 0; track.SourceHash = "";
                    track.Status = "Bitte erneut analysieren";
                    track.Error = "Die Quelle wurde durch ihre Schnittfassung ersetzt. Für weitere Schnitte erneut analysieren.";
                }
                else { track.Status = "Schnitt gespeichert"; track.Error = ""; }
                track.Refresh(); count++;
            }
            Status = $"{count} Schnittfassungen gespeichert. Gleichnamige Dateien wurden ersetzt.";
        });
    }

    public async Task<string?> PreviewAsync(TrackAnalysis track, CutSuggestion? cut, bool after)
    {
        string? path = null;
        await WorkAsync(async ct =>
        {
            if (!string.Equals(await Format.HashAsync(track.FilePath, ct), track.SourceHash, StringComparison.OrdinalIgnoreCase))
                throw new IOException("Die Quelle wurde verändert. Bitte erneut analysieren.");
            if (cut is not null) CutPlan.Normalize(track.Duration, [new() { Enabled = true, Start = cut.Start, End = cut.End }]);
            Status = "Hörprobe wird vorbereitet …";
            path = cut is null ? await audio.PreviewTrackAsync(track, tempFolder, ct) : await audio.PreviewAsync(track, cut, after, tempFolder, ct);
            Status = cut is null ? "Ganzer Titel wird abgespielt." : after ? "Schnittprobe wird abgespielt." : "Wegfallender Randbereich wird abgespielt.";
        });
        return path;
    }

    public Task SaveAsync(string path) => WorkAsync(async ct =>
    {
        string json = JsonSerializer.Serialize(new AnalysisProject { Tracks = Tracks.ToList() }, AnalysisProject.JsonOptions);
        await File.WriteAllTextAsync(path, json, ct);
        Status = "Prüfliste gespeichert.";
    });

    public Task OpenAsync(string path) => WorkAsync(async ct =>
    {
        if (new FileInfo(path).Length > 64 * 1024 * 1024) throw new IOException("Die Prüfliste ist zu groß.");
        var project = JsonSerializer.Deserialize<AnalysisProject>(await File.ReadAllTextAsync(path, ct), AnalysisProject.JsonOptions)
            ?? throw new IOException("Ungültige Prüfliste.");
        if (project.Version != 1 || project.Tracks is null || project.Tracks.Count > 10000) throw new IOException("Diese Prüfliste wird nicht unterstützt.");
        foreach (var track in project.Tracks)
        {
            if (track is null || string.IsNullOrWhiteSpace(track.FilePath) || !Path.IsPathFullyQualified(track.FilePath)
                || !Extensions.Contains(Path.GetExtension(track.FilePath)) || !double.IsFinite(track.Duration) || track.Duration < 0
                || track.Duration is > 0 and < 1 || track.Duration > TimeSpan.MaxValue.TotalSeconds - 1
                || track.Suggestions is null || track.Suggestions.Count > 10000 || track.Peaks is null || track.Peaks.Length > 100000
                || track.Peaks.Any(p => !float.IsFinite(p) || p < 0 || p > 1)
                || track.Suggestions.Any(s => s is null || !double.IsFinite(s.Start) || !double.IsFinite(s.End) || s.Start < 0 || s.End <= s.Start || s.End > track.Duration + .02))
                throw new IOException("Die Prüfliste enthält ungültige Dateidaten oder Schnittmarken.");
            // Alte mp3-Cut-Prüflisten bleiben lesbar; ihre Innenschnitte werden entfernt.
            int removed = track.Suggestions.RemoveAll(s => s.Start > .005 && s.End < track.Duration - .005);
            // Alte Listen können mehrere überlappende Hinweise am selben Rand enthalten.
            // Gewählte kurze Schnitte dürfen durch abgewählte längere Hinweise nicht wachsen.
            List<CutSuggestion> edges = [];
            foreach (bool leading in new[] { true, false })
            {
                var group = track.Suggestions.Where(s => (leading ? s.Start <= .005 : s.End >= track.Duration - .005)
                    && s.End - s.Start < track.Duration - .5).ToArray();
                if (group.Length == 0) continue;
                var chosen = group.Any(s => s.Enabled) ? group.Where(s => s.Enabled).ToArray() : group;
                edges.Add(new()
                {
                    Start = leading ? 0 : chosen.Min(s => s.Start), End = leading ? chosen.Max(s => s.End) : track.Duration,
                    Enabled = chosen.Any(s => s.Enabled), Category = string.Join(" / ", chosen.Select(s => s.Category).Distinct()),
                    Reason = string.Join(" ", chosen.Select(s => s.Reason).Distinct()), Transcript = string.Join(" ", chosen.Select(s => s.Transcript).Where(s => !string.IsNullOrWhiteSpace(s)).Distinct()),
                    Location = leading ? "Anfang" : "Ende", ReviewRequired = chosen.Any(s => s.ReviewRequired), Score = chosen.Max(s => s.Score),
                });
            }
            track.Suggestions = edges;
            if (track.Duration > 0) CutPlan.Normalize(track.Duration, track.Suggestions);
            if (removed > 0) { track.Status = "Innenschnitte entfernt"; track.Error = "MischWerk schützt den Mittelteil. Frühere Innenschnitte wurden verworfen."; }
        }
        Tracks.Clear();
        foreach (var track in project.Tracks) Tracks.Add(track);
        Status = $"Prüfliste geöffnet · {Tracks.Count} Dateien. Quellen werden vor Hörprobe und Export erneut geprüft.";
    });

    public void Remove(IEnumerable<TrackAnalysis> selection)
    {
        if (!CanEdit) return;
        foreach (var track in selection.ToArray()) Tracks.Remove(track);
        Status = $"{Tracks.Count} Dateien in der Schnittliste. Dateien auf dem Datenträger bleiben erhalten.";
    }

    public static string ProjectDirectory()
    {
        string root = Environment.GetFolderPath(Environment.SpecialFolder.MyDocuments);
        if (string.IsNullOrEmpty(root)) root = Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData);
        string folder = Path.Combine(root, "MischWerk", "Musikschnitt");
        Directory.CreateDirectory(folder);
        return folder;
    }

    public void Dispose()
    {
        if (disposed) return;
        disposed = true; Cancel();
        if (!IsBusy) Cleanup();
    }
    void Cleanup()
    {
        if (cleaned) return;
        cleaned = true; analyzer.Dispose();
        try { if (Directory.Exists(tempFolder)) Directory.Delete(tempFolder, true); }
        catch (IOException) { }
        catch (UnauthorizedAccessException) { }
    }
}
