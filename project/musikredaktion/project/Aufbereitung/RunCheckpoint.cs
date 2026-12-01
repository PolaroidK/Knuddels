using System.Text.Json;

namespace Aufbereitung;

internal sealed record RunCheckpoint(string[] Paths, string Phase, bool Automatic, DateTime UpdatedUtc)
{
    static readonly object Gate = new();
    static string FileName => Path.Combine(AppPaths.DataRoot, "Laufstand.json");
    internal static RunCheckpoint? Load()
    {
        lock (Gate)
            try
            {
                var state = JsonSerializer.Deserialize<RunCheckpoint>(File.ReadAllText(FileName));
                return state is { Paths.Length: > 0 } && state.Paths.All(path => !string.IsNullOrWhiteSpace(path)) ? state : null;
            }
            catch (Exception ex) when (ex is IOException or UnauthorizedAccessException or JsonException) { return null; }
    }
    public string? MusicRoot { get; init; }
    internal static void Save(IEnumerable<string> paths, string phase, bool automatic = false, CancellationToken token = default, string? root = null)
    {
        // Ohne gewählten Musikordner bleiben ausschließlich vollständige Pfade gespeichert.
        string? anchor = root is null ? null : Path.GetFullPath(root);
        lock (Gate) AtomicFileStore.WriteJson(FileName, new RunCheckpoint(paths.Select(path => anchor is null ? AbsolutePath(path)
            : PreparationPaths.Relative(anchor, PreparationPaths.Full(anchor, path))).Distinct(StringComparer.OrdinalIgnoreCase).ToArray(),
            phase, automatic, DateTime.UtcNow) { MusicRoot = anchor }, token);
    }
    internal static void Complete(CancellationToken token = default)
    {
        lock (Gate) AtomicFileStore.WriteJson<RunCheckpoint?>(FileName, null, token);
    }

    internal static string[] ResolvePaths(IEnumerable<string> paths, CancellationToken token = default, string? root = null)
    {
        token.ThrowIfCancellationRequested();
        if (root is null) return paths.Select(AbsolutePath).Distinct(StringComparer.OrdinalIgnoreCase).ToArray();
        var locations = new PreparationPaths(root);
        return paths.Select(path => locations.Resolve(path, token)).Distinct(StringComparer.OrdinalIgnoreCase).ToArray();
    }

    static string AbsolutePath(string path) => Path.IsPathRooted(path) ? Path.GetFullPath(path)
        : throw new InvalidDataException("Ohne gewählten Musikordner sind nur vollständige Pfade zulässig.");
}
