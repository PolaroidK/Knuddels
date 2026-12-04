using System.Globalization;
using System.Text;
using System.Text.RegularExpressions;

namespace Aufbereitung;

public sealed record RecordingMatch(Recording Recording, double? DifferenceSeconds, int Tier, double Evidence, string Assessment, int Entries = 1)
{
    public string Title => Recording.Title;
    public string Artist => Recording.Artist;
    public string Length => Recording.Length;
    public string Difference => DifferenceSeconds is double d ? $"{d:+0.0;-0.0;0.0} s" : "–";
    public string Source => Recording.Source;
    public bool DurationFits => DifferenceSeconds is double d && Math.Abs(d) <= 8;
}

public static class RecordingMatcher
{
    static readonly string[][] Versions = [["live"], ["remix", "remixed"], ["acoustic", "akustik", "akustisch"],
        ["unplugged"], ["instrumental"], ["karaoke"], ["extended"], ["radio edit"], ["sped up"], ["slowed"],
        ["remaster", "remastered"], ["mashup"], ["bootleg"], ["cover"], ["demo"], ["remake"],
        ["symphonic"], ["orchestral"], ["medieval"], ["choir"], ["re-recorded", "rerecorded"],
        ["extended mix"], ["club mix"], ["radio mix"], ["original mix"], ["vocal mix"], ["dub mix"], ["single version"]];
    static readonly string[] MixCuts = ["radio edit", "radio mix", "extended mix", "extended version", "club mix", "club edit",
        "original mix", "vocal mix", "dub mix", "single version", "album version", "single edit"];
    public static string Duration(double seconds) => double.IsFinite(seconds) && seconds > 0 ? $"{(int)seconds / 60}:{(int)seconds % 60:00}" : "–";
    static string TextKey(string text) => string.Concat(text.Normalize(NormalizationForm.FormD).Where(c => CharUnicodeInfo.GetUnicodeCategory(c) != UnicodeCategory.NonSpacingMark))
        .ToLowerInvariant().Normalize(NormalizationForm.FormC);
    static HashSet<string> Tokens(string text) => Regex.Matches(TextKey(text), @"[\p{L}\p{Nd}]+").Select(m => m.Value).ToHashSet();
    public static double Similarity(string a, string b)
    {
        a = Recognition.Key(TextKey(a)); b = Recognition.Key(TextKey(b));
        if (a.Length == 0 || b.Length == 0) return 0;
        if (a == b) return 1;
        // Fremddaten begrenzen, damit eine fehlerhafte Antwort keine riesige Matrix erzeugt.
        a = a[..Math.Min(a.Length, 350)]; b = b[..Math.Min(b.Length, 350)];
        var previous = Enumerable.Range(0, b.Length + 1).ToArray();
        for (int i = 1; i <= a.Length; i++)
        {
            var current = new int[b.Length + 1]; current[0] = i;
            for (int j = 1; j <= b.Length; j++) current[j] = Math.Min(Math.Min(current[j - 1] + 1, previous[j] + 1), previous[j - 1] + (a[i - 1] == b[j - 1] ? 0 : 1));
            previous = current;
        }
        return 1.0 - (double)previous[^1] / Math.Max(a.Length, b.Length);
    }
    public static double ArtistSimilarity(string a, string b)
    {
        var at = Tokens(a); var bt = Tokens(b);
        at.ExceptWith(["und", "and", "feat", "ft", "with"]); bt.ExceptWith(["und", "and", "feat", "ft", "with"]);
        double overlap = at.Count + bt.Count > 0 ? 2.0 * at.Intersect(bt).Count() / (at.Count + bt.Count) : 0;
        return Math.Max(Similarity(a, b), overlap);
    }
    static bool HasVersion(string text, string[] versions) => versions.Any(version => Regex.IsMatch(text,
        @"(?<![\p{L}\p{Nd}])" + Regex.Escape(version) + @"(?![\p{L}\p{Nd}])", RegexOptions.IgnoreCase | RegexOptions.CultureInvariant));
    public static bool VersionConflict(string candidate, string requested) => Versions.Any(v => HasVersion(candidate, v) && !HasVersion(requested, v));

