using System.Security.Cryptography;
using System.Text;
using System.Text.Json;

namespace MischWerk.MusikDownload;

public static class AtomicJsonFile
{
    private static readonly JsonSerializerOptions Options = new() { WriteIndented = true };
    public static void Save<T>(string path, T value)
    {
        Directory.CreateDirectory(Path.GetDirectoryName(Path.GetFullPath(path))!);
        var temporary = path + "." + Guid.NewGuid().ToString("N") + ".tmp";
        try
        {
            var bytes = JsonSerializer.SerializeToUtf8Bytes(value, Options);
            using (var stream = new FileStream(temporary, FileMode.CreateNew, FileAccess.Write, FileShare.None, 4096, FileOptions.WriteThrough))
            { stream.Write(bytes); stream.Flush(flushToDisk: true); }
            if (File.Exists(path))
            {
                // Recovery must not replace the valid backup with a corrupt primary file.
                var valid = false;
                try { using var existing = JsonDocument.Parse(File.ReadAllBytes(path)); valid = true; }
                catch (JsonException) { }
                if (valid) File.Copy(path, path + ".bak", overwrite: true);
            }
            File.Move(temporary, path, overwrite: true);
        }
        finally { if (File.Exists(temporary)) File.Delete(temporary); }
    }
    public static T? Load<T>(string path, out bool recovered)
    {
        recovered = false;
        Exception? firstError = null;
        foreach (var candidate in new[] { path, path + ".bak" })
        {
            if (!File.Exists(candidate)) continue;
            try
            {
                var value = JsonSerializer.Deserialize<T>(File.ReadAllBytes(candidate));
                if (value is null) throw new JsonException("Leerer Zustand.");
                recovered = candidate != path;
                return value;
            }
            catch (Exception ex) when (ex is IOException or JsonException or UnauthorizedAccessException) { firstError ??= ex; }
        }
        if (firstError is not null) throw new DownloadException("Die gespeicherten Daten konnten auch aus der Sicherung nicht geladen werden.", firstError.Message);
        return default;
    }
}

public sealed class QueueStore(string directory)
{
    private readonly string path = Path.Combine(directory, "queue.json");
    public void Save(IEnumerable<SavedQueueItem> items) => AtomicJsonFile.Save(path, items.ToArray());
    public IReadOnlyList<SavedQueueItem> Load(out bool recovered)
        => (AtomicJsonFile.Load<List<SavedQueueItem>>(path, out recovered) ?? []).Select(x => x.State == QueueItemState.Active ? x with { State = QueueItemState.Pending, Error = null } : x).ToArray();
}

public sealed record CompletedEntry(DownloadResult Result, string Sha256);
public sealed class CompletedStore(string directory)
{
    private readonly string path = Path.Combine(directory, "completed.json");
    public static string Identity(DownloadRequest request)
    {
        var data = JsonSerializer.Serialize(new { Profile = MusicMetadataPolicy.Profile, Url = YouTubeUrl.Normalize(request.Url), Folder = Path.GetFullPath(request.OutputDirectory).TrimEnd(Path.DirectorySeparatorChar).ToUpperInvariant(), request.Bitrate, request.Music });
        return Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(data)));
    }
    public async Task<DownloadResult?> FindAsync(DownloadRequest request, CancellationToken token)
    {
        Dictionary<string, CompletedEntry> values;
        try { values = AtomicJsonFile.Load<Dictionary<string, CompletedEntry>>(path, out _) ?? []; }
        catch (DownloadException) { return null; }
        if (!values.TryGetValue(Identity(request), out var entry) || !entry.Result.Verified || !File.Exists(entry.Result.OutputFile)) return null;
        string root = Path.GetFullPath(request.OutputDirectory).TrimEnd(Path.DirectorySeparatorChar) + Path.DirectorySeparatorChar;
        if (!Path.GetFullPath(entry.Result.OutputFile).StartsWith(root, StringComparison.OrdinalIgnoreCase)
            || !Path.GetExtension(entry.Result.OutputFile).Equals(".mp3", StringComparison.OrdinalIgnoreCase)) return null;
        await using var file = new FileStream(entry.Result.OutputFile, FileMode.Open, FileAccess.Read, FileShare.Read, 65536, useAsync: true);
        var hash = Convert.ToHexString(await SHA256.HashDataAsync(file, token));
        return hash == entry.Sha256 ? entry.Result with { Reused = true } : null;
    }
    public async Task RememberAsync(DownloadRequest request, DownloadResult result, CancellationToken token)
    {
        await using var file = new FileStream(result.OutputFile, FileMode.Open, FileAccess.Read, FileShare.Read, 65536, useAsync: true);
        var hash = Convert.ToHexString(await SHA256.HashDataAsync(file, token));
        Dictionary<string, CompletedEntry> values;
        try { values = AtomicJsonFile.Load<Dictionary<string, CompletedEntry>>(path, out _) ?? []; }
        catch (DownloadException) { values = []; }
        values[Identity(request)] = new(result with { Reused = false }, hash);
        AtomicJsonFile.Save(path, values);
    }
}
