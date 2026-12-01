using System.Collections.Concurrent;
using System.IO;
using System.Runtime.InteropServices;
using MischWerk.MusikSchnitt;
using MischWerk.MusikSchnitt.Ramp;

namespace MischWerk.Musikredaktion.Services;

internal sealed record RampRow(string Path, string Title, string Artist, RampMetadata? Ramp, string Status, string AudioHash = "")
{
    public string Time => Ramp?.RampMs is { } ms ? RampTime.Format(ms) : "—";
}

// Eine lokale Analyse gleichzeitig. Lange Modellarbeit hält niemals die Musikabgleich-Sperre.
internal sealed class RampAnalysisQueue : IDisposable
{
    readonly CancellationTokenSource lifetime = new();
    readonly ConcurrentDictionary<string, RampRow> rows = new(StringComparer.OrdinalIgnoreCase);
    readonly Dictionary<string, (long Size, long Written)> stamps = new(StringComparer.OrdinalIgnoreCase);
    readonly Queue<string> pending = new();
    readonly HashSet<string> scheduled = new(StringComparer.OrdinalIgnoreCase);
    readonly SemaphoreSlim refresh = new(1, 1);
    readonly object gate = new();
    CancellationTokenSource? active;
    Task? worker;
    bool paused, clearingFolder;
    string folder = "";
    internal Func<CancellationToken, Task<IDisposable>>? Lease { get; set; }
    internal bool AutomaticEnabled { get; set; } = true;
    internal Func<bool> ResourcesAvailable { get; set; } = EnoughMemory;
    internal Func<string, CancellationToken, Task<RampAnalysisResult>> Analyze { get; set; } = (path, ct) =>
        new SeparatedRampAnalyzer(System.IO.Path.Combine(AppContext.BaseDirectory, "Ramp"), SchnittWorkspace.AssetDirectory).AnalyzeAsync(path, ct);
    internal event Action? Changed;
    internal event Action<string>? FileChanged;
    internal IEnumerable<RampRow> Rows => rows.Values.OrderBy(row => row.Title).ThenBy(row => row.Artist);
    internal bool Paused { get { lock (gate) return paused; } }
    internal int Remaining { get { lock (gate) return scheduled.Count; } }

    internal async Task RefreshAsync(string root, CancellationToken ct = default)
    {
        using var stop = CancellationTokenSource.CreateLinkedTokenSource(ct, lifetime.Token);
        await refresh.WaitAsync(stop.Token).ConfigureAwait(false);
        try
        {
            if (!string.Equals(root, folder, StringComparison.OrdinalIgnoreCase))
            {
                await ClearFolderAsync().ConfigureAwait(false);
                folder = root;
            }
            var found = await Task.Run(() => SharedMusicFiles.Enumerate(root).Where(path => path.EndsWith(".mp3", StringComparison.OrdinalIgnoreCase)).ToArray(), stop.Token).ConfigureAwait(false);
            var all = found.ToHashSet(StringComparer.OrdinalIgnoreCase);
            foreach (string gone in rows.Keys.Where(path => !all.Contains(path))) { rows.TryRemove(gone, out _); stamps.Remove(gone); }
            foreach (string path in found)
            {
                stop.Token.ThrowIfCancellationRequested();
                var file = new FileInfo(path); var stamp = (file.Length, file.LastWriteTimeUtc.Ticks);
                if (stamps.TryGetValue(path, out var previous) && previous == stamp) continue;
                try
                {
                    var snapshot = await Task.Run(() => RampFileStore.Read(path, stop.Token), stop.Token).ConfigureAwait(false);
                    rows[path] = new(path, snapshot.Title, snapshot.Artist, snapshot.Ramp, Describe(snapshot.Ramp), snapshot.AudioHash);
                    stamps[path] = stamp;
                    if (AutomaticEnabled && NeedsAnalysis(snapshot.Ramp)) Enqueue(path);
                }
                catch (Exception ex) when (ex is IOException or UnauthorizedAccessException or TagLib.CorruptFileException)
                { rows[path] = new(path, System.IO.Path.GetFileNameWithoutExtension(path), "", null, "Datei wird bearbeitet oder ist nicht lesbar"); }
            }
            Changed?.Invoke(); StartWorker();
        }
        finally { refresh.Release(); }
    }

