using System.Runtime.InteropServices;
using NAudio.Wave;
using NAudio.Dsp;

namespace Mischwerk.AudioEngine;

internal static class AudioRuntimeCheck
{
    internal static float[] SpeechSignal(int seconds, int sampleRate = 48000)
    {
        var random = new Random(1729);
        var low = BiQuadFilter.LowPassFilter(sampleRate, 3200, 0.707f);
        var high = BiQuadFilter.HighPassFilter(sampleRate, 300, 0.707f);
        var samples = new float[seconds * sampleRate];
        for (var i = 0; i < samples.Length; i++)
        {
            var t = i / (double)sampleRate;
            var envelope = .25 + .75 * Math.Pow(.5 + .5 * Math.Sin(2 * Math.PI * 3.7 * t), 2);
            samples[i] = (float)(high.Transform(low.Transform((float)(random.NextDouble() * 2 - 1))) * envelope);
        }
        var rms = Math.Sqrt(samples.Average(value => (double)value * value));
        var scale = Math.Pow(10, -30d / 20) / rms;
        for (var i = 0; i < samples.Length; i++) samples[i] *= (float)scale;
        return samples;
    }
    internal static double MeasureLufs(ReadOnlySpan<float> samples, int sampleRate = 48000)
    {
        var meter = new LoudnessMeter(sampleRate);
        var frame = sampleRate / 100;
        for (var i = 0; i + frame <= samples.Length; i += frame) meter.AddFrame(samples.Slice(i, frame));
        return meter.Lufs;
    }
    internal static float[] ProcessSpeech(MicrophoneProcessor processor, float[] input, bool active = true, float trim = 1)
    {
        var format = WaveFormat.CreateIeeeFloatWaveFormat(48000, 1);
        var monitor = new BufferedWaveProvider(format) { ReadFully = false };
        var stream = new BufferedWaveProvider(format) { ReadFully = false };
        var output = new float[input.Length]; var bytes = new byte[480 * sizeof(float)]; var sendBytes = new byte[bytes.Length];
        for (var i = 0; i + 480 <= input.Length; i += 480)
        {
            processor.Process(MemoryMarshal.AsBytes(input.AsSpan(i, 480)), monitor, stream, trim, active);
            monitor.Read(bytes.AsSpan()); stream.Read(sendBytes.AsSpan());
            if (!bytes.SequenceEqual(sendBytes)) throw new InvalidOperationException("Mikrofon-Monitor und Sendeausgang unterscheiden sich vor dem Gate.");
            MemoryMarshal.Cast<byte, float>(bytes).CopyTo(output.AsSpan(i));
        }
        return output;
    }
    internal static object VerifyMicrophoneProcessing()
    {
        var reports = new List<object>();
        foreach (var profile in new[] { "radio", "natural" })
        {
            using var processor = new MicrophoneProcessor(profile);
            var input = SpeechSignal(6);
            var output = ProcessSpeech(processor, input);
            var onset = MeasureLufs(output.AsSpan(0, 4800));
            var first = MeasureLufs(output.AsSpan(0, 96000));
            var steady = MeasureLufs(output.AsSpan(144000));
            var peak = 20 * Math.Log10(output.Max(Math.Abs));
            var gainBeforeIdle = processor.AdaptiveGainDb;
            ProcessSpeech(processor, new float[48000 * 8], active: false);
            var idleDrift = processor.AdaptiveGainDb - gainBeforeIdle;
            var repeat = ProcessSpeech(processor, input);
            var repeatFirst = MeasureLufs(repeat.AsSpan(0, 96000));
            var closedGateSpeech = ProcessSpeech(processor, input, active: false);
            if (closedGateSpeech.Any(value => value != 0)) throw new InvalidOperationException("Die geschlossene Sprechtaste lässt Sprache durch.");
            var afterClosedSpeech = ProcessSpeech(processor, input);
            var latePress = MeasureLufs(afterClosedSpeech.AsSpan(0, 96000));
            if (onset < -28 || steady < -19.5 || steady > -16.5 || first < -19.5 || first > -16.5 || repeatFirst < -19.5 || repeatFirst > -16.5
                || first < steady - 3 || repeatFirst < steady - 3 || latePress < steady - 3 || peak > -2.999 || Math.Abs(idleDrift) > 0.001)
                throw new InvalidOperationException($"Sprachprüfung fehlgeschlagen: {profile}, erste 2 s {first:F2}, stationär {steady:F2} LUFS, Peak {peak:F2} dBFS, Neustart {repeatFirst:F2} LUFS.");
            reports.Add(new { profile, first100MsLufs = onset, firstTwoSecondsLufs = first, steadyLufs = steady, repeatedTalkFirstLufs = repeatFirst,
                talkingBeforePressLufs = latePress, peakDbfs = peak, idleDriftDb = idleDrift });
        }

