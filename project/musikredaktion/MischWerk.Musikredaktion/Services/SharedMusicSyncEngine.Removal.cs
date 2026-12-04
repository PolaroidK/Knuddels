using System.IO;
using MischWerk.Musikredaktion.Models;

using static MischWerk.Musikredaktion.Services.MusicFileAccess;
using static MischWerk.Musikredaktion.Services.FirestoreMusicCodec;

namespace MischWerk.Musikredaktion.Services;

internal sealed partial class SharedMusicSyncEngine
{
    sealed class SharedMusicRemoval(SharedMusicSyncEngine run)
    {
        internal async Task RunAsync()
        {
            if (run.authority)
            {
                await run.FileLock.WaitAsync(run.Cancellation);
                try
                {
                    if (run.processingVersion != run.FileLock.Version) throw new MusicProcessingStartedException();
                    // Erst vollständig neu aufzählen: Verschieben innerhalb des Ordners und lange Uploads dürfen kein veraltetes Bild verwenden.
                    var presentHashes = new HashSet<string>(StringComparer.Ordinal);
                    foreach (var file in SharedMusicFiles.Enumerate(run.Root))
                    {
                        if (run.StopRequested) return;
                        var info = new FileInfo(file);
                        string relative = Path.GetRelativePath(run.Root, file);
                        var known = run.next.Values.FirstOrDefault(value => value.RelativePath.Equals(relative, StringComparison.OrdinalIgnoreCase));
                        presentHashes.Add(known is not null && known.Size == info.Length && known.LastWriteUtcTicks == info.LastWriteTimeUtc.Ticks
                            ? known.Sha256 : await ComputeSha256Async(file, run.Cancellation));
                    }
                    foreach (var entry in run.catalog.Values.Where(e => e.HasDownload && run.next.ContainsKey(e.DocumentId)))
                    {
                        if (run.StopRequested) return;
                        var known = run.next[entry.DocumentId];
                        // Alte Arbeitskopien sind kein Auftrag zur gemeinsamen Löschung.
                        if (Aufbereitung.AppPaths.IsWorkingFile(known.RelativePath)) continue;
                        if (File.Exists(SafeSharedPath(run.Root, known.RelativePath)) || presentHashes.Contains(known.Sha256)) continue;
                        if (run.State.ReadRenames(run.Root).TryGetValue(known.RelativePath, out var rename)
                            && File.Exists(SafeSharedPath(run.Root, rename.RelativePath)) && presentHashes.Contains(rename.Sha256)) continue;
                        if (!Directory.Exists(run.Root)) throw new IOException("Der Musikordner ist nicht mehr erreichbar. Weitere Entfernungen wurden angehalten.");
                        if (await run.Cloud.MarkRemovedAsync(entry.DocumentId, run.versions.GetValueOrDefault(entry.DocumentId), run.Cancellation))
                        {
                            run.removed++; run.next.Remove(entry.DocumentId);
                            await run.RememberRemovalAsync(entry.DocumentId);
                        }
                    }
                    await CleanUpRemovedAudioAsync();
                }
                finally { run.FileLock.Release(); }
            }
        }

        // Löschvermerke setzt ausschließlich die Bibliotheksleitung; der Laufkatalog enthält daher
        // alle bekannten Vermerke. Jede Vermerkfassung wird nur einmal vollständig aufgeräumt:
        // erst nach erfolgreichem Auflisten und Löschen wird sie lokal als erledigt gemerkt, ein
        // unterbrochenes Aufräumen setzt der nächste Lauf fort. Ein erneut gesetzter Vermerk hat
        // einen neuen Versionsstempel und wird wieder aufgeräumt; aktive Titel werden nie aufgeräumt.
        async Task CleanUpRemovedAudioAsync()
        {
            var done = run.State.ReadRemovedAudioCleanups();
            var tombstones = run.catalog.Values.Where(e => e.IsRemoved).ToDictionary(e => e.DocumentId,
                e => run.versions.GetValueOrDefault(e.DocumentId) ?? "", StringComparer.Ordinal);
            bool changed = false;
            foreach (string id in done.Keys.Where(id => !tombstones.ContainsKey(id)).ToArray()) changed |= done.Remove(id);
            try
            {
                foreach (var entry in run.catalog.Values.Where(e => e.IsRemoved).ToArray())
                {
                    if (run.StopRequested) return;
                    string version = tombstones[entry.DocumentId];
                    // Ein ausdrücklicher Vollabgleich räumt alle Vermerke erneut auf, etwa verwaiste Fassungen älterer Clients.
                    if (!run.FullCatalog && version.Length > 0 && done.TryGetValue(entry.DocumentId, out var cleaned) && cleaned == version) continue;
                    await run.Cloud.DeleteRemovedAudioAsync(entry, run.Cancellation);
                    if (version.Length > 0) { done[entry.DocumentId] = version; changed = true; }
                }
            }
            finally { if (changed) run.State.RememberRemovedAudioCleanups(done); }
        }
    }
}
