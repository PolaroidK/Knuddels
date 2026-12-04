using System.Collections.ObjectModel;
using System.ComponentModel;
using System.Runtime.CompilerServices;

namespace MischWerk.MusikDownload;

public interface IDownloadBackend
{
    Task<MusicMetadata> InspectAsync(string url, CancellationToken token);
    Task<AlbumCollection> LoadAlbumAsync(string url, CancellationToken token);
    Task<DownloadResult> DownloadAsync(DownloadRequest request, IProgress<DownloadProgress> progress, CancellationToken token);
}

public sealed class DownloadBackend : IDownloadBackend
{
    readonly MusicService music;
    readonly AlbumService albums;
    readonly DownloadService downloads;
    public DownloadBackend(string tools, string storage)
    {
        music = new(tools, storage); albums = new(tools, storage); downloads = new(tools, storage, music);
    }
    public Task<MusicMetadata> InspectAsync(string url, CancellationToken token) => music.InspectAsync(url, token);
    public Task<AlbumCollection> LoadAlbumAsync(string url, CancellationToken token) => albums.LoadAsync(url, token);
    public Task<DownloadResult> DownloadAsync(DownloadRequest request, IProgress<DownloadProgress> progress, CancellationToken token) => Task.Run(() => downloads.DownloadAsync(request, progress, token), token);
}

public abstract class DownloadObservable : INotifyPropertyChanged
{
    public event PropertyChangedEventHandler? PropertyChanged;
    protected void Changed([CallerMemberName] string? name = null) => PropertyChanged?.Invoke(this, new(name));
}

public sealed class DownloadJob(SavedQueueItem saved) : DownloadObservable
{
    public Guid Id { get; } = saved.Id;
    public DownloadRequest Request { get; set; } = saved.Request with { ResumeKey = saved.Request.ResumeKey ?? saved.Id.ToString("N"), Bitrate = 320 };
    public DownloadResult? Result { get; set; } = saved.Result;
    public QueueItemState State { get; set; } = saved.State;
    public string? Error { get; set; } = saved.Error;
    public DownloadProgress? Progress { get; set; }
    public string Title => Result?.Title ?? Request.Music?.Title ?? saved.Title;
    public string Artist => Result?.Artist ?? Request.Music?.Artist ?? "";
    public string Genre => Result?.Genre ?? Request.Music?.Genre ?? "";
    public bool CanRetry => State is QueueItemState.Failed or QueueItemState.Cancelled;
    public string Status => State switch
    {
        QueueItemState.Pending => Error is null ? "Wartet auf Downloads starten" : "Wartet · Angaben beim Start erneut prüfen",
        QueueItemState.Active => Progress is { Percent: double percent } ? $"{percent:0} % · {Progress.Message}" : Progress?.Message ?? "Wird vorbereitet …",
        QueueItemState.Completed => "Fertig",
        QueueItemState.Failed => Error ?? "Fehlgeschlagen",
        _ => "Abgebrochen"
    };
    public SavedQueueItem Save() => new(Id, Request, Title, State, Error, Result);
    public void Refresh() { foreach (string name in new[] { nameof(Title), nameof(Artist), nameof(Genre), nameof(Status), nameof(State), nameof(CanRetry) }) Changed(name); }
}

public sealed class DownloadTrack(AlbumTrack track) : DownloadObservable
{
    bool selected = track.Available;
    public AlbumTrack Track { get; } = track;
    public MusicMetadata? Music { get; set; }
    public bool Available { get; set; } = track.Available;
    public bool IsSelected { get => selected; set { selected = value; Changed(); } }
    public string Title => Music?.Title ?? Track.Title;
    public string Artist => Music?.Artist ?? Track.Artist;
    public string Genre => Music?.Genre ?? "";
    public string Detail { get; set; } = track.Available ? "Noch ungeprüft" : track.UnavailableReason ?? "Nicht verfügbar";
    public void Refresh() { foreach (string name in new[] { nameof(Title), nameof(Artist), nameof(Genre), nameof(Detail), nameof(Available), nameof(IsSelected) }) Changed(name); }
}

