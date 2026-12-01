using System.Text.Json;
using System.Text.RegularExpressions;

namespace Aufbereitung;

// Lokaler Verarbeitungsstand für bereits bereinigte Dateien.
public sealed record CategoryStamp(string Hash, string[] Values, bool Manual, int Year, string YearSource, int YearPriority,
    string Hints, string Language = "", int Revision = 2);

public sealed record ProcessingStamp(string Hash, string Title, string Artist, string[] Genres, double Seconds, int SampleRate, int Channels,
    int CleanRevision, int GainRevision, CategoryStamp? Classification = null, int? ReleaseYear = null, string ReleaseYearSource = "",
    string IdentificationTitle = "", string IdentificationArtist = "", string IdentificationFileName = "", Recording? ConfirmedRecording = null,
    bool ReleaseYearConfirmed = false, int? UnverifiedTaggedYear = null, int AssessmentEpoch = 0, string Subgenre = "", string GenreSource = "", bool MetadataReviewed = false)
{
    public bool TitleManual { get; init; }
    public bool ArtistManual { get; init; }
    public bool YearManual { get; init; }
    public const int CurrentCleanRevision = 5;
    public const int CurrentGainRevision = 1;
    public static ProcessingStamp From(Track track, string hash, bool gained) => new(hash, track.Title, track.Artist, track.Genres,
        track.Seconds, track.SampleRate, track.Channels, CurrentCleanRevision, gained ? CurrentGainRevision : 0,
        ReleaseYear: track.ReleaseYear, ReleaseYearSource: ReleaseYearMetadata.StoredSource(track.ReleaseYearSource), IdentificationTitle: track.IdentificationTitle,
        IdentificationArtist: track.IdentificationArtist, IdentificationFileName: track.IdentificationFileName, ConfirmedRecording: track.ConfirmedRecording,
        ReleaseYearConfirmed: track.ReleaseYearConfirmed, UnverifiedTaggedYear: track.UnverifiedTaggedYear, AssessmentEpoch: AssessmentReset.CurrentEpoch,
        Subgenre: track.Subgenre, GenreSource: track.GenreSource, MetadataReviewed: track.MetadataReviewed)
        { TitleManual = track.TitleEdited, ArtistManual = track.ArtistEdited, YearManual = track.YearEdited };
}

