using System.Runtime.InteropServices;
using System.Diagnostics;
using Mischwerk.AudioEngine;
using NAudio.Wave;
using NAudio.Wave.SampleProviders;

internal static class MicrophoneTimingMeasurements
{
    private const int InputRate = 48000, OutputRate = 44100;

    internal static async Task<object> RunAsync()
    {
        var previous = Measure(200, 50, 180, synchronized: false);
        var current = Measure(AudioTiming.PlaybackBufferMilliseconds, AudioTiming.CaptureBufferMilliseconds,
            AudioTiming.MicrophoneBufferMilliseconds, synchronized: true);
        object previousNative;
        var legacyDeviceComparisonUnavailable = false;
        try { previousNative = await MeasureNativeAsync(200, 50, 180, synchronized: false); }
        catch (NAudio.CoreAudioApi.CoreAudioException error) when (error.HResult == unchecked((int)0x80070490))
        {
            // Gehostete Runner haben kein WASAPI-Gerät. Nur der historische,
            // geräteabhängige Vergleich entfällt; der aktuelle Sendetakt wird
            // auch ohne Abhöre vollständig und mit echtem DSP gemessen.
            previousNative = new { unavailable = true, reason = "Kein Windows-Abhörgerät vorhanden." };
            legacyDeviceComparisonUnavailable = true;
        }
        var currentNative = await MeasureNativeAsync(AudioTiming.PlaybackBufferMilliseconds, AudioTiming.CaptureBufferMilliseconds,
            AudioTiming.MicrophoneBufferMilliseconds, synchronized: true);
        VerifyGateLifecycle();
        return new { previous, current, previousNative, currentNative, legacyDeviceComparisonUnavailable, silenceDoesNotDuckMusic = true,
            releaseBeforeSpeechDoesNotDuckMusic = true, pausesKeepMusicDucked = true,
            releaseRestoresOriginalLevel = true, repeatedPressesSupported = true, monitorAndStreamMatch = true };
    }

    private static void VerifyGateLifecycle()
    {
        var clock = new AudioClock(OutputRate);
        var gate = new AudioGainRamp(clock, 0);
        var duck = new AudioGainRamp(clock, 0, decibels: true);
        var calls = 0;
        using var path = new MicrophoneMixInput(clock, gate, "radio", "medium", frame => { calls++; duck.Set(-14, 80, frame); });
        var voice = AudioRuntimeCheck.SpeechSignal(1);
        var silence = new float[480];
        var sent = new float[882];
        var monitored = new float[882];
        void ReadFrames(bool speech, bool active, int frames)
        {
            for (var frame = 0; frame < frames; frame++)
            {
                path.Process(MemoryMarshal.AsBytes(speech ? voice.AsSpan(frame % 100 * 480, 480) : silence.AsSpan()), 1, active);
                clock.BeginBlock();
                path.Prepare(sent.Length);
                path.Stream.Read(sent);
                path.Monitor.Read(monitored);
                if (!sent.AsSpan().SequenceEqual(monitored)) throw new Exception("Die Abhör- und Sendemikrofonwege weichen zeitlich voneinander ab.");
                clock.EndBlock(441);
            }
        }
        path.SetSpeaking(true); gate.Set(1, 10);
        ReadFrames(false, true, 20);
        if (calls != 0 || duck.Value(clock.Position) != 1) throw new Exception("Tastendruck ohne Sprachsignal senkt die Musik ab.");
        path.SetSpeaking(false); gate.Set(0, 100);
        ReadFrames(true, false, 20);
        if (calls != 0) throw new Exception("Ein vor Sprachbeginn losgelassener Taster senkt die Musik ab.");
        path.SetSpeaking(true); gate.Set(1, 10);
        ReadFrames(true, true, 30);
        if (calls != 1 || duck.Value(clock.Position) > .201f) throw new Exception("Die Sprache löst keine Musikabsenkung aus.");
        ReadFrames(false, true, 50);
        if (calls != 1 || duck.Value(clock.Position) > .201f || sent.Any(sample => Math.Abs(sample) > .00001f))
            throw new Exception("Die Musikabsenkung bleibt in der echten Sprechpause nicht bestehen.");
        path.SetSpeaking(false); gate.Set(0, 100); duck.Set(0, 600);
        ReadFrames(false, false, 70);
        if (duck.Value(clock.Position) < .999f) throw new Exception("Nach dem Loslassen bleibt die Musik abgesenkt.");
        path.SetSpeaking(true); gate.Set(1, 10);
        ReadFrames(true, true, 30);
        if (calls != 2) throw new Exception("Der zweite Tastendruck löst die Musikabsenkung nicht erneut aus.");
    }

