using System.Diagnostics;

namespace Mischwerk.AudioEngine;

internal sealed class AudioRenderLoop : IAsyncDisposable
{
    private readonly ManualResetEvent stop = new(false);
    private readonly TaskCompletionSource completion = new(TaskCreationOptions.RunContinuationsAsynchronously);
    private readonly Thread thread;

    internal AudioRenderLoop(BroadcastAudioTap source, AudioMonitorOutput monitor, object? synchronization = null)
    {
        thread = new Thread(() => Run(source, monitor, synchronization ?? new object()))
            { IsBackground = true, Name = "Mischwerk Sendemix", Priority = ThreadPriority.AboveNormal };
        thread.Start();
    }

    private void Run(BroadcastAudioTap source, AudioMonitorOutput monitor, object synchronization)
    {
        try
        {
            var block = new float[source.WaveFormat.SampleRate * AudioTiming.RenderBlockMilliseconds / 1000 * source.WaveFormat.Channels];
            var interval = Stopwatch.Frequency * AudioTiming.RenderBlockMilliseconds / 1000d;
            var deadline = (double)Stopwatch.GetTimestamp();
            while (!stop.WaitOne(0))
            {
                lock (synchronization) source.Read(block);
                monitor.Write(block);
                deadline += interval;
                var remaining = (deadline - Stopwatch.GetTimestamp()) * 1000 / Stopwatch.Frequency;
                if (remaining > 0) stop.WaitOne(TimeSpan.FromMilliseconds(remaining));
                // Nach einer langen Systempause keinen Audiostau in Echtzeit aufholen.
                else if (remaining < -100) deadline = Stopwatch.GetTimestamp();
            }
            completion.TrySetResult();
        }
        catch (Exception exception) { completion.TrySetException(exception); }
    }

    public async ValueTask DisposeAsync()
    {
        stop.Set();
        try { await completion.Task; }
        finally { stop.Dispose(); }
    }
}
