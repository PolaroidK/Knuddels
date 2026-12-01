using System.Net;
using System.Text;
using System.Text.RegularExpressions;

namespace Aufbereitung;

public static class Recognition
{
    static readonly Regex Noise = new(@"[\(\[【](?:official(?:\s+music)?\s*(?:video|audio|visuali[sz]er)?|music\s+video|lyrics?(?:\s+video)?|" +
        @"audio(?:\s+only)?|hd(?:[\s_-]*\d{5,})?|hq(?:[\s_-]*\d{5,})?|[48]k|\d{3,4}p|explicit(?:\s+video)?|www\.[^\]\)】]+)[\)\]】]", RegexOptions.IgnoreCase);
    static readonly Regex Separator = new(@"\s+[\-–—|]\s+|\s*[|]\s*");
    static readonly Regex QualitySuffix = new(@"(?:^|[\s\-–—|]+)(?:full[\s-]*hd|hd|hq|[48]k|\d{3,4}p)(?:[\s_-]*\d{5,})?\s*$", RegexOptions.IgnoreCase |
        RegexOptions.CultureInvariant);
    const string OpeningBrackets = "([{<（［｛【〔〖「『〈《⟨";
    const string ClosingBrackets = ")]}>）］｝】〕〗」』〉》⟩";
    public static string RemoveTrailingBrackets(string value)
    {
        string s = value.Trim();
        while (s.Length > 0)
        {
            int depth = 0, outer = -1, lastStart = -1, lastEnd = -1;
            for (int i = 0; i < s.Length; i++)
            {
                if (OpeningBrackets.Contains(s[i])) { if (depth == 0) outer = i; depth++; }
                else if (ClosingBrackets.Contains(s[i]) && depth > 0)
                { if (--depth == 0) { lastStart = outer; lastEnd = i; } }
            }
            if (depth > 0) s = s[..outer];
            else if (lastEnd == s.Length - 1) s = s[..lastStart];
            else if (ClosingBrackets.Contains(s[^1])) s = s[..^1];
            else break;
            s = s.TrimEnd(' ', '-', '–', '—', '|', '_');
        }
        return s;
    }
    public static string Clean(string? text)
    {
        string decoded = FoldMathematicalAlphanumerics(WebUtility.HtmlDecode(text ?? ""));
        string s = TextCleanup.RemoveEmoji(decoded.Normalize(NormalizationForm.FormC));
        s = Regex.Replace(s, @"[""“”„‟«»]", "");
        s = Regex.Replace(s, @"https?://\S+|www\.[^\s]+", "", RegexOptions.IgnoreCase);
        s = Noise.Replace(s, "");
        s = Regex.Replace(s, @"\s*[-–—|]\s*(?:official(?:\s+music)?\s+(?:video|audio)|lyrics?\s+video|\d{3,4}p|[48]k|hd|hq)\s*$", "", RegexOptions.IgnoreCase);
        s = Regex.Replace(s, @"\s*\(\s*\)|\s*\[\s*\]", "");
        s = Regex.Replace(s.Replace('_', ' '), @"\s+", " ").Trim(' ', '-', '–', '—', '|');
        while (true)
        {
            string cleaned = QualitySuffix.Replace(s, "").TrimEnd(' ', '-', '–', '—', '|');
            if (cleaned == s) return s;
            s = cleaned;
        }
    }
    static string FoldMathematicalAlphanumerics(string text)
    {
        var result = new StringBuilder(text.Length);
        foreach (Rune rune in text.EnumerateRunes())
        {
            string value = rune.ToString();
            result.Append(rune.Value is >= 0x1D400 and <= 0x1D7FF
                ? value.Normalize(NormalizationForm.FormKC)
                : value);
        }
        return result.ToString();
    }
    internal static bool PromotionalOnly(string? text) => Regex.IsMatch(Clean(text),
        @"^(?:official(?:\s+music)?\s+(?:video|audio)|official\s+lyrics?(?:\s+video)?|music\s+video|lyrics?\s+" +
            @"video|visuali[sz]er)(?:\s+(?:19|20)\d{2})?(?:\s+(?:\d{3,4}p|[48]k|hd|hq))*?(?:\s+#[\p{L}\p{N}_]+)*$",
        RegexOptions.IgnoreCase | RegexOptions.CultureInvariant);
    static readonly Regex BracketGroup = new(@"\s*(?:\(([^()\[\]]+)\)|\[([^()\[\]]+)\])");
    static readonly HashSet<string> EditionCore = new(StringComparer.Ordinal)
        { "edit", "version", "fassung", "mix", "cut", "promo", "demo", "demoversion", "single", "kurz", "remaster", "remastered" };
    static readonly HashSet<string> EditionWords = new(EditionCore, StringComparer.Ordinal)
    {
        "radio", "album", "original", "originale", "originalversion", "video", "main", "short", "long", "full", "new", "neue", "unreleased",
        "stereo", "mono", "lp", "inch", "7", "12", "german", "deutsche", "deutsch", "english", "englische", "englisch",
        "french", "französische", "spanish", "spanische", "italian", "italienische"
    };
    // Technische Ausgabe- und Sprachangaben gehören nicht in einen Radiotitel.
    // Sobald ein Eigenname oder eine andere Fassung (Remix, Live, Club) im Zusatz
    // steht, bleibt der vollständige Zusatz erhalten.
    static bool IsEditionLabel(string label)
    {
        string[] words = Regex.Matches(label.ToLowerInvariant(), @"[\p{L}\p{Nd}]+").Select(m => m.Value)
            .Where(word => !Regex.IsMatch(word, @"^(?:19|20)\d{2}$")).ToArray();
        if (words.Length == 0 || !words.Any(EditionCore.Contains)) return false;
        return words[^1] == "promo" || words.All(EditionWords.Contains);
    }
    public static string WithoutEdition(string title)
    {
        string result = BracketGroup.Replace(title, m => m.Index > 0 &&
            IsEditionLabel(m.Groups[1].Success ? m.Groups[1].Value : m.Groups[2].Value) ? "" : m.Value);
        // Ohne Klammern nur nach einem freistehenden Trennstrich.
        var parts = Regex.Match(result, @"^(.+?)\s+[-–—|]\s+([^-–—|]+)$");
        if (parts.Success && parts.Groups[2].Value.Trim().Contains(' ') && IsEditionLabel(parts.Groups[2].Value)) result = parts.Groups[1].Value;
        result = result.Trim();
        return result.Length > 0 ? result : title;
    }
    static readonly Regex SourceNote = new(@"^(?:synchronstimme\b|(?:esc|eurovision)\b|(?:aus|from)\s.*\b(?:sing meinen song|soundtrack|film|movie|musical|vol)\b)",
        RegexOptions.IgnoreCase | RegexOptions.CultureInvariant);
    const string LabelNouns = "remix|mix|edit|version|cut|live|unplugged|acoustic|akustik|instrumental|cover|bootleg|mashup|karaoke|solo";
    static readonly Regex VersionLabel = new(@"(?:^live\b|\b(?:" + LabelNouns + @")$)", RegexOptions.IgnoreCase | RegexOptions.CultureInvariant);
    static readonly Regex NamedEdition = new(@"^(.+?)\s+(?:(?:radio|single|album|original|video|main)\s+(?:(?:edit|mix|version)\s+)?)+(remix|mix|edit|version|cut)$",
        RegexOptions.IgnoreCase | RegexOptions.CultureInvariant);
    // Eine Schreibweise für Fassungen: „Robin Schulz radio edit“ und „Robin Schulz Edit“
    // sind dieselbe Angabe. Eigennamen im Zusatz bleiben unverändert.
    static string NormalizeLabel(string label)
    {
        label = label.Trim();
        if (!VersionLabel.IsMatch(label)) return label;
        label = NamedEdition.Replace(label, "$1 $2");
        label = Regex.Replace(label, @"^(live|unplugged|acoustic|akustik|instrumental|cover)\s+version$", "$1", RegexOptions.IgnoreCase);
        return Regex.Replace(label, @"(?<![\p{L}\p{Nd}])(?:" + LabelNouns + @"|club|extended|piano|dub|vocal)(?![\p{L}\p{Nd}])",
            m => char.ToUpperInvariant(m.Value[0]) + m.Value[1..]);
    }
    static string NormalizeBrackets(string title) => BracketGroup.Replace(title, m =>
    {
        string label = (m.Groups[1].Success ? m.Groups[1].Value : m.Groups[2].Value).Trim();
        if (m.Index > 0 && SourceNote.IsMatch(label)) return "";
        return (m.Index > 0 ? " " : "") + "(" + NormalizeLabel(label) + ")";
    }).Trim();
    // Typografische und einfache Zeichen bedeuten dasselbe; überall gilt die einfache Form.
    static string UniformCharacters(string text) =>
        Regex.Replace(Regex.Replace(text, "[‘’ʼ´`]", "'"), "[‐‑]", "-");
    public static string TitleForOutput(string? text)
    {
        string cleaned = NormalizeBrackets(WithoutEdition(UniformCharacters(Clean(text))));
        if (Regex.IsMatch(cleaned, @"^(?:19|20)\d{2}$")) return cleaned;
        string value = Regex.Replace(cleaned, @"(?<![\p{L}\p{Nd}])(?:19|20)\d{2}(?![\p{L}\p{Nd}])", " ");
        value = Regex.Replace(value, @"\s+", " ").Trim(' ', '-', '–', '—', '|', '&', ',', ';', ':');
        return Clean(value);
    }
    public static string ArtistForOutput(string? text)
    {
        string artist = Regex.Replace(UniformCharacters(Clean(text)), @"(?<=\S\s)(?:feat\.?|ft\.?|featuring)(?=\s)", "feat.", RegexOptions.IgnoreCase);
        // Die alte ID3-Aufteilung konnte aus dem Bandnamen „AC/DC“ etwa „Ac;Dc“ machen.
        // Andere Semikolons sind keine sicheren Hinweise auf einen Schrägstrich.
        return Regex.IsMatch(artist, @"^ac\s*[/;]\s*dc$", RegexOptions.IgnoreCase | RegexOptions.CultureInvariant) ? "AC/DC" : artist;
    }
    public static string Stem(string path)
    {
        string s = System.IO.Path.GetFileNameWithoutExtension(path);
        s = Regex.Replace(s, @"_+[-–—]_+|_{2,}", " - ");
        // Eine Zahl mit bloßem Leerzeichen kann zum Titel oder Künstler gehören.
        s = Regex.Replace(s, @"^\s*\d{1,3}(?:\s+[-–—]\s+|[._]\s+)", "");
        s = Regex.Replace(s, @"\s*\[[A-Za-z0-9_-]{11}\]\s*$", "");
        return Clean(s);
    }
    public static string Key(string? s) => string.Concat(Clean(s).ToLowerInvariant().Where(char.IsLetterOrDigit));
    public static bool Equal(string? a, string? b) => Key(a).Length > 0 && Key(a) == Key(b);
    static bool Junk(string s) => string.IsNullOrWhiteSpace(s) || PromotionalOnly(s) || Regex.IsMatch(s,
        @"^(unknown|unbekannt|various artists|va|track\s*\d*|audio\s*\d*)$|playlist|mediahuman|youtube\.com", RegexOptions.IgnoreCase);
    public static string[] Parts(string s) => Separator.Split(s).Select(Clean).Where(x => x.Length > 0).ToArray();
    public static string[] Credits(string artist) => Regex.Split(Clean(artist), @"\s+(?:und|and|feat\.?|ft\.?|with|mit|vs\.?|x)\s+|\s*[&;,]\s*",
        RegexOptions.IgnoreCase)
        .Select(Clean).Where(s => s.Length > 0).Distinct(StringComparer.OrdinalIgnoreCase).ToArray();
    static readonly Regex DescriptivePerformerCredit = new(
        @"^(?:(?:greatest\s+)?hits?\s*[- ]\s*)?medley(?:\s+of\s+hits?)?$|^hit\s*[- ]\s*mix$|^potpourri$",
        RegexOptions.IgnoreCase | RegexOptions.CultureInvariant | RegexOptions.Compiled);
    internal static string[] DescriptiveCredits(string? artist)
    {
        string[] credits = Credits(artist ?? "");
        return credits.Length < 2 ? [] : credits.Where(credit => DescriptivePerformerCredit.IsMatch(Clean(credit))).ToArray();
    }
    internal static string? DescriptiveCreditReviewReason(Track track)
    {
        string[] credits = Credits(track.OriginalArtist);
        string[] descriptors = DescriptiveCredits(track.OriginalArtist);
        if (descriptors.Length == 0) return null;
        string artists = string.Join(" und ", credits.Except(descriptors, StringComparer.OrdinalIgnoreCase));
        string title = string.IsNullOrWhiteSpace(track.OriginalTitle) ? track.Title : track.OriginalTitle;
        string alongside = artists.Length > 0 ? $" neben „{artists}“" : "";
        string description = string.Join("“, „", descriptors);
        return $"„{description}“ steht zusätzlich im Interpreten-Tag{alongside}. " +
            $"Das kann ein Fassungs- oder Medleyhinweis sein. „{title}“ bleibt unverändert; " +
            "bitte Titel, Interpret und konkrete Fassung prüfen.";
    }
    public static string SearchTitle(string title, string artist)
    {
        string clean = Clean(title); var parts = Parts(clean); if (parts.Length < 2) return clean;
        var credits = Credits(artist);
        bool first = credits.Any(c => Equal(c, parts[0])), last = credits.Any(c => Equal(c, parts[^1]));
        return first != last ? string.Join(" - ", first ? parts.Skip(1) : parts.SkipLast(1)) : clean;
    }

