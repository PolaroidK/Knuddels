namespace Aufbereitung;

public sealed record FieldDecision(string Value, bool Confirmed, string Reason, string[] Alternatives)
{
    public static FieldDecision None(string reason = "") => new("", false, reason, []);
}

// Nutzerentscheid 30.11.2026: Jeder Titel trägt genau ein Genre, und zwar das am besten
// belegte genaue. Untergenres fallen in Playlists in ihre Hauptgruppe (GenreNames.MainGroup),
// deshalb gibt es für Genres keine offene Prüfliste. Schreibfehler in Titel und Interpret
// brauchen weiterhin zwei Quellen.
public static class MetadataConsensus
{
    static Dictionary<string, (string Name, int Rank)> Keys(IEnumerable<string> genres)
    {
        var result = new Dictionary<string, (string, int)>(StringComparer.Ordinal);
        foreach (string genre in genres)
            if (GenreNames.Key(genre) is { Length: > 0 } key) result.TryAdd(key, (GenreNames.Display(genre), result.Count));
        return result;
    }
    public static FieldDecision Genre(IReadOnlyList<string> current, SongEvidence evidence, bool otherRecording)
    {
        var own = Keys(current);
        var titles = new[] { ("MusicBrainz", Keys(evidence.MusicBrainz)), ("Wikidata", Keys(evidence.Wikidata)), ("Discogs", Keys(evidence.Discogs)) };
        var hints = Keys(evidence.ArtistHints);
        // Wie viele Quellen nennen irgendein Genre dieser Hauptgruppe?
        int Support(string group) => group.Length == 0 ? 0 : titles.Count(source => source.Item2.Values.Any(value => GenreNames.MainGroup(value.Name) == group));
        bool Fits(string group) => group.Length > 0 && (own.Values.Any(value => GenreNames.MainGroup(value.Name) == group) || hints.Values.Any(value => GenreNames.MainGroup(value.Name) == group));
        // Clubmixe einer Single tragen in den Quellen oft das Genre des Remixers. Ein Tanzgenre gilt
        // deshalb nur, wenn es zum bisherigen Genre, zum Interpreten oder zum Stück selbst passt
        // (Nutzerentscheid 30.11.2026). Wikidata beschreibt das Stück, nicht seine Remixe.
        bool danceArtist = hints.Values.Count(value => GenreNames.IsClub(value.Name)) is > 0 and var club && club * 4 >= hints.Count;
        bool danceOnly = hints.Count == 0 && titles.SelectMany(source => source.Item2.Values).All(value => GenreNames.MainGroup(value.Name) is "" or GenreNames.DanceGroup);
        bool danceFits = danceArtist || danceOnly || own.Values.Any(value => GenreNames.MainGroup(value.Name) == GenreNames.DanceGroup)
            || titles[1].Item2.Values.Any(value => GenreNames.IsClub(value.Name));
        string Keep() => own.Values.OrderBy(value => GenreNames.IsBroad(value.Name)).ThenBy(value => value.Rank).Select(value => value.Name).FirstOrDefault() ?? "";
        var candidates = titles.SelectMany(source => source.Item2).GroupBy(pair => pair.Key, StringComparer.Ordinal).Select(group =>
        {
            string name = group.First().Value.Name, main = GenreNames.MainGroup(name);
            int count = group.Count();
            int score = count * 100 + Support(main) * 20 + (hints.ContainsKey(group.Key) ? 15 : 0) + (own.ContainsKey(group.Key) ? 12 : 0)
                + (group.Any(pair => titles[1].Item2.ContainsKey(pair.Key)) ? 25 : 0) + (hints.Values.Any(value => main.Length > 0 && GenreNames.MainGroup(value.Name) == main) ? 20 : 0)
                + (GenreNames.IsPreferred(name) ? 10 : 0) - (GenreNames.IsVague(name) ? 130 : 0) - Math.Min(9, group.Min(pair => pair.Value.Rank));
            return (Key: group.Key, Name: name, Main: main, Count: count, Score: score, Broad: GenreNames.IsBroad(name),
                Sources: string.Join(" + ", titles.Where(source => source.Item2.ContainsKey(group.Key)).Select(source => source.Item1)));
        }).Where(item => danceFits || item.Main != GenreNames.DanceGroup).OrderByDescending(item => item.Score).ThenBy(item => item.Name, StringComparer.Ordinal).ToArray();
        var precise = candidates.Where(item => !item.Broad).ToArray();
        string[] alternatives = precise.Select(item => item.Name).Take(4).ToArray();
        bool ownPrecise = own.Values.Any(value => !GenreNames.IsBroad(value.Name));
        // Ein Remix kann ganz anders klingen als der Titel, den die Quellen beschreiben.
        if (otherRecording && own.Count > 0) return new(Keep(), true, "Eigene Fassung: Genre behalten", alternatives);
        if (precise.FirstOrDefault(item => item.Count >= 2 && (danceFits || !GenreNames.IsVague(item.Name))) is { Name: not null } best)
        {
            if (own.ContainsKey(best.Key) && own.Count == 1) return new(best.Name, true, "Genre bestätigt", alternatives);
            return new(best.Name, true, "Genre: " + best.Sources, alternatives);
        }
        if (ownPrecise) return new(Keep(), true, "Genaues Genre behalten", alternatives);
        // Eine einzelne Quelle genügt, wenn sie zur Hauptgruppe des Titels oder Interpreten passt.
        if (precise.FirstOrDefault(item => Fits(item.Main) && (danceFits || !GenreNames.IsVague(item.Name)) && GenreNames.IsPreferred(item.Name)) is { Name: not null } single)
            return new(single.Name, true, "Genre: " + single.Sources + ", passend zur Hauptgruppe", alternatives);
        if (own.Count > 0)
        {
            var broad = candidates.Where(item => item.Broad && item.Count >= 2).ToArray();
            string kept = Keep();
            if (broad.Length > 0 && !broad.Any(item => own.ContainsKey(item.Key))) return new(broad[0].Name, true, "Genre: " + broad[0].Sources, alternatives);
            return new(kept, true, broad.Length > 0 ? "Hauptgruppe bestätigt" : "Genre behalten", alternatives);
        }
        if (candidates.Length > 0) return new(candidates[0].Name, true, "Genre: " + candidates[0].Sources, alternatives);
        if (hints.Count > 0) return new(hints.Values.First().Name, true, "Genre vom Interpreten", alternatives);
        return FieldDecision.None("Kein Genre gefunden");
    }

