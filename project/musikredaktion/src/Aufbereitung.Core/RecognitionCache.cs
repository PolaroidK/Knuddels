using System.Collections.Concurrent;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;

namespace Aufbereitung;

// Getrennt vom Erledigt-Index: Ein Treffer verändert weder MP3s noch deren Status.
public sealed class RecognitionCache
{
    const int AudioRevision = 1, FingerprintRevision = 1;
    sealed record Entry<T>(int Revision, DateTime Until, T Value);
    static readonly object RootLock = new();
    static RecognitionCache? current;
    static string currentRoot = "";
    readonly string folder;

    public static RecognitionCache Current
    {
        get
        {
            lock (RootLock)
            {
                if (current == null || currentRoot != AppPaths.DataRoot)
                { currentRoot = AppPaths.DataRoot; current = Load(currentRoot); }
                return current;
            }
        }
    }
    RecognitionCache(string root) => folder = Path.Combine(root, "Erkennung");
    public static RecognitionCache Load(string root) => new(root);
    static bool IsHash(string? value) => value is { Length: 64 } && value.All(Uri.IsHexDigit);
    internal static string? FileKey(Track track) => !track.Failed && IsHash(track.OriginalHash) ? track.OriginalHash.ToUpperInvariant() : null;

    static bool Valid(Recording? record) => record != null && !string.IsNullOrWhiteSpace(record.Title) &&
        !string.IsNullOrWhiteSpace(record.Artist) && !string.IsNullOrWhiteSpace(record.Id) && !string.IsNullOrWhiteSpace(record.Source) &&
        double.IsFinite(record.Seconds) && record.Seconds >= 0 && double.IsFinite(record.AudioScore) &&
        record.Genres != null && record.Genres.All(g => g != null) && record.GenreEvidence != null && record.GenreEvidence.All(e => e != null) &&
        record.Disambiguation != null && record.GenreBasis != null && record.GenreFileHash != null &&
        (record.Web == null || record.Web.Url != null && record.Web.Publication != null && record.Web.Channel != null && record.Web.Version != null);

    internal List<Recording>? Audio(string? hash)
    {
        var records = Read<Recording[]>("klang", hash, AudioRevision);
        return records is { Length: > 0 } && records.All(Valid) ? records.ToList() : null;
    }
    internal void RememberAudio(string? hash, List<Recording> records)
    {
        // Leere Antworten und Dienstfehler dürfen eine spätere Erkennung nicht blockieren.
        if (records.Count > 0 && records.All(Valid)) Write("klang", hash, AudioRevision, DateTime.UtcNow.AddDays(30), records);
        else Remove("klang", hash);
    }
    internal AudioFingerprint? Fingerprint(string? hash)
    {
        var fingerprint = Read<AudioFingerprint>("fingerabdruck", hash, FingerprintRevision);
        return fingerprint is { Duration: > 0 } && !string.IsNullOrWhiteSpace(fingerprint.Value) ? fingerprint : null;
    }
    internal void RememberFingerprint(string? hash, AudioFingerprint fingerprint) =>
        Write("fingerabdruck", hash, FingerprintRevision, DateTime.MaxValue, fingerprint);

    T? Read<T>(string kind, string? key, int revision) where T : class
    {
        if (!IsHash(key)) return null;
        try
        {
            var entry = JsonSerializer.Deserialize<Entry<T>>(File.ReadAllText(Path.Combine(folder, kind + "-" + key + ".json")));
            return entry?.Revision == revision && entry.Until > DateTime.UtcNow ? entry.Value : null;
        }
        catch (Exception ex) when (ex is IOException or UnauthorizedAccessException or JsonException) { return null; }
    }
    void Remove(string kind, string? key)
    {
        if (!IsHash(key)) return;
        try { File.Delete(Path.Combine(folder, kind + "-" + key + ".json")); }
        catch (Exception ex) when (ex is IOException or UnauthorizedAccessException) { }
    }
    void Write<T>(string kind, string? key, int revision, DateTime until, T value)
    {
        if (!IsHash(key)) return;
        string path = Path.Combine(folder, kind + "-" + key + ".json");
        try { AtomicFileStore.WriteJson(path, new Entry<T>(revision, until, value)); }
        catch (Exception ex) when (ex is IOException or UnauthorizedAccessException) { /* Zwischenspeichern ist optional. */ }
    }
}