        var speech = SpeechSignal(6);
        var noise = new float[speech.Length];
        var random = new Random(811);
        var noiseScale = (float)(Math.Pow(10, -45d / 20) / Math.Sqrt(1d / 3));
        var noisySpeech = new float[speech.Length];
        for (var i = 0; i < speech.Length; i++)
        {
            noise[i] = (float)(random.NextDouble() * 2 - 1) * noiseScale;
            noisySpeech[i] = speech[i] + noise[i];
        }

        using var cleanProcessor = new MicrophoneProcessor("radio");
        using var noisyProcessor = new MicrophoneProcessor("radio");
        var cleanSpeech = ProcessSpeech(cleanProcessor, speech);
        var mixedSpeech = ProcessSpeech(noisyProcessor, noisySpeech);
        var cleanSpeechLevel = MeasureLufs(cleanSpeech.AsSpan(144000));
        var mixedSpeechLevel = MeasureLufs(mixedSpeech.AsSpan(144000));
        var speechLevelDifference = mixedSpeechLevel - cleanSpeechLevel;

        using var idleProcessor = new MicrophoneProcessor("radio");
        var idleOutput = ProcessSpeech(idleProcessor, noise);
        var idleNoiseDbfs = 20 * Math.Log10(Math.Max(1e-12, Math.Sqrt(idleOutput.Average(value => (double)value * value))));

        var lowSpeech = (float[])speech.Clone();
        var lowSpeechScale = (float)(Math.Pow(10, -10d / 20));
        for (var i = 0; i < lowSpeech.Length; i++) lowSpeech[i] *= lowSpeechScale;
        using var referenceSpeechProcessor = new MicrophoneProcessor("radio");
        using var lowSpeechProcessor = new MicrophoneProcessor("radio");
        var referenceSpeech = ProcessSpeech(referenceSpeechProcessor, speech);
        var lowSpeechOutput = ProcessSpeech(lowSpeechProcessor, lowSpeech);
        var regulatedSpeechDifference = MeasureLufs(lowSpeechOutput.AsSpan(96000)) - MeasureLufs(referenceSpeech.AsSpan(96000));
        var lowSpeechOnsetLufs = MeasureLufs(lowSpeechOutput.AsSpan(0, 4800));

        var loudRoomNoise = new float[48000 * 4];
        var loudNoiseRandom = new Random(2718);
        var loudNoiseScale = (float)(Math.Pow(10, -40d / 20) / Math.Sqrt(1d / 3));
        for (var i = 0; i < loudRoomNoise.Length; i++) loudRoomNoise[i] = (float)(loudNoiseRandom.NextDouble() * 2 - 1) * loudNoiseScale;
        using var loudNoiseProcessor = new MicrophoneProcessor("radio");
        var loudNoiseOutput = ProcessSpeech(loudNoiseProcessor, loudRoomNoise);
        var loudIdleNoiseDbfs = Db(Rms(loudNoiseOutput));

