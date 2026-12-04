using System.Text.Json;
using NAudio.CoreAudioApi;
using NAudio.Wave;
using NAudio.Wave.SampleProviders;
using SoundFlow.Extensions.WebRtc.Apm;

namespace Mischwerk.AudioEngine;

internal sealed partial class AudioEngine : IAsyncDisposable
{
    // Der Sendemix und die lokale Abhörmischung verwenden getrennte Lautstärkeregler.
    private readonly MixingSampleProvider mixer;
    private readonly MixingSampleProvider monitorMixer;
    private readonly AudioMonitorOutput monitorOutput;
    private AudioRenderLoop renderLoop = null!;
    private readonly BroadcastAudioTap broadcastTap;
    private readonly AudioClock clock;
    private readonly AudioCrossfade crossfade;
    private readonly AudioGainRamp duckingGain;
    private readonly AudioGainRamp streamStartGain;
    private readonly AudioGainRamp microphoneGate;
    private readonly AudioGainRamp jingleNormalization;
    private readonly AudioGainRamp musicEndGain;
    private sealed record MusicFade(string Id, long EndFrame);
    private MusicFade? musicFade;
    private readonly object microphoneLock = new();
    private readonly object microphoneDuckingLock = new();
    private readonly object mixLock = new();
    private WasapiRecorder? microphoneRecorder;
    private MMDevice? microphoneDevice;
    private MicrophoneMixInput? microphoneInput;
    private VolumeSampleProvider? microphoneProvider;
    private VolumeSampleProvider? streamMicrophoneProvider;
    private MicrophoneProcessor? microphoneProcessor;
    private float microphoneVolume = 0.7f;
    private float musicDuckingDb = -14f;
    private string microphoneDeviceId = "";
    private int microphoneCaptureStarts;
    private string microphoneVoiceProfile = "radio";
    private string microphoneNoiseReduction = "medium";
    private volatile bool microphoneSpeaking;
    private volatile bool microphoneDucking;
    private readonly object previewLock = new();
    private WasapiPlayer? previewOutput;
    private AudioFileReader? previewReader;
    private string? previewTrackId;
    private long previewGeneration;
    private readonly object jingleLock = new();
    private AudioFileReader? jingleReader;
    private AudioFileReader? streamJingleReader;
    private VolumeSampleProvider? jingleProvider;
    private VolumeSampleProvider? streamJingleProvider;
    private string? jingleTrackId;
    private string? jinglePath;
    private string? jinglePlaybackId;
    private bool jinglePrepared;
    private bool jingleMonitorMuted;
    private bool jingleMonitorConfigured;
    private EndOfStreamSampleProvider? jingleSource;
    private EndOfStreamSampleProvider? streamJingleSource;
    private readonly Dictionary<string, Deck> decks = new(StringComparer.OrdinalIgnoreCase)
    {
        ["A"] = new Deck("A"), ["B"] = new Deck("B")
    };

    private AudioEngine(MixingSampleProvider mixer, MixingSampleProvider monitorMixer, AudioMonitorOutput monitorOutput, BroadcastAudioTap broadcastTap, AudioClock clock)
    {
        this.mixer = mixer;
        this.monitorMixer = monitorMixer;
        this.monitorOutput = monitorOutput;
        this.broadcastTap = broadcastTap;
        this.clock = clock;
        crossfade = new AudioCrossfade(clock);
        duckingGain = new AudioGainRamp(clock, 0, decibels: true);
        streamStartGain = new AudioGainRamp(clock, 0, decibels: true);
        microphoneGate = new AudioGainRamp(clock, 0);
        jingleNormalization = new AudioGainRamp(clock, 0, decibels: true);
        musicEndGain = new AudioGainRamp(clock, 1);
        foreach (var deck in decks.Values) deck.Normalization = new AudioGainRamp(clock, 0, decibels: true);
    }

    public static Task<AudioEngine> CreateAsync(Func<IWaveProvider, Task<IWavePlayer>>? monitorFactory = null)
    {
        var mixer = new MixingSampleProvider(WaveFormat.CreateIeeeFloatWaveFormat(44100, 2))
        {
            ReadFully = true
        };
        var monitorMixer = new MixingSampleProvider(mixer.WaveFormat) { ReadFully = true };
        var clock = new AudioClock(44100);
        var broadcastTap = new BroadcastAudioTap(monitorMixer, mixer, clock);
        var monitorOutput = new AudioMonitorOutput(mixer.WaveFormat, monitorFactory);
        var engine = new AudioEngine(mixer, monitorMixer, monitorOutput, broadcastTap, clock);
        broadcastTap.PrepareBlock = count => Volatile.Read(ref engine.microphoneInput)?.Prepare(count);
        broadcastTap.BlockCompleted = engine.CheckShowAudioCompletion;
        engine.renderLoop = new AudioRenderLoop(broadcastTap, monitorOutput, engine.mixLock);
        return Task.FromResult(engine);
    }

