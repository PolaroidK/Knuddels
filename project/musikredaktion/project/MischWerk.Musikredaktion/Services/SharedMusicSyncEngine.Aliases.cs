using System.IO;
using static MischWerk.Musikredaktion.Services.MusicFileAccess;
using MischWerk.Musikredaktion.Models;

namespace MischWerk.Musikredaktion.Services;

internal sealed partial class SharedMusicSyncEngine
{
    KeyValuePair<string, SharedLocalFile> PreferredKnown(IEnumerable<KeyValuePair<string, SharedLocalFile>> candidates) => candidates
        .OrderByDescending(pair => catalog.TryGetValue(pair.Key, out var shared) && shared.HasDownload)
        .ThenBy(pair => pair.Key.StartsWith("local-", StringComparison.Ordinal))
        .First();

    async Task<KeyValuePair<string, SharedLocalFile>?> FindDownloadAliasAsync(MusicEntry entry, string relative)
    {
        string path = SafeSharedPath(root, relative);
        if (!File.Exists(path)) return null;
        string audioHash = entry.AudioMetadata?.AudioHash ?? entry.AudioIdentitySha256;
        if (audioHash.Length != 64) return null;
        // Ein unveränderter verwalteter Vorgänger darf nach einem Neuaufbau
        // unter der bereits veröffentlichten Kennung übernommen werden.
        // Aktive andere Kennungen, Löschvermerke und private Änderungen
        // sind ausdrücklich keine solchen Vorgänger.
        var candidates = next.Where(pair => !pair.Key.StartsWith("local-", StringComparison.Ordinal)
            && !catalog.ContainsKey(pair.Key) && !pair.Value.HasPrivateChanges
            && pair.Value.RelativePath.Equals(relative, StringComparison.OrdinalIgnoreCase)).ToArray();
        if (candidates.Length == 0) return null;
        string hash = await ComputeSha256Async(path, ct);
        var matching = candidates.Where(pair => pair.Value.Sha256 == hash).ToArray();
        if (matching.Length == 0 || SharedAudioMetadata.AudioIdentity(path, ct) != audioHash) return null;
        return PreferredKnown(matching);
    }
}
