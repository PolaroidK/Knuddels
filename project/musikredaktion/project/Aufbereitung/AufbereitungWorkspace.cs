using System.Collections.ObjectModel;
using System.ComponentModel;
using System.Runtime.CompilerServices;

namespace Aufbereitung;

public sealed partial class AufbereitungWorkspace : INotifyPropertyChanged, IDisposable
{
    readonly AppSettings settings;
    readonly MusicBrainz musicBrainz;
    readonly OnlineRecognition online;
    readonly SynchronizationContext? uiContext;
    CancellationTokenSource? cancellation;
    bool initialized;
    bool isBusy;
    bool isDisposed;
    string status = "Wähle MP3-Dateien oder einen Musikordner aus.";
    Func<IReadOnlyCollection<string>, Task<string>>? processedFileSubmitter;
    readonly HashSet<string> pendingSubmissions = new(StringComparer.OrdinalIgnoreCase);
    readonly Dictionary<string, string> submittedHashes = new(StringComparer.OrdinalIgnoreCase);
    readonly Dictionary<string, (long Size, long Written)> scannedFiles = new(StringComparer.OrdinalIgnoreCase);
    readonly HashSet<Track> explicitlyAdded = [];
    PreparationPaths? locations;
    string? musicFolderPath;
    public string? MusicFolderPath
    {
        get => musicFolderPath;
        set { if (musicFolderPath == value) return; musicFolderPath = value; locations = null; }
    }
    PreparationPaths? Locations => string.IsNullOrWhiteSpace(MusicFolderPath) ? null : locations ??= new PreparationPaths(MusicFolderPath);
    public Func<Track, CancellationToken, Task<bool>>? DefectiveAudioSorter { get; set; }

    public ObservableCollection<Track> Tracks { get; } = [];
    public IEnumerable<Track> WorkTracks => Tracks.Where(track => !track.Recycled && (!track.MetadataReviewed || explicitlyAdded.Contains(track)));
    public int WorkTrackCount => WorkTracks.Count();
    public static IReadOnlyList<string> Genres => GenreEnrichment.SuggestedGenres;
    public static IReadOnlyList<int?> Years => ReleaseYearMetadata.AllowedYears;
    public event PropertyChangedEventHandler? PropertyChanged;
    public event Action<string>? MetadataConfirmed;

    public AufbereitungWorkspace(Func<IReadOnlyCollection<string>, Task<string>>? submitter = null,
        Func<Track, CancellationToken, Action<string>?, Task<List<Recording>>>? audioLookup = null)
        : this(submitter, new MusicBrainz(), AppSettings.Load(), audioLookup: audioLookup)
    {
    }

    internal AufbereitungWorkspace(Func<IReadOnlyCollection<string>, Task<string>>? submitter,
        MusicBrainz musicBrainz, AppSettings settings,
        Func<Track, CancellationToken, Action<string>?, Task<List<Recording>>>? audioLookup = null)
    {
        this.settings = settings;
        this.musicBrainz = musicBrainz;
        settings.NormalizeVolume = true;
        settings.OnlineSearch = true;
        online = new OnlineRecognition(musicBrainz, settings, audioLookup);
        uiContext = SynchronizationContext.Current;
        processedFileSubmitter = submitter;
    }

    public bool IsBusy
    {
        get => isBusy;
        private set { if (isBusy != value) { isBusy = value; Changed(); Changed(nameof(CleanButtonText)); Changed(nameof(CanRetry)); Changed(nameof(CanStart)); } }
    }
    public bool CanStart => !IsBusy;
    public bool CanClean => IsBusy || WorkTracks.Any();
    public bool CanRetry => !IsBusy && (WorkTracks.Any(NeedsRetry) || pendingSubmissions.Count > 0);
    public string CleanButtonText => IsBusy ? "Abbrechen" : "Bereinigen";
    public string Status { get => status; set { if (status != value) { status = value; Changed(); } } }
    public async Task InitializeAsync(IEnumerable<string> initialPaths)
    {
        if (initialized) return;
        initialized = true;
        string[] paths = initialPaths.Where(path => !string.IsNullOrWhiteSpace(path)).ToArray();
        if (paths.Length > 0) await AddAsync(paths, explicitlySelected: false);
    }