    internal static bool NearTitle(string current, string candidate)
    {
        if (MetadataMatching.SameTitle(current, candidate)) return true;
        string left = DiscogsIndex.TitleKey(current), right = DiscogsIndex.TitleKey(candidate);
        if (Math.Min(left.Length, right.Length) < 6 || Math.Abs(left.Length - right.Length) > 1) return false;
        return RecordingMatcher.Similarity(left, right) >= 1 - 2.0 / Math.Max(left.Length, right.Length) - 1e-6 && EditDistance(left, right) <= 1;
    }
    internal static bool NearName(string current, string candidate)
    {
        string left = DiscogsIndex.Fold(current), right = DiscogsIndex.Fold(candidate);
        return left != right && Math.Min(left.Length, right.Length) >= 5 && Math.Abs(left.Length - right.Length) <= 1 && EditDistance(left, right) <= 1;
    }
    // Ein Buchstabe fehlt, ist zu viel, falsch oder mit dem Nachbarn vertauscht.
    static int EditDistance(string a, string b)
    {
        if (a == b) return 0;
        if (a.Length == b.Length)
        {
            var different = Enumerable.Range(0, a.Length).Where(i => a[i] != b[i]).Take(3).ToArray();
            return different.Length == 1 || different.Length == 2 && different[1] == different[0] + 1 && a[different[0]] == b[different[1]] && a[different[1]] == b[different[0]] ? 1 : 2;
        }
        var (shorter, longer) = a.Length < b.Length ? (a, b) : (b, a);
        int at = 0; while (at < shorter.Length && shorter[at] == longer[at]) at++;
        return longer.AsSpan(at + 1).SequenceEqual(shorter.AsSpan(at)) ? 1 : 2;
    }

