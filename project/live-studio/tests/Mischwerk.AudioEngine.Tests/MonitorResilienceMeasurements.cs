using System.Collections.Concurrent;
using System.Diagnostics;
using System.Net;
using System.Net.Sockets;
using System.Runtime.InteropServices;
using System.Text.Json;
using Mischwerk.AudioEngine;
using NAudio.CoreAudioApi;
using NAudio.Wave;

internal static class MonitorResilienceMeasurements
{
    internal static async Task<object> RunAsync()
    {
        var realMonitorAvailable = await VerifyRealMonitorAsync();
        var root = Path.Combine(StudioTestPaths.BuildDirectory, "test-work");
        var work = Path.Combine(root, "monitor-" + Guid.NewGuid().ToString("N"));
        Directory.CreateDirectory(work);
        var file = Path.Combine(work, "synthetic.wav");
        using (var writer = new WaveFileWriter(file, WaveFormat.CreateIeeeFloatWaveFormat(44100, 2)))
        {
            var samples = new float[44100 * 2];
            for (var i = 0; i < samples.Length; i++) samples[i] = .1f * (float)Math.Sin(i / 2 * Math.Tau * 440 / 44100);
            for (var second = 0; second < 20; second++) writer.WriteSamples(samples, 0, samples.Length);
        }
        var unavailable = true;
        var attempts = 0;
        FakePlayer? current = null;
        var received = new ConcurrentQueue<(long Time, byte[] Bytes)>();
        var timer = Stopwatch.StartNew();
        using var receivingCancellation = new CancellationTokenSource();
        var listener = new TcpListener(IPAddress.Loopback, 0);
        listener.Start();
        try
        {
            await using var engine = await AudioEngine.CreateAsync(source =>
            {
                Interlocked.Increment(ref attempts);
                if (Volatile.Read(ref unavailable)) throw new AudioDeviceException("Testgerät fehlt.");
                current = new FakePlayer();
                current.Init(source);
                return Task.FromResult<IWavePlayer>(current);
            });
            async Task Command(string action, object values) => await engine.ExecuteAsync(action, JsonSerializer.SerializeToElement(values));
            async Task Wait(Func<bool> predicate)
            {
                var deadline = timer.ElapsedMilliseconds + 6000;
                while (!predicate())
                {
                    if (timer.ElapsedMilliseconds > deadline) throw new Exception("Der Abhörgerätewechsel wurde nicht abgeschlossen.");
                    await Task.Delay(10);
                }
            }
            bool Available() => JsonSerializer.SerializeToElement(engine.GetMonitorStatus()).GetProperty("available").GetBoolean();
            double Position() => JsonSerializer.SerializeToElement(engine.GetStatus())[0].GetProperty("position").GetDouble();
            var accepting = listener.AcceptTcpClientAsync();
            await Command("broadcast-attach", new { host = "127.0.0.1", port = ((IPEndPoint)listener.LocalEndpoint).Port });
            using var client = await accepting;
            var receiving = Task.Run(async () =>
            {
                var buffer = new byte[16384];
                try
                {
                    while (!receivingCancellation.IsCancellationRequested)
                    {
                        var count = await client.GetStream().ReadAsync(buffer, receivingCancellation.Token);
                        if (count == 0) break;
                        received.Enqueue((timer.ElapsedMilliseconds, buffer.AsSpan(0, count).ToArray()));
                    }
                }
                catch (OperationCanceledException) when (receivingCancellation.IsCancellationRequested) { }
            });
            await Command("load", new { deck = "A", path = file });
            await Command("volume", new { deck = "A", value = 0 });
            await Command("play", new { deck = "A" });
            await Task.Delay(350);
            var startPosition = Position();
            if (Available() || startPosition < .2) throw new Exception("Die Wiedergabe startet ohne Abhörgerät nicht.");
            while (received.TryDequeue(out _)) { }
            for (var cycle = 0; cycle < 3; cycle++)
            {
                Volatile.Write(ref unavailable, false);
                await Wait(Available);
                var before = Position();
                await Task.Delay(150);
                Volatile.Write(ref unavailable, true);
                current!.Disconnect();
                await Wait(() => !Available());
                await Task.Delay(350);
                if (Position() < before + .35) throw new Exception("Ein Abhörgeräteausfall hält die Decks an.");
            }
            Volatile.Write(ref unavailable, false);
            await Wait(Available);
            await Task.Delay(200);
            await Command("broadcast-detach", new { });
            receivingCancellation.Cancel();
            await receiving;
            var packets = received.ToArray();
            var pcm = packets.SelectMany(packet => packet.Bytes).ToArray();
            var audio = MemoryMarshal.Cast<byte, float>(pcm.AsSpan(0, pcm.Length / 4 * 4)).ToArray();
            var rms = Math.Sqrt(audio.Average(sample => (double)sample * sample));
            var quiet = 0; var maximumQuiet = 0;
            foreach (var sample in audio)
            {
                quiet = Math.Abs(sample) < .00001f ? quiet + 1 : 0;
                maximumQuiet = Math.Max(maximumQuiet, quiet);
            }
            var silenceMs = maximumQuiet * 1000d / (44100 * 2);
            if (rms < .05 || silenceMs >= 20) throw new Exception("Der Sendemix enthält während der Abhörwechsel Stille.");
            var maximumArrivalGap = packets.Zip(packets.Skip(1), (a, b) => b.Time - a.Time).DefaultIfEmpty().Max();
            if (maximumArrivalGap >= 150) throw new Exception("Der Sendekanal stockt während eines Abhörgerätewechsels.");
            return new { startsWithoutAudioDevice = true, deviceLossCycles = 3, automaticMonitorRecovery = Available(),
                realMonitorAvailable,
                continuousSourceConnection = true, pcmRms = rms, maximumSilenceMs = silenceMs,
                maximumPacketArrivalGapMs = maximumArrivalGap, outputFactoryAttempts = attempts,
                realMicrophoneUsed = false, physicalDevicesChanged = false, externalServerUsed = false };
        }
        finally
        {
            receivingCancellation.Cancel();
            listener.Stop();
            if (!Path.GetFullPath(work).StartsWith(Path.GetFullPath(root) + Path.DirectorySeparatorChar, StringComparison.OrdinalIgnoreCase))
                throw new Exception("Ungültiger Prüfpfad.");
            Directory.Delete(work, true);
        }
    }

