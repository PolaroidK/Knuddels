using System.Runtime.InteropServices;
using NAudio.Dsp;
using NAudio.Wave;
using SoundFlow.Extensions.WebRtc.Apm;

namespace Mischwerk.AudioEngine;

internal sealed class MicrophoneProcessor : IDisposable
{
    private const int SampleRate = 48000;
    private const int FrameLength = 480;
    private const long NoiseWindowSamples = SampleRate * 2L;
    private readonly object sync = new();
    private readonly AudioProcessingModule apm = new();
    private readonly StreamConfig inputConfig = new(SampleRate, 1);
    private readonly StreamConfig outputConfig = new(SampleRate, 1);
    private readonly float[] inputFrame = new float[FrameLength];
    private readonly float[] outputFrame = new float[FrameLength];
    private readonly double[] recentNoiseDb = new double[256];
    private readonly long[] recentNoiseSamplePositions = new long[256];
    private readonly byte[] outputBytes = new byte[FrameLength * sizeof(float)];
    private readonly float[][] inputChannels;
    private readonly float[][] outputChannels;
    private readonly SpeechDynamics dynamics = new();
    private readonly LoudnessMeter outputMeter = new(SampleRate);
    private readonly string noiseReduction;
    private readonly BiQuadFilter speechHighPass = BiQuadFilter.HighPassFilter(SampleRate, 150, .707f);
    private readonly BiQuadFilter speechLowPass = BiQuadFilter.LowPassFilter(SampleRate, 6000, .707f);
    private int frameOffset;
    private int inputPeakBits;
    private int outputPeakBits;
    private int voiceHangover;
    private int noiseFrameCount;
    private int noiseFrameIndex;
    private int tailFadeSamplesRemaining;
    private long processedSamples;
    private double noiseFloorDb = -60;
    private float gateGain;
    private double maximumExpanderStepDb;
    private bool disposed;

    public double InputRmsDb { get; private set; } = -90;
    public double OutputRmsDb { get; private set; } = -90;
    public double ShortTermLufs => outputMeter.Lufs;
    public double AdaptiveGainDb => dynamics.AdaptiveGainDb;
    internal double AdaptiveNoiseFloorDb => noiseFloorDb;
    internal double MaximumExpanderStepDb => maximumExpanderStepDb;

    public MicrophoneProcessor(string voiceProfile, string noiseReduction = "medium", bool enableAgc2 = false)
    {
        this.noiseReduction = NormalizeNoiseReduction(noiseReduction);
        inputChannels = [inputFrame];
        outputChannels = [outputFrame];

        using var config = new ApmConfig();
        config.SetEchoCanceller(false, false);
        var suppression = this.noiseReduction switch
        {
            "off" => NoiseSuppressionLevel.Low,
            "strong" => NoiseSuppressionLevel.High,
            _ => voiceProfile == "radio" ? NoiseSuppressionLevel.High : NoiseSuppressionLevel.Low,
        };
        config.SetNoiseSuppression(this.noiseReduction != "off", suppression);
        // Der Wrapper erwartet negative dBFS als Zielwert; konkurrierende AGCs bleiben deaktiviert.
        config.SetGainController1(false, GainControlMode.FixedDigital, -6, 12, true);
        config.SetGainController2(enableAgc2);
        config.SetHighPassFilter(true);
        config.SetPreAmplifier(false, 1f);
        config.SetPipeline(SampleRate, false, false, DownmixMethod.AverageChannels);
        EnsureSuccess(apm.ApplyConfig(config));
        EnsureSuccess(apm.Initialize());
    }

    public void Process(ReadOnlySpan<byte> data, BufferedWaveProvider monitor, BufferedWaveProvider stream, float trim, bool active = true)
    {
        lock (sync)
        {
            if (disposed)
            {
                return;
            }

            var samples = MemoryMarshal.Cast<byte, float>(data[..(data.Length / sizeof(float) * sizeof(float))]);
            var offset = 0;
            while (offset < samples.Length)
            {
                var count = Math.Min(FrameLength - frameOffset, samples.Length - offset);
                samples.Slice(offset, count).CopyTo(inputFrame.AsSpan(frameOffset));
                offset += count;
                frameOffset += count;
                if (frameOffset != FrameLength)
                {
                    continue;
                }

                ProcessFrame(monitor, stream, trim, active);
                frameOffset = 0;
            }
        }
    }

