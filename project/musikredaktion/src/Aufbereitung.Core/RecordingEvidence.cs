namespace Aufbereitung;

internal static class RecordingEvidence
{
    internal static string NameKey(Recording record) => MetadataMatching.TitleKey(record.Title) + "|"
        + string.Join("|", Recognition.Credits(record.Artist).Select(Recognition.Key).Order());

    internal static void ApplyFields(Track track, Recording[] records, RunDiagnostics diagnosis)
    {
        if (track.GenreSource != "Manuell" && track.Genres.Length == 0 && GenreEnrichment.Best(track, records) is { } genre)
        { track.Genres = GenreEnrichment.Normalize(genre.Genres); track.GenreSource = genre.Source; track.Completed = false; }
        var years = records.Where(record => ReleaseYearMetadata.ReliableMusicBrainzYear(track, record) is not null)
            .GroupBy(record => ReleaseYearMetadata.ParseDate(record.ReleaseDate)).ToArray();
        // Unterschiedliche mögliche Aufnahmejahre sind keine Abstimmung.
        if (years.Length == 1)
            ReleaseYearMetadata.ApplyOnline(track, years[0].OrderBy(record => Math.Abs(track.Seconds - record.Seconds)).First()
                with { AudioRecordingAmbiguous = false }, diagnosis);
        else if (years.Length > 1) diagnosis.Add(track.Path, "MusicBrainz-Jahr", "Mehrdeutige Aufnahmejahre bleiben zur Prüfung offen.");
    }
}
