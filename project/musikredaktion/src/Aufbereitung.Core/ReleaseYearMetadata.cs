using System.Globalization;
using System.Text.RegularExpressions;

namespace Aufbereitung;

public enum YearSource { None, Mp3Tag, MusicBrainz, Manual, AppleMusic, Deezer }

internal static class ReleaseYearMetadata
{
    // Texte bleiben ausschließlich an der Grenze zu alten Cache- und Journalformaten.
    internal static YearSource ParseSource(string? value)
    {
        if (string.IsNullOrWhiteSpace(value) || value.Contains("ungeprüft", StringComparison.OrdinalIgnoreCase)) return YearSource.None;
        if (value.StartsWith("MP3", StringComparison.OrdinalIgnoreCase)) return YearSource.Mp3Tag;
        if (value.StartsWith("MusicBrainz", StringComparison.OrdinalIgnoreCase)) return YearSource.MusicBrainz;
        if (value.StartsWith("Apple Music", StringComparison.OrdinalIgnoreCase)) return YearSource.AppleMusic;
        if (value.StartsWith("Deezer", StringComparison.OrdinalIgnoreCase)) return YearSource.Deezer;
        if (value.StartsWith("Manuell", StringComparison.OrdinalIgnoreCase)) return YearSource.Manual;
        return Enum.TryParse<YearSource>(value, out var source) && Enum.IsDefined(source) ? source : YearSource.None;
    }
    internal static string StoredSource(YearSource source) => source switch
    {
        YearSource.Mp3Tag => "MP3-Jahr-Tag",
        YearSource.MusicBrainz => "MusicBrainz · Erstveröffentlichung",
        YearSource.AppleMusic => "Apple Music/iTunes · Veröffentlichung",
        YearSource.Deezer => "Deezer · Veröffentlichung",
        YearSource.Manual => "Manuell · Jahr",
        _ => ""
    };
    internal static int? WritableYear(Track track) => track.ReleaseYearConfirmed
        ? track.ReleaseYearSource == YearSource.Manual ? ValidStoredYear(track.ReleaseYear) : ValidYear(track.ReleaseYear) : null;
    internal static string Display(Track track) => WritableYear(track)?.ToString(CultureInfo.InvariantCulture) ?? "";
    internal static string Describe(Track track) => track.ReleaseYear is int year
        ? track.ReleaseYearConfirmed ? year.ToString(CultureInfo.InvariantCulture) : $"{year} · ungeprüft" : "Unbekannt";

    internal static void ReadTag(Track track, int? year)
    {
        track.UnverifiedTaggedYear = ValidStoredYear(year);
        track.ReleaseYear = ValidStoredYear(year);
        track.ReleaseYearConfirmed = ValidYear(year) != null;
        track.ReleaseYearSource = track.ReleaseYearConfirmed ? YearSource.Mp3Tag : YearSource.None;
    }

    internal static bool ReadStored(Track track, ProcessingStamp stamp)
    {
        track.ReleaseYear = stamp.ReleaseYear;
        track.ReleaseYearSource = ParseSource(stamp.ReleaseYearSource);
        bool legacyDecade = stamp.ReleaseYearSource?.StartsWith("Manuell · Jahrzehnt", StringComparison.OrdinalIgnoreCase) == true;
        if (legacyDecade)
        {
            track.ReleaseYear = null;
            track.ReleaseYearSource = YearSource.None;
            track.ReleaseYearConfirmed = false;
            track.UnverifiedTaggedYear = ValidStoredYear(stamp.UnverifiedTaggedYear);
            return false;
        }
        track.ReleaseYearConfirmed = stamp.ReleaseYearConfirmed || track.ReleaseYearSource is YearSource.MusicBrainz or YearSource.Manual or YearSource.AppleMusic or YearSource.Deezer;
        if (track.ReleaseYearSource != YearSource.Manual && ValidYear(track.ReleaseYear) is null) track.ReleaseYearConfirmed = false;
        track.UnverifiedTaggedYear = stamp.UnverifiedTaggedYear ?? (track.ReleaseYearConfirmed ? null : stamp.ReleaseYear);
        bool recovered = WritableYear(track) == null && ValidStoredYear(track.UnverifiedTaggedYear) != null;
        if (recovered) ReadTag(track, track.UnverifiedTaggedYear);
        return recovered;
    }

    internal static void SelectManual(Track track, string? value)
    {
        if (!TryDecade((value ?? "").Trim(), out int? decade))
            throw new ArgumentException("Bitte eines der 15 Jahrzehnte von 50er bis 2090er auswählen.");
        track.ReleaseYear = decade; track.ReleaseYearConfirmed = decade != null;
        track.YearEdited = true; track.MetadataReviewed = false;
        if (decade == null) track.UnverifiedTaggedYear = null;
        track.ReleaseYearSource = decade != null ? YearSource.Manual : YearSource.None;
        track.Manual = true; track.Completed = false;
        track.Reason = decade != null ? "Jahrzehnt von dir bestätigt. Bereinigen schreibt es ins Jahr-Feld."
            : "Jahrzehnt von dir geleert; die Online-Suche lässt es leer.";
        track.Refresh();
    }