    public async Task AddAsync(IEnumerable<string> inputPaths, bool explicitlySelected = true)
    {
        string[] paths = inputPaths.Where(path => !string.IsNullOrWhiteSpace(path)).Distinct(StringComparer.OrdinalIgnoreCase).ToArray();
        if (paths.Length == 0) return;
        await PerformAsync(async token =>
        {
            var diagnosis = new RunDiagnostics();
            var found = await Task.Run(() =>
            {
                RunCheckpoint.Save(paths, "Einlesen", token: token, root: MusicFolderPath);
                var result = new List<Track>();
                var seen = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
                foreach (string input in RunCheckpoint.ResolvePaths(paths, token, MusicFolderPath))
                {
                    token.ThrowIfCancellationRequested();
                    IEnumerable<string> files = Directory.Exists(input)
                        ? Directory.EnumerateFiles(input, "*", new EnumerationOptions
                        {
                            RecurseSubdirectories = true,
                            IgnoreInaccessible = true,
                            AttributesToSkip = FileAttributes.ReparsePoint
                        })
                        : [input];
                    foreach (string file in files)
                    {
                        token.ThrowIfCancellationRequested();
                        string full = Path.GetFullPath(file);
                        if (!Cleaner.Extensions.Contains(Path.GetExtension(full)) ||
                            Path.GetFileName(full).StartsWith(".Aufbereitung-", StringComparison.OrdinalIgnoreCase) ||
                            !seen.Add(full)) continue;
                        var track = Cleaner.Read(full, requireGain: true, requireRename: true, token: token);
                        Recognition.Analyze(track, FileOrder.Automatic);
                        if (PreparationConfirmation.TryConfirmCompleted(track)) MetadataConfirmed?.Invoke(full);
                        if (track.Completed && track.ConfirmedRecording == null && !track.MetadataReviewed)
                            track.Completed = false;
                        if (track.Failed || track.TransientFailure) diagnosis.Add(full, "Einlesen", track.Reason);
                        if (!track.Failed && !track.TransientFailure) Locations?.Remember(track);
                        result.Add(track);
                    }
                }
                return result.Select(track =>
                {
                    var file = new FileInfo(track.Path);
                    return (Track: track, Stamp: file.Exists ? (file.Length, file.LastWriteTimeUtc.Ticks) : (0L, 0L));
                }).ToArray();
            }, token);

            var known = Tracks.ToDictionary(track => track.Path, StringComparer.OrdinalIgnoreCase);
            int added = 0;
            foreach (var row in found)
            {
                token.ThrowIfCancellationRequested();
                var track = row.Track;
                track.UiContext = uiContext;
                scannedFiles[track.Path] = row.Stamp;
                known.TryGetValue(track.Path, out var prior);
                if (!explicitlySelected && prior is { Manual: true, Completed: false }) continue;
                if (prior is null) Tracks.Insert(0, track);
                else
                {
                    track.ConfirmationSelected = prior.ConfirmationSelected;
                    if (prior is { Manual: true, Completed: false })
                    {
                        prior.ReplaceScanStateFrom(track);
                        track = prior;
                    }
                    if (explicitlyAdded.Remove(prior)) explicitlyAdded.Add(track);
                    int index = Tracks.IndexOf(prior);
                    Tracks[index] = track;
                }
                if (explicitlySelected) explicitlyAdded.Add(track);
                // Große Anfangsbestände in kurzen Portionen übernehmen; Eingaben bleiben dazwischen möglich.
                if (++added % 64 == 0) await Task.Delay(1, token);
            }
            var remaining = WorkTracks.Select(track => track.Path).ToArray();
            await Task.Run(() => { Locations?.Save(); diagnosis.Save(); RunCheckpoint.Save(remaining, "Bereinigen", token: token, root: MusicFolderPath); }, token);
            Status = $"{WorkTrackCount} Titel zur Aufbereitung · {Tracks.Count - WorkTrackCount} bereits geprüft.";
            Changed(nameof(WorkTrackCount));
            Changed(nameof(CanClean));
            Changed(nameof(CanRetry));
        }, "MP3-Dateien werden eingelesen …");
    }