public sealed class DownloadWorkspace : DownloadObservable, IDisposable
{
    readonly IDownloadBackend backend;
    readonly QueueStore store;
    readonly CancellationTokenSource lifetime = new();
    CancellationTokenSource? current;
    CancellationTokenSource? inspection;
    Task? queueTask;
    bool paused = true, disposed;
    readonly HashSet<Guid> startedJobs = [];
    string musicDirectory, status = "Bereit";
    public ObservableCollection<DownloadJob> Jobs { get; } = [];
    public ObservableCollection<DownloadTrack> Tracks { get; } = [];
    public bool IsRunning { get; private set; }
    public bool IsInspecting { get; private set; }
    public bool IsBusy => IsRunning || IsInspecting;
    public string Status { get => status; private set { status = value; Changed(); } }
    public string AlbumTitle { get; private set; } = "Titel aus Album oder Playlist";
    public string MusicDirectory
    {
        get => musicDirectory;
        set { if (IsBusy) throw new InvalidOperationException("Bitte den laufenden Download zuerst beenden."); musicDirectory = Path.GetFullPath(value); }
    }
    public event Action? MusicImported;

    public DownloadWorkspace(IDownloadBackend backend, string storageDirectory, string musicDirectory)
    {
        this.backend = backend; this.musicDirectory = Path.GetFullPath(musicDirectory); store = new(storageDirectory);
        try
        {
            var saved = store.Load(out _);
            foreach (var item in saved.Where(item => item.State != QueueItemState.Completed))
            {
                if (item.Request is null) continue;
                // Gespeicherte Aufträge dürfen keine frühere oder fremde Zielablage wieder aktivieren.
                Jobs.Add(new(item with { Request = item.Request with { OutputDirectory = this.musicDirectory, Bitrate = 320 } }));
            }
            if (saved.Any(item => item.State == QueueItemState.Completed)) Save();
        }
        catch (Exception ex) when (ex is DownloadException or IOException or ArgumentException) { Status = ex.Message; }
    }

    public async Task AddSourceAsync(string input)
    {
        if (disposed || IsInspecting) return;
        using var cancellation = CancellationTokenSource.CreateLinkedTokenSource(lifetime.Token);
        inspection = cancellation;
        IsInspecting = true; Notify(); Status = "Musik wird geprüft …";
        try
        {
            var inputs = input.Split((char[]?)null, StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries)
                .Distinct(StringComparer.Ordinal).ToArray();
            if (inputs.Length == 0) throw new DownloadException("Bitte mindestens einen YouTube-Link einfügen.");
            if (inputs.Length > 100) throw new DownloadException("Bitte höchstens 100 Links auf einmal einfügen.");
            Tracks.Clear();
            var seen = new HashSet<string>(StringComparer.Ordinal);
            var failures = new List<string>();
            int added = 0, processed = 0;
            foreach (var link in inputs)
            {
                cancellation.Token.ThrowIfCancellationRequested();
                if (++processed % 8 == 0) await Task.Delay(1, cancellation.Token);
                try
                {
                    var source = YouTubeUrl.Parse(link);
                    if (!seen.Add(source.Url)) continue;
                    if (source.Kind == SourceKind.Video)
                    {
                        if (!Enqueue(source.Url, null, "YouTube-Video " + source.Id)) continue;
                        added++;
                        var job = Jobs.Last();
                        try
                        {
                            var music = await backend.InspectAsync(source.Url, cancellation.Token);
                            cancellation.Token.ThrowIfCancellationRequested();
                            job.Request = job.Request with { Music = music };
                            job.Refresh(); Save();
                        }
                        catch (Exception ex) when (ex is not OperationCanceledException)
                        {
                            // Auch ohne lesbare Vorschau bleibt die ausdrückliche Auswahl in der Liste.
                            job.Error = ex.Message; job.Refresh(); Save();
                        }
                    }
                    else
                    {
                        var album = await backend.LoadAlbumAsync(source.Url, cancellation.Token);
                        cancellation.Token.ThrowIfCancellationRequested();
                        foreach (var track in album.Tracks)
                            if (!track.Available || !Tracks.Any(existing => existing.Track.VideoId == track.VideoId)) Tracks.Add(new(track));
                        AlbumTitle = inputs.Length == 1 ? album.Title : "Titelauswahl aus mehreren Links";
                        Changed(nameof(AlbumTitle));
                    }
                }
                catch (Exception ex) when (ex is not OperationCanceledException) { failures.Add(ex.Message); }
            }
            Status = failures.Count == 0 ? $"{added} Titel eingereiht · {Tracks.Count} Titel zur Auswahl"
                : $"{added} Titel eingereiht · {Tracks.Count} Titel zur Auswahl · {failures.Count} Link(s) fehlgeschlagen: {string.Join(" · ", failures.Distinct())}";
        }
        catch (OperationCanceledException) { if (!disposed) Status = "Abgebrochen"; }
        catch (Exception ex) { Status = ex.Message; }
        finally { inspection = null; IsInspecting = false; Notify(); }
    }

