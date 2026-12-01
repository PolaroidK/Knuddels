using NAudio.CoreAudioApi;
using NAudio.Wave;
using NAudio.Wave.SampleProviders;

namespace Mischwerk.AudioEngine;

internal sealed partial class AudioEngine
{
    private static object GetMicrophoneDevices()
    {
        using var enumerator = new MMDeviceEnumerator();
        string? defaultDeviceId = null;
        try
        {
            using var defaultDevice = enumerator.GetDefaultAudioEndpoint(DataFlow.Capture, Role.Multimedia);
            defaultDeviceId = defaultDevice.ID;
        }
        catch { }

        using var devices = enumerator.EnumerateAudioEndPoints(DataFlow.Capture, DeviceState.Active);
        var microphones = devices
            .Select(device => new { id = device.ID, name = device.FriendlyName })
            .ToArray();
        return new { devices = microphones, defaultDeviceId };
    }

    private void StartMicrophone(string deviceId, float volume, float duckingDb, string voiceProfile, string noiseReduction, bool activate = true)
    {
        if (deviceId == "system-default")
        {
            try
            {
                using var enumerator = new MMDeviceEnumerator();
                using var defaultDevice = enumerator.GetDefaultAudioEndpoint(DataFlow.Capture, Role.Multimedia);
                deviceId = defaultDevice.ID;
            }
            catch
            {
                throw new AudioDeviceException("Windows meldet kein Standardmikrofon. Prüfe den Geräteanschluss und die Windows-Soundeinstellungen.");
            }
        }
        lock (microphoneLock)
        {
            if (microphoneRecorder is not null && microphoneDeviceId == deviceId && microphoneVoiceProfile == voiceProfile && microphoneNoiseReduction == noiseReduction)
            {
                microphoneVolume = volume; musicDuckingDb = duckingDb;
                if (activate) SetMicrophoneGate(true);
                else ApplyMusicDucking(microphoneDucking);
                return;
            }
            DisposeMicrophone();
            MMDevice? device = null;
            WasapiRecorder? recorder = null;
            MicrophoneMixInput? input = null;
            try
            {
                using var enumerator = new MMDeviceEnumerator();
                device = enumerator.GetDevice(deviceId);
                if (device.DataFlow != DataFlow.Capture || device.State != DeviceState.Active)
                    throw new AudioDeviceException("Das ausgewählte Mikrofon ist nicht verfügbar. Bitte wähle ein aktives Gerät aus.");

                var captureFormat = WaveFormat.CreateIeeeFloatWaveFormat(48000, 1);
                input = new MicrophoneMixInput(clock, microphoneGate, voiceProfile, noiseReduction, frame =>
                {
                    lock (microphoneDuckingLock)
                    {
                        if (!microphoneSpeaking) return;
                        microphoneDucking = true;
                        duckingGain.Set(musicDuckingDb, 80, frame);
                    }
                });
                recorder = new WasapiRecorderBuilder()
                    .WithDevice(device)
                    .WithFormat(captureFormat)
                    .WithBufferLength(AudioTiming.CaptureBufferMilliseconds)
                    .WithLowLatency()
                    .WithMmcssThreadPriority("Pro Audio")
                    .Build();
                var provider = new VolumeSampleProvider(input.Monitor);
                var streamProvider = new VolumeSampleProvider(input.Stream);
                var activeInput = input;
                recorder.DataAvailable += (data, _, _, _) =>
                {
                    activeInput.Process(data, microphoneVolume,
                        microphoneSpeaking || microphoneGate.Value(clock.Position) > 0);
                };

                microphoneDevice = device;
                microphoneRecorder = recorder;
                microphoneInput = input;
                microphoneProvider = provider;
                streamMicrophoneProvider = streamProvider;
                microphoneProcessor = input.Processor;
                microphoneVolume = volume;
                musicDuckingDb = duckingDb;
                microphoneDeviceId = deviceId;
                microphoneVoiceProfile = voiceProfile;
                microphoneNoiseReduction = noiseReduction;
                microphoneSpeaking = false;
                microphoneDucking = false;
                monitorMixer.AddMixerInput(provider);
                mixer.AddMixerInput(streamProvider);
                ApplyMusicDucking(false);
                recorder.StartRecording();
                microphoneCaptureStarts++;
                device = null;
                recorder = null;
                input = null;
                if (activate) SetMicrophoneGate(true);
            }
            catch (Exception exception)
            {
                if (microphoneProvider is not null)
                {
                    try { monitorMixer.RemoveMixerInput(microphoneProvider); } catch (InvalidOperationException) { }
                }
                if (streamMicrophoneProvider is not null)
                    try { mixer.RemoveMixerInput(streamMicrophoneProvider); } catch (InvalidOperationException) { }
                microphoneProvider = null;
                streamMicrophoneProvider = null;
                microphoneProcessor = null;
                microphoneInput = null;
                microphoneRecorder = null;
                microphoneSpeaking = false;
                microphoneDucking = false;
                microphoneDevice = null;
                recorder?.Dispose();
                input?.Dispose();
                device?.Dispose();
                ApplyMusicDucking(false);
                if (exception is AudioDeviceException) throw;
                var message = exception is DllNotFoundException or BadImageFormatException
                    ? "Die Mikrofon-Sprachverarbeitung konnte nicht geladen werden. Bitte installiere Mischwerk erneut."
                    : "Das Mikrofon konnte nicht gestartet werden. Prüfe die Windows-Mikrofonberechtigung und das ausgewählte Gerät.";
                throw new AudioDeviceException(message);
            }
        }
    }

