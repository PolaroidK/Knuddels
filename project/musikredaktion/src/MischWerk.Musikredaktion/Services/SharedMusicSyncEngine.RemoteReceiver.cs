using System.IO;
using Aufbereitung;
using MischWerk.Musikredaktion.Models;
using MischWerk.MusikSchnitt.Ramp;
using static MischWerk.Musikredaktion.Services.MusicFileAccess;
using static MischWerk.Musikredaktion.Services.FirestoreMusicCodec;

namespace MischWerk.Musikredaktion.Services;

internal sealed partial class SharedMusicSyncEngine
{
    sealed class RemoteMusicReceiver(SharedMusicSyncEngine run)
    {
        internal async Task RunAsync()
        {
            if (!run.access.Receive) { run.current = []; return; }
            if (!run.authority)
                foreach (var (id, known) in run.next)
                    if (!File.Exists(SafeSharedPath(run.Root, known.RelativePath))) run.localExclusions.Add(id);
            // Statt einer zweiten vollständigen Abfrage: eigene Bestätigungen stehen bereits im
            // Laufkatalog, fremde Änderungen seit Laufbeginn meldet der Änderungsstream.
            var refresh = await run.Cloud.RefreshCatalogAsync(run.Cancellation);
            if (refresh.Full)
                run.current = refresh.Documents.Select(ParseCatalogEntry).OfType<MusicEntry>()
                    .Where(e => e.HasDownload && !Aufbereitung.AppPaths.IsWorkingFile(e.DownloadFileName)).OrderByDescending(e => e.AddedAtLocal).ToArray();
            else
            {
                foreach (var document in refresh.Documents)
                    if (ParseCatalogEntry(document) is { } changed)
                    {
                        run.catalog[changed.DocumentId] = changed;
                        if (document.TryGetProperty("updateTime", out var version)) run.versions[changed.DocumentId] = version.GetString()!;
                    }
                foreach (string id in refresh.Missing) { run.catalog.Remove(id); run.versions.Remove(id); }
                run.current = run.catalog.Values.Where(e => e.HasDownload && !Aufbereitung.AppPaths.IsWorkingFile(e.DownloadFileName))
                    .OrderByDescending(e => e.AddedAtLocal).ToArray();
            }
            run.localExclusions.IntersectWith(run.current.Select(entry => entry.DocumentId));
            var selected = run.current.Where(entry => run.RetrySelection is null || run.RetrySelection.DownloadIds.Contains(entry.DocumentId) || run.retriedLocalIds.Contains(entry.DocumentId)).ToArray();
            run.remoteTotal = selected.Length; run.Report(run.current);
            var groups = ConflictGroups(selected, run.DownloadKeys);
            await Parallel.ForEachAsync(groups, new ParallelOptions { MaxDegreeOfParallelism = TransferParallelism, CancellationToken = run.Cancellation }, async (group, _) =>
            {
                foreach (var entry in group)
                {
                    if (run.StopRequested) break;
                    run.Cancellation.ThrowIfCancellationRequested();
                    await run.FileLock.WaitAsync(run.Cancellation);
                    if (run.StopRequested) { run.FileLock.Release(); break; }
                    try
                    {
                        if (run.processingVersion != run.FileLock.Version) throw new MusicProcessingStartedException();
                        if (await ReceiveAsync(entry)) run.resolvedIssueKeys.Add(RemoteIssueKey(entry.DocumentId));
                    }
                    catch (Exception ex) when (ex is IOException or InvalidDataException or SharedMusicInvalidEntryException or UnauthorizedAccessException or System.Net.Http.HttpRequestException or InvalidOperationException
                        || ex is OperationCanceledException && !run.Cancellation.IsCancellationRequested)
                    {
                        // Dauerhafte Fehler bleiben als offener Abgleich sichtbar und gezielt wiederholbar,
                        // starten aber keinen zeitgesteuerten Neuversuch.
                        bool permanent = SharedMusicFailure.IsPermanent(ex);
                        if (!permanent) run.retryNeeded = true;
                        run.AddIssue(new(RemoteIssueKey(entry.DocumentId), entry.DocumentId, entry.Title, entry.DownloadFileName,
                            ex is IOException io && IsSharingViolation(io) ? $"„{entry.Title}“ wird gerade von einem anderen Programm verwendet. Der Abgleich wird erneut versucht." : SharedMusicSyncErrors.Describe(ex), true, !permanent,
                            // Die Anzeige „Verbindung prüfen“ gilt auch für verweigerten Zugriff; nur der Timer entfällt.
                            ex is System.Net.Http.HttpRequestException or InvalidOperationException or OperationCanceledException));
                    }
                    finally { try { run.remoteChecked++; run.Report(); } finally { run.FileLock.Release(); } }
                }
            });
        }
        async Task<bool> ReceiveAsync(MusicEntry entry)
        {
            if (!run.authority && !run.RestoreMissingDownloads && run.localExclusions.Contains(entry.DocumentId) && run.RequestedDownloads?.Contains(entry.DocumentId) != true) return false;
            if (entry.DownloadSha256.Length != 64 || entry.DownloadSize <= 0 || entry.DownloadSize > 5L * 1024 * 1024 * 1024 || !SharedMusicFiles.IsAudio(entry.DownloadFileName))
                throw new SharedMusicInvalidEntryException($"Ungültige Downloadangaben für „{entry.Title}“.");
            run.next.TryGetValue(entry.DocumentId, out var prior);
            string cloudRelative = NormalizeRelativeFileName(entry.DownloadFileName);
            string? adoptedAlias = null;
            if (prior is null && await run.FindDownloadAliasAsync(entry, cloudRelative) is { } alias)
            { prior = alias.Value; adoptedAlias = alias.Key; }
            string relative = prior?.HasPrivateChanges == true ? prior.RelativePath : SharedMusicConflictPolicy.LocalRelativePath(prior, cloudRelative);
            string target = SafeSharedPath(run.Root, relative);
            string? priorTarget = prior is not null ? SafeSharedPath(run.Root, prior.RelativePath) : null;
            if (priorTarget is not null && File.Exists(priorTarget) && !prior!.HasPrivateChanges) target = priorTarget;
            var targetInfo = new FileInfo(target);
            string? targetHash = targetInfo.Exists ? !run.VerifyContent && prior is not null
                && run.ChangedLocalPaths?.Contains(target) != true && prior.Size == targetInfo.Length && prior.LastWriteUtcTicks == targetInfo.LastWriteTimeUtc.Ticks
                    ? prior.Sha256 : await ComputeSha256Async(target, run.Cancellation) : null;
            if (targetHash is not null && prior?.HasPrivateChanges == true)
            {
                // Private Tags, Audiofassungen und Ramp-Korrekturen sind keine ersetzbaren Cloudkopien.
                var tagged = await ApplyTagsAsync(target, targetHash, entry, prior.PrivateMetadata);
                var patched = await ApplyRampAsync(target, tagged.Hash, entry, prior.PrivateRamp);
                run.next[entry.DocumentId] = prior with
                { Sha256 = patched.Hash, Size = new FileInfo(target).Length, LastWriteUtcTicks = File.GetLastWriteTimeUtc(target).Ticks,
                    FileId = LocalFileIdentity.Of(target), RampRevision = patched.Revision > 0 ? patched.Revision : prior.RampRevision,
                    TagsJson = tagged.Json.Length > 0 ? tagged.Json : prior.TagsJson };
                run.Save(); return true;
            }
            bool managedUnchanged = prior is not null && targetHash == prior.Sha256;
            bool sharedBaseCurrent = managedUnchanged && prior!.SharedBaseSha256 == entry.EffectiveSha256;
            if (sharedBaseCurrent && (entry.Ramp?.Revision ?? 0) == prior!.RampRevision
                && prior.TagsJson == (entry.Tags?.Serialize() ?? "") && prior.OtherTagsHash.Length > 0
                && target.Equals(SafeSharedPath(run.Root, relative), StringComparison.Ordinal)
                && prior.RemoteFileName.Equals(cloudRelative, StringComparison.Ordinal))
            {
                if (entry.AudioMetadata?.Processing is { } stamp)
                    run.Processing.Remember(stamp with { Hash = targetHash!.ToUpperInvariant(),
                        Classification = stamp.Classification is { } classification ? classification with { Hash = targetHash.ToUpperInvariant() } : null });
                if (entry.Tags is { } stableTags) SharedMusicTagCodec.RememberValues(target, targetHash!, stableTags.Values);
                run.next[entry.DocumentId] = prior; run.localExclusions.Remove(entry.DocumentId);
                if (adoptedAlias is not null) { run.next.Remove(adoptedAlias); run.Save(); }
                return true;
            }
            if (targetHash == entry.EffectiveSha256 || sharedBaseCurrent)
            {
                bool relocating = !target.Equals(SafeSharedPath(run.Root, relative), StringComparison.Ordinal);
                string acceptedName = relocating && prior is not null
                    ? prior.RemoteFileName.Length > 0 ? prior.RemoteFileName : prior.RelativePath : cloudRelative;
                await RememberAsync(entry, target, targetHash!, prior, acceptedName);
                await RelocateAsync(entry, target, relative, cloudRelative);
                if (adoptedAlias is not null) { run.next.Remove(adoptedAlias); run.Save(); }
                return true;
            }
            if (targetHash is not null && !managedUnchanged)
            {
                relative = FindAvailableName(run.Root, cloudRelative, entry.DocumentId);
                target = SafeSharedPath(run.Root, relative); targetHash = null;
            }
            else if (!target.Equals(SafeSharedPath(run.Root, relative), StringComparison.OrdinalIgnoreCase))
            {
                // Der alte Name bleibt nur Quelle; das Cloudziel wird separat kollisionssicher angelegt.
                string destination = SafeSharedPath(run.Root, relative);
                if (File.Exists(destination)) relative = FindAvailableName(run.Root, cloudRelative, entry.DocumentId);
                target = SafeSharedPath(run.Root, relative); targetHash = File.Exists(target) ? await ComputeSha256Async(target, run.Cancellation) : null;
            }
            // Erst für eine tatsächliche Übernahme wird die vollständige Tag-Hülle geladen.
            entry = await run.FullEntryAsync(entry);
            Directory.CreateDirectory(Path.GetDirectoryName(target)!);
            string temp = target + "." + Guid.NewGuid().ToString("N") + ".mischwerk-tmp";
            try
            {
                string? localBase = managedUnchanged ? priorTarget : null;
                bool tagsOnly = localBase is not null && entry.AudioMetadata is not null && entry.AudioMetadata.CanApply(localBase, run.Cancellation);
                if (tagsOnly) entry.AudioMetadata!.Apply(localBase!, temp, run.Cancellation);
                else
                {
                    await run.NetworkAsync(run.Cloud.DownloadAudioAsync(entry.DownloadObjectPath, temp, run.Cancellation));
                    if (new FileInfo(temp).Length != entry.DownloadSize || await ComputeSha256Async(temp, run.Cancellation) != entry.DownloadSha256)
                        throw new InvalidDataException($"Die heruntergeladene Datei „{entry.Title}“ hat eine falsche Prüfsumme oder Größe.");
                    if (entry.AudioMetadata is not null && entry.EffectiveSha256 != entry.DownloadSha256)
                    {
                        string patched = temp + ".tags";
                        try { entry.AudioMetadata.Apply(temp, patched, run.Cancellation); File.Move(patched, temp, true); }
                        finally { if (File.Exists(patched)) File.Delete(patched); }
                    }
                }
                if (File.Exists(target))
                {
                    if (targetHash is null || await ComputeSha256Async(target, run.Cancellation) != targetHash)
                        throw new IOException($"„{Path.GetFileName(target)}“ wurde während des Downloads lokal bearbeitet. Die lokale Datei bleibt erhalten.");
                    await ReplacePreparedAsync(temp, target, targetHash!, run.Cancellation);
                }
                else File.Move(temp, target);
                if (tagsOnly) run.metadataUpdated++; else run.downloaded++;
            }
            finally { if (File.Exists(temp)) File.Delete(temp); }
            await RememberAsync(entry, target, entry.EffectiveSha256, prior, cloudRelative);
            if (adoptedAlias is not null) run.next.Remove(adoptedAlias);
            if (priorTarget is not null && !priorTarget.Equals(target, StringComparison.OrdinalIgnoreCase) && File.Exists(priorTarget)
                && prior is not null && await ComputeSha256Async(priorTarget, run.Cancellation) == prior.Sha256) RecycleFile(priorTarget);
            run.localExclusions.Remove(entry.DocumentId); run.Save();
            return true;
        }
        async Task RelocateAsync(MusicEntry entry, string source, string relative, string cloudRelative)
        {
            string destination = SafeSharedPath(run.Root, relative);
            if (source.Equals(destination, StringComparison.Ordinal)) return;
            var known = run.next[entry.DocumentId];
            if (await ComputeSha256Async(source, run.Cancellation) != known.Sha256)
                throw new IOException("Die Datei wurde während des Umbenennens bearbeitet. Die lokale Fassung bleibt erhalten.");
            if (!source.Equals(destination, StringComparison.OrdinalIgnoreCase) && File.Exists(destination))
                destination = SafeSharedPath(run.Root, FindAvailableName(run.Root, relative, entry.DocumentId));
            Directory.CreateDirectory(Path.GetDirectoryName(destination)!);
            File.Move(source, destination);
            run.next[entry.DocumentId] = known with { RelativePath = NormalizeRelativeFileName(Path.GetRelativePath(run.Root, destination)),
                RemoteFileName = cloudRelative, FileId = LocalFileIdentity.Of(destination), LastWriteUtcTicks = File.GetLastWriteTimeUtc(destination).Ticks };
            run.metadataUpdated++; run.Save();
        }
        async Task RememberAsync(MusicEntry entry, string target, string hash, SharedLocalFile? prior, string cloudRelative)
        {
            var tagged = await ApplyTagsAsync(target, hash, entry, false);
            var patched = await ApplyRampAsync(target, tagged.Hash, entry, false);
            string audioHash = entry.AudioMetadata?.AudioHash ?? entry.AudioIdentitySha256;
            if (audioHash.Length == 0) audioHash = SharedAudioMetadata.AudioIdentity(target, run.Cancellation) ?? "";
            if (entry.AudioMetadata?.Processing is { } processing)
                run.Processing.Remember(processing with { Hash = patched.Hash.ToUpperInvariant(),
                    Classification = processing.Classification is { } classification ? classification with { Hash = patched.Hash.ToUpperInvariant() } : null });
            else entry.AudioState?.Remember(target, audioHash, patched.Hash);
            if (entry.Tags is { } tags && tags.AudioSha256 == audioHash) SharedMusicTagCodec.RememberValues(target, patched.Hash, tags.Values);
            using var canonical = await SharedMusicPreparedFile.CreateAsync(target, patched.Hash, run.Cancellation);
            var names = ReadSharedTags(target); var info = new FileInfo(target);
            run.next[entry.DocumentId] = new(NormalizeRelativeFileName(Path.GetRelativePath(run.Root, target)), patched.Hash, info.Length,
                info.LastWriteTimeUtc.Ticks, LocalFileIdentity.Of(target), cloudRelative, entry.EffectiveSha256, audioHash, patched.Revision,
                false, false, false, names.Title, names.Artist, prior?.LocalAddedAt ?? entry.AddedAt, canonical.Hash, tagged.Json, canonical.OtherTagsHash);
            run.localExclusions.Remove(entry.DocumentId); run.Save();
        }
        async Task<(string Hash, string Json)> ApplyTagsAsync(string target, string hash, MusicEntry entry, bool privateMetadata)
        {
            if (privateMetadata || entry.Tags is not { } tags || !Path.GetExtension(target).Equals(".mp3", StringComparison.OrdinalIgnoreCase)) return (hash, "");
            string? audioHash = SharedAudioMetadata.AudioIdentity(target, run.Cancellation);
            if (audioHash != tags.AudioSha256) return (hash, "");
            if (tags.Matches(SharedMusicTagCodec.Read(target, hash).Values)) return (hash, tags.Serialize());
            string temp = target + "." + Guid.NewGuid().ToString("N") + ".mischwerk-tmp";
            try
            {
                File.Copy(target, temp); SharedMusicTagCodec.ApplyPreparedCopy(temp, tags, audioHash);
                string patchedHash = await ComputeSha256Async(temp, run.Cancellation);
                if (await ComputeSha256Async(target, run.Cancellation) != hash)
                    throw new IOException("Die Datei wurde während des Tagabgleichs bearbeitet. Die lokale Fassung bleibt erhalten.");
                await ReplacePreparedAsync(temp, target, hash, run.Cancellation); run.metadataUpdated++; return (patchedHash, tags.Serialize());
            }
            finally { if (File.Exists(temp)) File.Delete(temp); }
        }
        async Task<(string Hash, int Revision)> ApplyRampAsync(string target, string hash, MusicEntry entry, bool privateRamp)
        {
            if (privateRamp || entry.Ramp is not { } ramp || !Path.GetExtension(target).Equals(".mp3", StringComparison.OrdinalIgnoreCase)) return (hash, 0);
            string? audioHash = SharedAudioMetadata.AudioIdentity(target, run.Cancellation);
            if (audioHash != ramp.AudioSha256) return (hash, 0);
            var priorRamp = RampTagCodec.Read(target, audioHash, true);
            if (priorRamp is not null && RampMetadataFormat.Serialize(priorRamp) == RampMetadataFormat.Serialize(ramp)) return (hash, ramp.Revision);
            string temp = target + "." + Guid.NewGuid().ToString("N") + ".mischwerk-tmp";
            try
            {
                File.Copy(target, temp);
                if (priorRamp is not null && (RampTagCodec.SameContent(priorRamp, ramp)
                    || priorRamp.Origin == "automatic" && ramp.Origin == "manual")) RampTagCodec.RemoveFromPreparedCopy(temp);
                RampTagCodec.WritePreparedCopy(temp, ramp, audioHash);
                string patchedHash = await ComputeSha256Async(temp, run.Cancellation);
                if (await ComputeSha256Async(target, run.Cancellation) != hash)
                    throw new IOException("Die Datei wurde während des Ramp-Abgleichs bearbeitet. Die lokale Fassung bleibt erhalten.");
                await ReplacePreparedAsync(temp, target, hash, run.Cancellation); run.metadataUpdated++; return (patchedHash, ramp.Revision);
            }
            finally { if (File.Exists(temp)) File.Delete(temp); }
        }
    }
}