    bool Enqueue(string url, MusicMetadata? music, string? title = null, bool persist = true)
    {
        if (Jobs.Any(j => j.Request.Url == url && j.State is QueueItemState.Pending or QueueItemState.Active)) return false;
        Guid id = Guid.NewGuid();
        var normalized = music?.NormalizeGenres();
        Jobs.Add(new(new(id, new(url, musicDirectory, 320, ResumeKey: id.ToString("N"), Music: normalized), normalized?.Title ?? title ?? "Musiktitel", QueueItemState.Pending)));
        if (persist) Save();
        return true;
    }

    public async Task EnqueueSelectionAsync()
    {
        if (disposed || IsInspecting) return;
        IsInspecting = true; Notify(); Status = "Auswahl wird übernommen …";
        try
        {
            var selected = Tracks.Where(t => t.IsSelected && t.Available).ToArray();
            int added = 0;
            for (int index = 0; index < selected.Length; index++)
            {
                var item = selected[index];
                string url = "https://www.youtube.com/watch?v=" + item.Track.VideoId;
                lifetime.Token.ThrowIfCancellationRequested();
                item.Detail = "In Warteschlange"; item.IsSelected = false;
                if (Enqueue(url, item.Music, item.Track.Title, persist: false)) added++;
                item.Refresh();
                if ((index + 1) % 32 == 0) await Task.Delay(1, lifetime.Token);
            }
            Status = $"{added} Titel übernommen. Mit Downloads starten beginnen.";
        }
        catch (OperationCanceledException) { if (!disposed) Status = "Abgebrochen"; }
        catch (Exception ex) { Status = ex.Message; }
        finally { Save(); IsInspecting = false; Notify(); }
    }

