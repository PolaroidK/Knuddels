namespace Aufbereitung;

public static class AutomaticRecognition
{
    internal static bool HasSpellingEvidence(Recording record) => record.SourceChecksComplete &&
        Guid.TryParse(record.Id, out _) && (record.Source == "MusicBrainz" || record.Source == "AcoustID" && record.AudioScore >= .90);

    internal static bool CanUseSpellingCandidate(Track track, Recording record)
    {
        return HasSpellingEvidence(record) && (MetadataMatching.Fits(track, record) || AudioCandidateMatching.Fits(track, record));
    }

    internal static bool ApplyVerifiedSpelling(Track track, Recording? record)
    {
        if (record == null || !CanUseSpellingCandidate(track, record)) return false;
        string title = track.TitleEdited ? track.Title : Recognition.TitleForOutput(record.Title);
        // Der Treffer berichtigt die Schreibweise, ergänzt aber keine Klammerzusätze.
        if (!track.TitleEdited && Recognition.RemoveTrailingBrackets(title) is { Length: > 0 } plain
            && Recognition.Equal(plain, track.Title)) title = plain;
        string artist = track.ArtistEdited ? track.Artist : Recognition.ArtistForOutput(record.Artist);
        if (title.Length == 0 || artist.Length == 0 || track.Title == title && track.Artist == artist) return false;
        track.Title = title; track.Artist = artist; track.Completed = false; track.ConfirmedRecording = record;
        track.Reason = "Schreibweise aus dem passend zugeordneten " + record.Source + "-Treffer übernommen.";
        track.Refresh(); return true;
    }

    internal static void ApplyMissingNames(Track track, Recording record)
    {
        if (!track.TitleEdited && track.Title.Length == 0) track.Title = Recognition.TitleForOutput(record.Title);
        if (!track.ArtistEdited && track.Artist.Length == 0) track.Artist = Recognition.ArtistForOutput(record.Artist);
        bool complete = track.Title.Length > 0 && track.Artist.Length > 0;
        track.PreserveOriginalTags = track.NeedsRecognitionReview = !complete;
        track.Ready = complete; track.AssessmentPending = false; track.SpellingPending = false;
        if (complete) { track.RecognizedRecording = track.ConfirmedRecording = record; track.Reason = "Fehlende Namen passend ergänzt."; }
        track.Refresh();
    }

}