    static IEnumerable<string> BracketSegments(string text) => Regex.Matches(text, @"[\(\[]([^\)\]]{1,180})[\)\]]")
        .Cast<Match>().Select(match => match.Groups[1].Value.Trim());
    static string IdentityKey(string value)
    {
        string name = Regex.Replace(TextKey(value), @"^dj\s*", "");
        return Recognition.Key(name);
    }
    internal static string[] VersionNames(string text, IEnumerable<string>? explicitNames = null)
    {
        var names = new List<string>();
        foreach (string part in BracketSegments(text).Concat(explicitNames ?? []))
        {
            var match = Regex.Match(part, @"^(?<name>.+?)\s+(?:remix|remixed|bootleg)\b", RegexOptions.IgnoreCase | RegexOptions.CultureInvariant);
            if (!match.Success) continue;
            string name = Regex.Replace(match.Groups["name"].Value, @"\s+\d{4}\b.*$", "", RegexOptions.CultureInvariant).Trim();
            if (Regex.IsMatch(name, @"^(?:the\s+)?(?:original|extended|radio|club|vocal|dub|instrumental|album|single|main|official|unofficial)(?:\s+(?:version|mix|edit))?$", RegexOptions.IgnoreCase)) continue;
            names.AddRange(Recognition.Credits(name));
        }
        names.AddRange((explicitNames ?? []).Where(name => !string.IsNullOrWhiteSpace(name)));
        return names.SelectMany(Recognition.Credits).Select(IdentityKey).Where(name => name.Length > 0).Distinct(StringComparer.Ordinal).Order(StringComparer.Ordinal).ToArray();
    }
    internal static bool HasNamedRemixer(string text) => VersionNames(text).Length > 0;
    static string[] MixQualifiers(string text) => MixCuts.Where(cut => HasVersion(text, [cut]))
        .Select(IdentityKey).Distinct(StringComparer.Ordinal).Order(StringComparer.Ordinal).ToArray();
    static string[] VersionYears(string text) => Regex.Matches(text, @"(?<!\d)(?:19|20)\d{2}(?!\d)")
        .Cast<Match>().Select(match => match.Value).Distinct(StringComparer.Ordinal).Order(StringComparer.Ordinal).ToArray();
    static string Describe(string text, IEnumerable<string>? explicitNames = null)
    {
        string[] kinds = Versions.Where(v => HasVersion(text, v)).Select(v => v[0]).Distinct(StringComparer.OrdinalIgnoreCase).ToArray();
        string[] names = VersionNames(text, explicitNames);
        string[] cuts = MixQualifiers(text);
        string[] years = VersionYears(text);
        string description = string.Join(" ", kinds);
        if (names.Length > 0) description += " von " + string.Join(" & ", names);
        if (cuts.Length > 0) description += " · " + string.Join(", ", cuts);
        if (years.Length > 0) description += " · " + string.Join(", ", years);
        return string.IsNullOrWhiteSpace(description) ? "Originalfassung ohne ausdrücklichen Versionshinweis" : description;
    }
    internal static string? VersionConflictReason(Recording recording, Track track)
    {
        string requested = VersionHint(track);
        string found = recording.Title + " " + recording.Disambiguation + " " + recording.VersionIdentity + " " + (recording.Web?.Version ?? "");
        foreach (var version in Versions)
        {
            bool wanted = HasVersion(requested, version), candidate = HasVersion(found, version);
            if (wanted != candidate)
                return wanted ? $"erwartet {version[0]}, Treffer ist {Describe(found, recording.RemixCredits)}" : $"erwartet Originalfassung, Treffer ist {Describe(found, recording.RemixCredits)}";
        }
        string[] wantedNames = VersionNames(requested);
        string[] foundNames = VersionNames(found, recording.RemixCredits);
        string[] missingNames = wantedNames.Where(name => !foundNames.Any(foundName => foundName == name || Similarity(foundName, name) >= .96)).ToArray();
        if (missingNames.Length > 0)
            return $"erwartet Remix von {string.Join(" & ", missingNames)}, Treffer ist {Describe(found, recording.RemixCredits)}";
        string[] wantedCuts = MixQualifiers(requested), foundCuts = MixQualifiers(found);
        string[] missingCuts = wantedCuts.Where(cut => !foundCuts.Contains(cut, StringComparer.Ordinal)).ToArray();
        if (missingCuts.Length > 0)
            return $"erwartet {string.Join(", ", missingCuts)}, Treffer ist {Describe(found, recording.RemixCredits)}";
        string[] wantedYears = VersionYears(requested), foundYears = VersionYears(found);
        string[] missingYears = wantedYears.Where(year => !foundYears.Contains(year, StringComparer.Ordinal)).ToArray();
        if (missingYears.Length > 0)
            return $"erwartet Fassung {string.Join(", ", missingYears)}, Treffer ist {Describe(found, recording.RemixCredits)}";
        return null;
    }
    static string[] FeaturingCredits(Recording recording)
    {
        string text = recording.Title + " " + recording.Disambiguation;
        return recording.FeaturedCredits.Concat(Regex.Matches(text, @"\b(?:featuring|feat\.?|ft\.?)\s+([^\(\)\[\]]{1,120}?)(?=\s+[\(\[]|$)", RegexOptions.IgnoreCase)
                .Cast<Match>().SelectMany(match => Recognition.Credits(match.Groups[1].Value)))
            .Select(Recognition.Clean).Where(name => name.Length > 0).Distinct(StringComparer.OrdinalIgnoreCase).ToArray();
    }
    static IEnumerable<string> TitleFeaturingCredits(string text) => Regex.Matches(text,
            @"\b(?:featuring|feat\.?|ft\.?)\s+([^\(\)\[\]]{1,100}?)(?=\s*[\(\[]|$)", RegexOptions.IgnoreCase)
        .Cast<Match>().SelectMany(match => Recognition.Credits(match.Groups[1].Value));
    internal static string CreditConflictReason(Track track, Recording recording)
    {
        string identityTitle = string.IsNullOrWhiteSpace(track.IdentificationTitle) ? track.OriginalTitle : track.IdentificationTitle;
        string identityArtist = string.IsNullOrWhiteSpace(track.IdentificationArtist) ? track.OriginalArtist : track.IdentificationArtist;
        var titleGuests = TitleFeaturingCredits(identityTitle).Concat(TitleFeaturingCredits(track.Title));
        var required = Recognition.Credits(track.Artist).Concat(Recognition.Credits(identityArtist))
            .Concat(titleGuests)
            .Select(IdentityKey).Where(name => name.Length > 0)
            .Distinct(StringComparer.Ordinal).ToArray();
        var found = Recognition.Credits(recording.Artist).Concat(FeaturingCredits(recording)).Concat(recording.RemixCredits).Select(IdentityKey)
            .Where(name => name.Length > 0).Distinct(StringComparer.Ordinal).ToArray();
        string[] missing = required.Where(name => !found.Any(candidate => candidate == name || Similarity(candidate, name) >= .96)).ToArray();
        return missing.Length == 0 ? "" : "Mitwirkende fehlen: " + string.Join(", ", missing);
    }
    internal static string ArtistForRecording(Recording recording)
    {
        var credits = Recognition.Credits(recording.Artist).ToList();
        foreach (string credit in FeaturingCredits(recording))
            if (!credits.Any(existing => IdentityKey(existing) == IdentityKey(credit) || Similarity(existing, credit) >= .96)) credits.Add(credit);
        return string.Join(" & ", credits);
    }
    internal static string ArtistForTrack(Recording recording, Track track)
    {
        var credits = Recognition.Credits(recording.Artist).ToList();
        string identityArtist = string.IsNullOrWhiteSpace(track.IdentificationArtist) ? track.OriginalArtist : track.IdentificationArtist;
        string identityTitle = string.IsNullOrWhiteSpace(track.IdentificationTitle) ? track.OriginalTitle : track.IdentificationTitle;
        IEnumerable<string> sourceCredits = Recognition.Credits(track.Artist).Concat(Recognition.Credits(identityArtist))
            .Concat(TitleFeaturingCredits(identityTitle));
        foreach (string credit in sourceCredits)
            if (!credits.Any(existing => IdentityKey(existing) == IdentityKey(credit) || Similarity(existing, credit) >= .96)) credits.Add(credit);
        foreach (string credit in FeaturingCredits(recording))
            if (!credits.Any(existing => IdentityKey(existing) == IdentityKey(credit) || Similarity(existing, credit) >= .96)) credits.Add(credit);
        return string.Join(" & ", credits);
    }
    internal static bool VersionsMatch(string candidate, string requested)
    {
        if (Versions.Any(v => HasVersion(candidate, v) != HasVersion(requested, v))) return false;
        string[] wantedNames = VersionNames(requested), foundNames = VersionNames(candidate);
        if (wantedNames.Any(name => !foundNames.Any(foundName => foundName == name || Similarity(foundName, name) >= .96))) return false;
        string[] wantedCuts = MixQualifiers(requested), foundCuts = MixQualifiers(candidate);
        if (wantedCuts.Any(cut => !foundCuts.Contains(cut, StringComparer.Ordinal))) return false;
        string[] wantedYears = VersionYears(requested), foundYears = VersionYears(candidate);
        return !wantedYears.Any(year => !foundYears.Contains(year, StringComparer.Ordinal));
    }
    internal static string VersionIdentity(Recording recording) => string.Join("|",
        Versions.Where(v => HasVersion(recording.Title + " " + recording.Disambiguation + " " + recording.VersionIdentity + " " + (recording.Web?.Version ?? ""), v))
            .Select(v => v[0]).Order(StringComparer.OrdinalIgnoreCase)) + ";" +
        string.Join("|", VersionNames(recording.Title + " " + recording.Disambiguation + " " + recording.VersionIdentity + " " + (recording.Web?.Version ?? ""), recording.RemixCredits)) + ";" +
        string.Join("|", MixQualifiers(recording.Title + " " + recording.Disambiguation + " " + recording.VersionIdentity + " " + (recording.Web?.Version ?? ""))) + ";" +
        string.Join("|", VersionYears(recording.Title + " " + recording.Disambiguation + " " + recording.VersionIdentity + " " + (recording.Web?.Version ?? "")));

