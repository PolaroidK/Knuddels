using System.Globalization;
using System.Net;
using System.Text.RegularExpressions;

namespace Aufbereitung;

// Offene Genres mit genau einer Schreibweise. Unbekannte Bezeichnungen bleiben
// möglich; die Liste kennt nur bevorzugte Formen und bewertet keine Genres.
public static class GenreNames
{
    static readonly string[] Preferred =
    [
        .. GenreEnrichment.SuggestedGenres, .. GenreEnrichment.SubgenresByGenre.SelectMany(pair => pair.Value),
        "Pop-Rock", "Soft Rock", "Tropical House", "Synthpop", "Electropop", "Europop", "Eurodance", "Dance-Pop", "Hi-NRG", "Alternative Rock",
        "Indie Rock", "Garage Rock", "New Wave", "Blue-Eyed Soul", "Electro House", "Euro House", "Garage House", "UK Garage", "Downtempo",
        "Deutschrock", "Pop-Rap", "Rap-Rock", "Teen Pop", "Latin Pop", "Glam Rock", "Trip-Hop", "Big Beat", "Big Band", "Country Pop",
        "Folk Pop", "Folk", "Electro", "Metalcore", "Nu Metal", "Hardstyle", "EDM", "EBM", "IDM", "Chanson", "Acoustic", "Dubstep", "Hip-House", "Rap-Metal",
        "Power Pop", "Punk Rock", "Pop-Soul", "Adult Contemporary", "Christmas", "Gospel", "Mambo", "Afrobeats"
    ];
    static readonly Dictionary<string, string> Aliases = new(StringComparer.Ordinal)
    {
        ["contemporaryrnb"] = "R&B", ["rnbswing"] = "R&B", ["rhythmandblues"] = "R&B", ["rhythmnblues"] = "R&B",
        ["rocknroll"] = "Rock and Roll", ["glam"] = "Glam Rock", ["technopop"] = "Synthpop", ["germanrock"] = "Deutschrock",
        ["ndw"] = "Neue Deutsche Welle", ["classical"] = "Klassik", ["electronicdance"] = "EDM",
        ["folkworldncountry"] = "Folk", ["dnb"] = "Drum and Bass", ["drumnbass"] = "Drum and Bass", ["germanpop"] = "Deutschpop"
    };
    static readonly HashSet<string> NotAGenre = new(StringComparer.Ordinal)
    {
        "ballad", "vocal", "novelty", "theme", "interview", "spokenword", "nonmusic", "stagenscreen", "childrens", "soundtrack", "holiday",
        "brassnmilitary", "cover", "single", "album", "song", "funknsoul", "funksoul", "popular", "score", "remix", "instrumental"
    };
    static readonly Dictionary<string, (string Key, string Name)> Known = BuildKnown();
    static readonly HashSet<string> Broad = new[] { "Pop", "Rock", "Electronic", "Dance", "Folk", "Latin", "Reggae", "Jazz", "Blues", "Klassik",
        "Country", "Soul", "Funk", "Hip-Hop", "Metal", "Alternative", "Indie" }.Select(Key).ToHashSet(StringComparer.Ordinal);

