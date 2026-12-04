namespace Aufbereitung;

// Ein Klangtreffer ist kein Beleg für die erste beliebige verknüpfte Aufnahme.
// Namen, Fassung und Dauer bleiben auch bei hohem AcoustID-Score erforderlich.
internal static class AudioCandidateMatching
{
    static bool NearTitle(string current, string candidate)
    {
        string left = MetadataMatching.TitleKey(current), right = MetadataMatching.TitleKey(candidate);
        if (MetadataMatching.SameTitle(current, candidate)) return true;
        if (left.Length < 6 || left.Length != right.Length) return false;
        int first = 0; while (first < left.Length && left[first] == right[first]) first++;
        return first + 1 < left.Length && left[first] == right[first + 1] && left[first + 1] == right[first]
            && left.AsSpan(first + 2).SequenceEqual(right.AsSpan(first + 2));
    }
    internal static bool Fits(Track track, Recording record)
    {
        if (record.AudioScore < .90 || !double.IsFinite(record.AudioScore) || !Guid.TryParse(record.Id, out _)
            || !double.IsFinite(record.Seconds) || !double.IsFinite(track.Seconds) || record.Seconds <= 0 || track.Seconds <= 0
            || Math.Abs(track.Seconds - record.Seconds) > Math.Max(3, Math.Min(8, track.Seconds * .02))) return false;
        bool Names(string title, string artist) => (title.Length == 0 || NearTitle(title, record.Title))
            && (artist.Length == 0 || MetadataMatching.SameCredits(artist, record.Artist));
        bool normal = Names(MetadataMatching.IdentityTitle(track), track.Artist), swapped = Names(track.Artist, track.Title);
        if (!normal && !swapped) return false;
        var oriented = swapped && !normal ? new Track { Title = track.Artist, Artist = track.Title,
            OriginalTitle = track.OriginalArtist, OriginalArtist = track.OriginalTitle, Seconds = track.Seconds } : track;
        return RecordingMatcher.VersionConflictReason(record, oriented) is null;
    }
    internal static Recording? Select(Track track, IEnumerable<Recording> candidates)
    {
        var groups = candidates.Where(record => Fits(track, record)).GroupBy(record => MetadataMatching.TitleKey(record.Title) + "|"
            + string.Join("|", Recognition.Credits(record.Artist).Select(Recognition.Key).Order())).ToArray();
        if (groups.Length != 1) return null;
        var recordings = groups[0].DistinctBy(record => record.Id).ToArray();
        return recordings.OrderBy(record => Math.Abs(track.Seconds - record.Seconds)).ThenByDescending(record => record.AudioScore)
            .First() with { AudioRecordingAmbiguous = recordings.Length > 1 };
    }
}
