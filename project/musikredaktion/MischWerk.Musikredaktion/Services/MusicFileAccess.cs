using System.IO;
using System.Security.Cryptography;

using static MischWerk.Musikredaktion.Services.FirestoreMusicCodec;

namespace MischWerk.Musikredaktion.Services;

internal static class MusicFileAccess
{
    internal static bool IsSharingViolation(IOException error) => (error.HResult & 0xffff) is 32 or 33 or 1175;

    internal static async Task ReplacePreparedAsync(string prepared, string target, string expectedHash, CancellationToken ct)
    {
        for (int attempt = 0; ; attempt++)
        {
            ct.ThrowIfCancellationRequested();
            try
            {
                if (!string.Equals(await ComputeSha256Async(target, ct).ConfigureAwait(false), expectedHash, StringComparison.OrdinalIgnoreCase))
                    throw new IOException("Die Musikdatei wurde inzwischen bearbeitet. Ihre aktuelle Fassung bleibt erhalten.");
                ct.ThrowIfCancellationRequested();
                File.Replace(prepared, target, null);
                return;
            }
            catch (IOException ex) when (IsSharingViolation(ex) && attempt < 8)
            {
                // Bibliotheksleser können die Datei kurz ohne Löschfreigabe öffnen.
                // Keine Endlosschleife und kein Austausch nach zwischenzeitlicher Änderung.
                await Task.Delay(TimeSpan.FromMilliseconds(50 * (attempt + 1)), ct).ConfigureAwait(false);
            }
        }
    }

    internal static async Task<string> ComputeSha256Async(string path, CancellationToken cancellationToken)
    {
        await using var stream = new FileStream(path, FileMode.Open, FileAccess.Read, FileShare.Read, 128 * 1024, useAsync: true);
        var hash = await SHA256.HashDataAsync(stream, cancellationToken);
        return Convert.ToHexString(hash).ToLowerInvariant();
    }

    internal static bool IsSupportedAudioExtension(string extension) => extension.ToLowerInvariant() is
        ".mp3" or ".aac" or ".flac" or ".m4a" or ".m4b" or ".m4p" or ".mp4" or ".wma" or ".wav" or ".aif" or ".aiff" or ".ogg" or ".opus" or ".ape" or ".mpc" or ".wv" or ".tta" or ".dsf" or ".dff" or ".mka";

    internal static string NormalizeRelativeFileName(string value)
    {
        if (string.IsNullOrWhiteSpace(value) || Path.IsPathRooted(value))
            throw new InvalidDataException("Ein Dateiname im Download-Bestand ist ungültig.");
        var segments = value.Replace('/', '\\').Split('\\', StringSplitOptions.RemoveEmptyEntries);
        if (segments.Length == 0 || segments.Any(segment => segment is "." or ".."))
            throw new InvalidDataException("Ein Dateiname im Download-Bestand ist ungültig.");
        var safeSegments = segments.Select(SanitizeFileName).ToArray();
        return Path.Combine(safeSegments);
    }

    internal static string SanitizeFileName(string value)
    {
        var invalid = Path.GetInvalidFileNameChars().ToHashSet();
        var safe = new string(value.Select(character => invalid.Contains(character) ? '_' : character).ToArray()).Trim().TrimEnd('.', ' ');
        if (string.IsNullOrWhiteSpace(safe) || safe is "." or "..") return "Musikdatei";
        var stem = Path.GetFileNameWithoutExtension(safe);
        if (new[] { "CON", "PRN", "AUX", "NUL", "COM1", "COM2", "COM3", "COM4", "COM5", "COM6", "COM7", "COM8", "COM9", "LPT1", "LPT2", "LPT3", "LPT4", "LPT5", "LPT6", "LPT7", "LPT8", "LPT9" }.Contains(stem, StringComparer.OrdinalIgnoreCase))
            safe = "_" + safe;
        return safe;
    }

    internal static string ResolveUnderRoot(string root, string relativePath)
    {
        var safeRelative = NormalizeRelativeFileName(relativePath);
        var result = Path.GetFullPath(Path.Combine(root, safeRelative));
        var prefix = root.EndsWith(Path.DirectorySeparatorChar) ? root : root + Path.DirectorySeparatorChar;
        if (!result.StartsWith(prefix, StringComparison.OrdinalIgnoreCase))
            throw new InvalidDataException("Der lokale Musikpfad liegt außerhalb des Synchronisierungsordners.");
        return result;
    }

    internal static string AppendIdToFileName(string relativePath, string id)
    {
        var directory = Path.GetDirectoryName(relativePath);
        var stem = Path.GetFileNameWithoutExtension(relativePath);
        var extension = Path.GetExtension(relativePath);
        var name = $"{stem} ({id[..Math.Min(8, id.Length)]}){extension}";
        return string.IsNullOrWhiteSpace(directory) ? name : Path.Combine(directory, name);
    }

    internal static string FindAvailableName(string root, string relativePath, string id)
    {
        var candidate = AppendIdToFileName(relativePath, id);
        var index = 2;
        while (File.Exists(ResolveUnderRoot(root, candidate)))
        {
            var directory = Path.GetDirectoryName(candidate);
            var stem = Path.GetFileNameWithoutExtension(candidate);
            var extension = Path.GetExtension(candidate);
            var nextName = $"{stem} {index}{extension}";
            candidate = string.IsNullOrWhiteSpace(directory) ? nextName : Path.Combine(directory, nextName);
            index++;
        }
        return candidate;
    }

    internal static (string Title, string Artist) ReadSharedTags(string path)
    {
        string title = Path.GetFileNameWithoutExtension(path), artist = "Unbekannt";
        try
        {
            using var tags = TagLib.File.Create(path);
            if (!string.IsNullOrWhiteSpace(tags.Tag.Title)) title = tags.Tag.Title.Trim();
            string[] performers = tags.Tag.Performers ?? [];
            bool slashSeparated = tags.GetTag(TagLib.TagTypes.Id3v2, false) is TagLib.Id3v2.Tag { Version: < 4 } id3
                && (id3.Performers ?? []).SequenceEqual(performers);
            string? performer = performers.Length > 0 ? string.Join(slashSeparated ? "/" : "; ", performers) : tags.Tag.FirstAlbumArtist;
            if (!string.IsNullOrWhiteSpace(performer)) artist = performer.Trim();
        }
        catch (Exception ex) when (ex is IOException or TagLib.CorruptFileException or TagLib.UnsupportedFormatException) { }
        return (title, artist);
    }
    internal static string SafeSharedPath(string root, string relative)
    {
        string path = ResolveUnderRoot(root, relative);
        for (string? parent = Path.GetDirectoryName(path); parent is not null && !parent.Equals(root, StringComparison.OrdinalIgnoreCase); parent = Path.GetDirectoryName(parent))
            if (Directory.Exists(parent) && File.GetAttributes(parent).HasFlag(FileAttributes.ReparsePoint)) throw new IOException("Ein Musik-Unterordner ist eine Verknüpfung und wurde ausgelassen.");
        return path;
    }
    // Ersetzte oder verworfene Musikdateien landen im Windows-Papierkorb.
    internal static void RecycleFile(string path) => Microsoft.VisualBasic.FileIO.FileSystem.DeleteFile(path, Microsoft.VisualBasic.FileIO.UIOption.OnlyErrorDialogs,
        Microsoft.VisualBasic.FileIO.RecycleOption.SendToRecycleBin, Microsoft.VisualBasic.FileIO.UICancelOption.ThrowException);
}
