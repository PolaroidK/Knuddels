using System.Net.Http;
using System.Text.Json;
using System.Text.RegularExpressions;

namespace Aufbereitung;

// Genre- und Schreibweisenbelege zu genau einem Titel. Jede Quelle liefert ihre eigenen
// Angaben in absteigender Gewichtung; die Entscheidung trifft ausschließlich MetadataConsensus.
public sealed record SongEvidence
{
    public string[] MusicBrainz { get; init; } = [];
    public string[] Wikidata { get; init; } = [];
    public string[] Discogs { get; init; } = [];
    // Angaben zum Interpreten: Sie ordnen ein, belegen aber allein keinen Titel.
    public string[] ArtistHints { get; init; } = [];
    public string[] Titles { get; init; } = [];
    public string[] WikidataTitles { get; init; } = [];
    public string ArtistName { get; init; } = "";
    // Titel und Interpret stehen genau so in MusicBrainz.
    public bool Found { get; init; }
    // Gleicher Titel und gleiche Länge, aber fast gleicher anderer Interpretenname.
    public string[] NearArtists { get; init; } = [];
    public string[] WikidataArtists { get; init; } = [];
}

// Wikidata-Abfragen für viele Titel auf einmal. Ist der Dienst gestört, arbeitet der Lauf
// mit den übrigen Quellen weiter, statt den PC stundenlang warten zu lassen.
internal sealed class Wikidata : IDisposable
{
    static readonly RequestScheduler Shared = new("Wikidata", TimeSpan.FromMilliseconds(1000), 1, TimeSpan.FromMinutes(1));
    readonly RequestScheduler requests;
    readonly HttpClient client;
    DateTimeOffset skipUntil;
    internal Wikidata(HttpMessageHandler? handler = null)
    {
        client = handler is null ? new HttpClient() : new HttpClient(handler);
        requests = handler is null ? Shared : new RequestScheduler("Wikidata-Test", TimeSpan.Zero, 1);
        client.Timeout = TimeSpan.FromSeconds(65);
        client.DefaultRequestHeaders.UserAgent.ParseAdd(MusicBrainz.ProductUserAgent);
        client.DefaultRequestHeaders.Accept.ParseAdd("application/sparql-results+json");
    }
    internal static string Literal(string value) => "\"" + value.Replace("\\", "\\\\").Replace("\"", "\\\"").Replace("\r", " ").Replace("\n", " ") + "\"";
    internal async Task<Dictionary<string, string>[]> Query(string sparql, CancellationToken token)
    {
        if (DateTimeOffset.UtcNow < skipUntil) return [];
        for (int attempt = 0; ; attempt++)
        {
            TimeSpan wait;
            try
            {
                using var body = new FormUrlEncodedContent([new("query", sparql)]);
                using var response = await requests.Run(() => client.PostAsync("https://query.wikidata.org/sparql?format=json", body, token), token, _ => RequestHealth.Neutral).ConfigureAwait(false);
                if (response.IsSuccessStatusCode)
                {
                    using var json = JsonDocument.Parse(await response.Content.ReadAsStringAsync(token).ConfigureAwait(false));
                    return json.RootElement.GetProperty("results").GetProperty("bindings").EnumerateArray().Select(row => row.EnumerateObject()
                        .ToDictionary(cell => cell.Name, cell => cell.Value.GetProperty("value").GetString() ?? "", StringComparer.Ordinal)).ToArray();
                }
                if ((int)response.StatusCode is not (429 or >= 500)) return [];
                wait = response.Headers.RetryAfter?.Delta ?? TimeSpan.FromSeconds(3 * (attempt + 1));
            }
            catch (Exception error) when (error is HttpRequestException or JsonException or KeyNotFoundException || error is OperationCanceledException && !token.IsCancellationRequested)
            { wait = TimeSpan.FromSeconds(3 * (attempt + 1)); }
            if (attempt >= 3 || wait > TimeSpan.FromSeconds(30)) { skipUntil = DateTimeOffset.UtcNow.AddMinutes(2); return []; }
            await Task.Delay(wait + TimeSpan.FromMilliseconds(Random.Shared.Next(100, 900)), token).ConfigureAwait(false);
        }
    }
    public void Dispose() => client.Dispose();
}

public sealed class SongResearch : IDisposable
{
    public const int BatchSize = 25;
    readonly MusicBrainz brainz;
    readonly Wikidata wikidata;
    readonly DiscogsIndex? discogs;
    HashSet<string>? genreList;
    public SongResearch(DiscogsIndex? discogs) : this(new MusicBrainz(), new Wikidata(), discogs) { }
    internal SongResearch(MusicBrainz brainz, Wikidata wikidata, DiscogsIndex? discogs) { this.brainz = brainz; this.wikidata = wikidata; this.discogs = discogs; }

