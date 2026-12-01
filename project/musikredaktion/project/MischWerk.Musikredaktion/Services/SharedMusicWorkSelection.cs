using System.IO;

namespace MischWerk.Musikredaktion.Services;

// Dateisignaturen reichen für bekannte unveränderte Dateien. Inhaltlich geprüft
// werden neue Dateien, echte Änderungsmeldungen und noch übertragbare Änderungen.
internal static class SharedMusicWorkSelection
{
    internal static bool NeedsLocalWork(string path, SharedLocalFile? known,
        bool verifyContent, IReadOnlySet<string>? changedPaths, SharedMusicAccess access, bool localOnly)
    {
        if (verifyContent || known is null) return true;
        if (changedPaths?.Any(changed => path.Equals(changed, StringComparison.OrdinalIgnoreCase)
            || path.StartsWith(changed.TrimEnd(Path.DirectorySeparatorChar) + Path.DirectorySeparatorChar, StringComparison.OrdinalIgnoreCase)) == true)
            return true;
        try
        {
            var info = new FileInfo(path);
            if (known.Size != info.Length || known.LastWriteUtcTicks != info.LastWriteTimeUtc.Ticks) return true;
        }
        catch (Exception error) when (error is IOException or UnauthorizedAccessException) { return true; }
        if (!access.Receive) return false;
        if (known.LocallyIntroduced && known.RemoteSha256.Length == 0 && access.Publish) return true;
        return localOnly ? access.Publish : known.PrivateMetadata && access.Metadata
            || known.PrivateAudio && access.Audio || known.PrivateRamp && access.Metadata;
    }
}