    public float TakeInputPeak() => BitConverter.Int32BitsToSingle(Interlocked.Exchange(ref inputPeakBits, 0));
    public float TakeOutputPeak() => BitConverter.Int32BitsToSingle(Interlocked.Exchange(ref outputPeakBits, 0));

    public void Dispose()
    {
        lock (sync)
        {
            if (disposed)
            {
                return;
            }

            disposed = true;
            apm.Dispose();
            inputConfig.Dispose();
            outputConfig.Dispose();
        }
    }

    private void ProcessFrame(BufferedWaveProvider monitor, BufferedWaveProvider stream, float trim, bool active)
    {
        processedSamples += FrameLength;
        double power = 0;
        double speechPower = 0;
        var peak = 0f;
        foreach (var sample in inputFrame)
        {
            power += sample * sample;
            peak = Math.Max(peak, Math.Abs(sample));
            if (active)
            {
                var speechBand = speechLowPass.Transform(speechHighPass.Transform(sample));
                speechPower += speechBand * speechBand;
            }
        }

        power /= FrameLength;
        speechPower /= FrameLength;
        InputRmsDb = 10 * Math.Log10(Math.Max(1e-12, power));
        RecordPeak(ref inputPeakBits, peak);

        var inputDb = InputRmsDb;
        var voice = false;
        if (!active)
        {
            RecordNoiseFloor(inputDb);
            GetNoiseFloorDb();
            voiceHangover = 0;
            tailFadeSamplesRemaining = 0;
        }
        else
        {
            var noiseFloorDb = GetNoiseFloorDb(update: false);
            var requiredSignalDb = noiseFloorDb + 12;
            var voiceThresholdDb = Math.Max(noiseFloorDb, Math.Clamp(requiredSignalDb, -60, -45));
            var wasInHangover = voiceHangover > 0;
            voice = inputDb >= voiceThresholdDb
                && inputDb >= requiredSignalDb
                && speechPower > power * .4;
            if (voice)
            {
                voiceHangover = 20;
                tailFadeSamplesRemaining = 0;
            }
            else if (wasInHangover)
            {
                voiceHangover--;
                if (voiceHangover == 0)
                {
                    tailFadeSamplesRemaining = SampleRate / 50;
                }
            }

            if (!voice && !wasInHangover)
            {
                RecordNoiseFloor(inputDb);
                GetNoiseFloorDb();
            }
        }

        if (active && (voice || voiceHangover > 0 || tailFadeSamplesRemaining > 0 || noiseReduction == "off"))
        {
            var impulsiveFrame = peak > .08f && peak > Math.Sqrt(power) * 2.5 && speechPower < power * .7;
            ReduceImpulses(inputFrame, power, impulsiveFrame);
            for (var i = 0; i < inputFrame.Length; i++)
            {
                inputFrame[i] *= Math.Clamp(trim, .5f, 2f);
            }

            EnsureSuccess(apm.ProcessStream(inputChannels, inputConfig, outputConfig, outputChannels));
            if (voice)
            {
                dynamics.Process(outputFrame);
            }

            ReduceImpulses(outputFrame, CalculatePower(outputFrame));
            ApplyExpander(outputFrame, voice || voiceHangover > 0);
            ApplyTailFade(outputFrame);
        }
        else
        {
            Array.Clear(outputFrame);
            gateGain = 0;
        }

        double outputPower = 0;
        peak = 0;
        foreach (var sample in outputFrame)
        {
            outputPower += sample * sample;
            peak = Math.Max(peak, Math.Abs(sample));
        }

        OutputRmsDb = 10 * Math.Log10(Math.Max(1e-12, outputPower / FrameLength));
        RecordPeak(ref outputPeakBits, peak);
        outputMeter.AddFrame(outputFrame);
        MemoryMarshal.AsBytes(outputFrame.AsSpan()).CopyTo(outputBytes);
        monitor.AddSamples(outputBytes, 0, outputBytes.Length);
        stream.AddSamples(outputBytes, 0, outputBytes.Length);
    }

