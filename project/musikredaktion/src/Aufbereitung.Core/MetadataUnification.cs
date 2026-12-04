using System.Net.Http;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using System.Text.Json.Serialization;
using System.Text.RegularExpressions;

namespace Aufbereitung;

public sealed record UnificationEntry(string RelativePath, string Status = UnificationEntry.Waiting, string FileHash = "",
    string Title = "", string Artist = "", string Genre = "", string NewTitle = "", string NewArtist = "", string NewGenre = "",
    string Reason = "", string[]? Alternatives = null, int Attempts = 0, string Recheck = "")
{
    public const string Waiting = "Wartet", Proposal = "Vorschlag", Review = "Prüfen", Unchanged = "Unverändert", Applied = "Übernommen",
        Paused = "Quelle pausiert", Failed = "Nicht lesbar";
    [JsonIgnore] public bool Changes => NewTitle != Title || NewArtist != Artist || NewGenre != Genre;
    [JsonIgnore] public string AlternativesText => Alternatives is { Length: > 0 } ? string.Join(", ", Alternatives) : "";
    [JsonIgnore] public string Summary => Reason + (AlternativesText.Length > 0 ? " · Möglich: " + AlternativesText : "");
}
internal sealed record UnificationRun(int Schema, string Root, bool Paused, UnificationEntry[] Entries, bool Automatic = false, int GenreRule = 1);

// Sammelt Vorschläge für einheitliche Titel, Interpreten und Genres. Bis zur ersten
// Freigabe der Liste liest der Lauf ausschließlich. Danach übernimmt er doppelt belegte
// und regelbasierte Änderungen selbst; Unsicheres bleibt immer zur Prüfung stehen.
public sealed class MetadataUnification : IDisposable
{
    readonly string root, path;
    readonly Func<IReadOnlyList<Track>, CancellationToken, Task<SongEvidence[]>> research;
    readonly DiscogsIndex? discogs;
    readonly IDisposable? owned;
    readonly Dictionary<string, UnificationEntry> entries = new(StringComparer.OrdinalIgnoreCase);
    readonly object gate = new(), saveGate = new();
    readonly CancellationTokenSource lifetime = new();
    CancellationTokenSource? active;
    Task? worker;
    readonly HashSet<string> working = new(StringComparer.OrdinalIgnoreCase);
    const int MaximumAttempts = 8, CurrentGenreRule = 2;
    bool paused = true, userPaused, automatic;
    int unsaved;
    string status = "Noch keine Vorschläge gesucht.";
    internal TimeSpan SourcePause { get; set; } = TimeSpan.FromSeconds(5);
    public Func<CancellationToken, Task<IDisposable>>? Lease { get; set; }
    public Func<IReadOnlyDictionary<string, string>, Task>? Renamed { get; set; }
    public Action<string>? FileChanged { get; set; }
    public event Action? Changed;
    public bool DiscogsAvailable => discogs is not null;
    public bool Paused { get { lock (gate) return paused; } }
    public bool UserPaused { get { lock (gate) return userPaused; } }
    // Erst nach der ersten ausdrücklichen Übernahme wahr; gilt dann auch für neue Titel.
    public bool Automatic
    {
        get { lock (gate) return automatic; }
        set { lock (gate) { if (automatic == value) return; automatic = value; } Save(); Changed?.Invoke(); }
    }
    public bool Running { get { lock (gate) return worker is { IsCompleted: false }; } }
    public string Status { get { lock (gate) return status; } }
    public UnificationEntry[] Entries { get { lock (gate) return entries.Values.OrderBy(entry => entry.Artist, StringComparer.CurrentCultureIgnoreCase)
        .ThenBy(entry => entry.Title, StringComparer.CurrentCultureIgnoreCase).ToArray(); } }

