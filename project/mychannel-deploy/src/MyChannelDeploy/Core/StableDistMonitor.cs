using System.IO;

namespace MyChannelDeploy.Core;

/// <summary>
/// Observes filesystem changes and only hashes a dist tree after it has been
/// quiet long enough to be a completed build. The watcher itself does not open
/// output files, avoiding recurring read handles while a build is running.
/// </summary>
public sealed class StableDistMonitor : IAsyncDisposable
{
    private readonly string _distDirectory;
    private readonly TimeSpan _stabilityInterval;
    private readonly object _gate = new();
    private readonly SemaphoreSlim _scanGate = new(1, 1);
    private readonly FileSystemWatcher _watcher;
    private CancellationTokenSource? _cancellation;
    private CancellationTokenSource? _probeCancellation;
    private Task? _probe;
    private LocalDistSnapshot? _candidate;
    private LocalDistSnapshot? _acknowledged;
    private LocalDistSnapshot? _signaled;
    private long _changeVersion;
    private bool _started;

    public StableDistMonitor(string distDirectory, LocalDistSnapshot baseline, TimeSpan? stabilityInterval = null)
    {
        ArgumentException.ThrowIfNullOrWhiteSpace(distDirectory);
        ArgumentNullException.ThrowIfNull(baseline);

        _distDirectory = Path.GetFullPath(distDirectory).TrimEnd(Path.DirectorySeparatorChar, Path.AltDirectorySeparatorChar);
        _acknowledged = baseline;
        _stabilityInterval = stabilityInterval ?? TimeSpan.FromMilliseconds(600);
        if (_stabilityInterval < TimeSpan.FromMilliseconds(500))
        {
            throw new ArgumentOutOfRangeException(nameof(stabilityInterval), "Die Stabilitätsprüfung benötigt mindestens 0,5 Sekunden Abstand.");
        }

        var parent = Directory.GetParent(_distDirectory)?.FullName
            ?? throw new ArgumentException("Der dist-Ordner benötigt einen übergeordneten Ordner.", nameof(distDirectory));
        _watcher = new FileSystemWatcher(parent)
        {
            IncludeSubdirectories = true,
            NotifyFilter = NotifyFilters.FileName | NotifyFilters.DirectoryName | NotifyFilters.LastWrite | NotifyFilters.Size,
            InternalBufferSize = 16 * 1024,
        };
        _watcher.Changed += OnFilesystemChange;
        _watcher.Created += OnFilesystemChange;
        _watcher.Deleted += OnFilesystemChange;
        _watcher.Renamed += OnFilesystemRename;
        _watcher.Error += OnWatcherError;
    }

    public event EventHandler<LocalDistSnapshot>? StableSnapshotAvailable;

    public void Start()
    {
        lock (_gate)
        {
            if (_started)
            {
                return;
            }

            _cancellation = new CancellationTokenSource();
            _started = true;
            _watcher.EnableRaisingEvents = true;
        }

        // A build can finish between the initial snapshot and enabling the
        // watcher. Probe once so that such a change is not silently missed.
        QueueProbe(recordChange: true);
    }

    /// <summary>Records a completely handled snapshot, including a no-op plan.</summary>
    public void Acknowledge(LocalDistSnapshot snapshot)
    {
        ArgumentNullException.ThrowIfNull(snapshot);
        lock (_gate)
        {
            _acknowledged = snapshot;
            _candidate = snapshot;
            _signaled = null;
        }
    }

    /// <summary>Allows the last stable change to be attempted again after a backoff.</summary>
    public void Retry()
    {
        lock (_gate)
        {
            _signaled = null;
        }
        QueueProbe(recordChange: true);
    }

    public async ValueTask DisposeAsync()
    {
        CancellationTokenSource? cancellation;
        CancellationTokenSource? probeCancellation;
        Task? probe;
        lock (_gate)
        {
            if (!_started)
            {
                _watcher.Dispose();
                _scanGate.Dispose();
                return;
            }

            _started = false;
            _watcher.EnableRaisingEvents = false;
            cancellation = _cancellation;
            probeCancellation = _probeCancellation;
            probe = _probe;
            _cancellation = null;
            _probeCancellation = null;
            _probe = null;
        }

        Cancel(cancellation);
        Cancel(probeCancellation);
        try
        {
            if (probe is not null)
            {
                await probe;
            }
        }
        catch (OperationCanceledException)
        {
            // Expected while the WPF window is closing or a baseline changes.
        }
        finally
        {
            await _scanGate.WaitAsync();
            _scanGate.Release();
            cancellation?.Dispose();
            _watcher.Dispose();
            _scanGate.Dispose();
        }
    }

    private void OnFilesystemChange(object sender, FileSystemEventArgs eventArgs)
    {
        if (IsInsideDist(eventArgs.FullPath))
        {
            QueueProbe(recordChange: true);
        }
    }