    public static FieldDecision Title(string current, string artist, SongEvidence evidence, DiscogsIndex? discogs)
    {
        var groups = evidence.Titles.GroupBy(title => title, StringComparer.Ordinal).OrderByDescending(group => group.Count()).ToArray();
        if (groups.Length == 0 || groups.Any(group => group.Key == current)
            && groups.First(group => group.Key == current).Count() * 2 >= groups[0].Count()) return FieldDecision.None();
        // Ein gleich häufiger zweiter Wortlaut ist kein Beleg für den ersten.
        if (groups.Length > 1 && groups[0].Count() == groups[1].Count()) return FieldDecision.None();
        string best = groups[0].Key;
        // Ein Treffer ergänzt oder entfernt keine Klammerzusätze.
        if (best.Contains('(') != current.Contains('(')) return FieldDecision.None();
        string[] alternatives = [best];
        // Nur Zeichen im Klammerzusatz sind keine Berichtigung wert.
        if (DiscogsIndex.TitleKey(best) == DiscogsIndex.TitleKey(current) && best.Split('(')[0].Trim() == current.Split('(')[0].Trim()) return FieldDecision.None();
        bool wiki = evidence.WikidataTitles.Any(label => Recognition.TitleForOutput(label) == best);
        if (DiscogsIndex.TitleKey(best) == DiscogsIndex.TitleKey(current))
            return wiki && !evidence.WikidataTitles.Any(label => Recognition.TitleForOutput(label) == current)
                ? new(best, true, "Schreibweise: MusicBrainz + Wikidata", alternatives)
                : FieldDecision.None();
        bool known = discogs?.Contains(best, artist) == true, currentKnown = discogs?.Contains(current, artist) == true;
        if (currentKnown || discogs is null && !wiki) return FieldDecision.None("Titel prüfen: abweichende Schreibweise") with { Alternatives = alternatives };
        return known || wiki ? new(best, true, "Schreibfehler: MusicBrainz + " + (wiki ? "Wikidata" : "Discogs"), alternatives)
            : FieldDecision.None("Titel prüfen: nur MusicBrainz schreibt ihn anders") with { Alternatives = alternatives };
    }

    public static FieldDecision Artist(string current, string title, SongEvidence evidence, DiscogsIndex? discogs)
    {
        if (!evidence.Found && evidence.NearArtists.Length > 0)
        {
            string best = Recognition.ArtistForOutput(evidence.NearArtists[0]);
            return evidence.NearArtists.Length == 1 && discogs?.Contains(title, best) == true && !discogs.Contains(title, current)
                ? new(best, true, "Interpret verschrieben: MusicBrainz + Discogs", [best])
                : FieldDecision.None("Interpret prüfen: möglicherweise verschrieben") with { Alternatives = evidence.NearArtists };
        }
        string name = Recognition.ArtistForOutput(evidence.ArtistName);
        static string Plain(string value) => System.Text.RegularExpressions.Regex.Replace(value, @"^the\s+", "", System.Text.RegularExpressions.RegexOptions.IgnoreCase);
        if (name.Length == 0 || name == current || !Recognition.Equal(Plain(name), Plain(current))) return FieldDecision.None();
        return evidence.WikidataArtists.Any(label => Recognition.ArtistForOutput(label) == name)
            ? new(name, true, "Interpret: MusicBrainz + Wikidata", [name])
            : FieldDecision.None("Interpret prüfen: abweichende Schreibweise") with { Alternatives = [name] };
    }
}
