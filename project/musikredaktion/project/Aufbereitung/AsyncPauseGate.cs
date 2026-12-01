namespace Aufbereitung;

internal sealed class AsyncPauseGate
{
    readonly object gate = new();
    TaskCompletionSource<bool> resumed = Completed();
    bool paused;

    static TaskCompletionSource<bool> Completed()
    {
        var signal = new TaskCompletionSource<bool>(TaskCreationOptions.RunContinuationsAsynchronously);
        signal.SetResult(true);
        return signal;
    }

    internal bool IsPaused { get { lock (gate) return paused; } }

    internal void Pause()
    {
        lock (gate)
        {
            if (paused) return;
            paused = true;
            resumed = new(TaskCreationOptions.RunContinuationsAsynchronously);
        }
    }

    internal void Resume()
    {
        TaskCompletionSource<bool> signal;
        lock (gate)
        {
            if (!paused) return;
            paused = false;
            signal = resumed;
        }
        signal.TrySetResult(true);
    }

    internal Task WaitAsync(CancellationToken token)
    {
        lock (gate) return paused ? resumed.Task.WaitAsync(token) : Task.CompletedTask;
    }
}