    public async Task<object> ExecuteAsync(string? action, JsonElement command)
    {
        if (action == "microphone-devices") return GetMicrophoneDevices();
        if (action is "microphone-start" or "microphone-prepare")
        {
            var deviceId = command.GetProperty("deviceId").GetString() ?? throw new ArgumentException("Missing microphone device ID");
            var volume = (float)Math.Clamp(command.GetProperty("volume").GetDouble(), 0.5, 2);
            var ducking = command.TryGetProperty("duckingDb", out var duckingValue)
                ? (float)Math.Clamp(duckingValue.GetDouble(), -30, 0)
                : command.TryGetProperty("ducking", out var legacyDucking) ? -(float)Math.Round(Math.Clamp(legacyDucking.GetDouble(), 0, 1) * 30) : -14;
            var voiceProfile = command.TryGetProperty("voiceProfile", out var profileValue) && profileValue.GetString() == "natural" ? "natural" : "radio";
            var noiseReduction = command.TryGetProperty("noiseReduction", out var reductionValue) ? reductionValue.GetString() ?? "medium" : "medium";
            StartMicrophone(deviceId, volume, ducking, voiceProfile, noiseReduction, action == "microphone-start");
            return GetMicrophoneStatus();
        }
        if (action == "microphone-stop")
        {
            StopMicrophone();
            return GetMicrophoneStatus();
        }
        if (action == "microphone-release") { DisposeMicrophone(); return GetMicrophoneStatus(); }
        if (action == "broadcast-attach")
        {
            var host = command.GetProperty("host").GetString() ?? "";
            var port = command.GetProperty("port").GetInt32();
            broadcastTap.SetMuted(command.TryGetProperty("muted", out var mutedValue) && mutedValue.GetBoolean());
            await broadcastTap.AttachAsync(host, port);
            return GetBroadcastStatus();
        }
        if (action == "broadcast-mute")
        {
            broadcastTap.SetMuted(command.TryGetProperty("muted", out var muteCommandValue) && muteCommandValue.GetBoolean());
            return GetBroadcastStatus();
        }
        if (action == "crossfade")
        {
            var outgoing = command.GetProperty("outgoing").GetString()!;
            var incoming = command.GetProperty("incoming").GetString()!;
            if (outgoing == incoming || !decks.ContainsKey(outgoing) || !decks.ContainsKey(incoming)) throw new ArgumentException("Ungültige Überblendung.");
            lock (decks["A"]) lock (decks["B"]) lock (mixLock)
            {
                var next = decks[incoming];
                if (crossfade.State is not null || next.Reader is null || next.StreamReader is null || next.Provider is null || next.StreamProvider is null)
                    throw new AudioDeviceException("Das nächste Deck ist nicht für die Überblendung bereit.");
                var cueIn = command.TryGetProperty("cueIn", out var cueValue) ? Math.Clamp(cueValue.GetDouble(), 0, next.Duration) : 0;
                next.Reader.CurrentTime = TimeSpan.FromSeconds(cueIn);
                next.StreamReader.CurrentTime = TimeSpan.FromSeconds(cueIn);
                next.Source?.Reset(); next.StreamSource?.Reset();
                var requestedDuration = Math.Clamp(command.GetProperty("durationMs").GetDouble(), 10, 20000);
                var cueOut = command.TryGetProperty("cueOut", out var endValue) ? Math.Clamp(endValue.GetDouble(), 0, decks[outgoing].Duration) : decks[outgoing].Duration;
                var position = decks[outgoing].Reader?.CurrentTime.TotalSeconds ?? cueOut;
                var delayMs = command.TryGetProperty("startAt", out var startValue) && decks[outgoing].IsPlaying
                    ? Math.Clamp((startValue.GetDouble() - position) * 1000, 0, 1000) : 0;
                var remainingMs = Math.Max(10, (cueOut - position) * 1000 - delayMs);
                var durationMs = Math.Min(requestedDuration, remainingMs);
                crossfade.Start(command.GetProperty("fadeId").GetString()!, outgoing, incoming, durationMs, delayMs,
                    command.TryGetProperty("naturalOutgoing", out var naturalOut) && naturalOut.GetBoolean(),
                    command.TryGetProperty("naturalIncoming", out var naturalIn) && naturalIn.GetBoolean());
                next.StartFrame = crossfade.State!.Start;
                if (!next.IsPlaying)
                {
                    monitorMixer.AddMixerInput(next.Provider); mixer.AddMixerInput(next.StreamProvider); next.IsPlaying = true;
                }
                return new { incoming, fadeId = crossfade.State!.Id, durationMs = crossfade.State.Frames * 1000d / clock.SampleRate,
                    startedAtUtc = crossfade.State.StartedAtUtc, playing = true };
            }
        }
        if (action == "crossfade-cancel")
        {
            lock (decks["A"]) lock (decks["B"])
            {
                var fade = crossfade.State;
                if (fade is null) return new { keptDeck = decks.Values.FirstOrDefault(deck => deck.IsPlaying)?.Name ?? "", discardedDeck = "" };
                var kept = crossfade.Progress >= 0.5 ? fade.Incoming : fade.Outgoing;
                var discarded = kept == fade.Incoming ? fade.Outgoing : fade.Incoming;
                Pause(decks[discarded]); crossfade.Clear(fade, discarded);
                return new { keptDeck = kept, discardedDeck = discarded };
            }
        }
        if (action == "broadcast-detach")
        {
            await broadcastTap.DetachAsync(command.TryGetProperty("drain", out var drain) && drain.GetBoolean());
            return GetBroadcastStatus();
        }

        if (action == "preview")
        {
            var filePath = command.GetProperty("path").GetString() ?? throw new ArgumentException("Missing path");
            var trackId = command.GetProperty("trackId").GetString() ?? throw new ArgumentException("Missing track ID");
            await StartPreviewAsync(filePath, trackId);
            return new { trackId };
        }
        if (action == "stop-preview")
        {
            StopPreview();
            return new { };
        }
        if (action == "jingle-monitor")
        {
            lock (jingleLock)
            {
                jingleMonitorMuted = command.GetProperty("muted").GetBoolean();
                jingleMonitorConfigured = true;
                if (jingleProvider is not null) jingleProvider.Volume = jingleMonitorMuted ? 0 : 1;
                return new { muted = jingleMonitorMuted };
            }
        }
        if (action is "jingle-play" or "jingle-prepare")
        {
            if (command.TryGetProperty("monitorMuted", out var monitorMuted))
            {
                lock (jingleLock)
                {
                    // Nur ein neuer Audioprozess übernimmt den zuletzt bestätigten Zustand.
                    // Ein bereits unterwegs befindlicher Start überschreibt keinen neueren Abhörklick.
                    if (!jingleMonitorConfigured)
                    {
                        jingleMonitorMuted = monitorMuted.GetBoolean();
                        jingleMonitorConfigured = true;
                        if (jingleProvider is not null) jingleProvider.Volume = jingleMonitorMuted ? 0 : 1;
                    }
                }
            }
            var filePath = command.GetProperty("path").GetString() ?? throw new ArgumentException("Missing jingle path");
            var trackId = command.GetProperty("trackId").GetString() ?? throw new ArgumentException("Missing jingle ID");
            var playbackId = command.TryGetProperty("playbackId", out var playbackValue) ? playbackValue.GetString() : null;
            StartJingle(filePath, trackId, 1, action == "jingle-prepare", playbackId);
            return GetJingleStatus() ?? new { trackId };
        }
        if (action == "music-fade")
        {
            var target = (float)Math.Clamp(command.GetProperty("value").GetDouble(), 0, 1);
            var duration = Math.Clamp(command.GetProperty("durationMs").GetDouble(), 0, 2000);
            musicEndGain.Set(target, duration);
            Volatile.Write(ref musicFade, command.TryGetProperty("fadeId", out var fadeValue)
                ? new MusicFade(fadeValue.GetString()!, clock.Position + (long)(duration * clock.SampleRate / 1000)) : null);
            return new { duration = duration / 1000 };
        }
        if (action == "jingle-stop")
        {
            StopJingle();
            return new { };
        }
        if (action == "jingle-normalization")
        {
            return new { updated = false };
        }

        var deckName = command.TryGetProperty("deck", out var deckValue) ? deckValue.GetString() : null;
        if (action == "shutdown") return new { };
        if (deckName is null || !decks.TryGetValue(deckName, out var deck))
            throw new ArgumentException("Unknown deck");

        lock (deck)
        {
            switch (action)
            {
                case "load":
                    if (command.TryGetProperty("onlyIfIdle", out var idleGuard) && idleGuard.GetBoolean() && deck.IsPlaying)
                        throw new InvalidOperationException("Ein laufendes Deck kann nicht neu beladen werden.");
                    Load(deck, command.GetProperty("path").GetString() ?? throw new ArgumentException("Missing path"));
                    deck.Normalization.Set(0, 0);
                    break;
                case "play":
                    if (deck.Provider is null || deck.StreamProvider is null) throw new InvalidOperationException("No track loaded");
                    if (!deck.IsPlaying)
                    {
                        streamStartGain.Set(0, 0);
                        if (deck.Source?.Ended == true)
                        {
                            deck.Reader!.CurrentTime = TimeSpan.Zero;
                            deck.StreamReader!.CurrentTime = TimeSpan.Zero;
                            deck.Source.Reset(); deck.StreamSource?.Reset();
                        }
                        crossfade.ResetDeck(deck.Name);
                        deck.StartFrame = clock.Position;
                        monitorMixer.AddMixerInput(deck.Provider);
                        mixer.AddMixerInput(deck.StreamProvider);
                        deck.IsPlaying = true;
                    }
                    break;
                case "pause":
                    Pause(deck);
                    break;
                case "seek":
                    if (deck.Reader is null) throw new InvalidOperationException("No track loaded");
                    var seconds = Math.Clamp(command.GetProperty("seconds").GetDouble(), 0, deck.Reader.TotalTime.TotalSeconds);
                    deck.Reader.CurrentTime = TimeSpan.FromSeconds(seconds);
                    if (deck.StreamReader is not null) deck.StreamReader.CurrentTime = TimeSpan.FromSeconds(seconds);
                    deck.Source?.Reset(); deck.StreamSource?.Reset();
                    break;
                case "volume":
                    var localGain = (float)Math.Clamp(command.GetProperty("value").GetDouble(), 0, 1);
                    deck.MonitorGain = localGain;
                    deck.Gain = command.TryGetProperty("streamValue", out var streamGainValue)
                        ? (float)Math.Clamp(streamGainValue.GetDouble(), 0, 1)
                        : deck.Gain;
                    ApplyDeckVolume(deck);
                    break;
                case "normalization":
                    // Kompatibilität mit älteren Clients: Originalpegel bleibt erhalten.
                    break;
                case "unload":
                    DisposeDeck(deck);
                    break;
                default:
                    throw new ArgumentException("Unknown action");
            }
        }

        return new { deck = deck.Name, playing = deck.IsPlaying, duration = deck.Duration };
    }