public sealed class ProcessingCache
{
    // Genau eine Instanz je Datenwurzel; Aufrufer erhalten sie ausdrücklich über For.
    static readonly System.Collections.Concurrent.ConcurrentDictionary<string, Lazy<ProcessingCache>> Instances = new(StringComparer.OrdinalIgnoreCase);
    readonly object gate = new();
    readonly object writeGate = new();
    readonly Dictionary<string, ProcessingStamp> entries = new(StringComparer.Ordinal);
    bool needsSnapshot;
    readonly string path, journalPath;
    /// <summary>Bearbeitungsstand der aktuellen Datenwurzel aus <see cref="AppPaths.DataRoot"/>.</summary>
    public static ProcessingCache Current => For(AppPaths.DataRoot);
    /// <summary>Bearbeitungsstand einer bestimmten Datenwurzel; wird beim ersten Zugriff geladen.</summary>
    public static ProcessingCache For(string dataRoot) => Instances.GetOrAdd(Path.GetFullPath(dataRoot),
        root => new Lazy<ProcessingCache>(() => Load(root), LazyThreadSafetyMode.ExecutionAndPublication)).Value;
    ProcessingCache(string folder)
    { path = Path.Combine(folder, "Bibliothek.json"); journalPath = Path.Combine(folder, "Bibliothek.journal"); }
    public static ProcessingCache Load(string folder)
    {
        var cache = new ProcessingCache(folder);
        try
        {
            foreach (var stamp in JsonSerializer.Deserialize<ProcessingStamp[]>(File.ReadAllText(cache.path)) ?? [])
                if (ValidStamp(stamp)) cache.entries[stamp.Hash.ToUpperInvariant()] = stamp;
        }
        catch (Exception ex) when (ex is IOException or UnauthorizedAccessException or JsonException)
        { /* Ein fehlender oder beschädigter Index wird aus dem Journal ergänzt. */ }
        try
        {
            foreach (string line in File.ReadLines(cache.journalPath))
                try
                {
                    var stamp = JsonSerializer.Deserialize<ProcessingStamp>(line);
                    if (ValidStamp(stamp)) { cache.entries[stamp!.Hash.ToUpperInvariant()] = stamp; cache.needsSnapshot = true; }
                }
                catch (JsonException) { /* Unvollständige letzte Journalzeile nach Stromausfall ignorieren. */ }
        }
        catch (IOException) { }
        catch (UnauthorizedAccessException) { }
        return cache;
    }
    public bool Populate(Track track, bool requireGain, bool requireRename)
    {
        ProcessingStamp? stamp;
        lock (gate) entries.TryGetValue(track.OriginalHash.ToUpperInvariant(), out stamp);
        if (stamp == null) return false;
        if (stamp.AssessmentEpoch != AssessmentReset.CurrentEpoch && !stamp.MetadataReviewed)
        {
            track.GainAlreadyApplied = stamp.GainRevision == ProcessingStamp.CurrentGainRevision;
            track.AssessmentResetPending = true;
            track.AssessmentPending = true;
            track.ResetIdentificationTitle = stamp.IdentificationTitle;
            track.ResetIdentificationArtist = stamp.IdentificationArtist;
            track.ResetIdentificationFileName = stamp.IdentificationFileName;
            track.Completed = false;
            track.Ready = false;
            track.Use = false;
            return false;
        }
        track.AssessmentResetPending = false;
        track.AppliedState = stamp;
        track.TitleEdited = stamp.TitleManual; track.ArtistEdited = stamp.ArtistManual; track.YearEdited = stamp.YearManual;
        track.OriginalTitle = stamp.Title; track.Title = stamp.TitleManual ? stamp.Title : Recognition.TitleForOutput(stamp.Title);
        track.OriginalArtist = stamp.Artist; track.Artist = stamp.ArtistManual ? stamp.Artist : Recognition.ArtistForOutput(stamp.Artist);
        track.Genres = GenreEnrichment.One(stamp.Genres); track.GenreSource = stamp.GenreSource;
        track.Subgenre = GenreEnrichment.Selection(track.Genre, stamp.Subgenre) == track.Genre ? "" : stamp.Subgenre;
        track.Seconds = stamp.Seconds; track.SampleRate = stamp.SampleRate; track.Channels = stamp.Channels;
        bool recoveredTaggedYear = ReleaseYearMetadata.ReadStored(track, stamp);
        track.IdentificationTitle = string.IsNullOrWhiteSpace(stamp.IdentificationTitle) ? stamp.Title : stamp.IdentificationTitle;
        track.IdentificationArtist = string.IsNullOrWhiteSpace(stamp.IdentificationArtist) ? stamp.Artist : stamp.IdentificationArtist;
        track.IdentificationFileName = string.IsNullOrWhiteSpace(stamp.IdentificationFileName) ? track.SourceName : stamp.IdentificationFileName;
        track.ConfirmedRecording = stamp.ConfirmedRecording;
        track.MetadataReviewed = stamp.MetadataReviewed;
        track.NameVerificationPending = !stamp.MetadataReviewed && stamp.ConfirmedRecording is null;
        track.GainAlreadyApplied = stamp.GainRevision == ProcessingStamp.CurrentGainRevision;
        bool spellingChanged = !stamp.MetadataReviewed && AutomaticRecognition.ApplyVerifiedSpelling(track, stamp.ConfirmedRecording);
        track.Completed = !spellingChanged && !recoveredTaggedYear && RequirementsMet(track, stamp, requireGain, requireRename);
        if (track.Completed) { track.Use = false; track.Ready = false; track.Reason = "Bereits bereinigt · Datei unverändert."; }
        return true;
    }
    static bool ValidStamp(ProcessingStamp? stamp) => stamp != null && stamp.Hash is { Length: 64 } && stamp.Hash.All(Uri.IsHexDigit) &&
        stamp.Title != null && stamp.Artist != null && stamp.Genres != null && stamp.Genres.All(genre => genre != null) &&
        stamp.ReleaseYearSource != null && stamp.GenreSource != null && stamp.IdentificationTitle != null && stamp.IdentificationArtist != null && stamp.IdentificationFileName != null && stamp.Subgenre != null &&
        (stamp.Subgenre.Length == 0 || GenreEnrichment.TryParseSelection(GenreEnrichment.Selection(GenreEnrichment.One(stamp.Genres).FirstOrDefault() ?? "", stamp.Subgenre), out _, out _)) &&
        (stamp.Classification == null || stamp.Classification.Values != null && stamp.Classification.Hints != null && stamp.Classification.YearSource != null && stamp.Classification.Language != null);
    public static bool IsValid(ProcessingStamp? stamp) => ValidStamp(stamp);
    internal static bool RequirementsMet(Track track, ProcessingStamp stamp, bool requireGain, bool requireRename)
    {
        bool renameFits = !requireRename || string.Equals(track.SourceName, track.TargetName, StringComparison.Ordinal) ||
            Regex.IsMatch(track.SourceName, "^" + Regex.Escape(Path.GetFileNameWithoutExtension(track.TargetName)) + @" - (?:[2-9]|[1-9]\d+)" + Regex.Escape(Path.GetExtension(track.TargetName)) + "$", RegexOptions.CultureInvariant);
        return stamp.CleanRevision == ProcessingStamp.CurrentCleanRevision &&
            !string.IsNullOrWhiteSpace(stamp.Title) && !string.IsNullOrWhiteSpace(stamp.Artist) &&
            (stamp.MetadataReviewed || stamp.AssessmentEpoch == AssessmentReset.CurrentEpoch) &&
            (stamp.TitleManual || stamp.Title == Recognition.TitleForOutput(stamp.Title)) &&
            (stamp.ArtistManual || stamp.Artist == Recognition.ArtistForOutput(stamp.Artist)) &&
            stamp.Genres.SequenceEqual(GenreEnrichment.One(stamp.Genres)) &&
            (!requireGain || stamp.GainRevision == ProcessingStamp.CurrentGainRevision) && renameFits;
    }
    public ProcessingStamp? Find(string hash) { lock (gate) return entries.GetValueOrDefault(hash.ToUpperInvariant()); }
    public void Remember(ProcessingStamp stamp)
    {
        if (!ValidStamp(stamp)) throw new InvalidDataException("Der Bearbeitungsstand ist ungültig.");
        stamp = stamp with { Hash = stamp.Hash.ToUpperInvariant() };
        lock (writeGate)
        {
            ProcessingStamp? known;
            lock (gate)
            {
                // Eine reine Tagänderung darf einen bekannten Gain nicht verlieren.
                entries.TryGetValue(stamp.Hash, out known);
                if (known is not null && known.GainRevision > stamp.GainRevision) stamp = stamp with { GainRevision = known.GainRevision };
            }
            // Arrays und eingebettete Recherchebelege nach Inhalt vergleichen, auch nach JSON-Neuladen.
            if (known is not null && (known == stamp || JsonSerializer.Serialize(known) == JsonSerializer.Serialize(stamp))) return;
            Persistence.Write("Bearbeitungsstand", () => AtomicFileStore.AppendJsonLine(journalPath, stamp));
            // Erst dauerhaft speichern: Ein fehlgeschlagener Schreibversuch muss erneut versuchbar bleiben.
            lock (gate) entries[stamp.Hash] = stamp;
            needsSnapshot = true;
            long snapshotSize = File.Exists(path) ? new FileInfo(path).Length : 0;
            if (new FileInfo(journalPath).Length >= Math.Max(1024 * 1024, snapshotSize)) SaveLocked();
        }
    }
    public void Save()
    {
        lock (writeGate) SaveLocked();
    }
    void SaveLocked()
    {
        if (!needsSnapshot) return;
        ProcessingStamp[] snapshot;
        lock (gate) snapshot = entries.Values.ToArray();
        Persistence.Write("Bibliothek", () => AtomicFileStore.WriteJson(path, snapshot));
        Persistence.Write("Bibliotheksjournal", () => AtomicFileStore.ClearAppendLog(journalPath));
        needsSnapshot = false;
    }
}
