namespace Aufbereitung;

public enum PreparationReviewGroup { All, NamesAndVersion, MissingMetadata, MissingNames, ProcessingErrors }
public sealed record PreparationReviewChoice(PreparationReviewGroup Group, string Label);

public static class PreparationReviewGroups
{
    public static IReadOnlyList<PreparationReviewChoice> Choices { get; } = Array.AsReadOnly(new[] {
        new PreparationReviewChoice(PreparationReviewGroup.All, "Alle offenen Titel"),
        new PreparationReviewChoice(PreparationReviewGroup.NamesAndVersion, "Namen/Fassung – sonst vollständig"),
        new PreparationReviewChoice(PreparationReviewGroup.MissingMetadata, "Genre oder Jahr fehlen"),
        new PreparationReviewChoice(PreparationReviewGroup.MissingNames, "Titel oder Interpret fehlen"),
        new PreparationReviewChoice(PreparationReviewGroup.ProcessingErrors, "Verarbeitungsfehler")
    });
    public static bool Matches(Track track, PreparationReviewGroup group)
    {
        if (group == PreparationReviewGroup.All) return true;
        bool failed = track.Failed || track.TransientFailure || track.Outcome is { Tags.State: "Fehler" } or { Gain.State: "Fehler" }
            or { Rename.State: "Fehler" } or { Storage.State: "Fehler" };
        if (failed) return group == PreparationReviewGroup.ProcessingErrors;
        if (string.IsNullOrWhiteSpace(track.Title) || string.IsNullOrWhiteSpace(track.Artist))
            return group == PreparationReviewGroup.MissingNames;
        if (track.Genres.Length == 0 || track.WritableYear is null) return group == PreparationReviewGroup.MissingMetadata;
        return group == PreparationReviewGroup.NamesAndVersion && track.NeedsReview;
    }
}
