namespace Aufbereitung;

public static partial class GenreEnrichment
{
    public static IReadOnlyList<string> SuggestedGenres { get; } = Array.AsReadOnly(new[] { "Alternative", "Blues", "Country", "Dance", "Deutschpop", "Disco", "Electronic", "Funk", "Hardrock", "Hip-Hop", "House", "Indie", "Jazz", "Jingle", "Klassik", "Latin", "Metal", "Pop", "Psytrance", "Punk", "R&B", "Rap", "Reggae", "Rock", "Schlager", "Soul", "Techno", "Trance", "Volksmusik" });
    static readonly Dictionary<string, string[]> SubgenreMap = new(StringComparer.Ordinal)
    {
        ["Alternative"] = ["Britpop", "Grunge", "Shoegaze"],
        ["Blues"] = ["Chicago Blues", "Delta Blues", "Electric Blues"],
        ["Country"] = ["Bluegrass", "Country Rock", "Honky-Tonk", "Outlaw Country"],
        ["Dance"] = ["Dance-Pop", "Eurodance", "Italo Dance"],
        ["Deutschpop"] = ["Deutschrap-Pop", "Neue Deutsche Welle", "Popschlager"],
        ["Disco"] = ["Euro Disco", "Italo Disco", "Nu-Disco"],
        ["Electronic"] = ["Ambient", "Breakbeat", "Drum and Bass", "Electronica", "Industrial", "Synthpop"],
        ["Funk"] = ["Boogie", "P-Funk", "Funk Rock"],
        ["Hardrock"] = ["Arena Rock", "Glam Rock", "Heavy Rock"],
        ["Hip-Hop"] = ["Alternative Hip-Hop", "Boom Bap", "Conscious Hip-Hop", "Trap"],
        ["House"] = ["Acid House", "Afro House", "Chicago House", "Deep House", "Progressive House", "Tech House"],
        ["Indie"] = ["Indie Pop", "Indie Rock", "Lo-Fi Indie"],
        ["Jazz"] = ["Bebop", "Cool Jazz", "Jazz Fusion", "Smooth Jazz", "Swing", "Vocal Jazz"],
        ["Klassik"] = ["Alte Musik", "Barock", "Moderne Klassik", "Oper", "Romantik"],
        ["Latin"] = ["Bachata", "Merengue", "Reggaeton", "Salsa"],
        ["Metal"] = ["Black Metal", "Death Metal", "Doom Metal", "Power Metal", "Thrash Metal"],
        ["Pop"] = ["Art Pop", "Bubblegum Pop", "J-Pop", "K-Pop", "Synthpop"],
        ["Psytrance"] = ["Dark Psytrance", "Forest Psytrance", "Full-On", "Progressive Psytrance"],
        ["Punk"] = ["Anarcho-Punk", "Hardcore Punk", "Pop-Punk", "Post-Punk", "Ska-Punk"],
        ["R&B"] = ["Contemporary R&B", "Quiet Storm", "New Jack Swing"],
        ["Rap"] = ["Battle Rap", "Gangsta Rap", "Mumble Rap"],
        ["Reggae"] = ["Dancehall", "Dub", "Rocksteady", "Roots Reggae", "Ska"],
        ["Rock"] = ["Blues Rock", "Classic Rock", "Folk Rock", "Psychedelic Rock", "Progressive Rock", "Rock and Roll", "Southern Rock"],
        ["Schlager"] = ["Discofox-Schlager", "Popschlager", "Volkstümlicher Schlager"],
        ["Soul"] = ["Motown", "Neo-Soul", "Northern Soul", "Southern Soul"],
        ["Techno"] = ["Acid Techno", "Detroit Techno", "Industrial Techno", "Minimal Techno"],
        ["Trance"] = ["Uplifting Trance", "Progressive Trance", "Vocal Trance"],
        ["Volksmusik"] = ["Alpenländische Volksmusik", "Oberkrainer", "Polka"]
    };
    public static IReadOnlyDictionary<string, string[]> SubgenresByGenre { get; } =
        new System.Collections.ObjectModel.ReadOnlyDictionary<string, string[]>(SubgenreMap);
    public static IReadOnlyList<string> GenreChoices { get; } = SuggestedGenres;