    internal static string VersionHint(Track track)
    {
        // Die bereinigte Vorschau enthält keine abschließenden Versionszusätze mehr.
        // Ungekürzte Tags und Dateinamen deshalb vor dem Namensvergleich auswerten.
        string filename = System.IO.Path.GetFileNameWithoutExtension(string.IsNullOrWhiteSpace(track.IdentificationFileName) ? track.SourceName : track.IdentificationFileName);
        string original = string.IsNullOrWhiteSpace(track.IdentificationTitle) ? track.OriginalTitle : track.IdentificationTitle;
        foreach (string artist in Recognition.Credits(track.Artist).Concat(Recognition.Credits(track.OriginalArtist)).Concat(Recognition.Credits(track.IdentificationArtist))
            .Distinct(StringComparer.OrdinalIgnoreCase).OrderByDescending(a => a.Length))
        {
            // Nur ganze Künstlersegmente entfernen: Die Band „Live“ ist kein
            // Versionshinweis, ein zusätzliches „(Live)“ bleibt dagegen erhalten.
            string segment = @"(?:^|\s+[-–—|]\s+)" + Regex.Escape(artist) + @"(?=\s+[-–—|]\s+|$)";
            filename = Regex.Replace(filename, segment, " ", RegexOptions.IgnoreCase | RegexOptions.CultureInvariant);
            original = Regex.Replace(original, segment, " ", RegexOptions.IgnoreCase | RegexOptions.CultureInvariant);
        }
        return track.Title + " " + original + " " + filename;
    }