    sealed record Hit(string Id, string Title, string Disambiguation, double Seconds, (string Id, string Name)[] Credits, (string Name, int Votes)[] Tags, bool Plain);
    sealed class Song(Track track)
    {
        internal Track Track { get; } = track;
        internal string Key { get; } = DiscogsIndex.TitleKey(track.Title);
        internal string[] Artists { get; } = DiscogsIndex.ArtistKeys(track.Artist);
        internal string Plain { get; } = Recognition.RemoveTrailingBrackets(track.Title) is { Length: > 0 } plain ? plain : track.Title;
        internal string FirstArtist { get; } = Regex.Replace(Recognition.Credits(track.Artist).FirstOrDefault() ?? track.Artist, @"^the\s+(?=\S)", "", RegexOptions.IgnoreCase);
        internal List<Hit> Groups { get; } = [];
        internal List<Hit> Recordings { get; } = [];
        internal string[] Spellings { get; set; } = [];
        internal string[] NearArtists { get; set; } = [];
        internal (string Id, string Name)? Person => Groups.Concat(Recordings).SelectMany(hit => hit.Credits).Where(Own)
            .Select(credit => ((string, string)?)credit).FirstOrDefault();
        internal bool Own((string Id, string Name) credit) => DiscogsIndex.ArtistKeys(credit.Name).Intersect(Artists, StringComparer.Ordinal).Any();
        internal bool Matches(Hit hit) => hit.Credits.Any(Own) && Regex.Split(hit.Title, @"\s+/\s+").Append(hit.Title).Any(part => DiscogsIndex.TitleKey(part) == Key) && Version(hit);
        internal bool Version(Hit hit) => !RecordingMatcher.VersionConflict(Recognition.WithoutEdition(hit.Title) + " " + hit.Disambiguation, Track.Title + " " + Track.OriginalTitle);
        internal bool Length(Hit hit) => Track.Seconds > 0 && hit.Seconds > 0 && Math.Abs(hit.Seconds - Track.Seconds) <= 8;
    }

    static string Text(JsonElement element, string name) => element.TryGetProperty(name, out var value) && value.ValueKind == JsonValueKind.String ? value.GetString() ?? "" : "";
    static IEnumerable<JsonElement> Items(JsonElement element, string name) =>
        element.TryGetProperty(name, out var list) && list.ValueKind == JsonValueKind.Array ? list.EnumerateArray() : [];
    static (string, int)[] Tags(JsonElement element) => Items(element, "tags").Select(tag => (Text(tag, "name"), tag.TryGetProperty("count", out var count) && count.TryGetInt32(out int votes) ? votes : 0))
        .Where(tag => tag.Item1.Length > 0 && tag.Item2 > 0).ToArray();
    static Hit Read(JsonElement item) => new(Text(item, "id"), Text(item, "title"), Text(item, "disambiguation"),
        item.TryGetProperty("length", out var length) && length.TryGetDouble(out double milliseconds) ? milliseconds / 1000 : 0,
        Items(item, "artist-credit").Where(credit => credit.TryGetProperty("artist", out _))
            .Select(credit => (Text(credit.GetProperty("artist"), "id"), Text(credit.GetProperty("artist"), "name"))).ToArray(),
        Tags(item), !Items(item, "secondary-types").Any());

    // MusicBrainz weist unter Last einzelne Anfragen ab. Dieselbe Anfrage kurz später wiederholen.
    async Task<string> LookupText(string path, CancellationToken token)
    {
        for (int attempt = 0; ; attempt++)
            try { return await brainz.LookupTextAsync(path, token).ConfigureAwait(false); }
            catch (Exception error) when (attempt < 5 && (error is MusicBrainzUnavailableException or ProviderPauseException or HttpRequestException
                || error is OperationCanceledException && !token.IsCancellationRequested))
            {
                var wait = (error switch { MusicBrainzUnavailableException busy => busy.RetryAt, ProviderPauseException pause => pause.RetryAt, _ => DateTimeOffset.UtcNow }) - DateTimeOffset.UtcNow;
                wait = wait < TimeSpan.FromSeconds(2) ? TimeSpan.FromSeconds(2) : wait > TimeSpan.FromSeconds(60) ? TimeSpan.FromSeconds(60) : wait;
                await Task.Delay(wait + TimeSpan.FromMilliseconds(Random.Shared.Next(200, 1500)), token).ConfigureAwait(false);
            }
    }
    async Task<Hit[]> Search(string entity, string list, string query, CancellationToken token)
    {
        using var json = JsonDocument.Parse(await LookupText($"{entity}/?fmt=json&limit=100&query=" + Uri.EscapeDataString(query), token).ConfigureAwait(false));
        return Items(json.RootElement, list).Select(Read).Where(hit => Guid.TryParse(hit.Id, out _)).ToArray();
    }
    async Task<HashSet<string>> GenreList(CancellationToken token)
    {
        if (genreList is not null) return genreList;
        var lines = (await LookupText("genre/all?fmt=txt", token).ConfigureAwait(false)).Split('\n', StringSplitOptions.TrimEntries | StringSplitOptions.RemoveEmptyEntries);
        if (lines.Length < 10) throw new InvalidDataException("Die Genreliste von MusicBrainz ist unvollständig.");
        return genreList = lines.ToHashSet(StringComparer.OrdinalIgnoreCase);
    }
    static string Clause(string field, Song song) => $"({field}:{MusicBrainz.Literal(song.Plain)} AND artistname:{MusicBrainz.Literal(song.FirstArtist)})";

