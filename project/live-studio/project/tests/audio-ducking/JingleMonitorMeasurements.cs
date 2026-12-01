using System.Collections.Concurrent;
using System.Net;
using System.Net.Sockets;
using System.Runtime.InteropServices;
using System.Text.Json;
using Mischwerk.AudioEngine;
using NAudio.Wave;

internal static class JingleMonitorMeasurements
{
    internal static async Task<object> RunAsync()
    {
        var work = Path.Combine(StudioTestPaths.BuildDirectory, "test-work", "jingle-monitor-" + Guid.NewGuid().ToString("N"));
        Directory.CreateDirectory(work);
        var file = Path.Combine(work, "synthetic.wav");
        using (var writer = new WaveFileWriter(file, WaveFormat.CreateIeeeFloatWaveFormat(44100, 2)))
        {
            var samples = new float[44100 * 2 * 4];
            for (var i = 0; i < samples.Length; i++) samples[i] = .1f * (float)Math.Sin(i / 2 * Math.Tau * 440 / 44100);
            writer.WriteSamples(samples, 0, samples.Length);
        }
        var local = new ConcurrentQueue<byte[]>();
        var stream = new ConcurrentQueue<byte[]>();
        using var cancellation = new CancellationTokenSource();
        var listener = new TcpListener(IPAddress.Loopback, 0);
        listener.Start();
        await using var engine = await AudioEngine.CreateAsync(source => Task.FromResult<IWavePlayer>(new CapturingPlayer(source, local)));
        async Task Command(string action, object values) => await engine.ExecuteAsync(action, JsonSerializer.SerializeToElement(values));
        double Rms(ConcurrentQueue<byte[]> queue)
        {
            var pcm = queue.SelectMany(bytes => bytes).ToArray();
            var samples = MemoryMarshal.Cast<byte, float>(pcm.AsSpan(0, pcm.Length / 4 * 4)).ToArray();
            if (samples.Length < 1000) throw new Exception("Zu wenige tatsächlich gemessene Audiosamples.");
            return Math.Sqrt(samples.Average(value => (double)value * value));
        }
        async Task<object> Measure(bool muted)
        {
            await Task.Delay(200); // Geräte- und TCP-Puffer der vorigen Phase vollständig auslesen.
            local.Clear(); stream.Clear();
            await Task.Delay(200);
            var monitorRms = Rms(local); var streamRms = Rms(stream);
            if ((muted ? monitorRms > .00001 : monitorRms < .05) || Math.Abs(streamRms - Math.Sqrt(.005)) > .003)
                throw new Exception($"Jingle-Abhöre fehlerhaft: stumm={muted}, lokal={monitorRms:F5}, Stream={streamRms:F5}.");
            return new { muted, monitorRms, streamRms };
        }
        var accepting = listener.AcceptTcpClientAsync();
        await Command("broadcast-attach", new { host = "127.0.0.1", port = ((IPEndPoint)listener.LocalEndpoint).Port });
        using var client = await accepting;
        var receiving = Task.Run(async () =>
        {
            var bytes = new byte[16384];
            try
            {
                while (!cancellation.IsCancellationRequested)
                {
                    var count = await client.GetStream().ReadAsync(bytes, cancellation.Token);
                    if (count == 0) break;
                    stream.Enqueue(bytes.AsSpan(0, count).ToArray());
                }
            }
            catch (OperationCanceledException) when (cancellation.IsCancellationRequested) { }
        });
        try
        {
            await Command("jingle-monitor", new { muted = true });
            await Command("jingle-prepare", new { path = file, trackId = "intro" });
            await Command("jingle-play", new { path = file, trackId = "intro", monitorMuted = false });
            var mutedIntro = await Measure(true);
            await Command("jingle-monitor", new { muted = false });
            var audibleIntro = await Measure(false);
            await Command("jingle-monitor", new { muted = true });
            var mutedDuringPlayback = await Measure(true);
            await Command("jingle-stop", new { });
            await Command("jingle-play", new { path = file, trackId = "outro" });
            var mutedOutro = await Measure(true);
            await Command("jingle-stop", new { });
            await Command("load", new { deck = "A", path = file });
            await Command("play", new { deck = "A" });
            var rejected = false;
            try { await Command("load", new { deck = "A", path = file, onlyIfIdle = true }); }
            catch (InvalidOperationException) { rejected = true; }
            if (!rejected) throw new Exception("Ein laufendes Deck wurde beim geschützten Laden überschrieben.");
            await Command("pause", new { deck = "A" });
            await Command("load", new { deck = "A", path = file, onlyIfIdle = true });
            return new { mutedIntro, audibleIntro, mutedDuringPlayback, mutedOutro, runningDeckProtected = true, pausedDeckLoadable = true, physicalAudioDevicesUsed = false };
        }
        finally
        {
            await Command("broadcast-detach", new { });
            cancellation.Cancel(); await receiving; listener.Stop();
        }
    }

    private sealed class CapturingPlayer(IWaveProvider source, ConcurrentQueue<byte[]> samples) : IWavePlayer
    {
        private readonly CancellationTokenSource cancellation = new();
        private Task? reading;
        public PlaybackState PlaybackState { get; private set; }
        public WaveFormat OutputWaveFormat => source.WaveFormat;
        public float Volume { get; set; } = 1;
        public event EventHandler<StoppedEventArgs>? PlaybackStopped;
        public void Init(IWaveProvider provider) { }
        public void Play()
        {
            PlaybackState = PlaybackState.Playing;
            reading = Task.Run(async () =>
            {
                var block = new byte[441 * 2 * sizeof(float)];
                while (!cancellation.IsCancellationRequested)
                {
                    var count = source.Read(block.AsSpan());
                    samples.Enqueue(block.AsSpan(0, count).ToArray());
                    await Task.Delay(10);
                }
            });
        }
        public void Pause() => PlaybackState = PlaybackState.Paused;
        public void Stop() { cancellation.Cancel(); PlaybackState = PlaybackState.Stopped; PlaybackStopped?.Invoke(this, new StoppedEventArgs()); }
        public void Dispose() { Stop(); reading?.GetAwaiter().GetResult(); cancellation.Dispose(); }
    }
}
