using System.Security.Cryptography;
using System.Threading.Channels;

namespace Aufbereitung;

internal sealed record LibraryScanBatch(Track[] Tracks, Track[] RetryTracks, int Inspected, int Reused, int Total);

internal static class LibraryScanPipeline
{
    internal static Track[] Reconcile(Track[] scanned, IReadOnlyDictionary<string, Track> current,
        bool gain, bool rename, FileOrder order, HashSet<string> artists, CancellationToken token)
    {
        var accepted = new List<Track>(scanned.Length);
        foreach (var item in scanned)
        {
            token.ThrowIfCancellationRequested(); Track track = item;
            if (current.TryGetValue(item.Path, out var old) && old.Completed)
            {
                if (!Cleaner.SamePath(old.Path, item.Path) && item.Failed) continue;
                if (Cleaner.SamePath(old.Path, item.Path) && File.Exists(item.Path))
                {
                    string hash = AtomicFileStore.Hash(item.Path);
                    if (hash != item.OriginalHash)
                    {
                        track = Cleaner.ReadWithHash(item.Path, gain, rename, hash);
                        using var timing = PerformanceTrace.Measure("Lokale Erkennung", item.Path);
                        Recognition.Analyze(track, order, artists);
                    }
                }
            }
            accepted.Add(track);
        }
        return accepted.ToArray();
    }

    internal static async Task Produce(string[] paths, bool recursive, bool requireGain, bool requireRename,
        IDictionary<string, string> knownHashes, IReadOnlyDictionary<string, Track> knownTracks,
        ChannelWriter<LibraryScanBatch> output, LibraryScanGate gate, CancellationToken token,
        Action<int>? progress = null, FileOrder fileOrder = FileOrder.Automatic, IEnumerable<string>? artistIndex = null)
    {
        var seen = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        var files = new List<string>();
        int discovered = 0;
        try
        {
        foreach (string input in paths)
        {
            token.ThrowIfCancellationRequested();
            IEnumerable<string> candidates = Directory.Exists(input)
                ? Directory.EnumerateFiles(input, "*", new EnumerationOptions
                    { RecurseSubdirectories = recursive, IgnoreInaccessible = true, AttributesToSkip = FileAttributes.ReparsePoint })
                : [input];
            foreach (string file in candidates)
            {
                token.ThrowIfCancellationRequested();
                string full = Path.GetFullPath(file);
                if (!Cleaner.Extensions.Contains(Path.GetExtension(full)) || Path.GetFileName(full).StartsWith(".Aufbereitung-", StringComparison.OrdinalIgnoreCase) ||
                    !seen.Add(full)) continue;
                files.Add(full);
                if (++discovered % 64 == 0) progress?.Invoke(discovered);
            }
        }
        int total = files.Count;
        progress?.Invoke(total);

        var pending = new List<Track>(32);
        var pendingRetries = new List<Track>(8);
        int inspected = 0, reused = 0, reportCount = 0;
        var artists = new HashSet<string>(artistIndex ?? [], StringComparer.OrdinalIgnoreCase);
        var savedChecks = OnlineRetryJournal.Load();
        void AnalyzePending()
        {
            artists.UnionWith(Recognition.ArtistIndex(pending));
            foreach (var item in pending)
            {
                OnlineRetryJournal.Restore(item, savedChecks);
                using var timing = PerformanceTrace.Measure("Lokale Erkennung", item.Path);
                Recognition.Analyze(item, fileOrder, artists);
            }
        }

            foreach (string full in files)
            {
                token.ThrowIfCancellationRequested();
                    Track? track = null;
                    bool wasReused = false;
                    using (await gate.EnterFileAsync(token))
                    {
                        if (knownHashes.TryGetValue(full, out string? previousHash))
                        {
                            try
                            {
                                using var guard = new FileStream(full, FileMode.Open, FileAccess.Read, FileShare.Read);
                                string hash;
                                using (PerformanceTrace.Measure("Hash", full)) hash = Convert.ToHexString(SHA256.HashData(guard));
                                if (string.Equals(hash, previousHash, StringComparison.OrdinalIgnoreCase)) wasReused = true;
                                else track = Cleaner.ReadWithHash(full, requireGain, requireRename, hash);
                            }
                            catch { track = Cleaner.Read(full, requireGain, requireRename); }
                        }
                        else track = Cleaner.Read(full, requireGain, requireRename);
                    }

                    if (wasReused)
                    {
                        reused++;
                        if (knownTracks.TryGetValue(full, out var previous))
                        {
                            if (previous.OnlineRetryPending) pendingRetries.Add(previous);
                        }
                    }
                    if (track != null)
                    {
                        knownHashes[full] = track.OriginalHash;
                        pending.Add(track);
                    }
                    inspected++;
                    reportCount++;
                    if (pending.Count >= 64 || pendingRetries.Count >= 64 || reportCount >= 64)
                    {
                        AnalyzePending();
                        await output.WriteAsync(new(pending.ToArray(), pendingRetries.ToArray(), inspected, reused, total), token);
                        pending.Clear(); pendingRetries.Clear(); inspected = 0; reused = 0; reportCount = 0;
                    }
            }
            if (reportCount > 0 || pending.Count > 0 || pendingRetries.Count > 0)
            {
                AnalyzePending();
                await output.WriteAsync(new(pending.ToArray(), pendingRetries.ToArray(), inspected, reused, total), token);
            }
            output.TryComplete();
        }
        catch (Exception ex) { output.TryComplete(ex); throw; }
    }
}
