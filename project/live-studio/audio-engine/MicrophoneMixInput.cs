using NAudio.Wave;
using NAudio.Wave.SampleProviders;

namespace Mischwerk.AudioEngine;

internal sealed class MicrophoneMixInput : IDisposable
{
    private readonly object sync = new();
    private readonly AudioClock clock;
    private readonly Action<long> onSpeechStart;
    private readonly BufferedWaveProvider monitorBuffer;
    private readonly BufferedWaveProvider streamBuffer;
    private readonly ISampleProvider monitorSource;
    private readonly ISampleProvider streamSource;
    private readonly CachedInput monitor;
    private readonly CachedInput stream;
    private bool speaking;
    private bool waitingForSpeech;
    private bool disposed;

    internal MicrophoneProcessor Processor { get; }
    internal ISampleProvider Monitor => monitor;
    internal ISampleProvider Stream => stream;

    internal MicrophoneMixInput(AudioClock clock, AudioGainRamp gate, string voiceProfile,
        string noiseReduction, Action<long> onSpeechStart)
    {
        this.clock = clock;
        this.onSpeechStart = onSpeechStart;
        Processor = new MicrophoneProcessor(voiceProfile, noiseReduction);
        var format = WaveFormat.CreateIeeeFloatWaveFormat(48000, 1);
        monitorBuffer = new BufferedWaveProvider(format, TimeSpan.FromMilliseconds(AudioTiming.MicrophoneBufferMilliseconds))
            { ReadFully = true, DiscardOnBufferOverflow = true };
        streamBuffer = new BufferedWaveProvider(format, TimeSpan.FromMilliseconds(AudioTiming.MicrophoneBufferMilliseconds))
            { ReadFully = true, DiscardOnBufferOverflow = true };
        ISampleProvider CreateSource(BufferedWaveProvider buffer) => new AutomatedSampleProvider(
            new MonoToStereoSampleProvider(new WdlResamplingSampleProvider(buffer.ToSampleProvider(), clock.SampleRate))
                { LeftVolume = .70710678f, RightVolume = .70710678f }, clock, gate.Value);
        monitorSource = CreateSource(monitorBuffer);
        streamSource = CreateSource(streamBuffer);
        monitor = new CachedInput(monitorSource.WaveFormat);
        stream = new CachedInput(streamSource.WaveFormat);
    }

    internal void SetSpeaking(bool active)
    {
        lock (sync)
        {
            if (active && !speaking) waitingForSpeech = true;
            if (!active) waitingForSpeech = false;
            speaking = active;
        }
    }

    internal void Process(ReadOnlySpan<byte> data, float trim, bool active)
    {
        lock (sync)
        {
            if (!disposed) Processor.Process(data, monitorBuffer, streamBuffer, trim, active);
        }
    }

    internal void Prepare(int sampleCount)
    {
        // Vor beiden Mischungen auslesen: Die Musikabsenkung gilt dadurch bereits im selben Audioblock.
        lock (sync)
        {
            monitor.Prepare(sampleCount);
            stream.Prepare(sampleCount);
            if (disposed) return;
            monitorSource.Read(monitor.Samples.AsSpan(0, sampleCount));
            streamSource.Read(stream.Samples.AsSpan(0, sampleCount));
            if (!waitingForSpeech) return;
            for (var index = 0; index < sampleCount; index += stream.WaveFormat.Channels)
            {
                if (Math.Abs(stream.Samples[index]) <= .00001f) continue;
                waitingForSpeech = false;
                onSpeechStart(clock.BlockStart + index / stream.WaveFormat.Channels);
                break;
            }
        }
    }

    public void Dispose()
    {
        lock (sync)
        {
            if (disposed) return;
            disposed = true;
            monitorBuffer.ClearBuffer();
            streamBuffer.ClearBuffer();
            Processor.Dispose();
        }
    }

    private sealed class CachedInput(WaveFormat format) : ISampleProvider
    {
        private int count;
        internal float[] Samples = [];
        public WaveFormat WaveFormat => format;
        internal void Prepare(int sampleCount)
        {
            if (Samples.Length < sampleCount) Array.Resize(ref Samples, sampleCount);
            Samples.AsSpan(0, sampleCount).Clear();
            count = sampleCount;
        }
        public int Read(Span<float> buffer)
        {
            var available = Math.Min(count, buffer.Length);
            Samples.AsSpan(0, available).CopyTo(buffer);
            buffer[available..].Clear();
            return buffer.Length;
        }
    }
}