    private void Load(Deck deck, string filePath)
    {
        DisposeDeck(deck);
        var reader = new AudioFileReader(filePath);
        AudioFileReader? streamReader = null;
        try
        {
            streamReader = new AudioFileReader(filePath);
            float Automation(long frame) => crossfade.Gain(deck.Name, frame) * duckingGain.Value(frame) * deck.Normalization.Value(frame) * musicEndGain.Value(frame);
            float StreamAutomation(long frame) => Automation(frame) * streamStartGain.Value(frame);
            deck.Source = new EndOfStreamSampleProvider(CreateStereoProvider(reader));
            deck.StreamSource = new EndOfStreamSampleProvider(CreateStereoProvider(streamReader));
            var provider = new VolumeSampleProvider(new AutomatedSampleProvider(new ScheduledSampleProvider(deck.Source, clock, () => deck.StartFrame), clock, Automation)) { Volume = deck.MonitorGain };
            var streamProvider = new VolumeSampleProvider(new AutomatedSampleProvider(new ScheduledSampleProvider(deck.StreamSource, clock, () => deck.StartFrame), clock, StreamAutomation)) { Volume = deck.Gain };
            deck.Reader = reader;
            deck.StreamReader = streamReader;
            deck.Provider = provider;
            deck.StreamProvider = streamProvider;
            deck.Duration = reader.TotalTime.TotalSeconds;
            deck.IsPlaying = false;
        }
        catch
        {
            reader.Dispose();
            streamReader?.Dispose();
            throw;
        }
    }

