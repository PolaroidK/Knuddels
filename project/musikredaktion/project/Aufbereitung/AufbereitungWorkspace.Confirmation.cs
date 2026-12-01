namespace Aufbereitung;

public sealed partial class AufbereitungWorkspace
{
    public Task ConfirmMetadataAsync(Track track) => PerformAsync(async token =>
    {
        await ResolveTrackPathsAsync([track], token);
        await ConfirmTrackAsync(track, new CleaningBatch { Paths = Locations }, token, flush: true);
        await Task.Run(() => Locations?.Save(), token);
        Status = "Angaben bestätigt. Sie werden mit dem gemeinsamen Bestand abgeglichen.";
    }, "Geprüfte Angaben werden gespeichert …");

    public Task ConfirmMetadataAsync(IEnumerable<Track> tracks)
    {
        var selected = tracks.Distinct().ToArray();
        return PerformAsync(async token =>
        {
            await ResolveTrackPathsAsync(selected, token);
            var batch = new CleaningBatch { Paths = Locations };
            batch.ProtectedPaths.UnionWith(selected.Select(track => Path.GetFullPath(track.Path)));
            int done = 0, errors = 0;
            var diagnosis = new RunDiagnostics();
            try
            {
                foreach (var track in selected)
                {
                    token.ThrowIfCancellationRequested();
                    Status = $"{done + errors} von {selected.Length} bearbeitet · Angaben bestätigen …";
                    try { await ConfirmTrackAsync(track, batch, token, flush: false); done++; }
                    catch (OperationCanceledException) when (token.IsCancellationRequested) { throw; }
                    catch (Exception ex)
                    {
                        errors++;
                        if (ex is IOException or UnauthorizedAccessException) track.RecordFailure(ex);
                        track.Reason = "Bestätigung nicht möglich: " + ex.Message;
                        track.Refresh(); diagnosis.Add(track.Path, "Bestätigen", ex.Message);
                    }
                    // Die Oberfläche bleibt auch bei sehr kurzen Titeltransaktionen bedienbar.
                    await Task.Yield();
                }
                Status = $"{done} von {selected.Length} bestätigt" + (errors > 0 ? $" · {errors} nicht bestätigt; Ursache beim Titel." : ".");
            }
            finally
            {
                // Remember schreibt jede Bestätigung sofort dauerhaft ins Journal.
                // Den vollständigen Index einmal bündeln, statt ihn 469-mal neu zu schreiben.
                await Task.Run(() => { ProcessingCache.Current.Save(); Locations?.Save(); diagnosis.Save(); });
            }
        }, $"{selected.Length} ausgewählte Titel werden bestätigt …");
    }

    async Task ConfirmTrackAsync(Track track, CleaningBatch batch, CancellationToken token, bool flush)
    {
        if (string.IsNullOrWhiteSpace(track.Title) || string.IsNullOrWhiteSpace(track.Artist))
            throw new InvalidOperationException("Bitte Titel und Interpret angeben. Jahr und Genre dürfen offen bleiben.");
        track.MetadataReviewed = false;
        track.Completed = false;
        track.Manual = true;
        track.TitleEdited = track.ArtistEdited = track.YearEdited = true;
        track.GenreSource = "Manuell";
        if (track.ReleaseYearConfirmed && track.ReleaseYear is not null) track.ReleaseYearSource = YearSource.Manual;
        track.NameVerificationPending = track.NeedsRecognitionReview = track.PreserveOriginalTags = false;
        track.MetadataLookupStatus = "Angaben von dir geprüft und bestätigt.";
        try
        {
            await Cleaner.ApplyAsync(track, batch, true, null, token);
            if (track.Outcome is not { Tags.Successful: true, Storage.Successful: true } || track.Outcome.Rename.State == "Fehler")
                throw new IOException("Die bestätigten Angaben konnten nicht vollständig gespeichert werden.");
            var stamp = ProcessingStamp.From(track, track.OriginalHash, track.GainAlreadyApplied) with { MetadataReviewed = true };
            await Task.Run(() => { ProcessingCache.Current.Remember(stamp); if (flush) ProcessingCache.Current.Save(); }, token);
            track.AppliedState = stamp; track.Completed = track.MetadataReviewed = true;
            track.ConfirmationSelected = false;
            explicitlyAdded.Remove(track);
            MetadataConfirmed?.Invoke(track.Path);
        }
        catch { track.MetadataReviewed = false; throw; }
        finally { track.Refresh(); }
    }
}