    public static HashSet<string> ArtistIndex(IEnumerable<Track> tracks) => tracks
        .Where(t => !t.Failed && Parts(Clean(t.OriginalTitle)).Length == 1 && !Junk(Clean(t.OriginalArtist)))
        .Select(t => Key(t.OriginalArtist)).ToHashSet();

    public static void AnalyzeBatch(IEnumerable<Track> tracks, FileOrder order)
    {
        var items = tracks.ToArray();
        var artists = ArtistIndex(items);
        foreach (var track in items) Analyze(track, order, artists);
    }

    static bool MatchesFile(string stem, string title, string artist)
    {
        bool Match(string value) => Equal(value, title + " - " + artist) || Equal(value, artist + " - " + title);
        if (Match(stem)) return true;
        var parts = Parts(stem);
        if (parts.Length >= 3 && ((Equal(parts[0], title) && parts.Skip(1).All(p => Equal(p, artist))) ||
            (Equal(parts[^1], title) && parts.SkipLast(1).All(p => Equal(p, artist))))) return true;
        // Eine vorhandene Kollisionsnummer gehört nicht zum Songtitel.
        string withoutCopyNumber = Regex.Replace(stem, @"\s+[-–—]\s+\d+$", "");
        return withoutCopyNumber != stem && Match(withoutCopyNumber);
    }

