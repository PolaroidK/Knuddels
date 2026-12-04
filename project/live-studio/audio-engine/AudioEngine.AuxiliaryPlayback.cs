using NAudio.Wave;
using NAudio.Wave.SampleProviders;

namespace Mischwerk.AudioEngine;

internal sealed partial class AudioEngine
{
    private void StartJingle(string filePath, string trackId, float normalizationGain, bool prepareOnly = false, string? playbackId = null)
    {
        lock (jingleLock)
        {
            if (!prepareOnly && jinglePrepared && jingleTrackId == trackId && jinglePath == filePath)
            {
                jinglePlaybackId = playbackId ?? Guid.NewGuid().ToString("N");
                jinglePrepared = false;
                monitorMixer.AddMixerInput(jingleProvider!);
                mixer.AddMixerInput(streamJingleProvider!);
                return;
            }
            StopJingleCore();
            var reader = new AudioFileReader(filePath);
            AudioFileReader? streamReader = null;
            try
            {
                streamReader = new AudioFileReader(filePath);
                jingleNormalization.Set(20 * MathF.Log10(normalizationGain), 0);
                float Automation(long frame) => duckingGain.Value(frame) * jingleNormalization.Value(frame);
                var source = new EndOfStreamSampleProvider(CreateStereoProvider(reader));
                var streamSource = new EndOfStreamSampleProvider(CreateStereoProvider(streamReader));
                var provider = new VolumeSampleProvider(new AutomatedSampleProvider(source, clock, Automation)) { Volume = jingleMonitorMuted ? 0 : 1 };
                var streamProvider = new VolumeSampleProvider(new AutomatedSampleProvider(streamSource, clock, Automation));
                if (!prepareOnly) { monitorMixer.AddMixerInput(provider); mixer.AddMixerInput(streamProvider); }
                jingleReader = reader;
                streamJingleReader = streamReader;
                jingleProvider = provider;
                streamJingleProvider = streamProvider;
                jingleTrackId = trackId;
                jinglePath = filePath;
                jingleSource = source;
                streamJingleSource = streamSource;
                jinglePrepared = prepareOnly;
                jinglePlaybackId = prepareOnly ? null : playbackId ?? Guid.NewGuid().ToString("N");
            }
            catch
            {
                reader.Dispose();
                streamReader?.Dispose();
                throw;
            }
        }
    }

    private void StopJingle()
    {
        lock (jingleLock) StopJingleCore();
    }

    private void StopJingleCore(bool notify = true)
    {
        var stoppedTrackId = jingleTrackId;
        var stoppedPlaybackId = jinglePlaybackId;
        if (jingleProvider is not null)
        {
            try { monitorMixer.RemoveMixerInput(jingleProvider); }
            catch (InvalidOperationException) { }
        }
        if (streamJingleProvider is not null)
        {
            try { mixer.RemoveMixerInput(streamJingleProvider); }
            catch (InvalidOperationException) { }
        }
        jingleReader?.Dispose();
        streamJingleReader?.Dispose();
        jingleReader = null;
        streamJingleReader = null;
        jingleProvider = null;
        streamJingleProvider = null;
        jingleTrackId = null;
        jinglePath = null;
        jinglePlaybackId = null;
        jingleSource = null;
        streamJingleSource = null;
        jinglePrepared = false;
        if (notify && stoppedPlaybackId is not null)
            Program.WriteMessage(new { type = "jingle-stopped", trackId = stoppedTrackId, playbackId = stoppedPlaybackId });
    }

    public object? GetJingleStatus()
    {
        lock (jingleLock)
        {
            if (jingleReader is null || jingleTrackId is null) return null;
            var position = jingleReader.CurrentTime.TotalSeconds;
            var duration = jingleReader.TotalTime.TotalSeconds;
            return new { trackId = jingleTrackId, playing = !jinglePrepared, prepared = jinglePrepared, position, duration, playbackId = jinglePlaybackId };
        }
    }

    private void CheckShowAudioCompletion()
    {
        var fade = Volatile.Read(ref musicFade);
        if (fade is not null && clock.Position >= fade.EndFrame && Interlocked.CompareExchange(ref musicFade, null, fade) == fade)
            Program.WriteMessage(new { type = "music-fade-ended", fadeId = fade.Id });
        lock (jingleLock)
        {
            if (jinglePrepared || jingleTrackId is null || jingleSource?.Ended != true || streamJingleSource?.Ended != true) return;
            var trackId = jingleTrackId;
            var playbackId = jinglePlaybackId;
            StopJingleCore(notify: false);
            Program.WriteMessage(new { type = "jingle-ended", trackId, playbackId, completedFrame = clock.Position });
        }
    }

    private async Task StartPreviewAsync(string filePath, string trackId)
    {
        var reader = new AudioFileReader(filePath);
        long generation;
        lock (previewLock)
        {
            previewGeneration += 1;
            generation = previewGeneration;
            StopPreviewCore();
            previewReader = reader;
            previewTrackId = trackId;
        }

        WasapiPlayer? candidate = null;
        try
        {
            candidate = await new WasapiPlayerBuilder().BuildAsync();
            lock (previewLock)
            {
                if (generation != previewGeneration)
                {
                    reader.Dispose();
                    return;
                }
                candidate.Init(reader);
                candidate.Play();
                previewOutput = candidate;
                candidate = null;
            }
        }
        catch
        {
            lock (previewLock)
            {
                if (generation == previewGeneration) StopPreviewCore();
            }
            throw;
        }
        finally
        {
            candidate?.Dispose();
        }
    }

    private void StopPreview()
    {
        lock (previewLock)
        {
            previewGeneration += 1;
            StopPreviewCore();
        }
    }

    private void StopPreviewCore()
    {
        try { previewOutput?.Stop(); } catch (InvalidOperationException) { }
        previewOutput?.Dispose();
        previewOutput = null;
        previewReader?.Dispose();
        previewReader = null;
        previewTrackId = null;
    }

    public object? GetPreviewStatus()
    {
        lock (previewLock)
        {
            if (previewReader is null || previewTrackId is null) return null;
            var position = previewReader.CurrentTime.TotalSeconds;
            var duration = previewReader.TotalTime.TotalSeconds;
            if (position >= duration - 0.08)
            {
                StopPreviewCore();
                return null;
            }
            return new
            {
                trackId = previewTrackId,
                playing = previewOutput?.PlaybackState == PlaybackState.Playing,
                position,
                duration
            };
        }
    }
}
