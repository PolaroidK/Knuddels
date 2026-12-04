using System.Text.RegularExpressions;

namespace Aufbereitung;

public static partial class GenreEnrichment
{
    static string Hint(Track t) => t.Title + " " + t.OriginalTitle + " " + t.SourceName + " " + t.RecognizedRecording?.Title + " " + t.RecognizedRecording?.Disambiguation;
    static string ArtistKey(string name) => Recognition.Key(Regex.Replace(name, @"^the\s+", "", RegexOptions.IgnoreCase));
    public static bool SameArtist(string requested, string candidate) => ArtistKey(requested).Length > 0 && ArtistKey(requested) == ArtistKey(candidate);
    static string[] Artists(string text) => Recognition.Credits(Regex.Replace(text, @"\bfeaturing\b|\s*\+\s*", " & ", RegexOptions.IgnoreCase))
        .Select(ArtistKey).Where(s => s.Length > 0).Distinct(StringComparer.Ordinal).ToArray();
    static string[] Features(string title) => Regex.Matches(title, @"[\(\[]\s*(?:feat\.?|ft\.?|featuring)\s+([^\)\]]+)[\)\]]", RegexOptions.IgnoreCase)
        .SelectMany(m => Artists(m.Groups[1].Value)).Distinct(StringComparer.Ordinal).ToArray();
    static string[] Remixers(string title) => Regex.Matches(title, @"[\(\[]([^\)\]]+?)\s+#?remix\b[^\)\]]*[\)\]]", RegexOptions.IgnoreCase)
        .SelectMany(m => Artists(m.Groups[1].Value)).Where(s => s is not ("radio" or "club" or "original" or "extended" or "single"))
        .Distinct(StringComparer.Ordinal).ToArray();
    public static string SearchSong(Track t) => Regex.Replace(Recognition.SearchTitle(t.Title, t.Artist),
        @"\s+-\s+.*\b(?:album|track)\b.*$", "", RegexOptions.IgnoreCase).Trim();
    static string[] Titles(string title)
    {
        string withoutFeatures = Regex.Replace(title, @"[\(\[]\s*(?:feat\.?|ft\.?|featuring)\s+[^\)\]]+[\)\]]", "", RegexOptions.IgnoreCase);
        string clean = Recognition.Clean(withoutFeatures);
        return new[] { clean, withoutFeatures, Regex.Replace(clean, @"\s+(?:19|20)\d{2}$", "") }
            .Select(t => Regex.Replace(t, @"[\(\)\[\]]", " ")).Select(Recognition.Key).Where(s => s.Length > 0).Distinct(StringComparer.Ordinal).ToArray();
    }
    static bool SameSong(Track t, Recording r)
    {
        if (r.Source is not ("MusicBrainz" or "AcoustID" or "AcoustID + MusicBrainz") || r.Web != null ||
            !double.IsFinite(t.Seconds) || t.Seconds <= 0 || !double.IsFinite(r.Seconds) || r.Seconds <= 0) return false;
        if (!Titles(SearchSong(t)).Intersect(Titles(r.Title), StringComparer.Ordinal).Any()) return false;
        var requested = Artists(t.Artist); var primary = Artists(r.Artist);
        var available = primary.Concat(Features(r.Title)).Concat(Remixers(r.Title)).ToHashSet(StringComparer.Ordinal);
        // Zusätzliche Gäste sind für das Genre zulässig. Vorhandene Mitwirkende
        // müssen weiterhin belegt sein; kein Genre allein vom Originalkünstler.
        return requested.Length > 0 && primary.Length > 0 && requested.Contains(primary[0], StringComparer.Ordinal) && requested.All(available.Contains);
    }
    static bool SameVersion(Track t, Recording r)
    {
        string source = r.Title + " " + r.Disambiguation, requested = Hint(t);
        bool creditedRemix = false;
        string checkedTitle = Regex.Replace(r.Title, @"[\(\[]([^\)\]]*?)\s*(?:#?remix)\b[^\)\]]*[\)\]]", m =>
        {
            if (!Artists(t.Artist).Contains(ArtistKey(m.Groups[1].Value.Trim()), StringComparer.Ordinal)) return m.Value;
            creditedRemix = true; return "";
        }, RegexOptions.IgnoreCase);
        if (!KnownSuffixes(checkedTitle, requested)) return false;
        return Versions.All(v => Version(source, v) == Version(requested, v) || v == "remix" && creditedRemix);
    }
    static bool InferredVersion(Track t, Recording r)
    {
        string source = r.Title + " " + r.Disambiguation, requested = Hint(t);
        // Nur ein zeitlich klar abgegrenzter Remix darf einen entfernten
        // Remixzusatz ersetzen. Karaoke, Cover und Live bleiben geschützt.
        return Version(source, "remix") && !Version(requested, "remix") &&
            KnownSuffixes(Regex.Replace(r.Title, @"[\(\[][^\)\]]*\bremix\b[^\)\]]*[\)\]]", "", RegexOptions.IgnoreCase), requested) &&
            Versions.Where(v => v != "remix").All(v => Version(source, v) == Version(requested, v));
    }
    static bool SongVersion(Track t, Recording r) => SameVersion(t, r) &&
        !Versions.Any(v => Version(Hint(t), v) || Version(r.Title + " " + r.Disambiguation, v));
    public static Recording? Best(Track track, IEnumerable<Recording> records)
    {
        var all = records.Where(r => SameSong(track, r)).DistinctBy(r => r.Id)
            .OrderBy(r => Math.Abs(r.Seconds - track.Seconds)).ThenBy(r => r.Id, StringComparer.Ordinal).ToArray();
        var candidates = all.Where(r => Normalize(r.Genres).Length > 0).ToArray();
        var matching = candidates.Where(r => Matches(track, r)).ToArray();
        var direct = matching.Where(r => Math.Abs(r.Seconds - track.Seconds) <= (matching.Length > 0 ? Math.Abs(matching[0].Seconds - track.Seconds) + 5 : 0))
            .GroupBy(r => Normalize(r.Genres)[0], StringComparer.OrdinalIgnoreCase)
            .OrderBy(g => g.Key.Equals("Soundtracks", StringComparison.OrdinalIgnoreCase) || g.Key.Equals("Comedy", StringComparison.OrdinalIgnoreCase))
            .ThenByDescending(g => g.Count()).ThenBy(g => g.Min(r => Math.Abs(r.Seconds - track.Seconds)))
            .Select(g => g.First()).FirstOrDefault();
        var inferred = candidates.FirstOrDefault(r => Math.Abs(r.Seconds - track.Seconds) <= 3 && InferredVersion(track, r));
        if (inferred != null && (direct == null || Math.Abs(direct.Seconds - track.Seconds) > 8))
        {
            var nearby = all.Where(r => Math.Abs(r.Seconds - track.Seconds) <= 8).ToArray();
            if (nearby.All(r => RecordingMatcher.VersionIdentity(r) == RecordingMatcher.VersionIdentity(inferred) &&
                Normalize(r.Genres).SequenceEqual(Normalize(inferred.Genres), StringComparer.OrdinalIgnoreCase)))
                return inferred with { GenreBasis = "Fassung nach Laufzeit" };
            return null;
        }
        if (direct != null) return direct;
        var song = candidates.Where(r => SongVersion(track, r)).ToArray();
        var consensus = song.GroupBy(r => Normalize(r.Genres)[0], StringComparer.OrdinalIgnoreCase)
            .Where(g => g.Count() >= 2).OrderByDescending(g => g.Count())
            .ThenBy(g => g.Min(r => Math.Abs(r.Seconds - track.Seconds))).ToArray();
        if (track.Seconds >= 60 && consensus.Length > 0 && consensus[0].Count() >= song.Length * .5 &&
            (consensus.Length == 1 || consensus[0].Count() > consensus[1].Count()))
        {
            var result = consensus[0].First() with { Genres = [consensus[0].Key], GenreBasis = "Song-Konsens", GenreEvidence = consensus[0].Select(r => r.Id).ToArray() };
            if (Matches(track, result)) return result;
        }
        return null;
    }
}
