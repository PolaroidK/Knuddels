using System.Net.Sockets;
using System.Runtime.InteropServices;
using System.Threading.Channels;
using NAudio.Wave;

namespace Mischwerk.AudioEngine;

internal sealed class BroadcastAudioTap(ISampleProvider localSource, ISampleProvider? streamSource = null, AudioClock? clock = null) : ISampleProvider, IAsyncDisposable
{
    private readonly object sync = new();
    private readonly ISampleProvider sendSource = streamSource ?? localSource;
    private TcpClient? client;
    private CancellationTokenSource? cancellation;
    private Channel<byte[]>? packets;
    private Task? writerTask;
    private float[] sendBuffer = [];
    private int firstNonSilentLogged;
    private int sendMuted;

    public WaveFormat WaveFormat => localSource.WaveFormat;
    public bool IsAttached => Volatile.Read(ref packets) is not null;
    internal Action<int>? PrepareBlock { get; set; }
    internal Action? BlockCompleted { get; set; }

    public int Read(float[] buffer, int offset, int count)
    {
        return Read(buffer.AsSpan(offset, count));
    }

    public int Read(Span<float> buffer)
    {
        clock?.BeginBlock();
        PrepareBlock?.Invoke(buffer.Length);
        var samplesRead = localSource.Read(buffer);
        if (samplesRead <= 0) return samplesRead;

        ReadOnlySpan<float> sendSamples;
        if (Volatile.Read(ref sendMuted) != 0)
        {
            if (sendBuffer.Length < samplesRead) Array.Resize(ref sendBuffer, samplesRead);
            Array.Clear(sendBuffer, 0, samplesRead);
            sendSamples = sendBuffer.AsSpan(0, samplesRead);
        }
        else if (ReferenceEquals(localSource, sendSource))
        {
            sendSamples = buffer[..samplesRead];
        }
        else
        {
            if (sendBuffer.Length < samplesRead) Array.Resize(ref sendBuffer, samplesRead);
            var sendRead = sendSource.Read(sendBuffer.AsSpan(0, samplesRead));
            if (sendRead < samplesRead) Array.Clear(sendBuffer, sendRead, samplesRead - sendRead);
            sendSamples = sendBuffer.AsSpan(0, samplesRead);
        }

        clock?.EndBlock(samplesRead / WaveFormat.Channels);
        var activePackets = Volatile.Read(ref packets);
        if (activePackets is null) { BlockCompleted?.Invoke(); return samplesRead; }

        if (Volatile.Read(ref firstNonSilentLogged) == 0)
        {
            var nonSilent = false;
            for (var index = 0; index < samplesRead; index++)
                if (MathF.Abs(sendSamples[index]) > 0.00001f) { nonSilent = true; break; }
            if (nonSilent && Interlocked.CompareExchange(ref firstNonSilentLogged, 1, 0) == 0)
                Program.WriteMessage(new { type = "diagnostic", stage = "first-nonsilent-pcm", timestampUtc = DateTimeOffset.UtcNow.ToString("O") });
        }

        var bytes = MemoryMarshal.AsBytes(sendSamples).ToArray();
        activePackets.Writer.TryWrite(bytes);
        BlockCompleted?.Invoke();
        return samplesRead;
    }

    public void SetMuted(bool muted) => Volatile.Write(ref sendMuted, muted ? 1 : 0);

    public async Task AttachAsync(string host, int port)
    {
        if (host is not ("127.0.0.1" or "localhost") || port is < 1 or > 65535)
            throw new AudioDeviceException("Die Sendeverbindung muss über den lokalen Audiokanal laufen.");

        await DetachAsync();
        var nextClient = new TcpClient { NoDelay = true };
        try
        {
            await nextClient.ConnectAsync(host, port);
        }
        catch
        {
            nextClient.Dispose();
            throw new AudioDeviceException("Der lokale Sendeausgang konnte nicht verbunden werden.");
        }

        var nextPackets = Channel.CreateBounded<byte[]>(new BoundedChannelOptions(48)
        {
            FullMode = BoundedChannelFullMode.DropOldest,
            SingleReader = true,
            SingleWriter = true,
        });
        var nextCancellation = new CancellationTokenSource();
        lock (sync)
        {
            Interlocked.Exchange(ref firstNonSilentLogged, 0);
            client = nextClient;
            cancellation = nextCancellation;
            packets = nextPackets;
            writerTask = WritePacketsAsync(nextClient.GetStream(), nextPackets.Reader, nextCancellation.Token);
        }
    }

    private static async Task WritePacketsAsync(NetworkStream stream, ChannelReader<byte[]> reader, CancellationToken token)
    {
        try
        {
            await foreach (var packet in reader.ReadAllAsync(token))
                await stream.WriteAsync(packet, token);
        }
        catch (OperationCanceledException) when (token.IsCancellationRequested) { }
        catch (IOException) { }
        catch (ObjectDisposedException) { }
    }

    public async Task DetachAsync(bool drain = false)
    {
        Task? task;
        TcpClient? previousClient;
        CancellationTokenSource? previousCancellation;
        Channel<byte[]>? previousPackets;
        lock (sync)
        {
            previousClient = client;
            previousCancellation = cancellation;
            previousPackets = packets;
            task = writerTask;
            client = null;
            cancellation = null;
            packets = null;
            writerTask = null;
        }
        previousPackets?.Writer.TryComplete();
        if (drain && task is not null)
        {
            try { await task.WaitAsync(TimeSpan.FromSeconds(2)); }
            catch (TimeoutException) { }
        }
        previousCancellation?.Cancel();
        previousClient?.Dispose();
        if (task is not null)
        {
            try { await task; } catch (IOException) { }
        }
        previousCancellation?.Dispose();
    }

    public async ValueTask DisposeAsync() => await DetachAsync();
}
