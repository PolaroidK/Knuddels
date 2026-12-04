using System.IO;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;

using static MischWerk.Musikredaktion.Services.MusicFileAccess;

namespace MischWerk.Musikredaktion.Services;

internal sealed record LocalRename(string RelativePath, string Sha256);

// Lokale Zustandsablage des Musikabgleichs: Manifest, Umbenennungsjournal und
// Bedienübersicht je Konto und Musikordner. Dateinamen und Formate bleiben
// mit bereits synchronisierten Bibliotheken kompatibel.
internal sealed class SharedMusicLocalState(string stateDirectory)
{
    internal string Directory => stateDirectory;

    internal Task<SharedMusicManifest> LoadManifestAsync(string root, CancellationToken ct) =>
        SharedMusicManifest.LoadAsync(root, stateDirectory, SafeSharedPath, ct);

    internal SharedMusicSyncJournal CreateSyncJournal(string userId, string root)
    {
        string key = Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(userId + "\n" + Path.GetFullPath(root).ToUpperInvariant())))[..20];
        return new(Path.Combine(stateDirectory, "music-sync-status-" + key + ".json"));
    }

    string RemovedAudioCleanupPath => Path.Combine(stateDirectory, "removed-audio-cleanup.json");

    /// <summary>Bereits vollständig aufgeräumte Löschvermerke: Kennung und Versionsstempel des Vermerks.</summary>
    internal Dictionary<string, string> ReadRemovedAudioCleanups()
    {
        try
        {
            return File.Exists(RemovedAudioCleanupPath)
                ? JsonSerializer.Deserialize<Dictionary<string, string>>(File.ReadAllText(RemovedAudioCleanupPath)) ?? [] : [];
        }
        // Ein beschädigter Vermerk kostet nur ein erneutes Auflisten, nie eine Löschung.
        catch (Exception ex) when (ex is JsonException or IOException or UnauthorizedAccessException) { return []; }
    }

    internal void RememberRemovedAudioCleanups(Dictionary<string, string> cleanups)
    {
        System.IO.Directory.CreateDirectory(stateDirectory);
        string temporary = RemovedAudioCleanupPath + ".tmp";
        File.WriteAllText(temporary, JsonSerializer.Serialize(cleanups)); File.Move(temporary, RemovedAudioCleanupPath, true);
    }

    string RenameJournalPath(string root) => Path.Combine(stateDirectory, "shared-renames-" +
        Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(Path.GetFullPath(root).ToUpperInvariant())))[..20] + ".json");

    internal Dictionary<string, LocalRename> ReadRenames(string root)
    {
        string path = RenameJournalPath(root);
        var journal = File.Exists(path) ? JsonSerializer.Deserialize<Dictionary<string, LocalRename>>(File.ReadAllText(path)) ?? [] : [];
        foreach (var identity in journal.Where(pair => pair.Key.Equals(pair.Value.RelativePath, StringComparison.OrdinalIgnoreCase)).Select(pair => pair.Key).ToArray())
            journal.Remove(identity);
        foreach (var key in journal.Keys.ToArray())
        {
            var value = journal[key]; var seen = new HashSet<string>(StringComparer.OrdinalIgnoreCase) { key };
            while (journal.TryGetValue(value.RelativePath, out var later) && seen.Add(value.RelativePath)) value = later;
            if (seen.Contains(value.RelativePath)) throw new InvalidDataException("Die lokale Umbenennung enthält einen Kreis. Es wurden keine gemeinsamen Titel entfernt.");
            journal[key] = value;
        }
        return journal;
    }

    internal void PruneRenames(string root, Dictionary<string, SharedLocalFile> files)
    {
        var journal = ReadRenames(root);
        bool changed = false;
        foreach (var hint in journal.ToArray())
            if (files.Values.Any(file => file.RelativePath.Equals(hint.Value.RelativePath, StringComparison.OrdinalIgnoreCase) && file.Sha256 == hint.Value.Sha256)
                || !File.Exists(SafeSharedPath(root, hint.Key)) && !File.Exists(SafeSharedPath(root, hint.Value.RelativePath)))
                changed |= journal.Remove(hint.Key);
        if (!changed) return;
        string path = RenameJournalPath(root), temporary = path + ".tmp";
        File.WriteAllText(temporary, JsonSerializer.Serialize(journal)); File.Move(temporary, path, true);
    }

    internal void RememberRenames(string root, IReadOnlyDictionary<string, string> changes)
    {
        root = Path.GetFullPath(root);
        var journal = ReadRenames(root);
        foreach (var (source, target) in changes)
        {
            string oldRelative = Path.GetRelativePath(root, source), newRelative = Path.GetRelativePath(root, target);
            SafeSharedPath(root, oldRelative); SafeSharedPath(root, newRelative);
            using var stream = File.OpenRead(target);
            var renamed = new LocalRename(newRelative, Convert.ToHexString(SHA256.HashData(stream)).ToLowerInvariant());
            foreach (var key in journal.Keys.Where(key => journal[key].RelativePath.Equals(oldRelative, StringComparison.OrdinalIgnoreCase)).ToArray()) journal[key] = renamed;
            journal[oldRelative] = renamed;
        }
        System.IO.Directory.CreateDirectory(stateDirectory);
        string path = RenameJournalPath(root), temporary = path + ".tmp";
        File.WriteAllText(temporary, JsonSerializer.Serialize(journal)); File.Move(temporary, path, true);
    }
}
