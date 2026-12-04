using System.ComponentModel;
using System.Runtime.CompilerServices;

namespace Aufbereitung;

public sealed partial class Track
{
    public string Path { get; set; } = "";
    public string OriginalTitle { get; set; } = "";
    public string OriginalArtist { get; set; } = "";
    public string IdentificationTitle { get; set; } = "";
    public string IdentificationArtist { get; set; } = "";
    public string IdentificationFileName { get; set; } = "";
    internal string ResetIdentificationTitle { get; set; } = "";
    internal string ResetIdentificationArtist { get; set; } = "";
    internal string ResetIdentificationFileName { get; set; } = "";
    public string OriginalHash { get; set; } = "";
    public double Seconds { get; set; }
    public int SampleRate { get; set; }
    public int Channels { get; set; }
    public bool HadCover { get; set; }
    internal void ReplaceScanStateFrom(Track scanned)
    {
        // Ein neuer Dateistand erneuert technische Daten und unbehandelte
        // Felder. Der offene manuelle Entwurf bleibt je Feld führend.
        bool draft = Manual && !Completed;
        var edits = (Title, Artist, Genres: Genres.ToArray(), GenreSource, ReleaseYear, ReleaseYearSource,
            ReleaseYearConfirmed, UnverifiedTaggedYear);
        bool titleEdited = draft && TitleEdited, artistEdited = draft && ArtistEdited;
        bool genreEdited = draft && GenreSource == "Manuell", yearEdited = draft && (YearEdited || ReleaseYearSource == YearSource.Manual);
        Path = scanned.Path; OriginalTitle = scanned.OriginalTitle; OriginalArtist = scanned.OriginalArtist;
        IdentificationTitle = scanned.IdentificationTitle; IdentificationArtist = scanned.IdentificationArtist;
        IdentificationFileName = scanned.IdentificationFileName; ConfirmedRecording = scanned.ConfirmedRecording;
        ReviewRecording = scanned.ReviewRecording;
        MetadataReviewed = scanned.MetadataReviewed;
        PendingManualOverride = scanned.PendingManualOverride; SelectionTouched = scanned.SelectionTouched;
        OnlinePending = scanned.OnlinePending; OnlineChecking = scanned.OnlineChecking; OnlineRetryPending = scanned.OnlineRetryPending;
        RecognitionRetryPending = scanned.RecognitionRetryPending;
        AssessmentPending = scanned.AssessmentPending; AssessmentDeferred = scanned.AssessmentDeferred; AssessmentResetPending = scanned.AssessmentResetPending;
        ResetIdentificationTitle = scanned.ResetIdentificationTitle; ResetIdentificationArtist = scanned.ResetIdentificationArtist;
        ResetIdentificationFileName = scanned.ResetIdentificationFileName;
        Genres = scanned.Genres.ToArray(); GenreSource = scanned.GenreSource; ReleaseYear = scanned.ReleaseYear;
        ReleaseYearSource = scanned.ReleaseYearSource; ReleaseYearConfirmed = scanned.ReleaseYearConfirmed; UnverifiedTaggedYear =
            scanned.UnverifiedTaggedYear; RecognizedRecording = scanned.RecognizedRecording;
        AppliedState = scanned.AppliedState; OriginalHash = scanned.OriginalHash;
        Seconds = scanned.Seconds; SampleRate = scanned.SampleRate; Channels = scanned.Channels; HadCover = scanned.HadCover;
        ProviderFailurePending = scanned.ProviderFailurePending;
        Completed = scanned.Completed; GainAlreadyApplied = scanned.GainAlreadyApplied; Manual = scanned.Manual;
        Failed = scanned.Failed; TransientFailure = scanned.TransientFailure; Ready = scanned.Ready; SpellingPending = scanned.SpellingPending;
        NeedsRecognitionReview = scanned.NeedsRecognitionReview; SpellingOriginalTitle = scanned.SpellingOriginalTitle;
        SpellingOriginalArtist = scanned.SpellingOriginalArtist; Reason = scanned.Reason;
        PreserveOriginalTags = scanned.PreserveOriginalTags; Outcome = scanned.Outcome; LastFailure = scanned.LastFailure; AudioWarnings =
            scanned.AudioWarnings;
        Title = scanned.Title; Artist = scanned.Artist; Use = scanned.Use;
        TitleEdited = titleEdited || scanned.TitleEdited; ArtistEdited = artistEdited || scanned.ArtistEdited;
        YearEdited = yearEdited || scanned.YearEdited;
        if (titleEdited) Title = edits.Title;
        if (artistEdited) Artist = edits.Artist;
        if (genreEdited) { Genres = edits.Genres; GenreSource = edits.GenreSource; }
        if (yearEdited)
        {
            ReleaseYear = edits.ReleaseYear; ReleaseYearSource = edits.ReleaseYearSource;
            ReleaseYearConfirmed = edits.ReleaseYearConfirmed; UnverifiedTaggedYear = edits.UnverifiedTaggedYear;
        }
        if (titleEdited || artistEdited) NamesEdited();
        if (genreEdited || yearEdited) { Manual = true; MetadataReviewed = false; Completed = false; }
        Refresh();
    }
}
