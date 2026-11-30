using System.IO.Pipes;
using System.IO;

namespace KnuddelsHotkeys.Services;

public sealed class SingleInstanceService : IDisposable
{
    private const int SignalAttempts = 5;
    private static readonly TimeSpan SignalAttemptTimeout = TimeSpan.FromMilliseconds(200);
    private static readonly TimeSpan SignalRetryDelay = TimeSpan.FromMilliseconds(50);
    private readonly Mutex _mutex;
    private readonly string _pipeName;
    private readonly CancellationTokenSource _cancellation = new();
    private bool _ownsMutex;
    private Task? _listener;

    public SingleInstanceService(
        string mutexName = "Local\\KnuddelsHotkeys.SingleInstance",
        string pipeName = "KnuddelsHotkeys.ShowWindow")
    {
        _mutex = new Mutex(initiallyOwned: false, mutexName);
        _pipeName = pipeName;
    }

    public bool TryAcquire()
    {
        try
        {
            _ownsMutex = _mutex.WaitOne(0);
            return _ownsMutex;
        }
        catch (AbandonedMutexException)
        {
            _ownsMutex = true;
            return true;
        }
    }

    public void StartListening(Action onSecondStart)
    {
        if (!_ownsMutex)
        {
            throw new InvalidOperationException("Nur die führende Instanz darf Nachrichten empfangen.");
        }
        _listener ??= Task.Run(() => ListenAsync(onSecondStart));
    }

    public bool SignalExisting()
    {
        for (var attempt = 0; attempt < SignalAttempts; attempt++)
        {
            try
            {
                using var client = new NamedPipeClientStream(
                    ".", _pipeName, PipeDirection.Out, PipeOptions.None);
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
            _listener?.Wait(SignalAttemptTimeout);
        }
        catch (AggregateException)
        {
            // The listener is best-effort during shutdown and owns no user data.
        }
        _cancellation.Dispose();
        if (_ownsMutex)
        {
            _mutex.ReleaseMutex();
        }
        _mutex.Dispose();
    }

    private async Task ListenAsync(Action onSecondStart)
    {
        while (!_cancellation.IsCancellationRequested)
        {
            using var server = new NamedPipeServerStream(
                _pipeName, PipeDirection.In, 1, PipeTransmissionMode.Byte,
                PipeOptions.Asynchronous);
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
                // A disconnected second process is harmless; keep listening.
            }
        }
    }
}