    internal static void SelectManualYear(Track track, int? value)
    {
        if (track.YearSelection != value) track.MetadataReviewed = false;
        int? year = ValidStoredYear(value);
        if (value != null && year == null) return;
        track.ReleaseYear = year;
        track.ReleaseYearConfirmed = year != null;
        track.UnverifiedTaggedYear = null;
        track.ReleaseYearSource = year != null ? YearSource.Manual : YearSource.None;
        track.YearEdited = true;
        track.Manual = true;
        track.Completed = false;
        track.Reason = year != null ? "Jahr bestätigt. Bereinigen schreibt es in den Jahr-Tag."
            : "Jahr von dir geleert; die Online-Suche lässt es leer.";
        track.Refresh();
    }

    internal static void ApplyOnline(Track track, Recording record, RunDiagnostics diagnosis)
    {
        if (record.AudioRecordingAmbiguous || track.YearEdited) return;
        int? year = ReliableMusicBrainzYear(track, record);
        var source = YearSource.MusicBrainz;
        if (year == null) return;
        if (WritableYear(track) == null || track.ReleaseYearSource != YearSource.Manual && year != WritableYear(track))
        {
            if (WritableYear(track) is int previous)
                diagnosis.Add(track.Path, "Jahr-Abgleich", $"Jahr {previous} durch die belegte Erstveröffentlichung {year} der passenden Aufnahme ersetzt.");
            track.ReleaseYear = year; track.ReleaseYearConfirmed = true; track.ReleaseYearSource = source;
            track.Completed = false;
        }
    }
    internal static IReadOnlyList<int> AllowedDecades { get; } = Array.AsReadOnly(Enumerable.Range(195, 15).Select(value => value * 10).ToArray());
    internal static IReadOnlyList<string> AllowedDecadeLabels { get; } = Array.AsReadOnly(AllowedDecades.Select(DecadeLabel).ToArray());
    internal static IReadOnlyList<int?> AllowedYears { get; } = Array.AsReadOnly(new int?[] { null }
        .Concat(Enumerable.Range(1900, 200).Select(year => (int?)year)).ToArray());
    static readonly Regex DateShape = new(@"^(?<year>\d{4})(?:-(?<month>\d{2})(?:-(?<day>\d{2}))?)?$", RegexOptions.CultureInvariant);

    public static int? ValidYear(int? year) => year is >= 1900 && year <= DateTime.Now.Year + 1 ? year : null;
    internal static int? ValidStoredYear(int? year) => year is >= 1900 and <= 2099 ? year : null;
    internal static int? DecadeFor(int? year) => year is >= 1950 and <= 2099 ? year.Value / 10 * 10 : null;
    internal static string DecadeLabel(int decade) => (decade < 2000 ? (decade % 100).ToString("00", CultureInfo.InvariantCulture) : decade.ToString(CultureInfo.InvariantCulture)) + "er";
    internal static bool TryDecade(string value, out int? decade)
    {
        decade = null;
        if (value.Length == 0) return true;
        foreach (int candidate in AllowedDecades)
            if (value.Equals(DecadeLabel(candidate), StringComparison.OrdinalIgnoreCase) || value == candidate.ToString(CultureInfo.InvariantCulture))
            { decade = candidate; return true; }
        return false;
    }

    public static int? ParseDate(string? value)
    {
        if (value == null) return null;
        string text = value.Trim();
        if (text.Length > 10 && text[10] == 'T') text = text[..10];
        var match = DateShape.Match(text);
        if (!match.Success || !int.TryParse(match.Groups["year"].Value, NumberStyles.None, CultureInfo.InvariantCulture, out int year)) return null;
        if (match.Groups["month"].Success && (!int.TryParse(match.Groups["month"].Value, out int month) || month is < 1 or > 12)) return null;
        if (match.Groups["day"].Success && !DateOnly.TryParseExact(text, "yyyy-MM-dd", CultureInfo.InvariantCulture, DateTimeStyles.None, out _)) return null;
        return ValidYear(year);
    }

    public static int? ReliableMusicBrainzYear(Track track, Recording? recording)
    {
        if (recording == null || recording.ReleaseDateSource != "MusicBrainz") return null;
        int? year = ParseDate(recording.ReleaseDate);
        if (year == null || track.Seconds <= 0 || recording.Seconds <= 0 ||
            !double.IsFinite(track.Seconds) || !double.IsFinite(recording.Seconds)) return null;

        string requestedTitle = Recognition.SearchTitle(track.Title, track.Artist);
        double titleSimilarity = MetadataMatching.TitleKey(requestedTitle) == MetadataMatching.TitleKey(recording.Title) ? 1 : RecordingMatcher.Similarity(requestedTitle, recording.Title);
        double artistSimilarity = RecordingMatcher.ArtistSimilarity(track.Artist, recording.Artist);
        double durationDifference = Math.Abs(track.Seconds - recording.Seconds);
        bool exactEnough = titleSimilarity >= .97 && artistSimilarity >= .90 &&
            (durationDifference <= Math.Max(3, track.Seconds * .02) || recording.MetadataSources.Length >= 2 && MetadataMatching.Fits(track, recording)) &&
            RecordingMatcher.VersionsMatch(recording.Title + " " + recording.Disambiguation, RecordingMatcher.VersionHint(track));
        return exactEnough ? year : null;
    }

}