    public async Task RefreshSharedStateAsync(IEnumerable<string>? currentPaths = null)
    {
        if (IsBusy || isDisposed) return;
        await ResolveTrackPathsAsync(Tracks.ToArray(), CancellationToken.None);
        if (IsBusy || isDisposed) return;
        var snapshot = Tracks.Where(track => !(track.Manual && !track.Completed)).Select(track => new
        {
            Track = track, track.Path, track.OriginalHash, track.MetadataReviewed,
            Previous = scannedFiles.GetValueOrDefault(track.Path)
        }).ToArray();
        var presentPaths = currentPaths?.ToArray();
        var changed = await Task.Run(() => snapshot.Where(row =>
        {
            var file = new FileInfo(row.Path);
            return !file.Exists || (file.Length, file.LastWriteTimeUtc.Ticks) != row.Previous
                || ProcessingCache.Current.Find(row.OriginalHash) is { } stamp && stamp.MetadataReviewed != row.MetadataReviewed;
        }).Select(row => (Row: row, Exists: File.Exists(row.Path))).ToArray());
        if (IsBusy || isDisposed) return;
        var reload = new List<string>();
        foreach (var item in changed)
        {
            var row = item.Row;
            // Ein während des Hintergrundabgleichs begonnener Entwurf hat weiterhin Vorrang.
            if (!Tracks.Contains(row.Track) || row.Track.Manual && !row.Track.Completed) continue;
            if (item.Exists) reload.Add(row.Path);
            else { Tracks.Remove(row.Track); explicitlyAdded.Remove(row.Track); scannedFiles.Remove(row.Path); }
        }
        if (presentPaths is not null)
        {
            var known = Tracks.Select(track => Path.GetFullPath(track.Path)).ToHashSet(StringComparer.OrdinalIgnoreCase);
            reload.AddRange(presentPaths.Where(path => Cleaner.Extensions.Contains(Path.GetExtension(path)) && !known.Contains(Path.GetFullPath(path))));
        }
        if (reload.Count > 0) await AddAsync(reload.Distinct(StringComparer.OrdinalIgnoreCase), explicitlySelected: false);
    }

    public async Task CleanAsync()
    {
        if (IsBusy) { cancellation?.Cancel(); return; }
        string[] readyToSubmit = [];
        await PerformAsync(async token =>
        {
            var selected = WorkTracks.Where(track => explicitlyAdded.Contains(track) || !track.Completed || NeedsRetry(track) || track.NeedsMetadataReview || track.NameVerificationPending).ToArray();
            if (selected.Length == 0) { Status = "Alle geladenen Dateien sind fertig."; return; }
            var selectedPaths = selected.Select(track => track.Path).ToArray();
            await Task.Run(() => RunCheckpoint.Save(selectedPaths, "Bereinigen", token: token, root: MusicFolderPath), token);
            var report = new Progress<string>(message => Status = message);
            var diagnosis = new RunDiagnostics();
            await ResolveTrackPathsAsync(selected, token);
            var result = await Task.Run(() => BatchProcessor.RunAsync(selected, new CleaningBatch { Paths = Locations }, true,
                new GainSettings(), token,
                message => ((IProgress<string>)report).Report(message),
                prepare: (track, stop) => online.Enrich(track, stop, diagnosis, refreshMetadata: true,
                    status: message => ((IProgress<string>)report).Report(message)),
                diagnosis: diagnosis, sortDefective: DefectiveAudioSorter), token);
            foreach (var track in selected.Where(track => track.Recycled))
            { Tracks.Remove(track); explicitlyAdded.Remove(track); scannedFiles.Remove(track.Path); pendingSubmissions.Remove(track.Path); }
            bool complete = !token.IsCancellationRequested && !WorkTracks.Any(NeedsRetry);
            var remaining = WorkTracks.Select(track => track.Path).ToArray();
            // Auch nach Abbruch den bereits erreichten Stand im Hintergrund erhalten.
            await Task.Run(() => { Locations?.Save(); if (complete) RunCheckpoint.Complete(); else RunCheckpoint.Save(remaining, "Bereinigen", root: MusicFolderPath); });
            readyToSubmit = selected.Where(track => track.Completed && !NeedsRetry(track))
                .Select(track => track.Path).Distinct(StringComparer.OrdinalIgnoreCase).ToArray();
            foreach (var track in selected.Where(track => track.Completed && !NeedsRetry(track))) explicitlyAdded.Remove(track);
            Status = token.IsCancellationRequested ? "Vorgang angehalten. Du kannst ihn erneut starten."
                : $"{result.Done} bearbeitet · {Tracks.Count(track => track.NeedsRecognitionReview || track.NameVerificationPending)} Name prüfen · "
                    + $"{Tracks.Count(track => track.NeedsMetadataReview)} Metadaten unvollständig · {result.Errors.Length} Fehler."
                    + (result.Recycled > 0 ? $" {result.Recycled} beschädigte Datei(en) im Papierkorb." : "");
            Changed(nameof(CanRetry));
        }, "Bereinigung wird vorbereitet …");

        if (processedFileSubmitter is null) return;
        await PerformAsync(async token =>
        {
            var submitted = new Dictionary<string, string>(submittedHashes, StringComparer.OrdinalIgnoreCase);
            var pending = pendingSubmissions.Concat(readyToSubmit).Distinct(StringComparer.OrdinalIgnoreCase).ToArray();
            var needed = await Task.Run(() => pending.Where(File.Exists).Where(path => !submitted.TryGetValue(path, out var previous)
                || AtomicFileStore.Hash(path) != previous).ToArray(), token);
            pendingSubmissions.Clear(); pendingSubmissions.UnionWith(needed);
            var sent = 0;
            foreach (var path in pendingSubmissions.ToArray())
            {
                token.ThrowIfCancellationRequested();
                var submittedHash = await Task.Run(() => AtomicFileStore.Hash(path), token);
                Status = await processedFileSubmitter([path]);
                submittedHashes[path] = submittedHash;
                pendingSubmissions.Remove(path);
                sent++;
            }
            if (sent > 1) Status = $"{sent} bereinigte Datei(en) wurden zusätzlich an die Redaktion übermittelt.";
        }, "Bereinigte Kopien werden an die Redaktion übermittelt …");
    }