    public void Resume()
    {
        if (disposed || IsRunning || IsInspecting) return;
        startedJobs.Clear(); startedJobs.UnionWith(Jobs.Where(job => job.State == QueueItemState.Pending).Select(job => job.Id));
        paused = false; StartQueue();
    }
    void StartQueue()
    {
        if (IsRunning || disposed || paused || !Jobs.Any(j => j.State == QueueItemState.Pending)) return;
        queueTask = RunQueueAsync();
    }
    async Task RunQueueAsync()
    {
        bool failed = false, cancelled = false;
        IsRunning = true; Status = "Download läuft …"; Notify();
        try
        {
            while (!disposed && !paused && Jobs.FirstOrDefault(j => j.State == QueueItemState.Pending && startedJobs.Contains(j.Id)) is { } job)
            {
                using var cancellation = CancellationTokenSource.CreateLinkedTokenSource(lifetime.Token);
                current = cancellation;
                job.Request = job.Request with { OutputDirectory = musicDirectory, Bitrate = 320 };
                job.State = QueueItemState.Active; job.Error = null; job.Refresh(); Save();
                try
                {
                    if (job.Request.Music is null)
                    {
                        var music = await backend.InspectAsync(job.Request.Url, cancellation.Token);
                        job.Request = job.Request with { Music = music };
                        job.Refresh();
                    }
                    var progress = new Progress<DownloadProgress>(value => { if (!disposed && job.State == QueueItemState.Active) { job.Progress = value; job.Refresh(); Status = value.Message; } });
                    job.Result = await backend.DownloadAsync(job.Request, progress, cancellation.Token);
                    job.State = QueueItemState.Completed; job.Progress = null; job.Refresh(); Save();
                    if (!disposed) MusicImported?.Invoke();
                }
                catch (OperationCanceledException) { job.State = paused || disposed ? QueueItemState.Pending : QueueItemState.Cancelled; cancelled |= job.State == QueueItemState.Cancelled; }
                catch (Exception ex)
                {
                    job.State = QueueItemState.Failed; job.Error = ex.Message; failed = true;
                    foreach (var item in Tracks.Where(item => job.Request.Url == "https://www.youtube.com/watch?v=" + item.Track.VideoId))
                    {
                        item.Detail = ex.Message;
                        if (ex is DownloadException { IsNonMusic: true }) { item.Available = false; item.IsSelected = false; }
                        item.Refresh();
                    }
                }
                finally { current = null; job.Refresh(); Save(); Notify(); }
            }
        }
        finally { IsRunning = false; Notify(); if (!disposed) Status = paused ? "Pausiert" : Jobs.Any(job => job.State == QueueItemState.Pending) ? "Weitere Titel warten auf Downloads starten" : failed ? "Downloads mit Fehlern beendet" : cancelled ? "Downloads abgebrochen" : "Downloads abgeschlossen"; }
    }
    public void Pause() { paused = true; current?.Cancel(); Notify(); }
    public void CancelCurrent() { inspection?.Cancel(); current?.Cancel(); }
    public void RetryFailed() { foreach (var job in Jobs.Where(j => j.CanRetry)) { startedJobs.Remove(job.Id); job.State = QueueItemState.Pending; job.Error = null; job.Refresh(); } Save(); Status = "Aufträge warten auf Downloads starten"; Notify(); }
    public void RemoveCompleted()
    {
        if (disposed) return;
        var completed = Jobs.Where(job => job.State == QueueItemState.Completed).ToArray();
        foreach (var job in completed) Jobs.Remove(job);
        Status = $"{completed.Length} fertige Einträge entfernt.";
        Save(); Notify();
    }
    public void RemoveJobs(IEnumerable<DownloadJob> selection)
    {
        if (disposed) return;
        var removable = selection.Where(job => job.State != QueueItemState.Active && Jobs.Contains(job)).Distinct().ToArray();
        foreach (var job in removable) { Jobs.Remove(job); startedJobs.Remove(job.Id); }
        Status = $"{removable.Length} Aufträge aus der Liste entfernt.";
        Save(); Notify();
    }
    public void SelectAll(bool select) { foreach (var item in Tracks.Where(t => t.Available)) item.IsSelected = select; }
    void Save()
    {
        try { store.Save(Jobs.Where(j => j.State != QueueItemState.Completed).Select(j => j.Save())); }
        catch (Exception ex) when (ex is IOException or UnauthorizedAccessException) { Status = "Warteschlange konnte nicht gespeichert werden: " + ex.Message; }
    }
    void Notify() { Changed(nameof(IsRunning)); Changed(nameof(IsInspecting)); Changed(nameof(IsBusy)); }
    public async Task WaitForIdleAsync() { if (queueTask is not null) await queueTask; }
    public void Dispose() { if (disposed) return; disposed = true; paused = true; lifetime.Cancel(); current?.Cancel(); Save(); }
}
