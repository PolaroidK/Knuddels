using System.IO;
using MischWerk.Musikredaktion.Models;

namespace MischWerk.Musikredaktion.Services;

public sealed record ScannedTrack(string Title, string Artist, StorageLocation Location, string FilePath, string RelativePath);

public sealed record MusicScanResult(
    IReadOnlyList<ScannedTrack> Tracks,
    bool Complete,
    bool IncludesMusicLibrary,
    bool IncludesAutoDj,
    int FilesVisited,
    int UntaggedFiles,
    int UnreadableFiles,
    IReadOnlyList<string> Warnings);

public sealed class MusicLibraryScanner
{
    private static readonly HashSet<string> SupportedExtensions = new(StringComparer.OrdinalIgnoreCase)
    {
        ".mp3", ".aac", ".flac", ".m4a", ".m4b", ".m4p", ".mp4", ".wma", ".wav", ".aif", ".aiff", ".ogg",
        ".opus", ".ape", ".mpc", ".wv", ".tta", ".dsf", ".dff", ".mka"
    };

    public Task<MusicScanResult> ScanAsync(string? musicLibraryPath, string? autoDjPath,
        CancellationToken cancellationToken = default) => Task.Run(
        () => Scan(musicLibraryPath, autoDjPath, cancellationToken), cancellationToken);

    private static MusicScanResult Scan(string? musicLibraryPath, string? autoDjPath, CancellationToken cancellationToken)
    {
        var warnings = new List<string>();
        var found = new Dictionary<string, ScannedTrack>(StringComparer.Ordinal);
        var filesVisited = 0;
        var untagged = 0;
        var unreadable = 0;
        var complete = true;
        var duplicateKeys = new HashSet<string>(StringComparer.Ordinal);

        var roots = new List<(string Path, StorageLocation Location)>();
        if (!string.IsNullOrWhiteSpace(musicLibraryPath)) roots.Add((musicLibraryPath, StorageLocation.MusicLibrary));
        if (!string.IsNullOrWhiteSpace(autoDjPath)) roots.Add((autoDjPath, StorageLocation.AutoDj));

        if (roots.Count == 0)
        {
            warnings.Add("Lege zuerst mindestens einen Abgleichsordner fest.");
            return new([], false, false, false, 0, 0, 0, warnings);
        }

        foreach (var root in roots)
        {
            cancellationToken.ThrowIfCancellationRequested();
            if (!Directory.Exists(root.Path))
            {
                complete = false;
                warnings.Add($"Ordner nicht erreichbar: {root.Path}");
                continue;
            }

            var pendingDirectories = new Stack<string>();
            var rootTrackKeys = new HashSet<string>(StringComparer.Ordinal);
            pendingDirectories.Push(root.Path);
            while (pendingDirectories.Count > 0)
            {
                cancellationToken.ThrowIfCancellationRequested();
                var directory = pendingDirectories.Pop();
                IEnumerable<string> childDirectories;
                IEnumerable<string> files;
                try
                {
                    childDirectories = Directory.EnumerateDirectories(directory).ToArray();
                    files = Directory.EnumerateFiles(directory).ToArray();
                }
                catch (Exception ex) when (ex is IOException or UnauthorizedAccessException)
                {
                    complete = false;
                    warnings.Add($"Ordner konnte nicht vollständig gelesen werden: {directory}");
                    continue;
                }

                foreach (var child in childDirectories)
                {
                    try
                    {
                        if ((System.IO.File.GetAttributes(child) & FileAttributes.ReparsePoint) == 0)
                            pendingDirectories.Push(child);
                    }
                    catch (Exception ex) when (ex is IOException or UnauthorizedAccessException)
                    {
                        complete = false;
                        warnings.Add($"Unterordner konnte nicht geprüft werden: {child}");
                    }
                }
                foreach (var filePath in files)
                {
                    cancellationToken.ThrowIfCancellationRequested();
                    if (!SupportedExtensions.Contains(Path.GetExtension(filePath))) continue;
                    filesVisited++;
                    try
                    {
                        using var file = TagLib.File.Create(filePath);
                        var title = file.Tag.Title?.Trim();
                        var artist = file.Tag.Performers?.FirstOrDefault()?.Trim();
                        if (string.IsNullOrWhiteSpace(artist))
                            artist = file.Tag.AlbumArtists?.FirstOrDefault()?.Trim();
                        if (string.IsNullOrWhiteSpace(title) || string.IsNullOrWhiteSpace(artist))
                        {
                            untagged++;
                            continue;
                        }

                        var key = TitleKey.Create(title, artist);
                        if (!rootTrackKeys.Add(key))
                        {
                            duplicateKeys.Add(key);
                            continue;
                        }
                        if (found.TryGetValue(key, out var existing))
                        {
                            var location = existing.Location == root.Location
                                ? root.Location
                                : StorageLocation.MusicLibraryAndAutoDj;
                            found[key] = existing with { Location = location };
                        }
                        else
                        {
                            found.Add(key, new ScannedTrack(title, artist, root.Location, filePath,
                                Path.GetRelativePath(root.Path, filePath)));
                        }
                    }
                    catch (Exception)
                    {
                        unreadable++;
                    }
                }
            }
        }

        if (untagged > 0 || unreadable > 0)
        {
            complete = false;
            warnings.Add($"{untagged} Datei(en) ohne Titel oder Interpret und {unreadable} nicht lesbare Datei(en) wurden übersprungen.");
        }

        if (duplicateKeys.Count > 0)
        {
            complete = false;
            warnings.Add($"{duplicateKeys.Count} Titel kommen mehrfach in demselben Ordner vor; diese Titel wurden beim Abgleich nicht eindeutig zugeordnet.");
        }

        return new(found.Values.ToArray(), complete,
            roots.Any(root => root.Location == StorageLocation.MusicLibrary),
            roots.Any(root => root.Location == StorageLocation.AutoDj),
            filesVisited, untagged, unreadable, warnings);
    }
}