        var roomNoiseRandom = new Random(31415);
        var roomNoiseScale = (float)(Math.Pow(10, -45d / 20) / Math.Sqrt(1d / 3));
        var unpressedNoiseAndClicks = new float[48000 * 2];
        for (var i = 0; i < unpressedNoiseAndClicks.Length; i++)
        {
            unpressedNoiseAndClicks[i] = (float)(roomNoiseRandom.NextDouble() * 2 - 1) * roomNoiseScale;
        }
        AddKeyboardClick(unpressedNoiseAndClicks, 12000);
        AddKeyboardClick(unpressedNoiseAndClicks, 48000);
        using var firstPressProcessor = new MicrophoneProcessor("radio");
        var unpressedOutput = ProcessSpeech(firstPressProcessor, unpressedNoiseAndClicks, active: false);
        var firstPressInput = new float[48000 / 2 + speech.Length];
        Array.Copy(unpressedNoiseAndClicks, 0, firstPressInput, 0, 48000 / 2);
        for (var i = 0; i < speech.Length; i++)
        {
            var roomNoise = (float)(roomNoiseRandom.NextDouble() * 2 - 1) * roomNoiseScale;
            firstPressInput[48000 / 2 + i] = speech[i] + roomNoise;
        }
        AddKeyboardClick(firstPressInput, 6000);
        var firstPressOutput = ProcessSpeech(firstPressProcessor, firstPressInput);
        var firstPressIdleDbfs = Db(Rms(firstPressOutput.AsSpan(0, 48000 / 2)));
        var firstPressOnsetLufs = MeasureLufs(firstPressOutput.AsSpan(48000 / 2, 4800));
        var unpressedNoiseOutputDbfs = Db(Rms(unpressedOutput));

        var heldNoiseMeasurements = new List<object>();
        var heldPauseNoiseMaxDbfs = double.NegativeInfinity;
        var heldSpeechOnsetMinimumLufs = double.PositiveInfinity;
        var heldSpeechLevelMinimumDbfs = double.PositiveInfinity;
        var heldNoiseFloorMinimumDbfs = double.PositiveInfinity;
        var heldNoiseFloorSpeechDriftMaximumDb = double.NegativeInfinity;
        foreach (var roomNoiseDbfs in new[] { -45d, -40d })
        {
            var heldRandom = new Random(roomNoiseDbfs == -45 ? 4821 : 4822);
            var heldNoiseScale = (float)(Math.Pow(10, roomNoiseDbfs / 20) / Math.Sqrt(1d / 3));
            var unpressedRoomNoise = new float[48000 * 2];
            FillRoomNoise(unpressedRoomNoise, heldRandom, heldNoiseScale);
            AddKeyboardClick(unpressedRoomNoise, 12000);
            AddKeyboardClick(unpressedRoomNoise, 72000);
            using var heldProcessor = new MicrophoneProcessor("radio");
            _ = ProcessSpeech(heldProcessor, unpressedRoomNoise, active: false);
            var floorBeforePressDbfs = heldProcessor.AdaptiveNoiseFloorDb;

            var sustainedSpeech = SpeechSignal(3);
            var sustainedNoise = new float[sustainedSpeech.Length];
            FillRoomNoise(sustainedNoise, heldRandom, heldNoiseScale);
            for (var i = 0; i < sustainedSpeech.Length; i++)
            {
                sustainedSpeech[i] = sustainedSpeech[i] * 3.1622777f + sustainedNoise[i];
            }
            _ = ProcessSpeech(heldProcessor, sustainedSpeech);
            var floorAfterSustainedSpeechDbfs = heldProcessor.AdaptiveNoiseFloorDb;
            var floorDriftDuringSpeechDb = floorAfterSustainedSpeechDbfs - floorBeforePressDbfs;
            heldNoiseFloorSpeechDriftMaximumDb = Math.Max(heldNoiseFloorSpeechDriftMaximumDb, Math.Abs(floorDriftDuringSpeechDb));

            var heldInput = new float[48000 * 10];
            var heldSpeech = SpeechSignal(1);
            for (var second = 0; second < 10; second++)
            {
                var segmentStart = second * 48000;
                var segment = heldInput.AsSpan(segmentStart, 48000);
                FillRoomNoise(segment, heldRandom, heldNoiseScale);
                if (second % 2 == 0)
                {
                    for (var i = 0; i < segment.Length; i++)
                    {
                        segment[i] += heldSpeech[i] * 3.1622777f;
                    }
                }
                else
                {
                    AddKeyboardClick(heldInput, segmentStart + 12000);
                    AddKeyboardClick(heldInput, segmentStart + 36000);
                }
            }

            var heldOutput = ProcessSpeech(heldProcessor, heldInput);
            var pauseNoiseDbfs = double.NegativeInfinity;
            var speechOnsetLufs = double.PositiveInfinity;
            var speechLevelDbfs = double.PositiveInfinity;
            for (var second = 0; second < 10; second++)
            {
                var segmentStart = second * 48000;
                if (second % 2 == 1)
                {
                    var measuredPause = Db(Rms(heldOutput.AsSpan(segmentStart + 14400, 33600)));
                    pauseNoiseDbfs = Math.Max(pauseNoiseDbfs, measuredPause);
                }
                else
                {
                    speechOnsetLufs = Math.Min(speechOnsetLufs, MeasureLufs(heldOutput.AsSpan(segmentStart, 4800)));
                    speechLevelDbfs = Math.Min(speechLevelDbfs, Db(Rms(heldOutput.AsSpan(segmentStart, 48000))));
                }
            }

            var floorAfterPressDbfs = heldProcessor.AdaptiveNoiseFloorDb;
            heldPauseNoiseMaxDbfs = Math.Max(heldPauseNoiseMaxDbfs, pauseNoiseDbfs);
            heldSpeechOnsetMinimumLufs = Math.Min(heldSpeechOnsetMinimumLufs, speechOnsetLufs);
            heldSpeechLevelMinimumDbfs = Math.Min(heldSpeechLevelMinimumDbfs, speechLevelDbfs);
            heldNoiseFloorMinimumDbfs = Math.Min(heldNoiseFloorMinimumDbfs, floorAfterPressDbfs);
            heldNoiseMeasurements.Add(new { roomNoiseInputDbfs = roomNoiseDbfs, floorBeforePressDbfs,
                floorAfterThreeSecondsSpeechDbfs = floorAfterSustainedSpeechDbfs,
                floorDriftDuringSpeechDb, floorAfterTenSecondsDbfs = floorAfterPressDbfs, pauseOutputDbfs = pauseNoiseDbfs,
                speechPhaseMinimumDbfs = speechLevelDbfs, speechPhaseFirst100MsMinimumLufs = speechOnsetLufs });
        }

