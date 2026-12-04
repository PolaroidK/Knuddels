using System.IO.Pipes;
using System.IO;
using KnuddelsHotkeys.Core;

namespace KnuddelsHotkeys.Services;

/// <summary>
/// Hält die Instanzsperre der Solvex-Kennung und zusätzlich die bis Version 1.0 verwendete Sperre. So startet weder
/// eine ältere noch eine neue Programmversion ein zweites Mal; der zweite Start weckt die laufende Instanz über deren
/// Weckkanal.
/// </summary>
public sealed class SingleInstanceService : IDisposable
{
    private const int SignalAttempts = 5;
    private static readonly TimeSpan SignalAttemptTimeout = TimeSpan.FromMilliseconds(200);
    private static readonly TimeSpan SignalRetryDelay = TimeSpan.FromMilliseconds(50);
    private readonly Mutex _mutex;
    private readonly string _pipeName;
    private readonly Mutex? _legacyMutex;
    private readonly string? _legacyPipeName;
    private readonly CancellationTokenSource _cancellation = new();
    private bool _ownsMutex;
    private bool _ownsLegacyMutex;
    private string? _existingPipeName;
    private readonly List<Task> _listeners = [];

    public SingleInstanceService()
        : this(AppIdentity.MutexName, AppIdentity.PipeName, AppIdentity.LegacyMutexName, AppIdentity.LegacyPipeName)
    {
    }

    public SingleInstanceService(string mutexName, string pipeName, string? legacyMutexName = null, string? legacyPipeName = null)
    {
        _mutex = new Mutex(initiallyOwned: false, mutexName);
        _pipeName = pipeName;
        if (legacyMutexName is not null)
        {
            _legacyMutex = new Mutex(initiallyOwned: false, legacyMutexName);
            _legacyPipeName = legacyPipeName ?? throw new ArgumentNullException(nameof(legacyPipeName));
        }
    }

    public bool TryAcquire()
    {
        _ownsMutex = TryWait(_mutex);
        if (!_ownsMutex)
        {
            _existingPipeName = _pipeName;
            return false;
        }
        if (_legacyMutex is null)
        {
            return true;
        }
        _ownsLegacyMutex = TryWait(_legacyMutex);
        if (_ownsLegacyMutex)
        {
            return true;
        }
        // Eine ältere Version läuft noch: sie bleibt führend, diese Instanz gibt ihre Sperre sofort wieder frei.
        _mutex.ReleaseMutex();
        _ownsMutex = false;
        _existingPipeName = _legacyPipeName;
        return false;
    }

    private static bool TryWait(Mutex mutex)
    {
        try
        {
            return mutex.WaitOne(0);
        }
        catch (AbandonedMutexException)
        {
            return true;
        }
    }

    public void StartListening(Action onSecondStart)
    {
        if (!_ownsMutex)
        {
            throw new InvalidOperationException("Nur die führende Instanz darf Nachrichten empfangen.");
        }
        if (_listeners.Count > 0)
        {
            return;
        }
        // Der erste Kanal entsteht sofort, damit ein zweiter Start ihn auch bei verzögertem Hintergrundstart erreicht.
        var server = CreateServer(_pipeName);
        _listeners.Add(Task.Run(() => ListenAsync(_pipeName, server, onSecondStart)));
        if (_ownsLegacyMutex && _legacyPipeName is not null)
        {
            // Ältere Versionen wecken die laufende Instanz über ihren bisherigen Kanal.
            var legacyServer = CreateServer(_legacyPipeName);
            _listeners.Add(Task.Run(() => ListenAsync(_legacyPipeName, legacyServer, onSecondStart)));
        }
    }

    public bool SignalExisting()
    {
        for (var attempt = 0; attempt < SignalAttempts; attempt++)
        {
            try
            {
                using var client = new NamedPipeClientStream(
                    ".", _existingPipeName ?? _pipeName, PipeDirection.Out, PipeOptions.None);
                client.Connect((int)SignalAttemptTimeout.TotalMilliseconds);
                return true;
            }
            catch (TimeoutException) when (attempt < SignalAttempts - 1)
            {
                Thread.Sleep(SignalRetryDelay);
            }
            catch (IOException) when (attempt < SignalAttempts - 1)
            {
                Thread.Sleep(SignalRetryDelay);
            }
        }
        return false;
    }

    public void Dispose()
    {
        _cancellation.Cancel();
        try
        {
            Task.WaitAll([.. _listeners], SignalAttemptTimeout);
        }
        catch (AggregateException)
        {
            // The listener is best-effort during shutdown and owns no user data.
        }
        _cancellation.Dispose();
        if (_ownsLegacyMutex)
        {
            _legacyMutex!.ReleaseMutex();
        }
        _legacyMutex?.Dispose();
        if (_ownsMutex)
        {
            _mutex.ReleaseMutex();
        }
        _mutex.Dispose();
    }

    private static NamedPipeServerStream CreateServer(string pipeName) =>
        new(pipeName, PipeDirection.In, 1, PipeTransmissionMode.Byte, PipeOptions.Asynchronous);

    private async Task ListenAsync(string pipeName, NamedPipeServerStream firstServer, Action onSecondStart)
    {
        NamedPipeServerStream? next = firstServer;
        while (!_cancellation.IsCancellationRequested)
        {
            using var server = next ?? CreateServer(pipeName);
            next = null;
            try
            {
                await server.WaitForConnectionAsync(_cancellation.Token).ConfigureAwait(false);
                onSecondStart();
            }
            catch (OperationCanceledException)
            {
                return;
            }
            catch (IOException)
            {
                // Der zweite Start verbindet sich nur und schließt sofort wieder. War er damit schneller als das Warten,
                // meldet Windows den bereits getrennten Kanal als Fehler; auch das ist ein Weckruf.
                onSecondStart();
            }
        }
    }
}
