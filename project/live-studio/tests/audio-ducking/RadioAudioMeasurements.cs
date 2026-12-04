using System.Diagnostics;
using System.Net;
using System.Net.Sockets;
using System.Runtime.InteropServices;
using System.Text.RegularExpressions;
using Mischwerk.AudioEngine;
using NAudio.Wave;
using NAudio.Wave.SampleProviders;

internal static class RadioAudioMeasurements
{
    private const int Rate = 44100, Seconds = 10;
    private static readonly string Ffmpeg = Path.Combine(StudioTestPaths.BuildDirectory, "ffmpeg-runtime", "ffmpeg.exe");

    internal static async Task<object> RunAsync()
    {
        var microphoneNoiseMeasurements = AudioRuntimeCheck.VerifyMicrophoneProcessing();
        using var processor = new MicrophoneProcessor("radio");
        var voice = AudioRuntimeCheck.ProcessSpeech(processor, AudioRuntimeCheck.SpeechSignal(6));
        var music = new float[Rate * Seconds];
        for (var i = 0; i < music.Length; i++) music[i] = (float)(Math.Sin(i * Math.Tau * 100 / Rate)
            + .7 * Math.Sin(i * Math.Tau * 173 / Rate) + .5 * Math.Sin(i * Math.Tau * 227 / Rate));
        var rawScale = Math.Pow(10, -9d / 20) / Rms(music);
        for (var i = 0; i < music.Length; i++) music[i] *= (float)rawScale;
        var inputMusicLufs = AudioRuntimeCheck.MeasureLufs(music, Rate) + 10 * Math.Log10(2);
        var normalization = Math.Pow(10, (-18 - inputMusicLufs) / 20);
        var combinedPcm = await RenderAsync(voice, music, (float)normalization, .2f, true, true);
        var mutedMonitorPcm = await RenderAsync(voice, music, (float)normalization, 0, true, true);
        if (!combinedPcm.AsSpan().SequenceEqual(mutedMonitorPcm)) throw new Exception("Die lokale Abhörlautstärke verändert den Sendestream.");
        var musicPcm = await RenderAsync(voice, music, (float)normalization, 0, false, true);
        var voicePcm = await RenderAsync(voice, music, (float)normalization, 0, true, false);
        var source = await File.ReadAllTextAsync(Path.Combine(StudioTestPaths.SourceDirectory, "broadcast.js"));
        var limiter = Regex.Match(source, "alimiter=[^\"]+").Value;
        if (string.IsNullOrEmpty(limiter)) throw new Exception("Der echte FFmpeg-Sendefilter wurde nicht gefunden.");
        var combined = (await FfmpegAsync(combinedPcm, limiter)).Audio;
        var musicOnly = (await FfmpegAsync(musicPcm, limiter)).Audio;
        var voiceOnly = (await FfmpegAsync(voicePcm, limiter)).Audio;
        var first = Slice(voiceOnly, 2, 4); var steady = Slice(voiceOnly, 5, 8);
        var firstLufs = (await FfmpegAsync(first, "ebur128=framelog=verbose")).Lufs;
        var steadyLufs = (await FfmpegAsync(steady, "ebur128=framelog=verbose")).Lufs;
        var speechDb = Db(Rms(Slice(voiceOnly, 2, 8)));
        var musicDb = Db(Rms(Slice(musicOnly, 2, 8)));
        var margin = speechDb - musicDb;
        var peakDb = Db(combined.Max(Math.Abs));
        var measuredDucking = Db(Rms(Slice(musicOnly, 4, 7)) / Rms(Slice(musicOnly, .5, 1.5)));
        var residual = Slice(combined, 2, 8); var musicSection = Slice(musicOnly, 2, 8);
        for (var i = 0; i < residual.Length; i++) residual[i] -= musicSection[i];
        var residualDifference = Db(Rms(residual)) - speechDb;
        if (margin < 6 || steadyLufs < -19.5 || steadyLufs > -16.5 || firstLufs < -19.5 || firstLufs > -16.5
            || firstLufs < steadyLufs - 3 || peakDb > -.99 || Math.Abs(measuredDucking + 14) > .2 || Math.Abs(residualDifference) > 1.5)
            throw new Exception($"Sendeprüfung fehlgeschlagen: Sprache {steadyLufs:F2} LUFS, erste 2 s {firstLufs:F2}, Abstand {margin:F2} dB, Ducking {measuredDucking:F2} dB, Peak {peakDb:F2} dBFS.");
        var fade = MeasureCrossfade();
        var trimMeasurements = new List<object>();
        foreach (var trim in new[] { .5f, 1.5f, 2f })
        {
            using var trimProcessor = new MicrophoneProcessor("radio");
            var trimmed = AudioRuntimeCheck.ProcessSpeech(trimProcessor, AudioRuntimeCheck.SpeechSignal(6), trim: trim);
            var lufs = AudioRuntimeCheck.MeasureLufs(trimmed.AsSpan(144000));
            if (lufs < -19.5 || lufs > -16.5) throw new Exception("Die Eingangs-Feinabstimmung verändert den Zielpegel der Sprache.");
            trimMeasurements.Add(new { inputTrim = trim, shortTermLufs = lufs });
        }
        using var agc2 = new MicrophoneProcessor("radio", enableAgc2: true);
        var agc2Audio = AudioRuntimeCheck.ProcessSpeech(agc2, AudioRuntimeCheck.SpeechSignal(6));
        var agc2Lufs = AudioRuntimeCheck.MeasureLufs(agc2Audio.AsSpan(144000));
        return new { speechLikeSignal = "amplitudenmoduliertes, bandbegrenztes Rauschen", rawMusicRmsDbfs = Db(Rms(music)),
            normalizedMusicLufs = inputMusicLufs + Db(normalization), speechShortTermLufs = steadyLufs,
            firstTwoSecondsLufs = firstLufs, voiceAboveDuckedMusicDb = margin, measuredDuckingDb = measuredDucking,
            broadcastPeakDbfs = peakDb, limiterReleaseMs = 250, ffmpegLimiterUsed = true,
            localVolumeAndMuteDoNotChangeBroadcastPcm = true, nonlinearVoiceDifferenceDb = residualDifference,
            crossfade = fade, inputTrimMeasurements = trimMeasurements,
            microphoneNoiseMeasurements,
            agc2Evaluation = new { withOwnPostProcessingLufs = agc2Lufs, productionEnabled = false,
                reason = "Eine einzige, LUFS-geführte Regelstufe verhindert konkurrierende AGCs." },
            processor = microphoneNoiseMeasurements };
    }

