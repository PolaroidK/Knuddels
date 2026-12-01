using System.Text.RegularExpressions;

namespace Aufbereitung;

// Namen, Mitwirkende und Fassung gemeinsam prüfen; Suchrang allein ist kein Beleg.
internal static class MetadataMatching
{
    internal static string TitleKey(string title)
    {
        // Ein ausgeschriebener Liedtitel darf einen längeren lyrischen Untertitel haben.
        // Fassungsangaben und unbekannte kurze Klammerzusätze bleiben Teil der Identität.
        string value = Regex.Replace(title, @"\s*[\(\[]((?:who|what|where|when|why|how|if)\s+[^\)\]]+)[\)\]]\s*$", "",
            RegexOptions.IgnoreCase | RegexOptions.CultureInvariant);
        return Recognition.Key(value);
    }

    // Der angezeigte Titel trägt keine Ausgabeangaben mehr. Für die Zuordnung zählt
    // weiterhin der ursprüngliche Titel, damit verschiedene Aufnahmen getrennt bleiben.
    internal static string IdentityTitle(Track track)
    {
        if (track.TitleEdited) return track.Title;
        foreach (string original in new[] { track.IdentificationTitle, track.OriginalTitle })
            if (!string.IsNullOrWhiteSpace(original) && TitleKey(original) != TitleKey(track.Title)
                && TitleKey(Recognition.TitleForOutput(original)) == TitleKey(track.Title)) return original;
        return track.Title;
    }

    static readonly string[][] NumberWords =
    [
        ["null", "eins", "zwei", "drei", "vier", "fünf", "sechs", "sieben", "acht", "neun", "zehn", "elf", "zwölf"],
        ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve"]
    ];
    // „1“ und „Eins“ bezeichnen denselben Titel; die belegte Schreibweise liefert der Treffer.
    // Die Sprachen bleiben getrennt, damit „One“ nicht mit „Eins“ zusammenfällt.
    internal static bool SameTitle(string left, string right)
    {
        string key = TitleKey(left);
        if (key.Length == 0) return false;
        if (key == TitleKey(right)) return true;
        return NumberWords.Any(words =>
        {
            string Digits(string text) => TitleKey(Regex.Replace(text, @"[\p{L}\p{Nd}]+", m =>
            { int index = Array.IndexOf(words, m.Value.ToLowerInvariant()); return index < 0 ? m.Value : index.ToString(System.Globalization.CultureInfo.InvariantCulture); }));
            return Digits(left) == Digits(right);
        });
    }

    static bool Near(string current, string candidate, int minimumLength) =>
        RecordingMatcher.Similarity(current, candidate) >= .97 ||
        Math.Min(Recognition.Key(current).Length, Recognition.Key(candidate).Length) >= minimumLength &&
        RecordingMatcher.Similarity(current, candidate) >= 1 - 1.0 / Math.Max(Recognition.Key(current).Length, Recognition.Key(candidate).Length) - .000001;

    internal static bool SameCredits(string current, string candidate)
    {
        var left = Recognition.Credits(current); var right = Recognition.Credits(candidate);
        return left.Length > 0 && left.Length == right.Length && left.All(name => right.Any(other => Near(name, other, 6)))
            && right.All(name => left.Any(other => Near(name, other, 6)));
    }

    static bool Names(string title, string artist, Recording record)
    {
        bool exactArtist = Recognition.Credits(artist).Select(Recognition.Key).Order().SequenceEqual(
            Recognition.Credits(record.Artist).Select(Recognition.Key).Order());
        bool exactTitle = SameTitle(title, record.Title);
        return SameCredits(artist, record.Artist) && (exactTitle || exactArtist && Near(title, record.Title, 8));
    }

    internal static Track? Orientation(Track track, Recording record)
    {
        if (Names(IdentityTitle(track), track.Artist, record)) return track;
        if (!Names(track.Artist, track.Title, record)) return null;
        return new Track { Path = track.Path, Title = track.Artist, Artist = track.Title,
            OriginalTitle = track.Artist, OriginalArtist = track.Title, Seconds = track.Seconds };
    }

    internal static bool Plausible(Track track, Recording record)
    {
        var oriented = Orientation(track, record);
        return oriented is not null && double.IsFinite(track.Seconds) && double.IsFinite(record.Seconds)
            && track.Seconds > 0 && record.Seconds > 0 && Math.Abs(track.Seconds - record.Seconds) <= Math.Max(3, Math.Min(15, track.Seconds * .05))
            && RecordingMatcher.VersionConflictReason(record, oriented) is null;
    }

    internal static bool Fits(Track track, Recording record) => Plausible(track, record) &&
        (Math.Abs(track.Seconds - record.Seconds) <= Math.Max(3, track.Seconds * .02) || record.MetadataSources.Distinct().Count() >= 2);

    internal static List<Recording> Corroborate(IEnumerable<Recording> records)
    {
        var all = records.ToArray();
        return all.Select(record =>
        {
            var peers = all.Where(other => other.Source != record.Source && TitleKey(other.Title) == TitleKey(record.Title)
                && SameCredits(record.Artist, other.Artist) && Math.Abs(record.Seconds - other.Seconds) <= 3
                && ReleaseYearMetadata.ParseDate(record.ReleaseDate) is int year && ReleaseYearMetadata.ParseDate(other.ReleaseDate) == year
                && RecordingMatcher.VersionsMatch(record.Title + " " + record.Disambiguation, other.Title + " " + other.Disambiguation)).ToArray();
            return record with { MetadataSources = peers.Length == 0 ? [] : peers.Select(other => other.Source).Append(record.Source).Distinct().ToArray() };
        }).ToList();
    }
}