        using var expanderProcessor = new MicrophoneProcessor("radio");
        var expanderExercise = new float[48000 * 7];
        Array.Copy(speech, expanderExercise, speech.Length);
        Array.Copy(loudRoomNoise, 0, expanderExercise, speech.Length, expanderExercise.Length - speech.Length);
        _ = ProcessSpeech(expanderProcessor, expanderExercise);
        var maximumExpanderStepDb = expanderProcessor.MaximumExpanderStepDb;

        using var impulseProcessor = new MicrophoneProcessor("radio");
        var impulseSpeech = (float[])noisySpeech.Clone();
        const int impulseIndex = 24000;
        const float impulsePeak = .8f;
        for (var i = impulseIndex; i < impulseIndex + 48; i++)
        {
            impulseSpeech[i] += (i - impulseIndex) % 2 == 0 ? impulsePeak : -impulsePeak;
        }
        var impulseOutput = ProcessSpeech(impulseProcessor, impulseSpeech);
        double impulseResidual = 0;
        for (var i = impulseIndex - 480; i < impulseIndex + 480; i++)
        {
            impulseResidual = Math.Max(impulseResidual, Math.Abs(impulseOutput[i] - mixedSpeech[i]));
        }
        var impulseAttenuationDb = 20 * Math.Log10(impulsePeak / Math.Max(1e-12, impulseResidual));
        if (Math.Abs(speechLevelDifference) > 1 || idleNoiseDbfs > -70 || impulseAttenuationDb < 15
            || Math.Abs(regulatedSpeechDifference) > 1 || loudIdleNoiseDbfs > -65 || lowSpeechOnsetLufs < -28
            || unpressedNoiseOutputDbfs > -70 || firstPressIdleDbfs > -70 || firstPressOnsetLufs < -28
            || heldPauseNoiseMaxDbfs > -70 || heldSpeechOnsetMinimumLufs < -28
            || heldSpeechLevelMinimumDbfs < -30 || heldNoiseFloorMinimumDbfs <= -60
            || heldNoiseFloorSpeechDriftMaximumDb > 1
            || maximumExpanderStepDb > 1)
        {
            throw new InvalidOperationException($"Rauschprüfung fehlgeschlagen: Sprache {speechLevelDifference:F2} dB, leise Sprache {regulatedSpeechDifference:F2} dB, Anfang {lowSpeechOnsetLufs:F2} LUFS, 10-s-Sprechbeginn {heldSpeechOnsetMinimumLufs:F2} LUFS, 10-s-Pausen {heldPauseNoiseMaxDbfs:F2} dBFS, Rauschboden am Ende {heldNoiseFloorMinimumDbfs:F2} dBFS, Sprachdrift {heldNoiseFloorSpeechDriftMaximumDb:F2} dB, Sprechpegel {heldSpeechLevelMinimumDbfs:F2} dBFS, erster Tastendruck {firstPressOnsetLufs:F2} LUFS, Leerlauf {idleNoiseDbfs:F2} dBFS, Leerlauf beim ersten Tastendruck {firstPressIdleDbfs:F2} dBFS, Rauschmessung ohne Sprechtaste {unpressedNoiseOutputDbfs:F2} dBFS, Expander-Schritt {maximumExpanderStepDb:F2} dB, Impuls {impulseAttenuationDb:F2} dB.");
        }

