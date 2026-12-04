using System.Runtime.InteropServices;
using NAudio.Wave;

namespace Mischwerk.AudioEngine;

internal sealed class AudioMonitorOutput : IAsyncDisposable
{
    private readonly BufferedWaveProvider buffer;
    private readonly Func<IWaveProvider, Task<IWavePlayer>> createPlayer;
    private readonly CancellationTokenSource cancellation = new();
    private readonly Task worker;
    private volatile bool available;
    private int latencyMilliseconds;

    internal bool Available => available;
    internal int? LatencyMilliseconds => available ? latencyMilliseconds : null;

    internal AudioMonitorOutput(WaveFormat format, Func<IWaveProvider, Task<IWavePlayer>>? createPlayer = null)
    {
        buffer = new BufferedWaveProvider(format, TimeSpan.FromMilliseconds(150))
            { ReadFully = true, DiscardOnBufferOverflow = true };
        this.createPlayer = createPlayer ?? CreatePlayerAsync;
        worker = Task.Run(RunAsync);
    }

    private static async Task<IWavePlayer> CreatePlayerAsync(IWaveProvider source)
    {
        var player = await new WasapiPlayerBuilder().WithDefaultDeviceStreamRouting()
            .WithLatency(AudioTiming.PlaybackBufferMilliseconds).WithMmcssThreadPriority("Pro Audio").BuildAsync();
        try { player.Init(source); return player; }
        catch { await player.DisposeAsync(); throw; }
    }

    internal void Write(ReadOnlySpan<float> samples)
    {
        if (!available) return;
        // Nach einem stockenden Abhörgerät keine veraltete Musik nachspielen.
        if (buffer.BufferedDuration.TotalMilliseconds > 100) buffer.ClearBuffer();
        buffer.AddSamples(MemoryMarshal.AsBytes(samples));
    }

    private async Task RunAsync()
    {
        while (!cancellation.IsCancellationRequested)
        {
            IWavePlayer? player = null;
            try
            {
                player = await createPlayer(buffer);
                if (cancellation.IsCancellationRequested) break;
                buffer.ClearBuffer();
                latencyMilliseconds = player is WasapiPlayer wasapi ? wasapi.LatencyMilliseconds : 0;
                player.Play();
                available = true;
                while (!cancellation.IsCancellationRequested && player.PlaybackState == PlaybackState.Playing)
                    await Task.Delay(100, cancellation.Token);
            }
            catch (OperationCanceledException) when (cancellation.IsCancellationRequested) { }
            catch { /* Nur die Abhöre ist betroffen; der Sendemix läuft unabhängig weiter. */ }
            finally
            {
                available = false;
                buffer.ClearBuffer();
                try { player?.Dispose(); } catch { }
            }
            if (!cancellation.IsCancellationRequested)
                try { await Task.Delay(1000, cancellation.Token); }
                catch (OperationCanceledException) when (cancellation.IsCancellationRequested) { }
        }
    }

    public async ValueTask DisposeAsync()
    {
        cancellation.Cancel();
        await worker;
        cancellation.Dispose();
    }
}
