using System.Collections.Concurrent;
using System.Security.Cryptography;
using System.Text;

namespace Aufbereitung;

internal sealed class LibraryReviewPersistenceException(Exception inner) : IOException("Der Prüfstand konnte nicht gespeichert werden. Die Musik bleibt erhalten. Bitte später erneut versuchen.", inner);

// Bestätigte Dateistände erhalten; nur neue und offene Titel recherchieren.
public sealed partial class LibraryReviewQueue : IDisposable
{
    readonly string root;
    readonly LibraryReviewStore store;
    readonly ConcurrentDictionary<int, LibraryReviewEntry> entries = new();
    readonly CancellationTokenSource lifetime = new();
    readonly object gate = new();
    readonly object persistenceGate = new();
    CancellationTokenSource? active;
    Task? worker;
    DateTime started;
    bool paused;
    string status = "Noch keine vollständige Prüfung gestartet.";
    public Func<CancellationToken, Task<IDisposable>>? Lease { get; set; }
    public Func<IReadOnlyDictionary<string, string>, Task>? Renamed { get; set; }
    public Action<string>? FileChanged { get; set; }
    public event Action? Changed;
    internal Func<Track, CancellationToken, Task> Analyze { get; set; }
    internal TimeSpan SourceRetryDelay { get; set; } = TimeSpan.FromSeconds(30);
    public IEnumerable<LibraryReviewEntry> Entries => entries.Values.OrderBy(entry => entry.Id);
    public bool Paused { get { lock (gate) return paused; } }
    public bool Running { get { lock (gate) return worker is { IsCompleted: false }; } }
    public int Total => entries.Count;
    public bool HasStarted => started != default;
    public int Open => entries.Values.Count(entry => !entry.Confirmed);
    public int Done => entries.Values.Count(entry => entry.Status is not ("Wartet" or "Recherche läuft"));
    public string Status { get { lock (gate) return status; } }
    string ResultSummary() => $"{Total - Open} Titel bestätigt · {Open} offen";
    static bool Pending(LibraryReviewEntry entry) => entry.Status is "Wartet" or "Recherche läuft";