    public async Task<SongEvidence[]> Research(IReadOnlyList<Track> tracks, CancellationToken token)
    {
        if (tracks.Count == 0) return [];
        var songs = tracks.Select(track => new Song(track)).ToArray();
        var known = await GenreList(token).ConfigureAwait(false);
        foreach (var hit in await Search("release-group", "release-groups", string.Join(" OR ", songs.Select(song => Clause("releasegroup", song)).Distinct()), token).ConfigureAwait(false))
            foreach (var song in songs) if (hit.Plain && song.Matches(hit)) song.Groups.Add(hit);
        // Albumtitel ohne eigene Single stehen nur als Aufnahme.
        foreach (var chunk in songs.Where(song => song.Groups.Count == 0).Chunk(8))
            foreach (var hit in await Search("recording", "recordings", string.Join(" OR ", chunk.Select(song => Clause("recording", song)).Distinct()), token).ConfigureAwait(false))
                foreach (var song in chunk) if (song.Matches(hit)) song.Recordings.Add(hit);
        // Nur was bisher keine Quelle genau so kennt, kann verschrieben sein.
        foreach (var song in songs.Where(song => song.Groups.Count + song.Recordings.Count == 0 && discogs?.Contains(song.Track.Title, song.Track.Artist) != true))
        {
            var near = await Search("recording", "recordings", MusicBrainz.BuildQuery(song.Plain, song.Track.Artist), token).ConfigureAwait(false);
            foreach (var hit in near.Where(song.Matches)) song.Recordings.Add(hit);
            if (song.Recordings.Count > 0) continue;
            song.Spellings = near.Where(hit => song.Length(hit) && song.Version(hit) && hit.Credits.Any(song.Own))
                .Select(hit => Recognition.TitleForOutput(hit.Title)).Where(title => MetadataConsensus.NearTitle(song.Track.Title, title)).ToArray();
            song.NearArtists = near.Where(hit => DiscogsIndex.TitleKey(hit.Title) == song.Key && song.Length(hit) && song.Version(hit) && hit.Credits.Length == 1
                && MetadataConsensus.NearName(song.Track.Artist, hit.Credits[0].Name)).Select(hit => hit.Credits[0].Name).Distinct().ToArray();
        }
        var people = songs.Select(song => song.Person?.Id ?? "").Where(id => Guid.TryParse(id, out _)).Distinct().ToArray();
        var personTags = new Dictionary<string, (string Name, (string Name, int Votes)[] Tags)>(StringComparer.Ordinal);
        if (people.Length > 0)
        {
            using var json = JsonDocument.Parse(await LookupText("artist/?fmt=json&limit=100&query=" + Uri.EscapeDataString(string.Join(" OR ", people.Select(id => "arid:" + id))), token).ConfigureAwait(false));
            foreach (var item in Items(json.RootElement, "artists")) personTags[Text(item, "id")] = (Text(item, "name"), Tags(item));
        }
        var wiki = await ReadWikidata(songs, people, token).ConfigureAwait(false);
        string[] Weighted(IEnumerable<(string Name, int Votes)> tags) => tags.Where(tag => known.Contains(tag.Name)).GroupBy(tag => tag.Name, StringComparer.OrdinalIgnoreCase)
            .OrderByDescending(group => group.Sum(tag => tag.Votes)).ThenBy(group => group.Key, StringComparer.OrdinalIgnoreCase).Select(group => group.Key).ToArray();
        return songs.Select(song =>
        {
            string person = song.Person?.Id ?? "";
            var tags = personTags.GetValueOrDefault(person);
            var hits = song.Groups.Concat(song.Recordings).ToArray();
            var wikiSong = wiki.Songs.GetValueOrDefault(song);
            return new SongEvidence
            {
                MusicBrainz = Weighted(hits.SelectMany(hit => hit.Tags)), Discogs = discogs?.Genres(song.Track.Title, song.Track.Artist) ?? [],
                Wikidata = wikiSong?.Genres.Distinct().ToArray() ?? [], WikidataTitles = wikiSong?.Labels.Distinct().ToArray() ?? [],
                ArtistHints = Weighted(tags.Tags ?? []).Take(8).Concat(wiki.Genres.GetValueOrDefault(person) ?? []).Distinct(StringComparer.OrdinalIgnoreCase).ToArray(),
                ArtistName = tags.Name ?? "", WikidataArtists = wiki.Names.GetValueOrDefault(person)?.ToArray() ?? [], Found = hits.Length > 0, NearArtists = song.NearArtists,
                Titles = hits.SelectMany(hit => Regex.Split(hit.Title, @"\s+/\s+")).Where(title => DiscogsIndex.TitleKey(title) == song.Key).Select(Recognition.TitleForOutput).Concat(song.Spellings).ToArray()
            };
        }).ToArray();
    }

