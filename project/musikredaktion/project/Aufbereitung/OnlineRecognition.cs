using System.Net.Http;

namespace Aufbereitung;

public sealed class OnlineRecognition(MusicBrainz musicBrainz, AppSettings settings,
    Func<Track, CancellationToken, Action<string>?, Task<List<Recording>>>? audioLookup = null)
{
    internal TimeSpan MetadataBudget { get; init; } = TimeSpan.FromSeconds(12);

    internal async Task Enrich(Track track, CancellationToken token, RunDiagnostics diagnosis,
        bool refreshMetadata = false, Action<string>? status = null)
    {
        if (!settings.OnlineSearch || track.Failed || track.MetadataReviewed) return;
        track.ProviderFailurePending = false;
        track.Genres = GenreEnrichment.One(track.Genres);
        var known = track.ConfirmedRecording ?? track.RecognizedRecording;
        if (!refreshMetadata && known is not null && AutomaticRecognition.CanUseSpellingCandidate(track, known)
            && (track.Genres.Length > 0 || known.Genres.Length > 0)
            && (ReleaseYearMetadata.WritableYear(track) is not null || ReleaseYearMetadata.ReliableMusicBrainzYear(track, known) is not null))
        {
            AutomaticRecognition.ApplyVerifiedSpelling(track, known); RecordingEvidence.ApplyFields(track, [known], diagnosis);
            track.ConfirmedRecording = known; track.NameVerificationPending = false;
            track.MetadataLookupStatus = known.Source + " · " + track.MetadataStatus; track.Refresh(); return;
        }
        var query = new Track { Path = track.Path, Title = track.Title, Artist = track.Artist,
            OriginalTitle = track.OriginalTitle, OriginalArtist = track.OriginalArtist,
            IdentificationTitle = track.IdentificationTitle, IdentificationArtist = track.IdentificationArtist,
            IdentificationFileName = track.IdentificationFileName, Seconds = track.Seconds };
        if (query.Title.Length == 0 && query.Artist.Length == 0)
        {
            var parts = Recognition.Parts(Recognition.Stem(track.Path));
            if (parts.Length == 2) { query.Artist = parts[0]; query.Title = parts[1]; }
        }
        using var stop = CancellationTokenSource.CreateLinkedTokenSource(token);
        stop.CancelAfter(MetadataBudget);
        track.MetadataLookupStatus = "Klangabdruck und passende Aufnahmen werden geprüft …";
        track.NameVerificationPending = !(track.TitleEdited || track.ArtistEdited) || track.NeedsRecognitionReview;
        bool failed = false;
        async Task<List<Recording>> Safe(string source, Func<Task<List<Recording>>> lookup)
        {
            try { return await lookup().ConfigureAwait(false); }
            catch (OperationCanceledException) when (token.IsCancellationRequested) { throw; }
            catch (Exception ex) when (ex is HttpRequestException or InvalidOperationException or InvalidDataException or OperationCanceledException)
            {
                failed = true;
                track.ProviderFailurePending = true;
                diagnosis.Add(track.Path, source, ex is OperationCanceledException ? "Zeitgrenze der Recherche erreicht; vorhandene Angaben bleiben erhalten." : ex.Message);
                return [];
            }
        }
        var audioTask = Safe("AcoustID", () => LookupAudioAsync(track, stop.Token));
        var textTask = Safe("MusicBrainz", () => query.Title.Length + query.Artist.Length == 0
            ? Task.FromResult(new List<Recording>())
            : musicBrainz.Search(query.Title, query.Artist, query.Seconds, stop.Token,
                retryTransient: refreshMetadata, refresh: refreshMetadata, status: status));
        // Beide Aufgaben werden auch bei Abbruch beobachtet und abgeschlossen.
        List<Recording> audio;
        try { audio = await audioTask.ConfigureAwait(false); }
        catch { stop.Cancel(); try { await textTask.ConfigureAwait(false); } catch (OperationCanceledException) { } throw; }
        var selected = AudioCandidateMatching.Select(query, audio);
        var details = new List<Recording>();
        if (selected is not null)
        {
            // Die konkrete Recording-ID aus dem Klangabgleich wird zuerst aufgelöst.
            details = await Safe("MusicBrainz-Aufnahme", async () =>
            {
                var detail = await musicBrainz.GetRecording(selected.Id, stop.Token, retryTransient: false, refresh: refreshMetadata).ConfigureAwait(false);
                return [detail with { AudioScore = selected.AudioScore, AcoustId = selected.AcoustId,
                    ArtistIds = selected.ArtistIds, Isrcs = selected.Isrcs, AudioRecordingAmbiguous = selected.AudioRecordingAmbiguous }];
            }).ConfigureAwait(false);
        }
        var records = await textTask.ConfigureAwait(false);
        if (selected is null && !records.Any(record => AutomaticRecognition.CanUseSpellingCandidate(query, record)) && !stop.IsCancellationRequested)
            records.AddRange(await Safe("MusicBrainz-Suche", () => musicBrainz.SearchFocused(query.Title, query.Artist,
                stop.Token, status, retryTransient: false, refresh: refreshMetadata)).ConfigureAwait(false));
        if (selected is null)
        {
            var matches = records.Where(record => record.Source == "MusicBrainz" && AutomaticRecognition.CanUseSpellingCandidate(query, record))
                .GroupBy(RecordingEvidence.NameKey).ToArray();
            if (matches.Length == 1) selected = matches[0].OrderBy(record => Math.Abs(track.Seconds - record.Seconds)).ThenByDescending(record => record.Score).First();
        }
        if (selected is null)
        {
            token.ThrowIfCancellationRequested();
            track.MetadataLookupStatus = failed ? "Recherche vorübergehend nicht vollständig verfügbar. Vorhandene Angaben bleiben erhalten."
                : "Kein sicher passender Treffer. Titel, Interpret und Fassung prüfen.";
            track.Refresh(); return;
        }
        if (details.Count == 0 && selected.Source == "MusicBrainz" && !stop.IsCancellationRequested)
            details = await Safe("MusicBrainz-Aufnahme", async () =>
                [await musicBrainz.GetRecording(selected.Id, stop.Token, retryTransient: false, refresh: refreshMetadata).ConfigureAwait(false)]).ConfigureAwait(false);
        bool missing = track.Title.Length == 0 || track.Artist.Length == 0;
        if (missing) AutomaticRecognition.ApplyMissingNames(track, selected);
        AutomaticRecognition.ApplyVerifiedSpelling(track, selected);
        track.RecognizedRecording = selected;
        track.ConfirmedRecording = selected;
        track.NameVerificationPending = false;
        var fieldRecords = details.Concat(records)
            .Where(record => record.Source == "MusicBrainz" && MetadataMatching.Fits(track, record));
        if (audio.Count > 0)
        {
            var bound = audio.Where(record => AudioCandidateMatching.Fits(track, record)).Select(record => record.Id).ToHashSet();
            fieldRecords = fieldRecords.Where(record => bound.Contains(record.Id));
        }
        RecordingEvidence.ApplyFields(track, fieldRecords.ToArray(), diagnosis);
        token.ThrowIfCancellationRequested();
        track.MetadataLookupStatus = selected.Source + " · " + track.MetadataStatus
            + (failed ? " · Recherche teilweise nicht verfügbar" : "");
        track.Refresh();
    }

    // Die Klangsuche läuft ausschließlich über den zentralen authentifizierten
    // AcoustID-Zugang. Ohne diesen Zugang findet keine Audiosuche statt.
    async Task<List<Recording>> LookupAudioAsync(Track track, CancellationToken token)
    {
        if (audioLookup is null) return [];
        string? key = RecognitionCache.FileKey(track);
        if (RecognitionCache.Current.Audio(key) is { } cached) return cached;
        var result = await audioLookup(track, token, null).ConfigureAwait(false);
        RecognitionCache.Current.RememberAudio(key, result);
        return result;
    }
}