    public LibraryReviewQueue(string musicRoot, string dataRoot, string account,
        Func<Track, CancellationToken, Action<string>?, Task<List<Recording>>>? audioLookup)
    {
        root = Path.GetFullPath(musicRoot);
        string scope = Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(account + "\n" + root.ToUpperInvariant())))[..24];
        store = new(Path.Combine(dataRoot, "Bibliotheksprüfung-" + scope + ".json"));
        var brainz = new MusicBrainz();
        var recognition = new OnlineRecognition(brainz, new AppSettings(), audioLookup);
        // Ein gemeinsames Protokoll je Prüflauf statt einer Datei je Titel.
        var diagnosis = new Lazy<RunDiagnostics>(() => new RunDiagnostics());
        Analyze = (track, ct) => recognition.Enrich(track, ct, diagnosis.Value);
        lifetime.Token.Register(brainz.Dispose);
        if (store.Load() is { } run)
        {
            if (!root.Equals(run.Root, StringComparison.OrdinalIgnoreCase)) throw new InvalidDataException("Der Prüflauf gehört zu einem anderen Musikordner.");
            started = run.StartedUtc; paused = run.Paused;
            foreach (var entry in run.Entries.Where(entry => !AppPaths.IsWorkingFile(entry.RelativePath)))
            { SafePath(entry.RelativePath); entries[entry.Id] = entry.NormalizeResult(); }
            status = paused ? $"Prüfung pausiert · {Done} von {Total} Titeln bearbeitet" : Done == Total ? ResultSummary() : $"{Done} von {Total} Titeln bearbeitet";
        }
    }
    string SafePath(string relative)
    {
        string path = Path.GetFullPath(Path.Combine(root, relative));
        if (Path.IsPathRooted(relative) || !path.StartsWith(root.TrimEnd(Path.DirectorySeparatorChar) + Path.DirectorySeparatorChar, StringComparison.OrdinalIgnoreCase)
            || !Path.GetExtension(path).Equals(".mp3", StringComparison.OrdinalIgnoreCase)) throw new InvalidDataException("Ein Prüfpfad liegt außerhalb des Musikordners.");
        if (File.Exists(path) && File.GetAttributes(path).HasFlag(FileAttributes.ReparsePoint)) throw new InvalidDataException("Verknüpfte Musikdateien werden nicht geprüft.");
        for (string? directory = Path.GetDirectoryName(path); directory is not null && !directory.Equals(root, StringComparison.OrdinalIgnoreCase); directory = Path.GetDirectoryName(directory))
            if (Directory.Exists(directory) && File.GetAttributes(directory).HasFlag(FileAttributes.ReparsePoint)) throw new InvalidDataException("Verknüpfte Musikordner werden nicht geprüft.");
        return path;
    }
    public async Task StartAsync(IEnumerable<string> paths)
    {
        await RefreshFilesAsync(paths).ConfigureAwait(false);
        if (Running) return;
        if (started == default) started = DateTime.UtcNow;
        await Task.Run(() => { lock (gate) paused = false; Save(); lock (gate) StartWorker(); }).ConfigureAwait(false);
        if (!Running) lock (gate) status = ResultSummary();
        Changed?.Invoke();
    }
    public void SetPaused(bool value)
    {
        CancellationTokenSource? cancel;
        lock (gate) { paused = value; cancel = value ? active : null; if (value) status = $"Prüfung pausiert · {Done} von {Total} Titeln bearbeitet"; }
        Cancel(cancel);
        Save(); if (!value) lock (gate) StartWorker();
        Changed?.Invoke();
    }
    public void RetryIncomplete()
    {
        if (started == default) started = DateTime.UtcNow;
        RefreshKnownConfirmations();
        foreach (var entry in entries.Values.Where(entry => !entry.Confirmed))
            entries[entry.Id] = entry with { Status = "Wartet", Attempts = 0 };
        SetPaused(false);
    }
    void PersistenceFailed(Exception error)
    {
        CancellationTokenSource? cancel;
        lock (gate) { paused = true; cancel = active; status = "Prüfstand nicht gespeichert · Prüfung pausiert"; }
        Cancel(cancel);
        Changed?.Invoke(); throw new LibraryReviewPersistenceException(error);
    }
    void Save()
    {
        try { lock (persistenceGate) store.Save(new(1, root, started, Paused, Entries.ToArray())); }
        catch (Exception error) when (error is IOException or UnauthorizedAccessException) { PersistenceFailed(error); }
    }
    void StartWorker()
    {
        if (paused || lifetime.IsCancellationRequested || worker is { IsCompleted: false }
            || !entries.Values.Any(entry => Pending(entry) || entry.NeedsSourceRetry)) return;
        worker = Task.Run(RunAsync);
        _ = worker.ContinueWith(completed =>
        {
            lock (gate) { if (ReferenceEquals(worker, completed)) worker = null; StartWorker(); }
        }, CancellationToken.None, TaskContinuationOptions.ExecuteSynchronously, TaskScheduler.Default);
    }
    void Update(LibraryReviewEntry entry, bool refreshFile = false, bool notify = true)
    {
        entry = entry.NormalizeResult();
        try { lock (persistenceGate) {
            if (!refreshFile && entries.TryGetValue(entry.Id, out var latest) && latest.Confirmed && !entry.Confirmed) return;
            store.Append(entry); entries[entry.Id] = entry;
        } }
        catch (Exception error) when (error is IOException or UnauthorizedAccessException) { entries[entry.Id] = entry; PersistenceFailed(error); }
        if (notify) Changed?.Invoke();
    }
    async Task RunAsync()
    {
        while (!lifetime.IsCancellationRequested)
        {
            LibraryReviewEntry? entry;
            bool complete = false;
            lock (gate)
            {
                if (paused) return;
                entry = entries.Values.Where(Pending).OrderBy(item => item.Attempts).ThenBy(item => item.Id).FirstOrDefault();
                if (entry is null)
                {
                    var retry = entries.Values.Where(item => item.NeedsSourceRetry).ToArray();
                    if (retry.Length == 0)
                    {
                        status = ResultSummary();
                        complete = true;
                    }
                    else { active = CancellationTokenSource.CreateLinkedTokenSource(lifetime.Token); status = "Offene Recherche wird nach einer Pause erneut versucht"; }
                }
                else
                {
                active = CancellationTokenSource.CreateLinkedTokenSource(lifetime.Token);
                status = $"{Open} Titel offen · Recherche läuft";
                }
            }
            if (complete)
            {
                try { Save(); } catch (LibraryReviewPersistenceException) { }
                Changed?.Invoke(); return;
            }
            var ct = active?.Token ?? lifetime.Token;
            try
            {
                if (entry is null)
                {
                    Changed?.Invoke(); await Task.Delay(SourceRetryDelay, ct).ConfigureAwait(false);
                    foreach (var retry in entries.Values.Where(item => item.NeedsSourceRetry)) Update(retry with { Status = "Wartet" });
                    continue;
                }
                var result = await ReviewAsync(entry, ct).ConfigureAwait(false);
                Update(result);
            }
            catch (OperationCanceledException) when (ct.IsCancellationRequested) { return; }
            catch (LibraryReviewPersistenceException) { return; }
            catch (Exception error) when (error is IOException or UnauthorizedAccessException or InvalidOperationException or TagLib.CorruptFileException)
            {
                if (entry is not null) try { Update(entry with { Status = error is IOException io && AtomicFileStore.IsSharingViolation(io)
                    ? "Datei belegt · erneut versuchen" : "Nicht abgeschlossen · " + error.Message, Attempts = entry.Attempts + 1 }); }
                    catch (LibraryReviewPersistenceException) { return; }
            }
            finally { lock (gate) { active?.Dispose(); active = null; } Changed?.Invoke(); }
        }
    }
    async Task<LibraryReviewEntry> ReviewAsync(LibraryReviewEntry entry, CancellationToken ct)
    {
        string path = SafePath(entry.RelativePath), scratch = Path.Combine(Path.GetTempPath(), "MischWerk", "Bibliotheksprüfung", Guid.NewGuid().ToString("N") + ".mp3");
        Track basis;
        try
        {
        using (var lease = Lease is null ? null : await Lease(ct).ConfigureAwait(false))
        {
            basis = await Task.Run(() => Cleaner.Read(path, token: ct), ct).ConfigureAwait(false);
            if (basis.Failed || basis.TransientFailure) throw new IOException(basis.LastFailure);
            if (basis.MetadataReviewed) return ConfirmedEntry(entry, basis);
            Directory.CreateDirectory(Path.GetDirectoryName(scratch)!); File.Copy(path, scratch);
        }
            var proposal = await Task.Run(() => Cleaner.Read(scratch, token: ct), ct).ConfigureAwait(false);
            if (proposal.OriginalHash != basis.OriginalHash) throw new IOException("Die Datei wurde während des Lesens geändert.");
            proposal.MetadataReviewed = false; proposal.ConfirmedRecording = proposal.RecognizedRecording = null;
            proposal.NameVerificationPending = true;
            proposal.Manual = false; proposal.Genres = []; proposal.ReleaseYear = null; proposal.ReleaseYearConfirmed = false;
            proposal.ReleaseYearSource = YearSource.None; proposal.UnverifiedTaggedYear = null;
            proposal.IdentificationFileName = basis.SourceName;
            await Analyze(proposal, ct).ConfigureAwait(false); ct.ThrowIfCancellationRequested();
            if (proposal.ProviderFailurePending && proposal.NameVerificationPending)
                return entry with { Title = basis.Title, Artist = basis.Artist, Genre = basis.Genre, Year = basis.YearSelection,
                    Status = "Recherche pausiert", SourceUnavailable = true, Attempts = entry.Attempts + 1 };
            if (proposal.NameVerificationPending)
                return entry with { Title = basis.Title, Artist = basis.Artist, Genre = basis.Genre, Year = basis.YearSelection,
                    Status = "Zuordnung prüfen", SourceUnavailable = false, FileHash = basis.OriginalHash, Attempts = entry.Attempts + 1 };
            using var finalLease = Lease is null ? null : await Lease(ct).ConfigureAwait(false);
            var current = await Task.Run(() => Cleaner.Read(path, token: ct), ct).ConfigureAwait(false);
            if (current.MetadataReviewed && !basis.MetadataReviewed) return ConfirmedEntry(entry, current);
            if (current.OriginalHash != basis.OriginalHash)
            {
                if (current.Title != basis.Title || current.Artist != basis.Artist || !current.Genres.SequenceEqual(basis.Genres)
                    || current.ReleaseYear != basis.ReleaseYear || Mp3Tags.AudioHash(path) != Mp3Tags.AudioHash(scratch))
                    return entry with { Status = "Wartet", Attempts = entry.Attempts + 1 };
            }
            bool namesChanged = current.Title != proposal.Title || current.Artist != proposal.Artist;
            current.Title = proposal.Title; current.Artist = proposal.Artist;
            if (current.Genres.Length == 0 && proposal.Genres.Length > 0) { current.Genres = proposal.Genres; current.GenreSource = "MusicBrainz"; }
            if (current.ReleaseYearSource != YearSource.Manual && proposal.WritableYear is { } year)
            { current.ReleaseYear = year; current.ReleaseYearConfirmed = true; current.ReleaseYearSource = YearSource.MusicBrainz; current.UnverifiedTaggedYear = null; }
            bool write = namesChanged || !basis.Genres.SequenceEqual(current.Genres) || basis.ReleaseYear != current.ReleaseYear;
            if (write)
            {
                current.Completed = false; current.NameVerificationPending = current.NeedsRecognitionReview = current.PreserveOriginalTags = false;
                current.ConfirmedRecording = proposal.ConfirmedRecording;
                if (!await Cleaner.TryApplyMetadataSnapshotAsync(current, namesChanged, ct).ConfigureAwait(false))
                    return entry with { Status = "Wartet", Attempts = entry.Attempts + 1 };
                if (current.Outcome is not { Tags.Successful: true, Storage.Successful: true } || namesChanged && current.Outcome.Rename.State == "Fehler")
                    throw new IOException(("Die sichere Korrektur konnte nicht vollständig gespeichert werden. " + current.Outcome?.ProblemText).Trim());
                if (current.Path != path && Renamed is { } renamed) await renamed(new Dictionary<string, string> { [path] = current.Path }).ConfigureAwait(false);
                FileChanged?.Invoke(current.Path);
            }
            bool genreVerified = proposal.Genres.Length > 0 && current.Genres.All(genre => proposal.Genres.Contains(genre, StringComparer.OrdinalIgnoreCase));
            bool yearVerified = proposal.WritableYear is not null && proposal.WritableYear == current.WritableYear;
            if (genreVerified && yearVerified && !current.MetadataReviewed)
            {
                current.MetadataReviewed = true; current.ConfirmedRecording = proposal.ConfirmedRecording;
                await Task.Run(() =>
                {
                    ProcessingCache.Current.Remember(ProcessingStamp.From(current, current.OriginalHash, current.GainAlreadyApplied));
                    ProcessingCache.Current.Save();
                }, ct).ConfigureAwait(false);
                FileChanged?.Invoke(current.Path);
            }
            return entry with { RelativePath = Path.GetRelativePath(root, current.Path), Title = current.Title, Artist = current.Artist,
                Genre = current.Genre, Year = current.YearSelection, FileHash = current.OriginalHash, RecordingId = proposal.ConfirmedRecording?.Id ?? "",
                NamesVerified = true, GenreVerified = genreVerified, YearVerified = yearVerified, Changed = write,
                GenreProposal = proposal.Genres, YearProposal = proposal.WritableYear,
                Status = "Ergebnis", SourceUnavailable = proposal.ProviderFailurePending, Attempts = entry.Attempts + 1 };
        }
        finally { if (File.Exists(scratch)) File.Delete(scratch); }
    }
    static void Cancel(CancellationTokenSource? source)
    { try { source?.Cancel(); } catch (ObjectDisposedException) { /* Der Auftrag ist bereits beendet. */ } }
    public void Dispose() { lifetime.Cancel(); CancellationTokenSource? cancel; lock (gate) cancel = active; Cancel(cancel); }
    public async Task StopAsync()
    {
        Dispose(); Task? running; lock (gate) running = worker;
        if (running is not null) try { await running.ConfigureAwait(false); } catch (OperationCanceledException) { }
    }
}