    private static async Task<object> MeasureNativeAsync(int renderMilliseconds, int captureMilliseconds, int capacityMilliseconds, bool synchronized)
    {
        using var processor = new MicrophoneProcessor("radio");
        var format = WaveFormat.CreateIeeeFloatWaveFormat(InputRate, 1);
        var monitorBuffer = new BufferedWaveProvider(format, TimeSpan.FromMilliseconds(capacityMilliseconds))
            { ReadFully = true, DiscardOnBufferOverflow = true };
        var streamBuffer = new BufferedWaveProvider(format, TimeSpan.FromMilliseconds(capacityMilliseconds))
            { ReadFully = true, DiscardOnBufferOverflow = true };
        var clock = new AudioClock(OutputRate);
        var gate = new AudioGainRamp(clock, 0);
        var duck = new AudioGainRamp(clock, 0, decibels: true);
        using var path = synchronized ? new MicrophoneMixInput(clock, gate, "radio", "medium", frame => duck.Set(-14, 80, frame)) : null;
        ISampleProvider microphone = path?.Stream ?? new AutomatedSampleProvider(new WdlResamplingSampleProvider(streamBuffer.ToSampleProvider(), OutputRate), clock, gate.Value);
        var probe = new OnsetProbe(microphone, clock, duck);
        var monitorMic = new VolumeSampleProvider(path?.Monitor ?? new WdlResamplingSampleProvider(monitorBuffer.ToSampleProvider(), OutputRate)) { Volume = 0 };
        await using var tap = new BroadcastAudioTap(monitorMic, probe, clock);
        if (path is not null) tap.PrepareBlock = path.Prepare;
        await using var output = synchronized ? null : await new WasapiPlayerBuilder().WithLatency(renderMilliseconds).BuildAsync();
        await using var monitorOutput = synchronized ? new AudioMonitorOutput(tap.WaveFormat) : null;
        if (output is not null) { output.Init(new SampleToWaveProvider(tap)); output.Play(); }
        await using var render = monitorOutput is not null ? new AudioRenderLoop(tap, monitorOutput) : null;
        var timer = Stopwatch.StartNew();
        var voice = AudioRuntimeCheck.SpeechSignal(2);
        var allInput = new float[InputRate * 3];
        const int syntheticCaptureDelayMs = 300;
        voice.AsSpan(0, InputRate).CopyTo(allInput.AsSpan(InputRate * (1500 + syntheticCaptureDelayMs) / 1000));
        var packetFrames = InputRate * captureMilliseconds / 1000;
        var packetEndMs = captureMilliseconds;
        long pressedFrame = -1;
        for (; packetEndMs <= 2800; packetEndMs += captureMilliseconds)
        {
            void PressWhenDue()
            {
                if (timer.ElapsedMilliseconds < 1500 || pressedFrame >= 0) return;
                pressedFrame = clock.Position;
                path?.SetSpeaking(true);
                gate.Set(1, 10);
                if (!synchronized) duck.Set(-14, 80);
            }
            while (timer.ElapsedMilliseconds < packetEndMs) { PressWhenDue(); await Task.Delay(1); }
            PressWhenDue();
            var end = packetEndMs * InputRate / 1000;
            var packet = MemoryMarshal.AsBytes(allInput.AsSpan(end - packetFrames, packetFrames));
            if (path is not null) path.Process(packet, 1, pressedFrame >= 0);
            else processor.Process(packet, monitorBuffer, streamBuffer, 1, pressedFrame >= 0);
        }
        output?.Stop();
        if (probe.FirstVoiceFrame < 0 || probe.FirstDuckFrame < 0) throw new Exception("Der native Mikrofon-Zeitvergleich liefert kein Signal.");
        var separation = (probe.FirstVoiceFrame - probe.FirstDuckFrame) * 1000d / OutputRate;
        if (synchronized && Math.Abs(separation) > 2) throw new Exception($"Musik und Sprachbeginn laufen auseinander: {separation:F2} ms.");
        return new { renderMilliseconds, captureMilliseconds, effectiveOutputLatencyMs = output?.LatencyMilliseconds ?? monitorOutput?.LatencyMilliseconds,
            firstVoiceAfterCommandMs = (probe.FirstVoiceFrame - pressedFrame) * 1000d / OutputRate,
            voiceAfterMusicReductionMs = separation, syntheticCaptureDelayMs,
            sendClockIndependentOfDevice = synchronized, usesActualWasapiOutput = output is not null || monitorOutput?.Available == true,
            usesRealMicrophone = false, localOutputMuted = true };
    }

    private sealed class OnsetProbe(ISampleProvider source, AudioClock clock, AudioGainRamp duck) : ISampleProvider
    {
        public long FirstVoiceFrame { get; private set; } = -1;
        public long FirstDuckFrame { get; private set; } = -1;
        public WaveFormat WaveFormat => source.WaveFormat;
        public int Read(Span<float> buffer)
        {
            var count = source.Read(buffer);
            for (var index = 0; index < count; index++)
            {
                var frame = clock.BlockStart + index / WaveFormat.Channels;
                if (FirstVoiceFrame < 0 && Math.Abs(buffer[index]) > .00001f) FirstVoiceFrame = frame;
                if (FirstDuckFrame < 0 && duck.Value(frame) < .99f) FirstDuckFrame = frame;
            }
            return count;
        }
    }