    private static object MeasureCrossfade()
    {
        var clock = new AudioClock(Rate); var fade = new AudioCrossfade(clock);
        fade.Start("measurement", "A", "B", 1000);
        var first = new AutomatedSampleProvider(new ToneProvider(Rate, 2, 440, .1f), clock, frame => fade.Gain("A", frame));
        var second = new AutomatedSampleProvider(new ToneProvider(Rate, 2, 1100, .1f), clock, frame => fade.Gain("B", frame));
        var mixer = new MixingSampleProvider(first.WaveFormat) { ReadFully = true }; mixer.AddMixerInput(first); mixer.AddMixerInput(second);
        var block = new float[Rate / 10 * 2]; var minimum = double.PositiveInfinity; var maximum = double.NegativeInfinity;
        var quietSamples = 0; var maximumQuietSamples = 0;
        for (var i = 0; i < 10; i++)
        {
            clock.BeginBlock(); mixer.Read(block); clock.EndBlock(block.Length / 2);
            var db = Db(Rms(block) / (.1 / Math.Sqrt(2))); minimum = Math.Min(minimum, db); maximum = Math.Max(maximum, db);
            foreach (var sample in block)
            {
                quietSamples = Math.Abs(sample) < 1e-5f ? quietSamples + 1 : 0;
                maximumQuietSamples = Math.Max(maximumQuietSamples, quietSamples);
            }
        }
        var measuredGapMs = maximumQuietSamples * 1000d / (Rate * 2);
        if (minimum < -1.5 || maximum > 1.5 || clock.Position != Rate || Math.Abs(fade.Gain("A", Rate)) > 1e-6 || fade.Gain("B", Rate) < .99999)
            throw new Exception($"Die Equal-Power-Überblendung weicht zu stark ab: {minimum:F3} bis {maximum:F3} dB.");
        if (measuredGapMs >= 100) throw new Exception($"Die gemessene Stille im Titelwechsel ist zu lang: {measuredGapMs:F2} ms.");
        return new { minimumDeviationDb = minimum, maximumDeviationDb = maximum, durationMs = clock.Position * 1000d / Rate,
            measuredGapMs, gapBelow100Ms = true, sampleAccurate = true, equalPower = true };
    }

