using System.ComponentModel;
using System.Runtime.CompilerServices;

namespace Aufbereitung;

public sealed partial class Track
{
    public bool Recycled { get; internal set; }
    bool confirmationSelected;
    public bool ConfirmationSelected
    {
        get => confirmationSelected;
        set { if (confirmationSelected == value) return; confirmationSelected = value; Changed(); }
    }
    public bool MetadataReviewed { get; set; }
    public Recording? ConfirmedRecording { get; set; }
    public Recording? ReviewRecording { get; set; }
    public bool PendingManualOverride { get; set; }
    public bool SelectionTouched { get; set; }
    public bool OnlinePending { get; set; }
    public bool OnlineChecking { get; set; }
    public bool OnlineRetryPending { get; set; }
    public bool RecognitionRetryPending { get; set; }
    internal bool ProviderFailurePending { get; set; }
    public bool AssessmentPending { get; set; }
    public bool AssessmentDeferred { get; set; }
    internal bool AssessmentResetPending { get; set; }
    string[] genres = [];
    public string[] Genres { get => genres; set { string previous = genres.FirstOrDefault() ?? ""; genres = value ?? [];
        if (!string.Equals(previous, genres.FirstOrDefault() ?? "", StringComparison.Ordinal)) Subgenre = "";
        Changed(nameof(Genre)); Changed(nameof(GenreSelection)); Changed(nameof(GenreDisplay)); Changed(nameof(MetadataStatus));
        Changed(nameof(NeedsMetadataReview)); Changed(nameof(State)); Changed(nameof(CanPrepare)); Changed(nameof(CanApply)); } }
    string subgenre = "";
    public string Subgenre { get => subgenre; set { subgenre = value ?? ""; Changed(); Changed(nameof(GenreSelection)); } }
    public string GenreSelection
    {
        get => Genre;
        set
        {
            if (value == Genre) return;
            if (!GenreEnrichment.TryParseSelection(value ?? "", out string genre, out _)) return;
            string[] one = GenreEnrichment.One([genre]);
            if (!Genres.SequenceEqual(one) || Subgenre.Length > 0)
            {
                Genres = one; Subgenre = ""; GenreSource = "Manuell"; Manual = true; MetadataReviewed = false;
                Completed = false; Refresh();
            }
        }
    }
    public string GenreSource { get; set; } = "";
    public bool NameVerificationPending { get; set; }
    string metadataLookupStatus = "";
    public string MetadataLookupStatus
    {
        get => metadataLookupStatus;
        set { metadataLookupStatus = value; Changed(); }
    }
    public string GenreDisplay => Genre.Length == 0 ? "Fehlt" : Genre;
    public bool NeedsMetadataReview => !MetadataReviewed && (Genre.Length == 0 || WritableYear == null);
    public string MetadataStatus => (Genre.Length == 0, WritableYear == null) switch
    {
        (true, true) => "Genre und Jahr fehlen",
        (true, false) => "Genre fehlt",
        (false, true) => "Jahr fehlt",
        _ => "Metadaten vollständig",
    };
    int? releaseYear;
    public int? ReleaseYear { get => releaseYear; set { releaseYear = ReleaseYearMetadata.ValidStoredYear(value); Changed(); Changed(nameof(YearDisplay));
        Changed(nameof(YearSelection)); Changed(nameof(DecadeDisplay)); Changed(nameof(NeedsReview)); Changed(nameof(State)); } }
    public YearSource ReleaseYearSource { get; set; }
    bool releaseYearConfirmed;
    public bool ReleaseYearConfirmed { get => releaseYearConfirmed; set { releaseYearConfirmed = value; Changed(); Changed(nameof(YearDisplay));
        Changed(nameof(YearSelection)); Changed(nameof(DecadeDisplay)); } }
    public int? UnverifiedTaggedYear { get; set; }
    public string YearDisplay => ReleaseYearMetadata.Describe(this);
    public int? YearSelection
    {
        get => ReleaseYearMetadata.WritableYear(this);
        set => ReleaseYearMetadata.SelectManualYear(this, value);
    }
    internal Recording? RecognizedRecording { get; set; }
    public int? Decade => ReleaseYearMetadata.WritableYear(this);
    public int? WritableYear => ReleaseYearMetadata.WritableYear(this);
    internal bool HasManualDecade => ReleaseYearConfirmed && ReleaseYear != null && ReleaseYearSource == YearSource.Manual;
    public string DecadeDisplay
    {
        get => ReleaseYearMetadata.Display(this);
        set => ReleaseYearMetadata.SelectManual(this, value);
    }
    public bool PreserveOriginalTags { get; set; }
    public bool Manual { get; set; }
    internal bool TitleEdited { get; set; }
    internal bool ArtistEdited { get; set; }
    internal bool YearEdited { get; set; }
    public string TitleSelection
    {
        get => Title;
        set { if (value == Title) return; Title = value; TitleEdited = true; NamesEdited(); }
    }
    public string ArtistSelection
    {
        get => Artist;
        set { if (value == Artist) return; Artist = value; ArtistEdited = true; NamesEdited(); }
    }
    void NamesEdited()
    {
        Manual = true; MetadataReviewed = false; Completed = false;
        NeedsRecognitionReview = PreserveOriginalTags = string.IsNullOrWhiteSpace(Title) || string.IsNullOrWhiteSpace(Artist);
        Ready = !NeedsRecognitionReview;
        NameVerificationPending = !Ready;
        Refresh();
    }
    public bool Ready { get; set; }
    public bool SpellingPending { get; set; }
    public bool NeedsRecognitionReview { get; set; }
    public string SpellingOriginalTitle { get; set; } = "";
    public string SpellingOriginalArtist { get; set; } = "";
    private string title = "", artist = "";
    private bool use;
    public bool Use { get => use; set { use = value; Changed(); } }
    public bool TitleMissing => string.IsNullOrWhiteSpace(Title);
    public bool ArtistMissing => string.IsNullOrWhiteSpace(Artist);
    public string Title { get => title; set { title = value ?? ""; Changed(); Changed(nameof(TitleMissing)); Changed(nameof(TitleSelection)); Changed(nameof(TargetName)); } }
    public string Artist { get => artist; set { artist = value ?? ""; Changed(); Changed(nameof(ArtistMissing)); Changed(nameof(ArtistSelection)); Changed(nameof(TargetName)); } }
    public string SourceName => System.IO.Path.GetFileName(Path);
    public string Genre
    {
        get => string.Join("; ", Genres);
        set
        {
            if (value == Genre) return;
            var one = GenreEnrichment.One([value ?? ""]);
            if (!Genres.SequenceEqual(one))
            { Genres = one; GenreSource = "Manuell"; Manual = true; MetadataReviewed = false; Completed = false; Refresh(); }
            if (one.Length == 0 || one[0] != SubgenreParent(Subgenre)) Subgenre = "";
        }
    }
    static string SubgenreParent(string value) => GenreEnrichment.SubgenresByGenre.FirstOrDefault(pair => pair.Value.Contains(value, StringComparer.Ordinal)).Key ?? "";
    public string TargetName => Cleaner.MakeName(Title, Artist, System.IO.Path.GetExtension(Path));
}