    private void StopMicrophone()
    {
        lock (microphoneLock) SetMicrophoneGate(false);
    }

    private void SetMicrophoneGate(bool speaking)
    {
        microphoneInput?.SetSpeaking(speaking);
        lock (microphoneDuckingLock)
        {
            microphoneSpeaking = speaking;
            microphoneGate.Set(speaking ? 1 : 0, speaking ? 10 : 100);
            if (!speaking)
            {
                microphoneDucking = false;
                ApplyMusicDucking(false);
            }
        }
    }

    private void DisposeMicrophone()
    {
        lock (microphoneLock)
        {
            if (microphoneRecorder is null) return;
            try { microphoneRecorder.StopRecording(); } catch { }
            try { monitorMixer.RemoveMixerInput(microphoneProvider!); } catch (InvalidOperationException) { }
            try { mixer.RemoveMixerInput(streamMicrophoneProvider!); } catch (InvalidOperationException) { }
            microphoneRecorder.Dispose();
            microphoneDevice?.Dispose();
            microphoneRecorder = null;
            microphoneDevice = null;
            microphoneInput?.Dispose();
            microphoneInput = null;
            microphoneProvider = null;
            streamMicrophoneProvider = null;
            microphoneProcessor = null;
            microphoneSpeaking = false;
            microphoneDucking = false;
            microphoneGate.Set(0, 0);
            ApplyMusicDucking(false);
        }
    }

    private void ApplyMusicDucking(bool speaking)
    {
        duckingGain.Set(speaking ? musicDuckingDb : 0, speaking ? 80 : 600);
    }

    private void ApplyDeckVolume(Deck deck)
    {
        if (deck.Provider is not null)
            deck.Provider.Volume = deck.MonitorGain;
        if (deck.StreamProvider is not null)
            deck.StreamProvider.Volume = deck.Gain;
    }

    public object GetMicrophoneStatus()
    {
        lock (microphoneLock)
        {
            return new
            {
                speaking = microphoneSpeaking,
                musicDuckingActive = microphoneDucking,
                captureLatencyMs = microphoneRecorder?.LatencyMilliseconds,
                playbackLatencyMs = monitorOutput.LatencyMilliseconds,
                deviceName = microphoneDevice?.FriendlyName,
                volume = microphoneVolume,
                duckingDb = musicDuckingDb,
                captureReady = microphoneRecorder is not null,
                captureStarts = microphoneCaptureStarts,
                voiceProfile = microphoneVoiceProfile,
                inputPeak = microphoneProcessor?.TakeInputPeak() ?? 0f,
                outputPeak = microphoneProcessor?.TakeOutputPeak() ?? 0f,
                inputRmsDb = microphoneProcessor?.InputRmsDb ?? -90,
                outputRmsDb = microphoneProcessor?.OutputRmsDb ?? -90,
                shortTermLufs = microphoneProcessor?.ShortTermLufs ?? -90,
            };
        }
    }

    public object GetBroadcastStatus() => new { attached = broadcastTap.IsAttached };
    public object GetMonitorStatus() => new { available = monitorOutput.Available };
}
