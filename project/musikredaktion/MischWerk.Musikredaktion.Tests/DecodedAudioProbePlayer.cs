using System.IO;
using NAudio.Wave;

// Kontrollierter Ausgabesenker für den Dateizugriffstest ohne physisches Gerät.
// Der echte AudioFileReader dekodiert weiterhin die private Vorhörkopie.
internal sealed class DecodedAudioProbePlayer : IWavePlayer
{
    IWaveProvider? source;
    public int DecodedBytes { get; private set; }
    public WaveFormat OutputWaveFormat => source?.WaveFormat ?? throw new InvalidOperationException("Die Vorhörquelle fehlt.");
    public PlaybackState PlaybackState { get; private set; }
    public float Volume { get; set; } = 1;
    public event EventHandler<StoppedEventArgs>? PlaybackStopped;
    public void Init(IWaveProvider provider) => source = provider ?? throw new ArgumentNullException(nameof(provider));
    public void Play()
    {
        if (source is null) throw new InvalidOperationException("Die Vorhörquelle fehlt.");
        var buffer = new byte[Math.Max(source.WaveFormat.BlockAlign, source.WaveFormat.AverageBytesPerSecond / 20)];
        DecodedBytes += source.Read(buffer.AsSpan());
        if (DecodedBytes == 0) throw new InvalidDataException("Die Vorhörquelle liefert keine dekodierten Audiodaten.");
        PlaybackState = PlaybackState.Playing;
    }
    public void Pause() => PlaybackState = PlaybackState.Paused;
    public void Stop()
    {
        bool playing = PlaybackState != PlaybackState.Stopped;
        PlaybackState = PlaybackState.Stopped;
        if (playing) PlaybackStopped?.Invoke(this, new StoppedEventArgs(null));
    }
    public void Dispose() { Stop(); source = null; }
}