    public static string Selection(string genre, string subgenre) =>
        !string.IsNullOrWhiteSpace(subgenre) && SubgenreMap.TryGetValue(genre, out var choices) && choices.Contains(subgenre, StringComparer.Ordinal)
            ? $"{genre} › {subgenre}" : genre;

    public static bool TryParseSelection(string selection, out string genre, out string subgenre)
    {
        genre = selection ?? ""; subgenre = "";
        return genre.Length == 0 || IsValidGenre(genre);
    }
    public static bool IsValidGenre(string? value) => !string.IsNullOrWhiteSpace(value)
        && value.Length <= 4096 && !value.Any(char.IsControl);
    static readonly string[] Versions = ["live", "acoustic", "akustik", "unplugged", "instrumental", "karaoke", "remix", "mashup", "bootleg", "cover", "sped up", "slowed", "symphonic", "orchestral", "demo", "medieval", "choir", "re-recorded"];
    static bool Version(string text, string version) => System.Text.RegularExpressions.Regex.IsMatch(text,
        @"(?<![\p{L}\p{Nd}])" + System.Text.RegularExpressions.Regex.Escape(version) + @"(?![\p{L}\p{Nd}])", System.Text.RegularExpressions.RegexOptions.IgnoreCase);
    static bool KnownSuffixes(string title, string requested)
    {
        foreach (System.Text.RegularExpressions.Match suffix in System.Text.RegularExpressions.Regex.Matches(title, @"[\(\[]([^\)\]]+)[\)\]]"))
        {
            string label = suffix.Groups[1].Value;
            if (Recognition.Key(requested).Contains(Recognition.Key(label), StringComparison.Ordinal)) continue;
            // Untertitel wie „500 Miles“ gehören zum Song. Eine unbekannte
            // Aufführung oder Bearbeitung darf dagegen kein Genre liefern.
            if (System.Text.RegularExpressions.Regex.IsMatch(label, @"\b(?:version|performance|mix)\b", System.Text.RegularExpressions.RegexOptions.IgnoreCase) &&
                !System.Text.RegularExpressions.Regex.IsMatch(label,
                    @"^(?:(?:19|20)\d{2}\s+)?(?:remaster(?:ed)?(?:\s+version)?|(?:7[""″]?\s+)?single(?:\s+version|\s+edit)?|radio(?:\s+edit|\s+version|\s+mix)?|album(?:\s+version)?|original(?:\s+version|\s+mix)?|extended(?:\s+version)?)(?:[\s;]+(?:19|20)\d{2})?(?:\s+remaster(?:ed)?)?$",
                    System.Text.RegularExpressions.RegexOptions.IgnoreCase)) return false;
        }
        return true;
    }
    public static bool Missing(Track track) => !track.Genres.Any(g => !string.IsNullOrWhiteSpace(g));
    public static bool Eligible(Track track) => !track.Failed && (track.Ready || track.Completed) && Missing(track) &&
        !string.IsNullOrWhiteSpace(track.Title) && !string.IsNullOrWhiteSpace(track.Artist);
    // Genrebezeichnungen sind offene Daten. Keine Stilzuordnung, Aufteilung
    // an Satzzeichen oder Kürzung auf die frühere Vorschlagsliste.
    public static string[] Normalize(IEnumerable<string>? genres) => (genres ?? [])
        .Select(value => System.Net.WebUtility.HtmlDecode(value ?? "").Trim())
        .Where(IsValidGenre).Distinct(StringComparer.Ordinal).ToArray();
    public static string[] One(IEnumerable<string> genres) => Normalize(genres);
    public static void LimitExisting(Track track)
    {
        if (!track.Failed) track.Genres = Normalize(track.Genres);
    }
    public static bool Matches(Track track, Recording record)
    {
        if (!SameSong(track, record)) return false;
        double difference = Math.Abs(track.Seconds - record.Seconds);
        if (record.GenreBasis == "Song-Konsens")
            return record.GenreEvidence.Distinct(StringComparer.Ordinal).Count() >= 2 && SongVersion(track, record) &&
                track.Seconds >= 60 && track.Seconds / record.Seconds is >= .4 and <= 2.5;
        if (record.GenreBasis == "Fassung nach Laufzeit") return difference <= 3 && InferredVersion(track, record);
        return difference <= Math.Clamp(track.Seconds * .15, 8, 35) && SameVersion(track, record);
    }
}
