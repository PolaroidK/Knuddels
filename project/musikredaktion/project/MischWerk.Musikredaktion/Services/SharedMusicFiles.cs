using System.IO;

namespace MischWerk.Musikredaktion.Services;

// Erkennung und Aufzählung der Audiodateien im gewählten Musikordner.
public static class SharedMusicFiles
{
    public static bool IsAudio(string path) => !Aufbereitung.AppPaths.IsWorkingFile(path) && Path.GetExtension(path).ToLowerInvariant() is
        ".mp3" or ".aac" or ".flac" or ".m4a" or ".m4b" or ".m4p" or ".mp4" or ".wma" or ".wav" or ".aif" or ".aiff"
        or ".ogg" or ".opus" or ".ape" or ".mpc" or ".wv" or ".tta" or ".dsf" or ".dff" or ".mka";
    public static string[] Enumerate(string root) => Directory.Exists(root)
        ? Directory.EnumerateFiles(root, "*", new EnumerationOptions { RecurseSubdirectories = true, IgnoreInaccessible = false, AttributesToSkip = FileAttributes.ReparsePoint })
            .Where(IsAudio).Order(StringComparer.OrdinalIgnoreCase).ToArray() : [];
}