    public static void Analyze(Track track, FileOrder order, HashSet<string>? artists = null)
    {
        if (track.Failed) return;
        if (track.MetadataReviewed) { track.NameVerificationPending = track.NeedsRecognitionReview = track.PreserveOriginalTags = false; track.Refresh(); return; }
        string title = Clean(track.OriginalTitle), artist = ArtistForOutput(track.OriginalArtist);
        var parts = Parts(Stem(track.Path));
        bool known = title.Length > 0 && artist.Length > 0;
        if (!known && parts.Length == 2)
        {
            if (artist.Length > 0)
            {
                if (Equal(parts[0], artist)) title = parts[1];
                else if (Equal(parts[1], artist)) title = parts[0];
            }
            else if (title.Length > 0)
            {
                if (Equal(parts[0], title)) artist = parts[1];
                else if (Equal(parts[1], title)) artist = parts[0];
            }
            else if (order != FileOrder.Automatic)
            {
                title = order == FileOrder.TitleFirst ? parts[0] : parts[1];
                artist = order == FileOrder.TitleFirst ? parts[1] : parts[0];
            }
            known = title.Length > 0 && artist.Length > 0;
        }
        if (!track.TitleEdited) track.Title = TitleForOutput(title);
        if (!track.ArtistEdited) track.Artist = ArtistForOutput(artist);
        track.Genres = GenreEnrichment.One(track.Genres);
        track.PreserveOriginalTags = !known; track.NeedsRecognitionReview = !known;
        bool spellingChanged = known && AutomaticRecognition.ApplyVerifiedSpelling(track, track.ConfirmedRecording);
        track.Ready = known; track.Use = true; track.AssessmentPending = false; track.SpellingPending = false;
        track.OnlinePending = track.OnlineChecking = false;
        if (!spellingChanged) track.Reason = known ? "Titel und Interpret aus Tags oder passendem Dateinamen." :
            "Name prüfen. Gain wird trotzdem versucht; vorhandene Tags bleiben erhalten.";
        track.Refresh();
    }
}