    public MetadataUnification(string root, string dataRoot, string scope) : this(root, dataRoot, scope, null, DiscogsIndex.Current) { }
    internal MetadataUnification(string root, string dataRoot, string scope, Func<IReadOnlyList<Track>, CancellationToken, Task<SongEvidence[]>>? research, DiscogsIndex? discogs)
    {
        this.root = Path.GetFullPath(root); this.discogs = discogs;
        if (research is null) { var live = new SongResearch(discogs); owned = live; research = live.Research; }
        this.research = research;
        // Dieselbe Zuordnung zu Konto und Musikordner wie die Bibliotheksprüfung.
        string name = Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(scope + "\n" + this.root.ToUpperInvariant())))[..24];
        path = Path.Combine(dataRoot, "Angleichung-" + name + ".json");
        try
        {
            if (File.Exists(path) && JsonSerializer.Deserialize<UnificationRun>(File.ReadAllText(path)) is { Schema: 1 } run
                && run.Root.Equals(this.root, StringComparison.OrdinalIgnoreCase))
            {
                foreach (var entry in run.Entries) entries[entry.RelativePath] = run.GenreRule < CurrentGenreRule ? Reconsider(entry) : entry;
                automatic = run.Automatic; userPaused = run.Paused;
            }
        }
        catch (Exception error) when (error is IOException or JsonException or UnauthorizedAccessException) { entries.Clear(); }
        if (entries.Count > 0) status = Summary();
    }
    // Nach der strengeren Genreregel werden fragliche frühere Ergebnisse neu geprüft. Recheck hält das
    // Genre vor der Angleichung fest; solche Vorschläge werden nie automatisch geschrieben.
    static UnificationEntry Reconsider(UnificationEntry entry)
    {
        if (entry.Status is not (UnificationEntry.Applied or UnificationEntry.Proposal) || entry.Genre.Length == 0
            || entry.NewGenre == entry.Genre || entry.Reason.Contains("Von dir angepasst", StringComparison.Ordinal)
            || GenreNames.MainGroup(entry.NewGenre) != GenreNames.DanceGroup || SplitGenres(entry.Genre).Any(genre => GenreNames.MainGroup(genre) == GenreNames.DanceGroup)) return entry;
        return entry with { Status = UnificationEntry.Waiting, Attempts = 0, Recheck = entry.Genre };
    }
    static string[] SplitGenres(string genres) => genres.Split(';', StringSplitOptions.TrimEntries | StringSplitOptions.RemoveEmptyEntries);
    string Summary()
    {
        int Count(string value) => entries.Values.Count(entry => entry.Status == value);
        int waiting = Count(UnificationEntry.Waiting) + Count(UnificationEntry.Paused);
        int proposals = Count(UnificationEntry.Proposal);
        return $"{proposals} {(proposals == 1 ? "Vorschlag" : "Vorschläge")} · {Count(UnificationEntry.Review)} zu prüfen · {Count(UnificationEntry.Unchanged)} unverändert · "
            + $"{Count(UnificationEntry.Applied)} übernommen" + (waiting > 0 ? $" · {waiting} noch offen" : "");
    }
    string SafePath(string relative)
    {
        string full = Path.GetFullPath(Path.Combine(root, relative));
        if (Path.IsPathRooted(relative) || !full.StartsWith(root.TrimEnd(Path.DirectorySeparatorChar) + Path.DirectorySeparatorChar, StringComparison.OrdinalIgnoreCase)
            || !Path.GetExtension(full).Equals(".mp3", StringComparison.OrdinalIgnoreCase)) throw new InvalidDataException("Ein Pfad liegt außerhalb des Musikordners.");
        for (string? part = full; part is not null && !part.Equals(root, StringComparison.OrdinalIgnoreCase); part = Path.GetDirectoryName(part))
            if ((File.Exists(part) || Directory.Exists(part)) && File.GetAttributes(part).HasFlag(FileAttributes.ReparsePoint))
                throw new InvalidDataException("Verknüpfte Musikdateien werden nicht geprüft.");
        return full;
    }
    public void Start(IEnumerable<string> files)
    {
        lock (gate)
        {
            var current = files.Select(file => Path.GetRelativePath(root, file)).ToHashSet(StringComparer.OrdinalIgnoreCase);
            foreach (string gone in entries.Keys.Where(key => !current.Contains(key)).ToArray()) entries.Remove(gone);
            foreach (string file in current) entries.TryAdd(file, new(file));
            foreach (var open in entries.Values.Where(entry => entry is { Status: UnificationEntry.Paused, Recheck.Length: > 0 }).ToArray()) entries[open.RelativePath] = open with { Attempts = 0 };
            paused = userPaused = false;
        }
        Save(); StartWorker();
    }
    // Nach einem Programmstart oder bei neuen Dateien; eine eigene Pause bleibt bestehen.
    public void Resume(IEnumerable<string> files) { if (!UserPaused) Start(files); }
    public void SetPaused(bool value)
    {
        CancellationTokenSource? cancel;
        lock (gate) { paused = userPaused = value; cancel = value ? active : null; if (value) status = "Angehalten · " + Summary(); }
        try { cancel?.Cancel(); } catch (ObjectDisposedException) { }
        Save(); if (!value) StartWorker();
        Changed?.Invoke();
    }
    void StartWorker()
    {
        lock (gate)
        {
            if (paused || lifetime.IsCancellationRequested || worker is { IsCompleted: false }) return;
            var source = active = CancellationTokenSource.CreateLinkedTokenSource(lifetime.Token);
            worker = Task.Run(() => RunAsync(source));
            _ = worker.ContinueWith(_ => Changed?.Invoke(), CancellationToken.None, TaskContinuationOptions.None, TaskScheduler.Default);
        }
        Changed?.Invoke();
    }
    void Put(UnificationEntry entry, bool force = false)
    {
        lock (gate) { if (!entries.ContainsKey(entry.RelativePath)) return; entries[entry.RelativePath] = entry; unsaved++; force |= unsaved >= 100; }
        if (force) Save();
        Changed?.Invoke();
    }
    void Save()
    {
        lock (saveGate)
        {
            UnificationRun run;
            lock (gate) { run = new(1, root, userPaused, entries.Values.ToArray(), automatic, CurrentGenreRule); unsaved = 0; }
            AtomicFileStore.WriteJson(path, run);
        }
    }
    // Titel werden gebündelt abgefragt: Je Bündel genügen wenige Anfragen, statt jeden Titel
    // einzeln durch die Warteschlange der Quellen zu schicken.
    async Task RunAsync(CancellationTokenSource source)
    {
        try { await Task.WhenAll(LoopAsync(source.Token), LoopAsync(source.Token)).ConfigureAwait(false); }
        finally { lock (gate) { if (ReferenceEquals(active, source)) active = null; } source.Dispose(); }
        lock (gate) status = paused ? "Angehalten · " + Summary() : Summary();
        Save();
    }
    async Task LoopAsync(CancellationToken token)
    {
        while (true)
        {
            UnificationEntry[] next;
            lock (gate)
            {
                if (paused || token.IsCancellationRequested) return;
                next = entries.Values.Where(entry => !working.Contains(entry.RelativePath)).Where(entry => entry.Status == UnificationEntry.Waiting || entry.Status == UnificationEntry.Paused && entry.Attempts < MaximumAttempts)
                    .OrderBy(entry => entry.Attempts).ThenBy(entry => entry.RelativePath, StringComparer.OrdinalIgnoreCase).Take(SongResearch.BatchSize).ToArray();
                if (next.Length == 0) return;
                foreach (var entry in next) working.Add(entry.RelativePath);
                int remaining = entries.Values.Count(entry => entry.Status is UnificationEntry.Waiting or UnificationEntry.Paused);
                status = $"{entries.Count - remaining} von {entries.Count} Titeln geprüft · Suche läuft";
            }
            Changed?.Invoke();
            try { await ExamineAsync(next, token).ConfigureAwait(false); }
            catch (OperationCanceledException) when (token.IsCancellationRequested) { return; }
            finally { lock (gate) foreach (var entry in next) working.Remove(entry.RelativePath); }
        }
    }
    async Task ExamineAsync(UnificationEntry[] next, CancellationToken token)
    {
        var read = new List<(UnificationEntry Entry, Track Track)>();
        foreach (var entry in next)
            try { read.Add((entry, await ReadTrack(entry, token).ConfigureAwait(false))); }
            catch (Exception error) when (error is IOException or UnauthorizedAccessException or InvalidDataException or TagLib.CorruptFileException)
            { Put(entry with { Status = UnificationEntry.Failed, Reason = error.Message, Attempts = entry.Attempts + 1 }); }
        var searchable = read.Where(item => Searchable(item.Track)).ToArray();
        try
        {
            var evidence = await research(searchable.Select(item => item.Track).ToArray(), token).ConfigureAwait(false);
            var found = searchable.Zip(evidence).ToDictionary(pair => pair.First.Entry.RelativePath, pair => pair.Second, StringComparer.OrdinalIgnoreCase);
            var sure = new List<string>();
            foreach (var (entry, track) in read)
            {
                var result = Decide(entry, track, found.GetValueOrDefault(entry.RelativePath));
                Put(result);
                if (result is { Status: UnificationEntry.Proposal, Changes: true, Recheck: "" }) sure.Add(result.RelativePath);
            }
            if (Automatic && sure.Count > 0) await Apply(sure, token).ConfigureAwait(false);
        }
        catch (OperationCanceledException) when (token.IsCancellationRequested) { throw; }
        catch (Exception error) when (error is HttpRequestException or InvalidOperationException or InvalidDataException or JsonException or OperationCanceledException or KeyNotFoundException)
        {
            foreach (var (entry, _) in read)
            {
                int attempts = entry.Attempts + 1;
                // Ein Quellenausfall beendet eine Nachprüfung nicht; sie läuft beim nächsten Start weiter.
                Put(entry with { Status = attempts >= MaximumAttempts && entry.Recheck.Length == 0 ? UnificationEntry.Review : UnificationEntry.Paused, Attempts = attempts,
                    Reason = attempts >= MaximumAttempts && entry.Recheck.Length == 0 ? "Quellen nicht erreichbar, bitte später erneut suchen" : "Quelle vorübergehend nicht erreichbar: " + error.Message });
            }
            await Task.Delay(SourcePause, token).ConfigureAwait(false);
        }
    }
    async Task<Track> ReadTrack(UnificationEntry entry, CancellationToken token)
    {
        string file = SafePath(entry.RelativePath);
        using var lease = Lease is null ? null : await Lease(token).ConfigureAwait(false);
        var track = await Task.Run(() => Cleaner.Read(file, token: token), token).ConfigureAwait(false);
        if (track.Failed || track.TransientFailure) throw new IOException(track.LastFailure);
        // Nutzerentscheid 30.11.2026: Frühere Angaben „von Hand“ sind hier kein Schutz mehr. Auch
        // Sammelbestätigungen hatten unveränderte Werte so gespeichert.
        track.Title = Recognition.TitleForOutput(track.OriginalTitle); track.Artist = Recognition.ArtistForOutput(track.OriginalArtist);
        return track;
    }
    static bool Searchable(Track track) => track.Title.Length > 0 && track.Artist.Length > 0 && GenreNames.Key(track.Genre) != GenreNames.Key("Jingle");
    static bool OtherRecording(string title) => Regex.IsMatch(title, @"\((?:[^()]*\s)?(?:remix|mix|edit|bootleg|mashup)\b[^()]*\)", RegexOptions.IgnoreCase | RegexOptions.CultureInvariant);
    UnificationEntry Decide(UnificationEntry entry, Track track, SongEvidence? evidence)
    {
        string title = track.OriginalTitle, artist = track.OriginalArtist, genre = string.Join("; ", track.Genres);
        string expected = entry.NewGenre;
        // Hat sich das Genre seitdem geändert, gilt die Datei und nicht mehr der frühere Stand.
        if (entry.Recheck.Length > 0 && genre != expected && genre != entry.Recheck) entry = entry with { Recheck = "" };
        entry = entry with { FileHash = track.OriginalHash, Title = title, Artist = artist, Genre = genre, NewTitle = title, NewArtist = artist, NewGenre = genre, Alternatives = [] };
        if (track.Title.Length == 0 || track.Artist.Length == 0) return entry with { Status = UnificationEntry.Review, Reason = "Titel oder Interpret fehlt" };
        if (evidence is null) return entry with { Status = UnificationEntry.Unchanged, Reason = "Jingle" };
        string newTitle = track.Title, newArtist = track.Artist, newGenre = genre;
        var reasons = new List<string>(); var alternatives = new List<string>(); bool review = false;
        if (newTitle != title) reasons.Add("Einheitlicher Titel");
        if (newArtist != artist) reasons.Add("Einheitlicher Interpret");
        void Take(FieldDecision decision, Action<string> apply)
        {
            if (decision.Confirmed) { apply(decision.Value); reasons.Add(decision.Reason); return; }
            if (decision.Reason.Length == 0) return;
            reasons.Add(decision.Reason);
            if (decision.Alternatives.Length > 0) { review = true; alternatives.AddRange(decision.Alternatives); }
        }
        Take(MetadataConsensus.Title(newTitle, newArtist, evidence, discogs), value => newTitle = value);
        Take(MetadataConsensus.Artist(newArtist, newTitle, evidence, discogs), value => newArtist = value);
        Take(MetadataConsensus.Genre(entry.Recheck.Length > 0 ? SplitGenres(entry.Recheck) : track.Genres, evidence, OtherRecording(newTitle)), value => newGenre = value);
        // Bleibt es bei einem Tanzgenre, war das frühere Ergebnis passend und wird nicht erneut verschoben.
        if (entry.Recheck.Length > 0 && genre == expected && GenreNames.MainGroup(newGenre) == GenreNames.DanceGroup) newGenre = genre;
        // Auch bestätigte Angaben können falsch geschrieben sein. Kennt keine Quelle diese
        // Schreibweise, gilt der Titel nicht still als richtig.
        if (newGenre.Length == 0) review = true;
        bool unknown = !evidence.Found && evidence.Wikidata.Length == 0 && discogs?.Contains(newTitle, newArtist) != true;
        if (unknown && newTitle == track.Title && newArtist == track.Artist)
        { review = true; reasons.Add("In keiner Quelle gefunden: Schreibweise prüfen"); }
        var result = entry with { NewTitle = newTitle, NewArtist = newArtist, NewGenre = newGenre, Reason = string.Join(" · ", reasons.Distinct()), Alternatives = alternatives.Distinct().ToArray() };
        if (result.Recheck.Length > 0)
        {
            if (!result.Changes && genre == expected && genre != result.Recheck) return result with { Status = UnificationEntry.Applied, Genre = result.Recheck, Recheck = "" };
            if (newGenre != genre) result = result with { Reason = "Genre neu geprüft · " + result.Reason };
        }
        return result with { Status = result.Changes ? UnificationEntry.Proposal : review ? UnificationEntry.Review : UnificationEntry.Unchanged };
    }
    // Eigene Korrektur in der Vorschlagsliste; geschrieben wird weiterhin erst mit Apply.
    public void Edit(string relative, string title, string artist, string genre)
    {
        UnificationEntry entry;
        lock (gate) { if (!entries.TryGetValue(relative, out entry!) || entry.FileHash.Length == 0) return; }
        title = title.Trim(); artist = artist.Trim(); genre = genre.Trim();
        if (title.Length == 0 || artist.Length == 0 || genre.Length > 0 && !GenreEnrichment.IsValidGenre(genre)) return;
        var edited = entry with { NewTitle = title, NewArtist = artist, NewGenre = genre };
        Put(edited with { Status = edited.Changes ? UnificationEntry.Proposal : entry.Status, Reason = edited == entry || entry.Reason.Contains("Von dir angepasst") ? entry.Reason
            : entry.Reason.Length > 0 ? entry.Reason + " · Von dir angepasst" : "Von dir angepasst" }, force: true);
    }
    readonly SemaphoreSlim applying = new(1, 1);
    public async Task<(int Applied, int Skipped, string? Error)> Apply(IEnumerable<string> selected, CancellationToken token = default)
    {
        await applying.WaitAsync(token).ConfigureAwait(false);
        try { return await ApplyCore(selected, token).ConfigureAwait(false); }
        finally { applying.Release(); }
    }
    async Task<(int Applied, int Skipped, string? Error)> ApplyCore(IEnumerable<string> selected, CancellationToken token)
    {
        int applied = 0, skipped = 0; string? problem = null;
        foreach (string relative in selected.ToArray())
        {
            token.ThrowIfCancellationRequested();
            UnificationEntry? entry;
            lock (gate) entries.TryGetValue(relative, out entry);
            if (entry is not { Status: UnificationEntry.Proposal, Changes: true }) { skipped++; continue; }
            try
            {
                string file = SafePath(relative);
                using var lease = Lease is null ? null : await Lease(token).ConfigureAwait(false);
                var track = await Task.Run(() => Cleaner.Read(file, token: token), token).ConfigureAwait(false);
                if (track.Failed || track.TransientFailure) throw new IOException(track.LastFailure);
                if (track.OriginalHash != entry.FileHash) { Put(entry with { Status = UnificationEntry.Waiting, Reason = "Datei seit der Suche geändert" }, true); skipped++; continue; }
                bool names = entry.NewTitle != entry.Title || entry.NewArtist != entry.Artist, own = entry.Reason.Contains("Von dir angepasst", StringComparison.Ordinal);
                track.Title = entry.NewTitle; track.Artist = entry.NewArtist;
                // Ein gespeicherter Treffer darf die bestätigte Schreibweise später nicht zurückstellen.
                if (names && track.ConfirmedRecording is { } known && (Recognition.TitleForOutput(known.Title) != entry.NewTitle
                    || Recognition.ArtistForOutput(known.Artist) != entry.NewArtist))
                    track.ConfirmedRecording = known with { Title = entry.NewTitle, Artist = entry.NewArtist };
                if (names) { if (entry.NewTitle != entry.Title) track.TitleEdited = own; if (entry.NewArtist != entry.Artist) track.ArtistEdited = own; }
                if (entry.NewGenre != entry.Genre)
                {
                    track.Genres = entry.NewGenre.Length == 0 ? [] : GenreEnrichment.Normalize([entry.NewGenre]);
                    track.Subgenre = ""; track.GenreSource = own ? "Manuell" : "Quellenabgleich";
                }
                track.Completed = false; track.NeedsRecognitionReview = track.PreserveOriginalTags = false;
                if (!await Cleaner.TryApplyMetadataSnapshotAsync(track, names, token).ConfigureAwait(false))
                { Put(entry with { Status = UnificationEntry.Waiting, Reason = "Datei wurde gleichzeitig geändert" }, true); skipped++; continue; }
                if (track.Outcome is not { Tags.Successful: true, Storage.Successful: true } || names && track.Outcome.Rename.State == "Fehler")
                    throw new IOException(("Die Angaben konnten nicht vollständig gespeichert werden. " + track.Outcome?.ProblemText).Trim());
                if (track.Path != file && Renamed is { } renamed) await renamed(new Dictionary<string, string> { [file] = track.Path }).ConfigureAwait(false);
                FileChanged?.Invoke(track.Path);
                string moved = Path.GetRelativePath(root, track.Path);
                lock (gate)
                {
                    entries.Remove(relative);
                    entries[moved] = entry with { RelativePath = moved, FileHash = track.OriginalHash, Status = UnificationEntry.Applied, Recheck = "" };
                }
                Save(); Changed?.Invoke(); applied++;
            }
            catch (Exception error) when (error is IOException or UnauthorizedAccessException or InvalidOperationException or InvalidDataException or TagLib.CorruptFileException)
            { skipped++; problem ??= entry.Artist + " – " + entry.Title + ": " + error.Message; Put(entry with { Reason = "Nicht gespeichert: " + error.Message }, true); }
        }
        lock (gate) status = Summary();
        Changed?.Invoke();
        return (applied, skipped, problem);
    }
    public static string Table(IEnumerable<UnificationEntry> rows)
    {
        static string Cell(string value)
        {
            // Tabellenprogramme dürfen Musiktitel nicht als Formel ausführen.
            if (value.Length > 0 && "=+-@\t\r".Contains(value[0])) value = "'" + value;
            return "\"" + value.Replace("\"", "\"\"") + "\"";
        }
        var text = new StringBuilder("Status;Interpret vorher;Interpret nachher;Titel vorher;Titel nachher;Genre vorher;Genre nachher;Begründung;Weitere Möglichkeiten;Datei\r\n");
        foreach (var row in rows)
            text.AppendJoin(';', new[] { row.Status, row.Artist, row.NewArtist, row.Title, row.NewTitle, row.Genre, row.NewGenre, row.Reason, row.AlternativesText, row.RelativePath }.Select(Cell)).Append("\r\n");
        return text.ToString();
    }
    public void Dispose()
    {
        lifetime.Cancel(); CancellationTokenSource? cancel; lock (gate) cancel = active;
        try { cancel?.Cancel(); } catch (ObjectDisposedException) { }
        try { Save(); } catch (Exception error) when (error is IOException or UnauthorizedAccessException) { }
        owned?.Dispose();
    }
}