    sealed class WikiSong { internal List<string> Genres { get; } = []; internal List<string> Labels { get; } = []; }
    async Task<(Dictionary<Song, WikiSong> Songs, Dictionary<string, HashSet<string>> Genres, Dictionary<string, HashSet<string>> Names)> ReadWikidata(Song[] songs, string[] people, CancellationToken token)
    {
        var bySong = new Dictionary<Song, WikiSong>();
        var genres = new Dictionary<string, HashSet<string>>(StringComparer.Ordinal);
        var names = new Dictionary<string, HashSet<string>>(StringComparer.Ordinal);
        void Add(Song song, Dictionary<string, string> row)
        {
            if (!bySong.TryGetValue(song, out var entry)) bySong[song] = entry = new();
            if (row.TryGetValue("gl", out var genre)) entry.Genres.Add(genre);
            if (row.TryGetValue("l", out var label) && DiscogsIndex.TitleKey(label) == song.Key) entry.Labels.Add(label);
        }
        const string details = "OPTIONAL { ?i wdt:P136 ?g . ?g rdfs:label ?gl FILTER(LANG(?gl)=\"en\") } OPTIONAL { ?i rdfs:label ?l FILTER(LANG(?l) IN (\"en\",\"de\",\"mul\")) }";
        var groups = songs.SelectMany(song => song.Groups.Select(hit => hit.Id)).Distinct().ToArray();
        if (groups.Length > 0)
            foreach (var row in await wikidata.Query($"SELECT ?m ?gl ?l WHERE {{ VALUES ?m {{ {string.Join(' ', groups.Select(Wikidata.Literal))} }} ?i wdt:P436 ?m . {details} }}", token).ConfigureAwait(false))
                foreach (var song in songs.Where(song => song.Groups.Any(hit => hit.Id == row.GetValueOrDefault("m")))) Add(song, row);
        if (people.Length == 0) return (bySong, genres, names);
        foreach (var row in await wikidata.Query($"SELECT ?m ?gl ?l WHERE {{ VALUES ?m {{ {string.Join(' ', people.Select(Wikidata.Literal))} }} ?i wdt:P434 ?m . {details} }}", token).ConfigureAwait(false))
        {
            string id = row.GetValueOrDefault("m") ?? "";
            if (row.TryGetValue("gl", out var genre)) (genres.TryGetValue(id, out var set) ? set : genres[id] = []).Add(genre);
            if (row.TryGetValue("l", out var label)) (names.TryGetValue(id, out var set) ? set : names[id] = []).Add(label);
        }
        var pairs = songs.Where(song => song.Person is not null).SelectMany(song => new[] { song.Track.Title, song.Plain }.Distinct()
            .SelectMany(title => new[] { "en", "de", "mul" }.Select(language => $"({Wikidata.Literal(song.Person!.Value.Id)} {Wikidata.Literal(title)}@{language})"))).Distinct().ToArray();
        foreach (var row in await wikidata.Query($"SELECT DISTINCT ?m ?l ?gl WHERE {{ VALUES (?m ?l) {{ {string.Join(' ', pairs)} }} ?p wdt:P434 ?m . ?i rdfs:label ?l . ?i wdt:P175 ?p . "
            + "?i wdt:P136 ?g . ?g rdfs:label ?gl FILTER(LANG(?gl)=\"en\") }", token).ConfigureAwait(false))
            foreach (var song in songs.Where(song => song.Person?.Id == row.GetValueOrDefault("m") && DiscogsIndex.TitleKey(row.GetValueOrDefault("l")) == song.Key)) Add(song, row);
        return (bySong, genres, names);
    }
    public void Dispose() { brainz.Dispose(); wikidata.Dispose(); }
}