    // Vor dem Speichern eines anderen Musikordners auch den alten Modellprozess
    // abwarten. Ein spätes Ergebnis darf nicht mehr in den alten Bestand schreiben.
    internal async Task ResetFolderAsync()
    {
        await refresh.WaitAsync(lifetime.Token).ConfigureAwait(false);
        try { await ClearFolderAsync().ConfigureAwait(false); }
        finally { refresh.Release(); }
    }
    async Task ClearFolderAsync()
    {
        Task? running;
        CancellationTokenSource? cancel;
        lock (gate) { clearingFolder = true; cancel = active; pending.Clear(); rows.Clear(); running = worker; }
        try
        {
            await Task.Run(() => Cancel(cancel)).ConfigureAwait(false);
            if (running is not null) await running.ConfigureAwait(false);
            lock (gate) { pending.Clear(); scheduled.Clear(); rows.Clear(); stamps.Clear(); folder = ""; }
        }
        finally { lock (gate) clearingFolder = false; }
        Changed?.Invoke();
    }

    internal static bool NeedsAnalysis(RampMetadata? value) => value is null || value.Origin != "manual" && value.State != "unavailable"
        && (value.AnalysisVersion != SeparatedRampAnalyzer.Version || value.Method != SeparatedRampAnalyzer.Method || value.ModelSha256 != SeparatedRampAnalyzer.ModelSha256);
    internal static string Describe(RampMetadata? value) => value?.State switch
    {
        "estimated" => "Automatisch geschätzt", "corrected" => "Manuell korrigiert", "candidate" or "uncertain" => "Stimmeinsatz unsicher",
        "not-detected-in-scan" => "Kein Stimmeinsatz in den ersten 120 s erkannt", "unavailable" => "Analyse nicht verfügbar", _ => "Zur Analyse vorgemerkt"
    };

    void Enqueue(string path) { lock (gate) if (scheduled.Add(path)) pending.Enqueue(path); }
    internal void Reanalyze(IEnumerable<string> paths)
    {
        foreach (string path in paths) if (rows.TryGetValue(path, out var row) && row.Ramp?.Origin != "manual") Enqueue(path);
        StartWorker(); Changed?.Invoke();
    }
    internal void SetPaused(bool value)
    {
        CancellationTokenSource? cancel;
        lock (gate) { paused = value; cancel = value ? active : null; }
        Cancel(cancel);
        if (!value) StartWorker(); Changed?.Invoke();
    }
    void StartWorker()
    {
        lock (gate)
        {
            if (paused || clearingFolder || lifetime.IsCancellationRequested || worker is { IsCompleted: false } || pending.Count == 0) return;
            worker = Task.Run(RunAsync);
            _ = worker.ContinueWith(completed => { lock (gate) { if (ReferenceEquals(worker, completed)) worker = null; StartWorker(); } }, CancellationToken.None,
                TaskContinuationOptions.ExecuteSynchronously, TaskScheduler.Default);
        }
    }
    async Task RunAsync()
    {
        while (!lifetime.IsCancellationRequested)
        {
            string path;
            lock (gate)
            {
                if (paused || !pending.TryDequeue(out path!)) return;
                active = CancellationTokenSource.CreateLinkedTokenSource(lifetime.Token);
            }
            var ct = active.Token;
            string? snapshotPath = null;
            try
            {
                if (!rows.TryGetValue(path, out var row)) continue;
                Update(row with { Status = "Analyse läuft …" });
                if (!ResourcesAvailable()) { lock (gate) { paused = true; pending.Enqueue(path); } Update(row with { Status = "Pausiert · zu wenig freier Arbeitsspeicher" }); return; }
                RampFileSnapshot basis;
                using (var lease = Lease is null ? null : await Lease(ct).ConfigureAwait(false))
                {
                    basis = await Task.Run(() => RampFileStore.Read(path, ct), ct).ConfigureAwait(false);
                    if (basis.Ramp?.Origin == "manual") { Update(new(path, basis.Title, basis.Artist, basis.Ramp, Describe(basis.Ramp), basis.AudioHash)); continue; }
                    snapshotPath = System.IO.Path.Combine(System.IO.Path.GetTempPath(), "MischWerk", "Ramp", Guid.NewGuid().ToString("N") + ".mp3");
                    Directory.CreateDirectory(System.IO.Path.GetDirectoryName(snapshotPath)!);
                    await Task.Run(() => File.Copy(path, snapshotPath), ct).ConfigureAwait(false);
                    if (RampFileStore.Hash(snapshotPath, ct) != basis.FileHash) throw new IOException("Die Musikdatei wurde beim Lesen verändert.");
                }
                var result = await Analyze(snapshotPath, ct).ConfigureAwait(false);
                using (var lease = Lease is null ? null : await Lease(ct).ConfigureAwait(false))
                {
                    bool saved = await Task.Run(() => RampFileStore.Apply(basis, RampFileStore.Automatic(basis, result), ct), ct).ConfigureAwait(false);
                    var current = await Task.Run(() => RampFileStore.Read(path, ct), ct).ConfigureAwait(false);
                    if (!saved && current.AudioHash == basis.AudioHash && current.Ramp?.Origin != "manual")
                    {
                        // Eine parallele reine Tagkorrektur benötigt keine zweite
                        // Modellanalyse. Die aktuelle Hülle bleibt Ausgangsfassung.
                        saved = await Task.Run(() => RampFileStore.Apply(current, RampFileStore.Automatic(current, result), ct), ct).ConfigureAwait(false);
                        current = await Task.Run(() => RampFileStore.Read(path, ct), ct).ConfigureAwait(false);
                    }
                    Update(new(path, current.Title, current.Artist, current.Ramp, saved ? Describe(current.Ramp) : "Zwischenzeitlich geändert · vorhandene Fassung erhalten", current.AudioHash));
                    if (saved) FileChanged?.Invoke(path);
                    else if (AutomaticEnabled && NeedsAnalysis(current.Ramp)) lock (gate) if (!pending.Contains(path)) pending.Enqueue(path);
                }
            }
            catch (OperationCanceledException) when (ct.IsCancellationRequested)
            {
                lock (gate) if (rows.ContainsKey(path) && !lifetime.IsCancellationRequested) pending.Enqueue(path);
                if (rows.TryGetValue(path, out var row)) Update(row with { Status = "Analyse pausiert" });
            }
            catch (Exception ex) when (ex is not OutOfMemoryException)
            { if (rows.TryGetValue(path, out var row)) Update(row with { Status = "Analyse nicht abgeschlossen · erneut versuchen" }); }
            finally
            {
                if (snapshotPath is not null) try { File.Delete(snapshotPath); } catch (IOException) { }
                lock (gate) { if (!pending.Contains(path)) scheduled.Remove(path); active?.Dispose(); active = null; }
                Changed?.Invoke();
            }
        }
    }