    private static ISampleProvider CreateStereoProvider(AudioFileReader reader)
    {
        ISampleProvider source = reader;
        if (source.WaveFormat.Channels == 1)
            source = new MonoToStereoSampleProvider(source) { LeftVolume = .70710678f, RightVolume = .70710678f };
        else if (source.WaveFormat.Channels != 2)
            throw new NotSupportedException();

        return source.WaveFormat.SampleRate == 44100
            ? source
            : new WdlResamplingSampleProvider(source, 44100);
    }

    private void Pause(Deck deck)
    {
        if (deck.IsPlaying)
        {
            if (deck.Provider is not null)
                try { monitorMixer.RemoveMixerInput(deck.Provider); }
                catch (InvalidOperationException) { }
            if (deck.StreamProvider is not null)
                try { mixer.RemoveMixerInput(deck.StreamProvider); }
                catch (InvalidOperationException) { }
            deck.IsPlaying = false;
        }
    }

    private void DisposeDeck(Deck deck)
    {
        Pause(deck);
        deck.Reader?.Dispose();
        deck.StreamReader?.Dispose();
        deck.Reader = null;
        deck.StreamReader = null;
        deck.Provider = null;
        deck.StreamProvider = null;
        deck.Source = null; deck.StreamSource = null;
        deck.Duration = 0;
    }