    private static object Measure(int renderMilliseconds, int captureMilliseconds, int capacityMilliseconds, bool synchronized)
    {
        var results = new List<object>();
        foreach (var captureDelay in new[] { 0, 300 })
        foreach (var offset in new[] { 0, 10, 30, 70 })
        {
            using var processor = new MicrophoneProcessor("radio");
            var format = WaveFormat.CreateIeeeFloatWaveFormat(InputRate, 1);
            var monitor = new BufferedWaveProvider(format, TimeSpan.FromMilliseconds(capacityMilliseconds))
                { ReadFully = true, DiscardOnBufferOverflow = true };
            var stream = new BufferedWaveProvider(format, TimeSpan.FromMilliseconds(capacityMilliseconds))
                { ReadFully = true, DiscardOnBufferOverflow = true };
            var clock = new AudioClock(OutputRate);
            var gate = new AudioGainRamp(clock, 0);
            var duck = new AudioGainRamp(clock, 0, decibels: true);
            var speechStarts = 0;
            using var path = synchronized ? new MicrophoneMixInput(clock, gate, "radio", "medium", frame =>
                { speechStarts++; duck.Set(-14, 80, frame); }) : null;
            ISampleProvider output = path?.Stream ?? new AutomatedSampleProvider(new WdlResamplingSampleProvider(stream.ToSampleProvider(), OutputRate), clock, gate.Value);
            var voice = AudioRuntimeCheck.SpeechSignal(2);
            var pressAt = 2000 + offset;
            var speechAt = InputRate * (pressAt + captureDelay) / 1000;
            var allInput = new float[InputRate * 5];
            voice.AsSpan(0, Math.Min(voice.Length, allInput.Length - speechAt)).CopyTo(allInput.AsSpan(speechAt));
            allInput.AsSpan(speechAt + InputRate * 3 / 10, InputRate * 4 / 10).Clear();
            var packetFrames = InputRate * captureMilliseconds / 1000;
            var block = new float[OutputRate * renderMilliseconds / 1000 * output.WaveFormat.Channels];
            double? firstSpeechMs = null, duckStartMs = null;
            var talking = false;
            for (var milliseconds = 0; milliseconds < 5000; milliseconds++)
            {
                if (milliseconds == pressAt)
                {
                    talking = true;
                    path?.SetSpeaking(true);
                    gate.Set(1, 10);
                    if (!synchronized) duck.Set(-14, 80);
                }
                if (milliseconds == pressAt + 1400)
                {
                    talking = false;
                    path?.SetSpeaking(false);
                    gate.Set(0, 100);
                    duck.Set(0, 600);
                }
                if (synchronized && milliseconds == pressAt + captureDelay + 650 && duck.Value(clock.Position) > .201f)
                    throw new Exception("Die Musikabsenkung wird in einer Sprechpause aufgehoben.");
                if (synchronized && milliseconds == pressAt + 2100 && duck.Value(clock.Position) < .999f)
                    throw new Exception("Nach dem Loslassen kehrt die Musik nicht auf Originalpegel zurück.");
                if (milliseconds > 0 && milliseconds % captureMilliseconds == 0)
                {
                    var end = milliseconds * InputRate / 1000;
                    var packet = MemoryMarshal.AsBytes(allInput.AsSpan(end - packetFrames, packetFrames));
                    if (path is not null) path.Process(packet, 1, talking);
                    else
                    {
                        processor.Process(packet, monitor, stream, 1, talking);
                        monitor.Read(new byte[packetFrames * sizeof(float)]);
                    }
                }
                if (milliseconds % renderMilliseconds != 0) continue;
                clock.BeginBlock();
                path?.Prepare(block.Length);
                output.Read(block);
                for (var index = 0; index < block.Length; index++)
                {
                    var frame = index / output.WaveFormat.Channels;
                    var time = milliseconds + frame * 1000d / OutputRate;
                    if (duckStartMs is null && duck.Value(clock.BlockStart + frame) < .99f) duckStartMs = time;
                    if (firstSpeechMs is null && Math.Abs(block[index]) > .00001f) firstSpeechMs = time;
                }
                clock.EndBlock(block.Length / output.WaveFormat.Channels);
            }
            if (firstSpeechMs is null || duckStartMs is null) throw new Exception("Die zeitliche Mikrofonprüfung liefert kein Signal.");
            if (synchronized && (Math.Abs(firstSpeechMs.Value - duckStartMs.Value) > 2 || speechStarts != 1))
                throw new Exception("Die Musikabsenkung startet nicht genau einmal mit dem ersten Sprachsignal.");
            results.Add(new { pressOffsetMs = offset, syntheticCaptureDelayMs = captureDelay, firstSpeechAfterPressMs = firstSpeechMs - pressAt,
                voiceAfterMusicReductionMs = firstSpeechMs - duckStartMs });
        }
        return new { renderMilliseconds, captureMilliseconds, capacityMilliseconds, results };
    }
}