        reports.Add(new { roomNoiseInputDbfs = -45, idleNoiseOutputDbfs = idleNoiseDbfs,
            unpressedNoiseMeasurementOutputDbfs = unpressedNoiseOutputDbfs,
            firstPressRoomNoiseDbfs = -45, firstPressKeyboardClickPeakDbfs = Db(.8),
            firstPressIdleOutputDbfs = firstPressIdleDbfs, firstPressFirst100MsLufs = firstPressOnsetLufs,
            tenSecondHeldTalkNoiseMeasurements = heldNoiseMeasurements,
            tenSecondHeldTalkPauseMaximumDbfs = heldPauseNoiseMaxDbfs,
            tenSecondHeldTalkFirst100MsMinimumLufs = heldSpeechOnsetMinimumLufs,
            tenSecondHeldTalkSpeechMinimumDbfs = heldSpeechLevelMinimumDbfs,
            tenSecondHeldTalkNoiseFloorMinimumDbfs = heldNoiseFloorMinimumDbfs,
            noiseFloorDriftDuringThreeSecondsContinuousSpeechDb = heldNoiseFloorSpeechDriftMaximumDb,
            maximumAdjacentExpanderGainStepDb = maximumExpanderStepDb,
            loudRoomNoiseInputDbfs = -40, loudRoomNoiseOutputDbfs = loudIdleNoiseDbfs,
            impulseAttenuationDb = impulseAttenuationDb, speechLevelChangeWithNoiseDb = speechLevelDifference,
            lowSpeechInputRmsDbfs = -40, regulatedSpeechDifferenceDb = regulatedSpeechDifference,
            lowSpeechFirst100MsLufs = lowSpeechOnsetLufs, speechStartRetained = true });
        return reports;
    }

    private static double Rms(ReadOnlySpan<float> samples)
    {
        double power = 0;
        foreach (var sample in samples) power += sample * sample;
        return Math.Sqrt(power / Math.Max(1, samples.Length));
    }

    private static double Db(double amplitude) => 20 * Math.Log10(Math.Max(1e-12, amplitude));

    private static void AddKeyboardClick(float[] samples, int start)
    {
        const float peak = .8f;
        for (var i = start; i < start + 48; i++)
        {
            samples[i] += (i - start) % 2 == 0 ? peak : -peak;
        }
    }

    private static void FillRoomNoise(Span<float> samples, Random random, float scale)
    {
        for (var index = 0; index < samples.Length; index++)
        {
            samples[index] = (float)(random.NextDouble() * 2 - 1) * scale;
        }
    }
}
