using System.Net.Http;
using System.Collections.Concurrent;
using System.Text.Json;
using System.Text.RegularExpressions;

namespace Aufbereitung;

// Lesekompatibilität mit gespeicherten Treffern älterer Versionen; kein Webanbieter mehr.
public sealed record WebEvidence(string Url, string Publication, string Channel, string Version, bool Licensed = false);

public sealed record Recording(string Title, string Artist, double Seconds, string Id, int Score)
{
    public string Length => RecordingMatcher.Duration(Seconds);
    public string Disambiguation { get; init; } = "";
    public string Source { get; init; } = "MusicBrainz";
    public double AudioScore { get; init; }
    public bool AudioRecordingAmbiguous { get; init; }
    public string AcoustId { get; init; } = "";
    public string[] ArtistIds { get; init; } = [];
    public string[] Isrcs { get; init; } = [];
    public WebEvidence? Web { get; init; }
    public string[] Genres { get; init; } = [];
    public string ReleaseDate { get; init; } = "";
    public string ReleaseDateSource { get; init; } = "";
    public string GenreBasis { get; init; } = "";
    public string[] GenreEvidence { get; init; } = [];
    public string GenreFileHash { get; init; } = "";
    public bool SourceChecksComplete { get; init; } = true;
    public string[] FeaturedCredits { get; init; } = [];
    public string[] RemixCredits { get; init; } = [];
    public string VersionIdentity { get; init; } = "";
    public string[] MetadataSources { get; init; } = [];
    public string DiscoverySource { get; init; } = "";
}

