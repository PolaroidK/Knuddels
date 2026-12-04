using System.Security.Cryptography;
using System.Text;
using System.Text.Json;

namespace Aufbereitung;

public sealed record GenreStamp(string Key, DateTime Until, bool CatalogEnabled, Recording? Record, string RecordingId = "", int Revision = 1);
internal sealed record GenreCacheEvent(GenreStamp? Stamp = null, string[]? RemovedKeys = null);
public sealed class GenreCache
{
    static readonly object RootLock = new();
    static GenreCache? current;
    static string currentRoot = "";
    readonly object gate = new();
    readonly object writeGate = new();
    readonly Dictionary<string, GenreStamp> entries = new(StringComparer.Ordinal);
    readonly string path, journalPath;
    public static GenreCache Current
    {
        get { lock (RootLock) { if (current == null || currentRoot != AppPaths.DataRoot) { currentRoot = AppPaths.DataRoot; current = Load(currentRoot); } return current; } }
    }
    GenreCache(string folder)
    { path = Path.Combine(folder, "Genre-Abgleich.json"); journalPath = Path.Combine(folder, "Genre-Abgleich.journal"); }
    public static string Key(Track track) => Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(
        "v1|" + Recognition.Key(track.Title) + "|" + Recognition.Key(track.Artist) + "|" +
        track.Seconds.ToString("F3", System.Globalization.CultureInfo.InvariantCulture) + "|" +
        Recognition.Key(track.OriginalTitle) + "|" + Recognition.Key(track.SourceName))));
    public static GenreCache Load(string folder)
    {
        var cache = new GenreCache(folder);
        try
        {
            foreach (var item in JsonSerializer.Deserialize<GenreStamp[]>(File.ReadAllText(cache.path)) ?? [])
                if (Valid(item) && item!.Until > DateTime.UtcNow) cache.entries[item!.Key] = item;
        }
        catch (Exception ex) when (ex is IOException or JsonException or UnauthorizedAccessException) { }
        try
        {
            foreach (string line in File.ReadLines(cache.journalPath))
                try
                {
                    using var json = JsonDocument.Parse(line);
                    if (json.RootElement.TryGetProperty("Stamp", out _))
                    {
                        var change = json.RootElement.Deserialize<GenreCacheEvent>();
                        foreach (string key in change?.RemovedKeys ?? []) if (key is { Length: 64 }) cache.entries.Remove(key);
                        if (Valid(change?.Stamp) && change!.Stamp!.Until > DateTime.UtcNow) cache.entries[change.Stamp.Key] = change.Stamp;
                    }
                    else
                    {
                        var item = json.RootElement.Deserialize<GenreStamp>();
                        if (Valid(item) && item!.Until > DateTime.UtcNow) cache.entries[item!.Key] = item;
                    }
                }
                catch (JsonException) { /* Unvollständige letzte Journalzeile nach Stromausfall ignorieren. */ }
        }
        catch (Exception ex) when (ex is IOException or UnauthorizedAccessException) { }
        return cache;
    }
    static bool Valid(GenreStamp? item) => item != null && item.Key is { Length: 64 } && item.Key.All(Uri.IsHexDigit) &&
        item.RecordingId != null && (item.Record == null || item.Record.Title != null && item.Record.Artist != null &&
            item.Record.Id != null && item.Record.Source != null && item.Record.Genres != null && item.Record.Genres.All(g => g != null) &&
            item.Record.Disambiguation != null && item.Record.GenreBasis != null && item.Record.GenreEvidence != null && item.Record.GenreEvidence.All(e => e != null));
    public bool CatalogMiss(Track track, bool catalogEnabled)
    {
        lock (gate) return entries.TryGetValue(Key(track), out var stamp) && stamp.Until > DateTime.UtcNow && stamp.CatalogEnabled == catalogEnabled &&
            stamp.Revision >= 6 && stamp.Record == null && (track.RecognizedRecording == null || track.RecognizedRecording.Id == stamp.RecordingId);
    }
    public bool TryGet(Track track, bool catalogEnabled, out Recording? record)
    {
        lock (gate)
        {
            bool Allowed(GenreStamp stamp) => stamp.Record!.Source is "MusicBrainz" or "AcoustID" or "AcoustID + MusicBrainz";
            bool exact = entries.TryGetValue(Key(track), out var stamp) && stamp.Revision >= 6 && stamp.Until > DateTime.UtcNow && stamp.CatalogEnabled == catalogEnabled;
            if (exact && stamp!.Record != null && Allowed(stamp) && GenreEnrichment.Matches(track, stamp.Record))
            { record = stamp.Record; return true; }

            // Eine Umbenennung oder bereinigte Tags ändern den alten Schlüssel, aber
            // nicht den Songbeleg. Nur positive, weiterhin passende und beim Genre
            // widerspruchsfreie Belege dürfen über andere Schlüssel hinweg helfen.
            record = Unambiguous(PositiveCandidates(track, catalogEnabled).Where(Allowed), track);
            if (record != null) return true;
            if (exact && stamp!.Record == null && stamp.Revision >= 5 &&
                (track.RecognizedRecording == null || track.RecognizedRecording.Id == stamp.RecordingId)) return true;
        }
        record = null; return false;
    }
    IEnumerable<GenreStamp> PositiveCandidates(Track track, bool catalogEnabled)
    {
        string title = Recognition.Key(GenreEnrichment.SearchSong(track));
        return entries.Values.Where(s => s.Revision >= 6 && s.Until > DateTime.UtcNow && s.CatalogEnabled == catalogEnabled && s.Record != null &&
            Recognition.Key(Recognition.Clean(s.Record.Title)) == title && GenreEnrichment.Normalize(s.Record.Genres).Length > 0 &&
            GenreEnrichment.Matches(track, s.Record));
    }
    static Recording? Unambiguous(IEnumerable<GenreStamp> candidates, Track track)
    {
        var found = candidates.ToArray();
        if (found.Length == 0 || found.Select(s => GenreEnrichment.Normalize(s.Record!.Genres).Single()).Distinct(StringComparer.OrdinalIgnoreCase).Skip(1).Any()) return null;
        return found.OrderBy(s => Math.Abs(s.Record!.Seconds - track.Seconds)).ThenByDescending(s => s.Until).First().Record;
    }
    public void Remember(Track track, bool catalogEnabled, Recording? record)
    {
        if (record is { SourceChecksComplete: false }) return;
        if (record != null && (GenreEnrichment.Normalize(record.Genres).Length == 0 || !GenreEnrichment.Matches(track, record))) return;
        lock (writeGate)
        {
            string key = Key(track); var removed = new List<string>(); GenreStamp stamp;
            lock (gate)
            {
                removed.AddRange(entries.Where(p => p.Value.Until <= DateTime.UtcNow).Select(p => p.Key));
                foreach (string old in removed) entries.Remove(old);
                if (entries.Count >= 2000)
                {
                    string[] expired = entries.OrderBy(p => p.Value.Until).Take(100).Select(p => p.Key).ToArray();
                    removed.AddRange(expired); foreach (string old in expired) entries.Remove(old);
                }
                stamp = new(key, DateTime.UtcNow.AddHours(record == null ? 24 : 24 * 30), catalogEnabled, record,
                    track.RecognizedRecording?.Id ?? "", 6);
                entries[key] = stamp;
            }
            AtomicFileStore.AppendJsonLine(journalPath, new GenreCacheEvent(stamp, removed.ToArray()));
            long snapshotSize = File.Exists(path) ? new FileInfo(path).Length : 0;
            if (new FileInfo(journalPath).Length >= Math.Max(1024 * 1024, snapshotSize)) SaveLocked();
        }
    }
    public void Save()
    { lock (writeGate) SaveLocked(); }
    void SaveLocked()
    {
        GenreStamp[] snapshot;
        lock (gate) snapshot = entries.Values.ToArray();
        AtomicFileStore.WriteJson(path, snapshot);
        AtomicFileStore.ClearAppendLog(journalPath);
    }
}