    private static async Task<bool> VerifyRealMonitorAsync()
    {
        var hasDefaultDevice = false;
        using (var enumerator = new MMDeviceEnumerator())
        {
            try
            {
                using var device = enumerator.GetDefaultAudioEndpoint(DataFlow.Render, Role.Multimedia);
                hasDefaultDevice = true;
            }
            catch { }
        }
        await using var engine = await AudioEngine.CreateAsync();
        var deadline = Stopwatch.StartNew();
        while (deadline.ElapsedMilliseconds < 4000)
        {
            var available = JsonSerializer.SerializeToElement(engine.GetMonitorStatus()).GetProperty("available").GetBoolean();
            if (available) return true;
            if (!hasDefaultDevice) return false;
            await Task.Delay(20);
        }
        throw new Exception("Die echte Windows-Abhöre lässt sich trotz vorhandenem Standardgerät nicht öffnen.");
    }

    private sealed class FakePlayer : IWavePlayer
    {
        public PlaybackState PlaybackState { get; private set; }
        public WaveFormat OutputWaveFormat { get; private set; } = WaveFormat.CreateIeeeFloatWaveFormat(44100, 2);
        public float Volume { get; set; } = 1;
        public event EventHandler<StoppedEventArgs>? PlaybackStopped;
        public void Init(IWaveProvider waveProvider) => OutputWaveFormat = waveProvider.WaveFormat;
        public void Play() => PlaybackState = PlaybackState.Playing;
        public void Stop() { PlaybackState = PlaybackState.Stopped; PlaybackStopped?.Invoke(this, new StoppedEventArgs()); }
        public void Pause() => PlaybackState = PlaybackState.Paused;
        public void Disconnect() => Stop();
        public void Dispose() => Stop();
    }
}
