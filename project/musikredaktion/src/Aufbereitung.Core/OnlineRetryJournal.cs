using System.Text.Json;

namespace Aufbereitung;

internal sealed record PendingOnlineCheck(string Path, string Hash, bool RecognitionRetryPending, bool ProviderFailurePending = false);

internal static class OnlineRetryJournal
{
    sealed record Journal(int Revision, PendingOnlineCheck[] Checks);
    const int CurrentRevision = 1;
    static readonly object Gate = new();
    static string FilePath => Path.Combine(AppPaths.DataRoot, "OffeneOnlineprüfungen.json");

    internal static Dictionary<string, PendingOnlineCheck> Load()
    {
        lock (Gate) return ReadLocked();
    }

    static Dictionary<string, PendingOnlineCheck> ReadLocked()
    {
        try
        {
            var journal = JsonSerializer.Deserialize<Journal>(File.ReadAllText(FilePath));
            if (journal?.Revision != CurrentRevision || journal.Checks == null) return new(StringComparer.OrdinalIgnoreCase);
            return journal.Checks.Where(IsValid).ToDictionary(check => System.IO.Path.GetFullPath(check.Path), StringComparer.OrdinalIgnoreCase);
        }
        catch (Exception ex) when (ex is IOException or UnauthorizedAccessException or JsonException or ArgumentException)
        { return new(StringComparer.OrdinalIgnoreCase); }
    }

    internal static void Restore(Track track, IDictionary<string, PendingOnlineCheck> checks)
    {
        if (!TryPath(track.Path, out string path) || !checks.Remove(path, out var pending)) return;
        if (track.Failed || !string.Equals(track.OriginalHash, pending.Hash, StringComparison.OrdinalIgnoreCase)) return;
        track.OnlineRetryPending = true;
        track.RecognitionRetryPending = pending.RecognitionRetryPending;
        track.ProviderFailurePending = pending.ProviderFailurePending;
    }

    internal static bool Update(IEnumerable<Track> tracks)
    {
        lock (Gate)
        {
            var checks = ReadLocked();
            foreach (var track in tracks.DistinctBy(track => track.Path, StringComparer.OrdinalIgnoreCase))
            {
                if (!TryPath(track.Path, out string path)) continue;
                checks.Remove(path);
                if (!track.Failed && track.OnlineRetryPending && IsHash(track.OriginalHash))
                    checks[path] = new(path, track.OriginalHash.ToUpperInvariant(), track.RecognitionRetryPending, track.ProviderFailurePending);
            }
            try
            {
                AtomicFileStore.WriteJson(FilePath, new Journal(CurrentRevision, checks.Values.OrderBy(check => check.Path, StringComparer.OrdinalIgnoreCase).ToArray()));
                return true;
            }
            catch (Exception ex) when (ex is IOException or UnauthorizedAccessException or ArgumentException)
            { return false; }
        }
    }

    internal static void Clear()
    {
        lock (Gate) AtomicFileStore.WriteJson(FilePath, new Journal(CurrentRevision, []));
    }

    static bool TryPath(string? value, out string path)
    {
        try { path = System.IO.Path.GetFullPath(value ?? ""); return true; }
        catch (Exception ex) when (ex is ArgumentException or NotSupportedException or PathTooLongException)
        { path = ""; return false; }
    }

    static bool IsHash(string value) => value is { Length: 64 } && value.All(Uri.IsHexDigit);
    static bool IsValid(PendingOnlineCheck? check) => check != null && !string.IsNullOrWhiteSpace(check.Path) && IsHash(check.Hash);
}
