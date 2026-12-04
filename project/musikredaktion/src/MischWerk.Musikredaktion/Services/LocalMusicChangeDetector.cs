using System.IO;

using static MischWerk.Musikredaktion.Services.MusicFileAccess;

namespace MischWerk.Musikredaktion.Services;

// Bestätigter lokaler Dateistand nach dem letzten Abgleich. Nur tatsächlich
// gemeldete Dateien werden gelesen; eigene Schreibereignisse werden am
// bestätigten Hash erkannt.
internal sealed class LocalMusicChangeDetector(MusicFileLock fileLock)
{
    sealed record Snapshot(string Root, IReadOnlyDictionary<string, string> Files);
    Snapshot? snapshot;

    internal void Remember(string root, Dictionary<string, SharedLocalFile> files, IReadOnlySet<string> activeIds, IReadOnlySet<string> exclusions)
    {
        snapshot = new(root, files.Where(pair => (activeIds.Contains(pair.Key) || pair.Value.HasPrivateChanges) && !exclusions.Contains(pair.Key))
            .GroupBy(pair => SafeSharedPath(root, pair.Value.RelativePath), StringComparer.OrdinalIgnoreCase)
            .ToDictionary(group => group.Key, group => group.Last().Value.Sha256, StringComparer.OrdinalIgnoreCase));
    }

    internal Task<bool> HasChangesAsync(string musicDirectory, IReadOnlySet<string> paths, CancellationToken ct = default)
    {
        var copy = paths.ToHashSet(StringComparer.OrdinalIgnoreCase);
        return Task.Run(() => HasChangesCoreAsync(musicDirectory, copy, ct), ct);
    }

    async Task<bool> HasChangesCoreAsync(string musicDirectory, IReadOnlySet<string> paths, CancellationToken ct)
    {
        string root = Path.GetFullPath(musicDirectory);
        var known = snapshot;
        if (known is null || !known.Root.Equals(root, StringComparison.OrdinalIgnoreCase) || !Directory.Exists(root)) return true;
        await fileLock.WaitAsync(ct);
        try
        {
            foreach (string path in paths)
            {
                ct.ThrowIfCancellationRequested();
                string full = Path.GetFullPath(path);
                if (!full.Equals(root, StringComparison.OrdinalIgnoreCase)
                    && !full.StartsWith(root.TrimEnd(Path.DirectorySeparatorChar) + Path.DirectorySeparatorChar, StringComparison.OrdinalIgnoreCase)) continue;
                if (!full.Equals(root, StringComparison.OrdinalIgnoreCase)) _ = SafeSharedPath(root, Path.GetRelativePath(root, full));
                if ((File.Exists(full) || Directory.Exists(full)) && File.GetAttributes(full).HasFlag(FileAttributes.ReparsePoint)) continue;
                if (Directory.Exists(full))
                {
                    foreach (string file in SharedMusicFiles.Enumerate(full))
                        if (!known.Files.TryGetValue(file, out var hash) || !File.Exists(file) || await ComputeSha256Async(file, ct) != hash) return true;
                    string prefix = full.TrimEnd(Path.DirectorySeparatorChar) + Path.DirectorySeparatorChar;
                    if (known.Files.Keys.Any(file => file.StartsWith(prefix, StringComparison.OrdinalIgnoreCase) && !File.Exists(file))) return true;
                }
                else if (SharedMusicFiles.IsAudio(full))
                {
                    bool exists = File.Exists(full), expected = known.Files.TryGetValue(full, out var hash);
                    if (exists != expected || exists && await ComputeSha256Async(full, ct) != hash) return true;
                }
                else
                {
                    string prefix = full.TrimEnd(Path.DirectorySeparatorChar) + Path.DirectorySeparatorChar;
                    if (known.Files.Keys.Any(file => file.StartsWith(prefix, StringComparison.OrdinalIgnoreCase))) return true;
                }
            }
            return false;
        }
        finally { fileLock.Release(); }
    }
}