    private void OnFilesystemRename(object sender, RenamedEventArgs eventArgs)
    {
        if (IsInsideDist(eventArgs.FullPath) || IsInsideDist(eventArgs.OldFullPath))
        {
            QueueProbe(recordChange: true);
        }
    }

    private void OnWatcherError(object sender, ErrorEventArgs eventArgs)
    {
        // A buffer overflow may have hidden a relevant change. One quiet probe
        // restores a trustworthy snapshot without reverting to periodic reads.
        QueueProbe(recordChange: true);
    }

    private bool IsInsideDist(string path)
    {
        try
        {
            var fullPath = Path.GetFullPath(path).TrimEnd(Path.DirectorySeparatorChar, Path.AltDirectorySeparatorChar);
            return string.Equals(fullPath, _distDirectory, StringComparison.OrdinalIgnoreCase)
                || fullPath.StartsWith(_distDirectory + Path.DirectorySeparatorChar, StringComparison.OrdinalIgnoreCase)
                || fullPath.StartsWith(_distDirectory + Path.AltDirectorySeparatorChar, StringComparison.OrdinalIgnoreCase);
        }
        catch (Exception exception) when (exception is ArgumentException or NotSupportedException or PathTooLongException)
        {
            return false;
        }
    }

    private void QueueProbe(bool recordChange)
    {
        CancellationTokenSource? previous;
        CancellationTokenSource? cancellation;
        long version;
        lock (_gate)
        {
            if (!_started || _cancellation is null)
            {
                return;
            }

            if (recordChange)
            {
                _changeVersion++;
            }

            version = _changeVersion;
            previous = _probeCancellation;
            cancellation = CancellationTokenSource.CreateLinkedTokenSource(_cancellation.Token);
            _probeCancellation = cancellation;
            _probe = Task.Run(() => ProbeAfterQuietAsync(version, cancellation));
        }

        Cancel(previous);
    }

    private async Task ProbeAfterQuietAsync(long version, CancellationTokenSource cancellation)
    {
        try
        {
            await Task.Delay(_stabilityInterval, cancellation.Token);
            await _scanGate.WaitAsync(cancellation.Token);
            try
            {
                cancellation.Token.ThrowIfCancellationRequested();
                lock (_gate)
                {
                    if (!_started || version != _changeVersion)
                    {
                        return;
                    }
                }

                LocalDistSnapshot snapshot;
                try
                {
                    snapshot = LocalDistScanner.ReadStable(_distDirectory);
                }
                catch (IOException)
                {
                    ResetCandidate();
                    QueueProbeIfCurrent(version);
                    return;
                }
                catch (UnauthorizedAccessException)
                {
                    ResetCandidate();
                    QueueProbeIfCurrent(version);
                    return;
                }

                if (!snapshot.AllowsRemoteDeletes)
                {
                    ResetCandidate();
                    return;
                }

                LocalDistSnapshot? toSignal = null;
                var verifyAgain = false;
                lock (_gate)
                {
                    if (!_started || version != _changeVersion)
                    {
                        return;
                    }

                    if (!SnapshotsEqual(_candidate, snapshot))
                    {
                        _candidate = snapshot;
                        verifyAgain = true;
                    }
                    else if (!SnapshotsEqual(_acknowledged, snapshot) && !SnapshotsEqual(_signaled, snapshot))
                    {
                        _signaled = snapshot;
                        toSignal = snapshot;
                    }
                }

                if (verifyAgain)
                {
                    QueueProbeIfCurrent(version);
                }
                else if (toSignal is not null)
                {
                    StableSnapshotAvailable?.Invoke(this, toSignal);
                }
            }
            finally
            {
                _scanGate.Release();
            }
        }
        finally
        {
            lock (_gate)
            {
                if (ReferenceEquals(_probeCancellation, cancellation))
                {
                    _probeCancellation = null;
                    _probe = null;
                }
            }
            cancellation.Dispose();
        }
    }

    private void QueueProbeIfCurrent(long version)
    {
        lock (_gate)
        {
            if (!_started || version != _changeVersion)
            {
                return;
            }
        }
        QueueProbe(recordChange: false);
    }

    private void ResetCandidate()
    {
        lock (_gate)
        {
            _candidate = null;
        }
    }

    private static void Cancel(CancellationTokenSource? cancellation)
    {
        if (cancellation is null)
        {
            return;
        }

        try
        {
            cancellation.Cancel();
        }
        catch (ObjectDisposedException)
        {
            // The probe completed between taking the reference and cancelling it.
        }
    }

    private static bool SnapshotsEqual(LocalDistSnapshot? first, LocalDistSnapshot? second) =>
        first is not null
        && second is not null
        && first.Files.Count == second.Files.Count
        && first.Files.All(item => second.Files.TryGetValue(item.Key, out var value) && value == item.Value)
        && first.Directories.SetEquals(second.Directories);
}