    static string[] Tokens(string value) => Regex.Matches(value.ToLowerInvariant().Replace("&", " n "), @"[\p{L}\p{Nd}]+").Select(m => m.Value).ToArray();
    static string Joined(string value) => string.Concat(Tokens(value));
    static Dictionary<string, (string, string)> BuildKnown()
    {
        var known = new Dictionary<string, (string, string)>(StringComparer.Ordinal);
        foreach (string name in Preferred)
        {
            string key = Joined(name);
            known.TryAdd(key, (key, name));
        }
        foreach (string name in Preferred)
            // „Rock-Pop“ und „Pop-Rock“ sind dieselbe Bezeichnung.
            if (Tokens(name) is [var first, var second]) known.TryAdd(second + first, (Joined(name), name));
        foreach (var (alias, name) in Aliases) known[alias] = (Joined(name), name);
        return known;
    }
    static string Plain(string? value) => Regex.Replace(WebUtility.HtmlDecode(value ?? "").Trim(), @"(?<=\S)\s+music$", "",
        RegexOptions.IgnoreCase | RegexOptions.CultureInvariant);
    public static string Key(string? value)
    {
        string joined = Joined(Plain(value));
        return joined.Length == 0 || NotAGenre.Contains(joined) ? "" : Known.TryGetValue(joined, out var known) ? known.Key : joined;
    }
    // Jedes genaue Genre gehört zu höchstens einer Hauptgruppe; Playlists fassen darüber
    // Untergenres zusammen. Gemeinsame Beispiele: project/contracts/genre-groups.examples.json.
    public const string DanceGroup = "Dance & Electronic";
    static readonly (string Name, Regex Pattern)[] Groups =
    [
        ("Schlager", new Regex(@"schlager|volksmusik|discofox|oberkrainer", RegexOptions.CultureInvariant)),
        ("Metal", new Regex(@"metal|neuedeutscheh(?:ä|ae)rte", RegexOptions.CultureInvariant)),
        ("Punk", new Regex(@"punk", RegexOptions.CultureInvariant)),
        ("Reggae", new Regex(@"reggae(?!ton)|dancehall|^ska|^dub$|rocksteady", RegexOptions.CultureInvariant)),
        ("Latin", new Regex(@"reggaeton|latin|salsa|bachata|merengue|mambo|sertanejo|cumbia|flamenco|bossanova|samba", RegexOptions.CultureInvariant)),
        ("Hip-Hop", new Regex(@"hiphop|rap$|^rap|rap(?:rock|core)|^trap|boombap|^grime$|crunk", RegexOptions.CultureInvariant)),
        ("R&B & Soul", new Regex(@"r&b|rnb|soul|motown|newjackswing|quietstorm|gospel|doowop", RegexOptions.CultureInvariant)),
        ("Disco & Funk", new Regex(@"disco|funk(?!rock)|boogie|minneapolissound", RegexOptions.CultureInvariant)),
        ("Jazz & Blues", new Regex(@"jazz|blues(?!rock)|^swing$|bebop|bigband", RegexOptions.CultureInvariant)),
        ("Klassik", new Regex(@"klassik|classical|barock|^opera?$", RegexOptions.CultureInvariant)),
        ("Country & Folk", new Regex(@"country(?!rock)|folk(?!rock)|bluegrass|americana|singersongwriter", RegexOptions.CultureInvariant)),
        (DanceGroup, new Regex(@"house|techno|trance|dance(?!pop)|edm|electro(?!pop|nicrock)|hinrg|ambient|downtempo|triphop|breakbeat|bigbeat|dubstep|drumandbass|ukgarage|hardstyle|idm|ebm|rave$|eurobeat|handsup|moombahton|futurebass|happyhardcore|^industrial$", RegexOptions.CultureInvariant)),
        ("Rock", new Regex(@"rock|grunge|newwave|britpop|indie(?!pop)|alternative(?!pop)|shoegaze|neuedeutschewelle|^emo$", RegexOptions.CultureInvariant)),
        ("Pop", new Regex(@"pop|chanson|adultcontemporary|easylistening", RegexOptions.CultureInvariant))
    ];
    public static string MainGroup(string? value)
    {
        string key = Regex.Replace(Plain(value).ToLowerInvariant(), @"[\s\-\u2010\u2011]+", "");
        return Groups.FirstOrDefault(group => group.Pattern.IsMatch(key)).Name ?? "";
    }
    // Allgemeine Angaben wie „electronic“ tragen auch viele Pop- und Rockinterpreten.
    static readonly HashSet<string> GeneralDance = new(StringComparer.Ordinal) { "electronic", "electronica", "electro", "electronicdance", "dance", "danceandelectronic",
        "alternativedance", "dancerock", "electronicrock", "industrial", "progressiveelectronic", "downtempo", "ambient", "triphop" };
    public static bool IsClub(string? value) => MainGroup(value) == DanceGroup && !GeneralDance.Contains(Key(value));
    // Klangbeschreibungen taugen nur, wenn nichts Genaueres belegt ist.
    static readonly HashSet<string> Vague = new(StringComparer.Ordinal) { "downtempo", "experimental", "ambient", "minimal", "leftfield", "abstract", "contemporary", "acoustic", "lofi", "easylistening", "adultcontemporary", "christmas" };
    public static bool IsVague(string? value) => Vague.Contains(Key(value));
    public static bool IsPreferred(string? value) => Known.ContainsKey(Joined(Plain(value)));
    public static bool IsBroad(string? value) => Broad.Contains(Key(value));
    public static string Display(string? value)
    {
        string plain = Plain(value);
        if (plain.Length == 0) return "";
        if (Known.TryGetValue(Joined(plain), out var known)) return known.Name;
        plain = Regex.Replace(plain, @"\bhip[\s\-]+hop\b", "Hip-Hop", RegexOptions.IgnoreCase);
        // Eigene Großschreibung („IDM“) bleibt; nur klein begonnene Wörter werden einheitlich groß.
        return Regex.Replace(plain, @"(?<![\p{L}\p{Nd}'])\p{Ll}", m => m.Value.ToUpper(CultureInfo.InvariantCulture));
    }
}