public sealed class MusicBrainz : IDisposable
{
    static readonly RequestScheduler SharedRequests = new("MusicBrainz", TimeSpan.FromMilliseconds(1300), 4);
    readonly HttpClient client;
    internal bool UsesLiveService { get; }
    readonly KeyedSingleFlight<Recording> recordingFlights = new();
    readonly KeyedSingleFlight<List<Recording>> searchFlights = new();
    readonly RequestScheduler requests;
    readonly ConcurrentDictionary<string, (DateTime Until, DateTime Updated, List<Recording> Records)> searchCache = new();
    readonly ConcurrentDictionary<string, (DateTime Until, Recording Record)> recordingCache = new(StringComparer.OrdinalIgnoreCase);
    MusicBrainzUnavailableException? blockedService, blockedSearch;
    public MusicBrainz(HttpMessageHandler? handler = null)
        : this(handler, handler == null ? SharedRequests : new RequestScheduler("MusicBrainz-Test", TimeSpan.Zero, 1)) { }
    internal MusicBrainz(HttpMessageHandler? handler, RequestScheduler scheduler)
    {
        client = handler == null ? new HttpClient() : new HttpClient(handler);
        UsesLiveService = handler == null;
        requests = scheduler;
        client.Timeout = TimeSpan.FromSeconds(25);
        client.DefaultRequestHeaders.UserAgent.ParseAdd(ProductUserAgent);
        client.DefaultRequestHeaders.Accept.ParseAdd("application/json");
    }
    // Neutrale Produktkennung ohne persönliche Konto- oder Kontaktangaben.
    internal static string ProductUserAgent
    {
        get
        {
            var version = (System.Reflection.Assembly.GetEntryAssembly() ?? typeof(MusicBrainz).Assembly).GetName().Version ?? new Version(1, 0);
            return $"MischWerk-Musikredaktion/{version.Major}.{version.Minor}";
        }
    }
    internal static string Literal(string s) => "\"" + Regex.Replace(s, @"([+\-&|!(){}\[\]^\""~*?:\\/])", @"\$1") + "\"";
    public static string BuildQuery(string title,string artist)
    {
        string exact=artist.Trim().Length==0?$"recording:{Literal(title)}":$"(recording:{Literal(title)} AND artist:{Literal(artist)}) OR (recording:{Literal(artist)} AND artist:{Literal(title)}) OR recording:{Literal(title)}";
        var words=Regex.Matches(title,@"[\p{L}\p{Nd}]+").Cast<Match>().Select(m=>m.Value).Where(w=>w.Length>1).Take(8).Select(w=>w.Length>3?w+"~1":Literal(w)).ToArray();
        return words.Length>0?exact+" OR recording:("+string.Join(" AND ",words)+")":exact;
    }
    public Task<List<Recording>> Search(string title, string artist, CancellationToken token) => Search(title, artist, 0, token);
    public static string BuildFocusedQuery(string title, string artist)
    {
        var names = Recognition.Credits(artist).Prepend(artist).Where(s => !string.IsNullOrWhiteSpace(s)).Distinct(StringComparer.OrdinalIgnoreCase);
        string credits = string.Join(" OR ", names.Select(n => "artistname:" + Literal(n)).Concat(names.Select(n =>
            Regex.Matches(n, @"[\p{L}\p{Nd}]+").Select(word => word.Value).Where(word => word.Length > 1).Take(8).ToArray())
            .Where(words => words.Length > 0).Select(words => "artistname:(" + string.Join(" AND ", words.Select(word => word.Length >= 5 ? word + "~1" : Literal(word))) + ")")));
        return "recording:" + Literal(title) + (credits.Length == 0 ? "" : " AND (" + credits + ")");
    }
    public Task<List<Recording>> SearchFocused(string title, string artist, CancellationToken token, Action<string>? status = null, bool retryTransient = false, bool refresh = false) =>
        SearchQuery(BuildFocusedQuery(title, artist), token, status, retryTransient, refresh);
    public static string BuildDurationQuery(string title, string artist, double seconds)
    {
        string query = BuildQuery(title, artist);
        if (!double.IsFinite(seconds) || seconds <= 0) return query;
        long from = (long)Math.Max(0, Math.Floor((seconds - 8) * 1000)), to = (long)Math.Ceiling((seconds + 8) * 1000);
        return $"({query}) AND dur:[{from} TO {to}]";
    }
    public async Task<List<Recording>> Search(string title, string artist, double seconds, CancellationToken token, bool all = false, Action<string>? status = null, bool retryTransient = true, bool refresh = false)
    {
        var records = await SearchQuery(all ? BuildQuery(title, artist) : BuildDurationQuery(title, artist, seconds), token, status, retryTransient, refresh);
        if (records.Count == 0 && !all && double.IsFinite(seconds) && seconds > 0)
            records = await SearchQuery(BuildQuery(title, artist), token, status, retryTransient, refresh);
        return records;
    }
    public async Task<Recording> GetRecording(string id, CancellationToken token, bool retryTransient = true, bool refresh = false)
    {
        if (!Guid.TryParse(id, out _)) throw new InvalidOperationException("Ungültige Aufnahme-ID.");
        string key = Guid.Parse(id).ToString("D");
        DateTime refreshBaseline = recordingCache.TryGetValue(key, out var previous) ? previous.Until : DateTime.MinValue;
        return await recordingFlights.Run(key, async stop =>
        {
            var token = stop;
            if (recordingCache.TryGetValue(key, out var cached) && cached.Until > DateTime.UtcNow &&
                (!refresh || cached.Until > refreshBaseline)) return cached.Record;
            using var item = await GetJson("https://musicbrainz.org/ws/2/recording/" + id + "?fmt=json&inc=artist-credits+genres+tags", token, retryTransient: retryTransient);
            if (item.RootElement.ValueKind != JsonValueKind.Object || !item.RootElement.TryGetProperty("id", out var returned)
                || returned.ValueKind != JsonValueKind.String || !string.Equals(returned.GetString(), key, StringComparison.OrdinalIgnoreCase))
                throw new InvalidDataException("MusicBrainz hat keine passend gebundene Aufnahme zurückgegeben.");
            using var wrapper = JsonDocument.Parse("{\"recordings\":[" + item.RootElement.GetRawText() + "]}");
            var record = Parse(wrapper.RootElement).Single();
            foreach (string old in recordingCache.Where(pair => pair.Value.Until <= DateTime.UtcNow).Select(pair => pair.Key).ToArray()) recordingCache.TryRemove(old, out _);
            if (recordingCache.Count >= 256)
                foreach (string old in recordingCache.OrderBy(pair => pair.Value.Until).Take(recordingCache.Count - 255).Select(pair => pair.Key).ToArray()) recordingCache.TryRemove(old, out _);
            recordingCache[key] = (DateTime.UtcNow.AddMinutes(30), record);
            return record;
        }, token);
    }
    internal Task<string> LookupTextAsync(string path, CancellationToken token) => GetText("https://musicbrainz.org/ws/2/" + path, token);
    async Task<List<Recording>> SearchQuery(string query, CancellationToken token, Action<string>? status, bool retryTransient, bool refresh = false)
    {
        DateTime refreshBaseline = DateTime.UtcNow;
        return await searchFlights.Run(query, async stop =>
        {
            var token = stop;
            token.ThrowIfCancellationRequested();
            if (searchCache.TryGetValue(query, out var cached) && cached.Until > DateTime.UtcNow &&
                (!refresh || cached.Updated >= refreshBaseline)) return cached.Records.ToList();
            using var document = await GetJson("https://musicbrainz.org/ws/2/recording/?fmt=json&limit=100&query=" + Uri.EscapeDataString(query), token, status, retryTransient);
            var records = Parse(document.RootElement);
            // Nur erfolgreiche Treffer behalten. Fehler und leere Antworten nicht festschreiben.
            if (records.Count > 0)
            {
                if (searchCache.Count >= 128)
                    foreach (var old in searchCache.OrderBy(entry => entry.Value.Until).Take(1)) searchCache.TryRemove(old.Key, out _);
                searchCache[query] = (DateTime.UtcNow.AddMinutes(10), DateTime.UtcNow, records.ToList());
            }
            return records;
        }, token);
    }
    async Task<JsonDocument> GetJson(string url, CancellationToken token, Action<string>? status = null, bool retryTransient = true) =>
        JsonDocument.Parse(await GetText(url, token, status, retryTransient));
    async Task<string> GetText(string url, CancellationToken token, Action<string>? status = null, bool retryTransient = true)
    {
        using var timing = PerformanceTrace.Measure("MusicBrainz");
        bool search = url.Contains("query=", StringComparison.Ordinal);
        if (blockedService?.RetryAt > DateTimeOffset.UtcNow) throw blockedService;
        if (search && blockedSearch?.RetryAt > DateTimeOffset.UtcNow) throw blockedSearch;
        int attempts = retryTransient ? 3 : 1;
        for (int attempt = 0; attempt < attempts; attempt++)
        {
            token.ThrowIfCancellationRequested();
            var watch = System.Diagnostics.Stopwatch.StartNew();
            try
            {
                using var response = await requests.Run(() => client.GetAsync(url, token), token, response =>
                {
                    int code = (int)response.StatusCode;
                    if (response.IsSuccessStatusCode) return RequestHealth.Success;
                    if ((code is 408 or 429 or 500 or 502 or 503 or 504) && MusicBrainzAvailability.Classify(response) != MusicBrainzFailure.SearchBusy)
                        return RequestHealth.Failure;
                    return RequestHealth.Neutral;
                });
                watch.Stop();
                string zone = MusicBrainzAvailability.Header(response, "X-RateLimit-Zone"), who = MusicBrainzAvailability.Header(response, "X-RateLimit-Who");
                MusicBrainzDiagnostics.Record(new(DateTimeOffset.UtcNow, search ? "search" : "lookup", (int)response.StatusCode, zone, who,
                    MusicBrainzAvailability.Header(response, "X-RateLimit-Limit"), MusicBrainzAvailability.Header(response, "X-RateLimit-Remaining"),
                    MusicBrainzAvailability.Header(response, "X-RateLimit-Reset"), attempt + 1, watch.Elapsed.TotalMilliseconds));
                if ((int)response.StatusCode is 408 or 429 or 500 or 502 or 503 or 504)
                {
                    TimeSpan delay = MusicBrainzAvailability.Delay(response, attempt, DateTimeOffset.UtcNow);
                    var retryAt = DateTimeOffset.UtcNow + delay;
                    var failure = MusicBrainzAvailability.Classify(response);
                    if (failure != MusicBrainzFailure.SearchBusy)
                    {
                        if ((response.StatusCode == System.Net.HttpStatusCode.TooManyRequests || response.Headers.RetryAfter != null) &&
                            (!retryTransient || attempt == attempts - 1 || delay > TimeSpan.FromSeconds(30)))
                            requests.PauseUntil(retryAt);
                    }
                    string? text = delay > TimeSpan.FromSeconds(30) ? "MusicBrainz bittet um eine längere Pause. Bitte später erneut suchen." :
                        retryTransient && attempt == 2 ? "MusicBrainz bleibt nach drei Versuchen ausgelastet. Bitte später erneut suchen." : null;
                    var issue = new MusicBrainzUnavailableException(failure, (int)response.StatusCode, zone, who, retryAt, text);
                    if (failure == MusicBrainzFailure.SearchBusy) blockedSearch = issue; else blockedService = issue;
                    if (!retryTransient || attempt == attempts - 1 || delay > TimeSpan.FromSeconds(30)) throw issue;
                    await Task.Delay(delay, token);
                    status?.Invoke($"MusicBrainz ausgelastet · erneuter Versuch {attempt + 2} von {attempts} …");
                    continue;
                }
                response.EnsureSuccessStatusCode();
                return await response.Content.ReadAsStringAsync(token);
            }
            catch (HttpRequestException ex) when (ex is not ProviderPauseException && retryTransient && ex.StatusCode == null && attempt < attempts - 1)
            {
                await Task.Delay(TimeSpan.FromSeconds(2 * (attempt + 1)), token);
                status?.Invoke($"Verbindung wird erneut aufgebaut · Versuch {attempt + 2} von {attempts} …");
            }
        }
        throw new InvalidOperationException("MusicBrainz ist derzeit nicht erreichbar.");
    }
    // Die Nennung auf einer Veröffentlichung schwankt (Cora/CORA, Zayn/ZAYN). Unterscheidet
    // sie sich nur in der Schreibweise, gilt der Hauptname; echte andere Namen bleiben.
    static string? CreditName(JsonElement credit)
    {
        string? main = credit.TryGetProperty("artist", out var artist) && artist.ValueKind == JsonValueKind.Object
            && artist.TryGetProperty("name", out var value) ? value.GetString() : null;
        if (!credit.TryGetProperty("name", out var credited)) return main;
        string? shown = credited.GetString();
        return main != null && Recognition.Equal(main, shown) && Recognition.Credits(main).Length == Recognition.Credits(shown ?? "").Length ? main : shown;
    }
    public static List<Recording> Parse(JsonElement root)
    {
        var result = new List<Recording>();
        if (!root.TryGetProperty("recordings", out var recordings)) return result;
        foreach (var item in recordings.EnumerateArray())
        {
            string title = item.GetProperty("title").GetString() ?? "";
            string artist = "";
            if (item.TryGetProperty("artist-credit", out var credits))
                foreach (var credit in credits.EnumerateArray())
                {
                    artist += CreditName(credit);
                    if (credit.TryGetProperty("joinphrase", out var join)) artist += join.GetString();
                }
            double seconds = item.TryGetProperty("length", out var len) && len.TryGetDouble(out double ms) ? ms / 1000 : 0;
            int score = item.TryGetProperty("score", out var s) && int.TryParse(s.ToString(), out int n) ? n : 0;
            string note = item.TryGetProperty("disambiguation", out var disambiguation) ? disambiguation.GetString() ?? "" : "";
            string[] genres = [];
            // Allgemeine Community-Tags enthalten auch Stimmungen und Werbung.
            // Nur die ausdrücklich als Genres geführten Werte ergänzen das Genre.
            foreach (string field in new[] { "genres" })
            {
                if (item.TryGetProperty(field, out var genreItems) && genreItems.ValueKind == JsonValueKind.Array)
                    genres = GenreEnrichment.Normalize(genreItems.EnumerateArray().Where(g => g.TryGetProperty("count", out var count) && count.TryGetInt32(out int votes) && votes > 0 &&
                        g.TryGetProperty("name", out var name) && name.ValueKind == JsonValueKind.String)
                        .OrderByDescending(g => g.GetProperty("count").GetInt32()).ThenBy(g => g.GetProperty("name").GetString(), StringComparer.Ordinal)
                        .Select(g => g.GetProperty("name").GetString()!));
                if (genres.Length > 0) break;
            }
            string releaseDate = item.TryGetProperty("first-release-date", out var date) && date.ValueKind == JsonValueKind.String ? date.GetString() ?? "" : "";
            result.Add(new(title, artist, seconds, item.GetProperty("id").GetString() ?? "", score)
            { Disambiguation = note, Genres = GenreEnrichment.Normalize(genres), ReleaseDate = releaseDate, ReleaseDateSource = "MusicBrainz" });
        }
        return result.DistinctBy(r => r.Id).ToList();
    }
    public void Dispose() { client.Dispose();  }
}
