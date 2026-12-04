using NAudio.Wave;

namespace Mischwerk.AudioEngine;

internal sealed class AudioClock(int sampleRate)
{
    private long position;
    public int SampleRate { get; } = sampleRate;
    public long Position => Interlocked.Read(ref position);
    public long BlockStart { get; private set; }
    public void BeginBlock() => BlockStart = Position;
    public void EndBlock(int frames) => Interlocked.Add(ref position, frames);
}

internal sealed class AudioGainRamp(AudioClock clock, float initial = 1f, bool decibels = false)
{
    private sealed record Ramp(long Start, long Frames, float From, float To, Ramp? Before = null);
    private Ramp ramp = new(0, 0, initial, initial);
    public float Value(long frame)
    {
        return Value(Volatile.Read(ref ramp), frame);
    }
    private float Value(Ramp state, long frame)
    {
        if (frame < state.Start && state.Before is not null) return Value(state.Before, frame);
        var p = state.Frames == 0 ? 1 : Math.Clamp((double)(frame - state.Start) / state.Frames, 0, 1);
        var value = (float)(state.From + (state.To - state.From) * p);
        return decibels ? MathF.Pow(10, value / 20) : value;
    }
    public void Set(float target, double milliseconds, long? startFrame = null)
    {
        var position = clock.Position;
        var start = Math.Max(position, startFrame ?? position);
        var previous = Volatile.Read(ref ramp);
        var current = Value(previous, start);
        if (decibels) current = 20 * MathF.Log10(Math.Max(1e-6f, current));
        // Vor einem geplanten Sprachbeginn bleibt die bisherige Hüllkurve unverändert.
        Ramp? before = null;
        if (start > position) before = previous.Start <= position ? previous with { Before = null } : previous;
        Volatile.Write(ref ramp, new(start, Math.Max(0, (long)(milliseconds * clock.SampleRate / 1000)), current, target, before));
    }
    public void SetRamp(float initial, float target, double milliseconds)
    {
        Volatile.Write(ref ramp, new(clock.Position, Math.Max(0, (long)(milliseconds * clock.SampleRate / 1000)), initial, target));
    }
}

internal sealed record AudioFade(string Id, string Outgoing, string Incoming, long Start, long Frames,
    DateTimeOffset StartedAtUtc, bool NaturalOutgoing = false, bool NaturalIncoming = false);

internal sealed class AudioCrossfade(AudioClock clock)
{
    private AudioFade? state;
    private string? mutedDeck;
    public AudioFade? State => Volatile.Read(ref state);
    public double Progress => State is { } fade ? Math.Clamp((double)(clock.Position - fade.Start) / fade.Frames, 0, 1) : 0;
    public void Start(string id, string outgoing, string incoming, double durationMs, double delayMs = 0,
        bool naturalOutgoing = false, bool naturalIncoming = false)
    {
        var next = new AudioFade(id, outgoing, incoming, clock.Position + Math.Max(0, (long)(delayMs * clock.SampleRate / 1000)),
            Math.Max(1, (long)(durationMs * clock.SampleRate / 1000)), DateTimeOffset.UtcNow.AddMilliseconds(delayMs),
            naturalOutgoing, naturalIncoming);
        if (Interlocked.CompareExchange(ref state, next, null) is not null)
            throw new InvalidOperationException("Eine Überblendung läuft bereits.");
    }
    public float Gain(string deck, long frame)
    {
        var fade = State;
        if (fade is null) return deck == Volatile.Read(ref mutedDeck) ? 0 : 1;
        var p = Math.Clamp((double)(frame - fade.Start) / fade.Frames, 0, 1);
        if (deck == fade.Outgoing) return fade.NaturalOutgoing ? p < 1 ? 1 : 0 : (float)Math.Cos(p * Math.PI / 2);
        if (deck != fade.Incoming) return 1;
        if (frame < fade.Start) return 0;
        return fade.NaturalIncoming ? (float)Math.Min(1, (frame - fade.Start) / (clock.SampleRate * .005))
            : (float)Math.Sin(p * Math.PI / 2);
    }
    public void Clear(AudioFade fade, string? muted = null)
    {
        Volatile.Write(ref mutedDeck, muted ?? fade.Outgoing);
        Interlocked.CompareExchange(ref state, null, fade);
    }
    public void ResetDeck(string deck)
    {
        var muted = Volatile.Read(ref mutedDeck);
        // Decknamen aus JSON und aus dem Deckmodell können verschiedene Stringinstanzen sein.
        if (string.Equals(muted, deck, StringComparison.Ordinal)) Interlocked.CompareExchange(ref mutedDeck, null, muted);
    }
}

internal sealed class ScheduledSampleProvider(ISampleProvider source, AudioClock clock, Func<long> startFrame) : ISampleProvider
{
    public WaveFormat WaveFormat => source.WaveFormat;
    public int Read(Span<float> buffer)
    {
        var silentFrames = Math.Clamp(startFrame() - clock.BlockStart, 0, buffer.Length / WaveFormat.Channels);
        var prefix = (int)silentFrames * WaveFormat.Channels;
        buffer[..prefix].Clear();
        return prefix == buffer.Length ? buffer.Length : prefix + source.Read(buffer[prefix..]);
    }
}

internal sealed class AutomatedSampleProvider(ISampleProvider source, AudioClock clock, Func<long, float> gain) : ISampleProvider
{
    public WaveFormat WaveFormat => source.WaveFormat;
    public int Read(Span<float> buffer)
    {
        var count = source.Read(buffer);
        for (var sample = 0; sample < count; sample += WaveFormat.Channels)
        {
            var multiplier = gain(clock.BlockStart + sample / WaveFormat.Channels);
            for (var channel = 0; channel < WaveFormat.Channels && sample + channel < count; channel++) buffer[sample + channel] *= multiplier;
        }
        return count;
    }
}

internal sealed class EndOfStreamSampleProvider(ISampleProvider source) : ISampleProvider
{
    private volatile bool ended;
    public bool Ended => ended;
    public WaveFormat WaveFormat => source.WaveFormat;
    public void Reset() => ended = false;
    public int Read(Span<float> buffer)
    {
        var read = source.Read(buffer);
        // Der Mixer entfernt einen Eingang bereits nach einem verkürzten letzten Block.
        if (read < buffer.Length) ended = true;
        return read;
    }
}