    public object GetStatus()
    {
        AudioFade? finishedFade = null;
        lock (decks["A"]) lock (decks["B"])
        {
            var fade = crossfade.State;
            if (fade is not null && clock.Position >= fade.Start + fade.Frames)
            {
                Pause(decks[fade.Outgoing]);
                crossfade.Clear(fade);
                finishedFade = fade;
            }
        }
        if (finishedFade is not null)
            Program.WriteMessage(new { type = "crossfade-ended", fadeId = finishedFade.Id, outgoing = finishedFade.Outgoing, incoming = finishedFade.Incoming,
                durationMs = finishedFade.Frames * 1000d / clock.SampleRate, startedAtUtc = finishedFade.StartedAtUtc,
                endedAtUtc = DateTimeOffset.UtcNow });
        return decks.Values.Select(deck =>
        {
            lock (deck)
            {
                var position = deck.Reader?.CurrentTime.TotalSeconds ?? 0;
                if (deck.IsPlaying && deck.Reader is not null && deck.Source?.Ended == true)
                {
                    Pause(deck);
                    deck.Reader.CurrentTime = deck.Reader.TotalTime;
                    position = deck.Duration;
                    Program.WriteMessage(new { type = "ended", deck = deck.Name });
                }
                return new
                {
                    deck = deck.Name,
                    loaded = deck.Reader is not null,
                    playing = deck.IsPlaying && clock.Position >= deck.StartFrame,
                    position,
                    duration = deck.Duration,
                    volume = deck.Provider?.Volume ?? 1f,
                    streamVolume = deck.StreamProvider?.Volume ?? 1f,
                    fadeProgress = crossfade.Progress,
                    normalizationGain = deck.Normalization.Value(clock.Position),
                    streamStartGainDb = 20 * MathF.Log10(Math.Max(0.000001f, streamStartGain.Value(clock.Position))),
                };
            }
        }).ToArray();
    }

    public async ValueTask DisposeAsync()
    {
        await renderLoop.DisposeAsync();
        await monitorOutput.DisposeAsync();
        DisposeMicrophone();
        StopPreview();
        StopJingle();
        await broadcastTap.DisposeAsync();
        foreach (var deck in decks.Values)
        {
            lock (deck) DisposeDeck(deck);
        }
    }

    private sealed class Deck(string name)
    {
        public string Name { get; } = name;
        public AudioFileReader? Reader { get; set; }
        public AudioFileReader? StreamReader { get; set; }
        public VolumeSampleProvider? Provider { get; set; }
        public VolumeSampleProvider? StreamProvider { get; set; }
        public double Duration { get; set; }
        public bool IsPlaying { get; set; }
        public long StartFrame { get; set; }
        public float Gain { get; set; } = 1f;
        public float MonitorGain { get; set; } = 1f;
        public AudioGainRamp Normalization { get; set; } = null!;
        public EndOfStreamSampleProvider? Source { get; set; }
        public EndOfStreamSampleProvider? StreamSource { get; set; }
    }
}

internal static class MusicDucking
{
    internal static float CalculateGain(float baseGain, float duckingDb, bool speaking)
    {
        var safeGain = Math.Clamp(baseGain, 0f, 1f);
        return safeGain * (speaking ? MathF.Pow(10, Math.Clamp(duckingDb, -30, 0) / 20) : 1);
    }
}