    public static List<RecordingMatch> Rank(IEnumerable<Recording> recordings, string title, string artist, double seconds, string originalHint = "")
    {
        bool durationKnown = double.IsFinite(seconds) && seconds > 0;
        var ranked = new List<RecordingMatch>();
        foreach (var recording in recordings)
        {
            double? difference = durationKnown && double.IsFinite(recording.Seconds) && recording.Seconds > 0 ? recording.Seconds - seconds : null;
            double distance = difference is double d ? Math.Abs(d) : double.PositiveInfinity;
            double ts = Similarity(title, recording.Title), ars = ArtistSimilarity(artist, recording.Artist);
            bool hasArtist = Recognition.Key(artist).Length > 0;
            string candidateVersion = recording.Title + " " + recording.Disambiguation + " " + recording.VersionIdentity + " " + (recording.Web?.Version ?? "");
            bool version = !VersionsMatch(candidateVersion, title + " " + originalHint);
            bool wrongTime = difference != null && distance > Math.Max(12, seconds * .04);
            bool audio = recording.AudioScore >= .8;
            int tier;
            string assessment;
            if (version) { tier = 4; assessment = VersionConflictReason(recording, new Track { Title = title, OriginalTitle = originalHint }) ?? "Andere Version"; }
            else if (CreditConflictReason(new Track { Artist = artist }, recording) is string creditIssue && creditIssue.Length > 0) { tier = 4; assessment = creditIssue; }
            else if (wrongTime) { tier = 3; assessment = audio ? "Audio erkannt · Dauer weicht ab" : "Dauer weicht ab"; }
            else if (audio)
            {
                bool titleConflict = ts < .65, artistConflict = hasArtist && ars < .35;
                // Ein Fingerabdruck kann mit mehreren widersprüchlichen Aufnahme-IDs verknüpft sein.
                // Klangbeleg und Textwiderspruch deshalb gemeinsam sichtbar lassen.
                tier = difference == null || titleConflict || artistConflict ? 1 : 0;
                assessment = titleConflict && artistConflict ? "Angaben prüfen" : artistConflict ? "Interpret prüfen" : titleConflict ? "Titel prüfen" :
                    difference == null ? "Audio erkannt · Dauer fehlt" : "Audio und Dauer passen";
            }
            else if (ts < .65 || (hasArtist && ars < .35)) { tier = 4; assessment = "Titel oder Interpret weicht ab"; }
            else if (distance <= 5 && ts >= .85 && (!hasArtist || ars >= .65)) { tier = 0; assessment = "Dauer und Angaben passen"; }
            else if (distance <= 8 && ts >= .7 && (!hasArtist || ars >= .45)) { tier = 1; assessment = "Ähnlicher Treffer"; }
            else { tier = 2; assessment = difference == null ? "Dauer unbekannt" : "Bitte vergleichen"; }
            double timing = difference == null ? 0 : Math.Max(0, 1 - distance / 15);
            double evidence = (audio ? recording.AudioScore * 40 : 0) + ts * 30 + ars * 20 + timing * 50;
            ranked.Add(new(recording, difference, tier, evidence, assessment));
        }
        // Nur identisch benannte Versionen zusammenfassen. Keine Live-/Remix-Angaben wegputzen.
        var groups = ranked.GroupBy(m => (Title: TextKey(m.Title), Artist: TextKey(m.Artist), Version: TextKey(m.Recording.Disambiguation), Duration: Math.Round(m.Recording.Seconds)));
        return groups.Select(g => g.OrderBy(m => m.Tier).ThenByDescending(m => m.Evidence).ThenByDescending(m => m.Recording.Score).First() with { Entries = g.Count() })
            .OrderBy(m => m.Tier).ThenByDescending(m => m.Evidence).ThenBy(m => Math.Abs(m.DifferenceSeconds ?? double.PositiveInfinity)).ThenByDescending(m => m.Recording.Score).ToList();
    }
    internal static List<RecordingMatch> Rank(IEnumerable<Recording> recordings, Track track)
    {
        var ranked = Rank(recordings, track.Title, track.Artist, track.Seconds, VersionHint(track)).Select(match =>
        {
            string? version = VersionConflictReason(match.Recording, track);
            string credit = CreditConflictReason(track, match.Recording);
            string? reason = version ?? (credit.Length > 0 ? credit : null);
            return reason == null ? match : match with { Tier = 4, Assessment = reason };
        }).ToList();
        return ranked.OrderBy(match => match.Tier).ThenByDescending(match => match.Evidence)
            .ThenBy(match => Math.Abs(match.DifferenceSeconds ?? double.PositiveInfinity)).ToList();
    }
    public static List<RecordingMatch> DurationFiltered(IEnumerable<RecordingMatch> matches, bool all)
    {
        var items = matches.ToList();
        if (all || !items.Any(m => m.DurationFits)) return items;
        return items.Where(m => m.DifferenceSeconds == null || Math.Abs(m.DifferenceSeconds.Value) <= 8).ToList();
    }
}