    private void ReduceImpulses(Span<float> samples, double framePower, bool impulsiveFrame = false)
    {
        if (noiseReduction == "off")
        {
            return;
        }

        var frameRms = (float)Math.Sqrt(framePower);
        var threshold = Math.Max(.08f, frameRms * 8);
        var framePeak = 0f;
        foreach (var sample in samples)
        {
            framePeak = Math.Max(framePeak, Math.Abs(sample));
        }
        var impulseThreshold = impulsiveFrame ? Math.Max(.02f, framePeak * .25f) : threshold;
        for (var i = 1; i < samples.Length - 1; i++)
        {
            var sample = samples[i];
            if (Math.Abs(sample) < impulseThreshold
                || (!impulsiveFrame && (Math.Abs(sample) < Math.Abs(samples[i - 1]) * 4
                    || Math.Abs(sample) < Math.Abs(samples[i + 1]) * 4)))
            {
                continue;
            }

            // A short broadband click is reduced by at least 15 dB without changing ordinary speech peaks.
            samples[i] *= noiseReduction == "strong" ? .025f : .05f;
        }
    }

    private void ApplyExpander(Span<float> samples, bool voice)
    {
        if (noiseReduction == "off")
        {
            gateGain = 1;
            return;
        }

        var rms = (float)Math.Sqrt(CalculatePower(samples));
        var target = voice ? 1f : Math.Clamp((rms - .001f) / .01f, .015f, .5f);

        // 5 ms öffnen und 150 ms loslassen; die Hüllkurve läuft pro Sample.
        var attack = (float)(1 - Math.Exp(-1d / (SampleRate * .005)));
        var release = (float)(1 - Math.Exp(-1d / (SampleRate * .150)));
        for (var i = 0; i < samples.Length; i++)
        {
            var previousGain = gateGain;
            var coefficient = target > gateGain ? attack : release;
            gateGain += (target - gateGain) * coefficient;
            if (previousGain >= .05f && gateGain >= .05f)
            {
                var stepDb = Math.Abs(20 * Math.Log10(gateGain / previousGain));
                maximumExpanderStepDb = Math.Max(maximumExpanderStepDb, stepDb);
            }
            samples[i] *= gateGain;
        }
    }

    private double GetNoiseFloorDb(bool update = true)
    {
        var quietest = double.PositiveInfinity;
        for (var index = 0; index < noiseFrameCount; index++)
        {
            if (processedSamples - recentNoiseSamplePositions[index] <= NoiseWindowSamples)
            {
                quietest = Math.Min(quietest, recentNoiseDb[index]);
            }
        }

        if (update && !double.IsPositiveInfinity(quietest))
        {
            // Leiser werdende Räume werden schnell erfasst; ein höherer Pegel wird langsam nachgeführt.
            var coefficient = quietest < noiseFloorDb ? .1 : .002;
            noiseFloorDb += (quietest - noiseFloorDb) * coefficient;
        }

        return noiseFloorDb;
    }

    private void RecordNoiseFloor(double levelDb)
    {
        if (levelDb < -90)
        {
            return;
        }

        recentNoiseDb[noiseFrameIndex] = levelDb;
        recentNoiseSamplePositions[noiseFrameIndex] = processedSamples;
        noiseFrameIndex = (noiseFrameIndex + 1) % recentNoiseDb.Length;
        noiseFrameCount = Math.Min(noiseFrameCount + 1, recentNoiseDb.Length);
    }

    private void ApplyTailFade(Span<float> samples)
    {
        if (tailFadeSamplesRemaining <= 0)
        {
            return;
        }

        var fadeLength = SampleRate / 50;
        for (var index = 0; index < samples.Length; index++)
        {
            var gain = (float)tailFadeSamplesRemaining / fadeLength;
            samples[index] *= gain;
            tailFadeSamplesRemaining--;
        }

        if (tailFadeSamplesRemaining == 0)
        {
            gateGain = 0;
        }
    }

    private static double CalculatePower(ReadOnlySpan<float> samples)
    {
        double power = 0;
        foreach (var sample in samples)
        {
            power += sample * sample;
        }

        return power / Math.Max(1, samples.Length);
    }

    private static string NormalizeNoiseReduction(string value) => value is "off" or "medium" or "strong" ? value : "medium";

    private static void RecordPeak(ref int bits, float peak)
    {
        var next = BitConverter.SingleToInt32Bits(peak);
        while (true)
        {
            var current = Volatile.Read(ref bits);
            if (BitConverter.Int32BitsToSingle(current) >= peak
                || Interlocked.CompareExchange(ref bits, next, current) == current)
            {
                return;
            }
        }
    }

    private static void EnsureSuccess(ApmError error)
    {
        if (error != ApmError.NoError)
        {
            throw new InvalidOperationException($"Die Mikrofon-Sprachverarbeitung ist fehlgeschlagen ({error}).");
        }
    }
}