    private static async Task<float[]> RenderAsync(float[] voice, float[] music, float normalization, float localGain, bool withVoice, bool withMusic)
    {
        var clock = new AudioClock(Rate); var duck = new AudioGainRamp(clock, 0, true); var gate = new AudioGainRamp(clock, 0);
        var format = WaveFormat.CreateIeeeFloatWaveFormat(Rate, 2);
        var monitor = new MixingSampleProvider(format) { ReadFully = true }; var stream = new MixingSampleProvider(format) { ReadFully = true };
        foreach (var mixer in new[] { monitor, stream })
        {
            if (withMusic) mixer.AddMixerInput(new AutomatedSampleProvider(new ArrayProvider(music, Rate, 2), clock,
                frame => duck.Value(frame) * normalization * (ReferenceEquals(mixer, monitor) ? localGain : 1)));
            if (withVoice)
            {
                var speechSource = new OffsetSampleProvider(new WdlResamplingSampleProvider(new ArrayProvider(voice, 48000, 1), Rate))
                    { DelayBy = TimeSpan.FromSeconds(2), LeadOut = TimeSpan.FromSeconds(2) };
                var stereo = new MonoToStereoSampleProvider(speechSource) { LeftVolume = .70710678f, RightVolume = .70710678f };
                mixer.AddMixerInput(new AutomatedSampleProvider(stereo, clock, gate.Value));
            }
        }
        var listener = new TcpListener(IPAddress.Loopback, 0); listener.Start();
        await using var tap = new BroadcastAudioTap(monitor, stream, clock);
        try
        {
            var accept = listener.AcceptTcpClientAsync(); await tap.AttachAsync("127.0.0.1", ((IPEndPoint)listener.LocalEndpoint).Port);
            using var client = await accept.WaitAsync(TimeSpan.FromSeconds(3));
            var bytes = new byte[Rate * 2 * Seconds * sizeof(float)];
            var receiving = client.GetStream().ReadExactlyAsync(bytes.AsMemory()).AsTask();
            var block = new float[Rate / 100 * 2];
            for (var index = 0; index < Seconds * 100; index++)
            {
                if (index == 200) { gate.Set(1, 10); duck.Set(-14, 80); }
                if (index == 800) { gate.Set(0, 100); duck.Set(0, 600); }
                tap.Read(block); if (index % 5 == 0) await Task.Delay(1);
            }
            await receiving.WaitAsync(TimeSpan.FromSeconds(5));
            return MemoryMarshal.Cast<byte, float>(bytes).ToArray();
        }
        finally { await tap.DetachAsync(); listener.Stop(); }
    }

    private static async Task<(float[] Audio, double Lufs)> FfmpegAsync(float[] samples, string filter)
    {
        var start = new ProcessStartInfo(Ffmpeg) { RedirectStandardInput = true, RedirectStandardOutput = true, RedirectStandardError = true, UseShellExecute = false, CreateNoWindow = true };
        foreach (var arg in new[] { "-hide_banner", "-loglevel", "info", "-f", "f32le", "-ar", Rate.ToString(), "-ac", "2", "-i", "pipe:0", "-af", filter, "-f", "f32le", "pipe:1" }) start.ArgumentList.Add(arg);
        using var process = Process.Start(start)!; using var output = new MemoryStream();
        var copying = process.StandardOutput.BaseStream.CopyToAsync(output); var errors = process.StandardError.ReadToEndAsync();
        await process.StandardInput.BaseStream.WriteAsync(MemoryMarshal.AsBytes(samples.AsSpan()).ToArray()); process.StandardInput.Close();
        await process.WaitForExitAsync().WaitAsync(TimeSpan.FromSeconds(15)); await copying;
        var log = await errors;
        if (process.ExitCode != 0) throw new Exception("Der echte FFmpeg-Sendefilter ist fehlgeschlagen.");
        var match = Regex.Matches(log, @"I:\s*(-?[\d.]+)\s+LUFS").LastOrDefault();
        return (MemoryMarshal.Cast<byte, float>(output.ToArray()).ToArray(), match is null ? double.NaN : double.Parse(match.Groups[1].Value, System.Globalization.CultureInfo.InvariantCulture));
    }
    private static float[] Slice(float[] source, double start, double end) => source[((int)(start * Rate) * 2)..((int)(end * Rate) * 2)];
    private static double Rms(float[] samples) => Math.Sqrt(samples.Average(sample => (double)sample * sample));
    private static double Db(double amplitude) => 20 * Math.Log10(Math.Max(1e-12, amplitude));
    private sealed class ArrayProvider(float[] samples, int rate, int channels) : ISampleProvider
    {
        private int position;
        public WaveFormat WaveFormat { get; } = WaveFormat.CreateIeeeFloatWaveFormat(rate, channels);
        public int Read(Span<float> output)
        {
            var frames = Math.Min(output.Length / channels, samples.Length - position);
            for (var i = 0; i < frames; i++) for (var channel = 0; channel < channels; channel++) output[i * channels + channel] = samples[position + i];
            position += frames; return frames * channels;
        }
    }
    private sealed class ToneProvider(int rate, int channels, double frequency, float amplitude) : ISampleProvider
    {
        private long frame;
        public WaveFormat WaveFormat { get; } = WaveFormat.CreateIeeeFloatWaveFormat(rate, channels);
        public int Read(Span<float> samples) { for (var i = 0; i < samples.Length; i += channels, frame++) for (var channel = 0; channel < channels; channel++) samples[i + channel] = amplitude * (float)Math.Sin(frame * Math.Tau * frequency / rate); return samples.Length; }
    }
}