    internal async Task SaveManualAsync(string path, long rampMs, CancellationToken ct = default, string? expectedAudioHash = null)
    {
        using var lease = Lease is null ? null : await Lease(ct).ConfigureAwait(false);
        await Task.Run(() =>
        {
            var basis = RampFileStore.Read(path, ct);
            if (expectedAudioHash is not null && basis.AudioHash != expectedAudioHash)
                throw new IOException("Die Audiospur hat sich seit der Auswahl geändert. Bitte den Titel erneut öffnen und anhören.");
            long duration;
            using (var reader = new NAudio.Wave.AudioFileReader(path)) duration = (long)Math.Round(reader.TotalTime.TotalMilliseconds);
            if (rampMs < 0 || rampMs > duration) throw new InvalidDataException("Die Ramp muss innerhalb des Titels liegen.");
            var value = new RampMetadata(1, basis.Ramp?.Scope ?? "local", basis.Ramp?.CatalogId, RampMetadataFormat.HashAlgorithm,
                basis.AudioHash, "corrected", rampMs, duration, duration, 0, "manual", null, "manual-v1", "manual",
                checked((basis.Ramp?.Revision ?? 0) + 1), DateTime.UtcNow.ToString("O"));
            if (!RampFileStore.Apply(basis, value, ct)) throw new IOException("Der Titel wurde inzwischen geändert. Bitte erneut öffnen.");
            Update(new(path, basis.Title, basis.Artist, value, Describe(value), basis.AudioHash));
        }, ct).ConfigureAwait(false);
        FileChanged?.Invoke(path);
    }
    void Update(RampRow row) { rows[row.Path] = row; Changed?.Invoke(); }
    [StructLayout(LayoutKind.Sequential)]
    sealed class MemoryStatus { public uint Length = (uint)Marshal.SizeOf<MemoryStatus>(), Load; public ulong Total, Available, TotalPage, AvailablePage, TotalVirtual, AvailableVirtual, Extended; }
    [DllImport("kernel32.dll", SetLastError = true)] [return: MarshalAs(UnmanagedType.Bool)]
    static extern bool GlobalMemoryStatusEx([In, Out] MemoryStatus status);
    static bool EnoughMemory() { var status = new MemoryStatus(); return !OperatingSystem.IsWindows() || GlobalMemoryStatusEx(status) && status.Available >= 2UL * 1024 * 1024 * 1024; }
    static void Cancel(CancellationTokenSource? source)
    { try { source?.Cancel(); } catch (ObjectDisposedException) { /* Der Auftrag ist bereits beendet. */ } }
    public void Dispose() { lifetime.Cancel(); CancellationTokenSource? cancel; lock (gate) cancel = active; Cancel(cancel); }
}
