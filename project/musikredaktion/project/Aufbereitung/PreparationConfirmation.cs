namespace Aufbereitung;

internal static class PreparationConfirmation
{
    // Nur der vollständig erledigte Status „Fertig“ ersetzt die Einzelbestätigung.
    // Fehlende Angaben, offene Namensprüfungen und fehlgeschlagene Teilschritte bleiben offen.
    internal static bool TryConfirmCompleted(Track track)
    {
        if (track.MetadataReviewed || !track.Completed || track.NeedsReview || track.TransientFailure ||
            track.NeedsMetadataReview || track.Outcome is { Tags.State: "Fehler" } or { Gain.State: "Fehler" } or
                { Rename.State: "Fehler" } or { Storage.State: "Fehler" } ||
            track.AppliedState is not { } applied || !applied.Hash.Equals(track.OriginalHash, StringComparison.OrdinalIgnoreCase))
            return false;

        var confirmed = applied with { MetadataReviewed = true };
        // Erst dauerhaft schreiben, danach die Bestätigung in Oberfläche und Abgleich anbieten.
        Persistence.Try(track, () =>
        {
            ProcessingCache.Current.Remember(confirmed);
            track.AppliedState = confirmed;
            track.MetadataReviewed = true;
        });
        return track.MetadataReviewed;
    }
}
