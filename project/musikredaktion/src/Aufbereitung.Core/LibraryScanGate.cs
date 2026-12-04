namespace Aufbereitung;

internal sealed class LibraryScanGate
{
    sealed class Lease(SemaphoreSlim semaphore) : IDisposable
    {
        int released;
        public void Dispose() { if (Interlocked.Exchange(ref released, 1) == 0) semaphore.Release(); }
    }

    readonly object sync = new();
    readonly SemaphoreSlim file = new(1, 1);
    TaskCompletionSource<bool> resumed = Completed();
    bool paused;

    static TaskCompletionSource<bool> Completed()
    {
        var signal = new TaskCompletionSource<bool>(TaskCreationOptions.RunContinuationsAsynchronously);
        signal.SetResult(true); return signal;
    }

    public async ValueTask<IDisposable> EnterFileAsync(CancellationToken token)
    {
        while (true)
        {
            Task wait;
            lock (sync) wait = paused ? resumed.Task : Task.CompletedTask;
            await wait.WaitAsync(token);
            await file.WaitAsync(token);
            lock (sync)
            {
                if (!paused) return new Lease(file);
            }
            file.Release();
        }
    }

    public void RequestPause()
    {
        lock (sync)
        {
            if (paused) return;
            paused = true;
            resumed = new(TaskCreationOptions.RunContinuationsAsynchronously);
        }
    }

    public async Task WaitUntilIdleAsync(CancellationToken token)
    {
        await file.WaitAsync(token);
        file.Release();
    }

    public void Resume()
    {
        TaskCompletionSource<bool> signal;
        lock (sync) { paused = false; signal = resumed; }
        signal.TrySetResult(true);
    }
}
