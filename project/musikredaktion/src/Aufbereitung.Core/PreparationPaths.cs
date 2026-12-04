using System.Text.Json;

namespace Aufbereitung;

// Gespeicherte Zuordnungen beziehen sich auf den gewählten Musikordner.
// Namen sind kein Identitätsnachweis: Umbenennungen brauchen Datei-ID oder Hash.
internal sealed class PreparationPaths(string root)
{
    internal string Root { get; } = Path.GetFullPath(root);
    readonly object gate = new();
    Dictionary<string, Entry>? entries;
    string Snapshot => Path.Combine(AppPaths.DataRoot, "Dateizuordnungen.json");
    string Journal => Path.Combine(AppPaths.DataRoot, "Dateizuordnungen.jsonl");
    internal sealed record Entry(string RelativePath, string CurrentPath, string Hash, long Size,
        uint Volume, uint High, uint Low);

    internal static string Relative(string root, string path)
    {
        string full = Path.GetFullPath(path), relative = Path.GetRelativePath(Path.GetFullPath(root), full);
        return Within(relative) ? relative.Replace('\\', '/') : full;
    }
    static bool Within(string relative) => !string.IsNullOrWhiteSpace(relative) && !Path.IsPathRooted(relative)
        && !relative.Split(['/', '\\']).Contains("..");
    internal static string Full(string root, string path)
    {
        if (Path.IsPathRooted(path)) return Path.GetFullPath(path);
        if (!Within(path)) throw new InvalidDataException("Der gespeicherte Pfad liegt außerhalb des Musikordners.");
        return Path.GetFullPath(Path.Combine(root, path.Replace('/', Path.DirectorySeparatorChar)));
    }
    void Load()
    {
        if (entries is not null) return;
        entries = new(StringComparer.OrdinalIgnoreCase);
        try
        {
            if (File.Exists(Snapshot))
                foreach (var entry in JsonSerializer.Deserialize<Entry[]>(File.ReadAllText(Snapshot)) ?? []) Store(entry);
            if (File.Exists(Journal))
                foreach (string line in File.ReadLines(Journal))
                    try { if (JsonSerializer.Deserialize<Entry>(line) is { } entry) Store(entry); }
                    catch (JsonException) { /* Eine unterbrochene letzte Journalzeile ist kein Pfad. */ }
        }
        catch (JsonException) { /* Der nächste Scan baut den Index aus den echten Dateien auf. */ }
    }
    void Store(Entry entry)
    {
        if (Within(entry.RelativePath) && Within(entry.CurrentPath)) entries![entry.RelativePath] = entry;
    }
    internal void Remember(Track track, string? previous = null)
    {
        string relative = Relative(Root, track.Path);
        if (!Within(relative) || !File.Exists(track.Path)) return;
        using var file = new FileStream(track.Path, FileMode.Open, FileAccess.Read, FileShare.Read | FileShare.Delete);
        var id = FileIdentity.Get(file);
        var entry = new Entry(relative, relative, track.OriginalHash, file.Length, id.Volume, id.High, id.Low);
        lock (gate)
        {
            Load();
            if (previous is not null && Within(Relative(Root, previous)))
            {
                string old = Relative(Root, previous);
                foreach (string alias in entries!.Where(pair => pair.Value.CurrentPath.Equals(old, StringComparison.OrdinalIgnoreCase))
                    .Select(pair => pair.Key).Append(old).Distinct(StringComparer.OrdinalIgnoreCase).ToArray())
                {
                    var changed = entry with { RelativePath = alias };
                    // Die Umbenennung überlebt auch einen Abbruch vor dem nächsten Sammelspeichern.
                    AtomicFileStore.AppendJsonLine(Journal, changed); Store(changed);
                }
            }
            Store(entry);
        }
    }
    internal void Save()
    {
        lock (gate) { Load(); AtomicFileStore.WriteJson(Snapshot, entries!.Values.ToArray()); AtomicFileStore.ClearAppendLog(Journal); }
    }
    internal string Resolve(string path, CancellationToken token = default)
    {
        string full = Full(Root, path);
        if (File.Exists(full) || Directory.Exists(full)) return full;
        Entry? known;
        lock (gate) { Load(); entries!.TryGetValue(Relative(Root, full), out known); }
        if (known is null || string.IsNullOrEmpty(known.Hash)) return full;
        string mapped = Full(Root, known.CurrentPath);
        if (File.Exists(mapped) && AtomicFileStore.Hash(mapped) == known.Hash) return mapped;
        if (!Directory.Exists(Root)) return full;
        var candidates = new List<string>();
        foreach (string candidate in Directory.EnumerateFiles(Root, "*.mp3", new EnumerationOptions
        { RecurseSubdirectories = true, IgnoreInaccessible = true, AttributesToSkip = FileAttributes.ReparsePoint }))
        {
            token.ThrowIfCancellationRequested();
            if (AppPaths.IsWorkingFile(candidate)) continue;
            try
            {
                using var file = new FileStream(candidate, FileMode.Open, FileAccess.Read, FileShare.Read | FileShare.Delete);
                if (file.Length != known.Size) continue;
                if (FileIdentity.Get(file) == (known.Volume, known.High, known.Low)
                    && Convert.ToHexString(System.Security.Cryptography.SHA256.HashData(file)) == known.Hash)
                    return candidate;
                candidates.Add(candidate);
            }
            catch (Exception ex) when (ex is IOException or UnauthorizedAccessException) { }
        }
        // Beim Verschieben auf ein anderes Laufwerk ändert sich die Datei-ID.
        // Mehrere bytegleiche Kopien sind absichtlich keine eindeutige Zuordnung.
        var matches = candidates.Where(candidate =>
        {
            token.ThrowIfCancellationRequested();
            try { return AtomicFileStore.Hash(candidate) == known.Hash; }
            catch (Exception ex) when (ex is IOException or UnauthorizedAccessException) { return false; }
        }).Take(2).ToArray();
        return matches.Length == 1 ? matches[0] : full;
    }
}