    public async Task RetryFailedAsync()
    {
        if (IsBusy) return;
        string[] paths = WorkTracks.Where(NeedsRetry).Select(track => track.Path).ToArray();
        if (paths.Length > 0) await AddAsync(paths);
        if (!IsBusy && (paths.Length > 0 || pendingSubmissions.Count > 0)) await CleanAsync();
    }

    public void Cancel() => cancellation?.Cancel();

    async Task ResolveTrackPathsAsync(IEnumerable<Track> tracks, CancellationToken token)
    {
        if (Locations is not { } paths) return;
        var resolved = await Task.Run(() => tracks.Where(track => !File.Exists(track.Path))
            .Select(track => (Track: track, Path: paths.Resolve(track.Path, token))).ToArray(), token);
        foreach (var row in resolved)
            if (File.Exists(row.Path)) { row.Track.Path = row.Path; row.Track.Refresh(); }
    }

    async Task PerformAsync(Func<CancellationToken, Task> work, string busyText)
    {
        if (IsBusy || isDisposed) return;
        var operation = cancellation = new CancellationTokenSource();
        var token = operation.Token;
        IsBusy = true;
        Status = busyText;
        try { await work(token); }
        catch (OperationCanceledException) when (token.IsCancellationRequested)
        { Status = "Vorgang angehalten. Du kannst ihn erneut starten."; }
        catch (Exception ex)
        {
            await Task.Run(() => new RunDiagnostics().Add("", busyText, ex.Message));
            Status = "Nicht abgeschlossen: " + ex.Message;
        }
        finally
        {
            operation.Dispose(); cancellation = null;
            IsBusy = false;
            Changed(nameof(WorkTrackCount));
            Changed(nameof(CanClean));
            Changed(nameof(CanRetry));
            if (isDisposed) musicBrainz.Dispose();
        }
    }

    static bool NeedsRetry(Track track) => track.Failed || track.TransientFailure ||
        track.Outcome is { Tags.State: "Fehler" } or { Gain.State: "Fehler" } or
        { Rename.State: "Fehler" } or { Storage.State: "Fehler" };

    void Changed([CallerMemberName] string? propertyName = null)
        => PropertyChanged?.Invoke(this, new PropertyChangedEventArgs(propertyName));

    public void Dispose()
    {
        if (isDisposed) return;
        isDisposed = true;
        cancellation?.Cancel();
        // Aktive Arbeiter verwenden Token und Anbieter bis zum Ende ihrer Abbruchbehandlung.
        if (!IsBusy) musicBrainz.Dispose();
    }
}
