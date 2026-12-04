using System.IO;
using Aufbereitung;
using MischWerk.Musikredaktion.Models;
using static MischWerk.Musikredaktion.Services.MusicFileAccess;

namespace MischWerk.Musikredaktion.Services;

internal sealed partial class SharedMusicSyncEngine
{
    const int TransferParallelism = 3;
    sealed record LocalTransfer(string Path, string Hash, long Size, long Ticks, string Names, string[] Keys);

    // Nur Netzwerkwartezeit freigeben. Manifest, Dateiaustausch, Prüfstände und
    // Fortschritt bleiben unter derselben Sperre wie die Musikbearbeitung.
    async Task<T> NetworkAsync<T>(Task<T> pending)
    {
        fileLock.Release();
        T result;
        try { result = await pending; }
        finally { await fileLock.WaitAsync(CancellationToken.None); }
        CheckTransferState(); return result;
    }
    async Task NetworkAsync(Task pending)
    {
        fileLock.Release();
        try { await pending; }
        finally { await fileLock.WaitAsync(CancellationToken.None); }
        CheckTransferState();
    }
    void CheckTransferState()
    {
        ct.ThrowIfCancellationRequested();
        if (processingVersion != fileLock.Version) throw new MusicProcessingStartedException();
    }
    static string NameKey((string Title, string Artist) names) => Recognition.Key(names.Title) + "\0" + Recognition.Key(names.Artist);

    async Task<LocalTransfer[][]> LocalTransferGroupsAsync()
    {
        var work = new List<LocalTransfer>();
        foreach (string path in localFiles)
        {
            if (StopRequested) break;
            await fileLock.WaitAsync(ct);
            try
            {
                CheckTransferState();
                string relative = NormalizeRelativeFileName(Path.GetRelativePath(root, path));
                var prior = previousByPath.GetValueOrDefault(relative);
                var info = new FileInfo(path);
                string hash = !verifyContent && changedLocalPaths?.Contains(path) != true && prior.Value is { } known
                    && known.Size == info.Length && known.LastWriteUtcTicks == info.LastWriteTimeUtc.Ticks
                    ? known.Sha256 : await ComputeSha256Async(path, ct);
                string names = NameKey(ReadSharedTags(path));
                var keys = new List<string> { "name:" + names, "hash:" + hash };
                if (prior.Key is not null) keys.Add("id:" + prior.Key);
                string fileId = prior.Value?.FileId ?? LocalFileIdentity.Of(path);
                if (fileId.Length > 0) keys.Add("file:" + fileId);
                // Frühere Namen und alte Downloadhashes können auf dieselbe
                // stabile Kennung zeigen wie eine zweite ausgewählte Datei.
                foreach (var entry in catalog.Values.Where(entry => entry.EffectiveSha256 == hash || entry.DownloadSha256 == hash))
                    keys.Add("id:" + entry.DocumentId);
                work.Add(new(path, hash, info.Length, info.LastWriteTimeUtc.Ticks, names, keys.ToArray()));
            }
            catch (Exception ex) when (ex is IOException or UnauthorizedAccessException or TagLib.CorruptFileException)
            {
                // Der normale Einzeldateiweg liefert weiterhin die konkrete
                // Fehlermeldung und erhält die übrigen Aufträge.
                work.Add(new(path, "", 0, 0, "", ["unreadable:" + path]));
            }
            finally { fileLock.Release(); }
        }
        return ConflictGroups(work, item => item.Keys);
    }

    static T[][] ConflictGroups<T>(IReadOnlyList<T> items, Func<T, IEnumerable<string>> keys)
    {
        int[] parents = Enumerable.Range(0, items.Count).ToArray();
        int Find(int i) { while (parents[i] != i) { parents[i] = parents[parents[i]]; i = parents[i]; } return i; }
        var seen = new Dictionary<string, int>(StringComparer.OrdinalIgnoreCase);
        for (int i = 0; i < items.Count; i++)
            foreach (string key in keys(items[i]))
                if (seen.TryGetValue(key, out int previous)) parents[Find(i)] = Find(previous);
                else seen[key] = i;
        return Enumerable.Range(0, items.Count).GroupBy(Find).Select(group => group.Select(i => items[i]).ToArray()).ToArray();
    }

    IEnumerable<string> DownloadKeys(MusicEntry entry)
    {
        yield return "id:" + entry.DocumentId;
        yield return "path:" + entry.DownloadFileName.Replace('/', '\\');
        if (next.TryGetValue(entry.DocumentId, out var known)) yield return "path:" + known.RelativePath.Replace('/', '\\');
    }
}
