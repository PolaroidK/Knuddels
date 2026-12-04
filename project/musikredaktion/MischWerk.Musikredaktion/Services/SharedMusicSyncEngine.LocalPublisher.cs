using System.IO;
using System.Text.Json;
using Aufbereitung;
using MischWerk.Musikredaktion.Models;
using MischWerk.MusikSchnitt.Ramp;
using static MischWerk.Musikredaktion.Services.MusicFileAccess;
using static MischWerk.Musikredaktion.Services.FirestoreMusicCodec;

namespace MischWerk.Musikredaktion.Services;

internal sealed partial class SharedMusicSyncEngine
{
    sealed class LocalMusicPublisher(SharedMusicSyncEngine run)
    {
        internal async Task RunAsync()
        {
            var groups = await run.LocalTransferGroupsAsync();
            await Parallel.ForEachAsync(groups, new ParallelOptions { MaxDegreeOfParallelism = TransferParallelism, CancellationToken = run.Cancellation }, async (group, _) =>
            {
                foreach (var transfer in group)
                {
                    if (run.StopRequested) break;
                    string local = transfer.Path;
                    run.Cancellation.ThrowIfCancellationRequested();
                    await run.FileLock.WaitAsync(run.Cancellation);
                    if (run.StopRequested) { run.FileLock.Release(); break; }
                    try
                    {
                        if (run.processingVersion != run.FileLock.Version) throw new MusicProcessingStartedException();
                        await PublishAsync(transfer);
                        string key = LocalIssueKey(NormalizeRelativeFileName(Path.GetRelativePath(run.Root, local)));
                        if (run.issues.All(issue => issue.Key != key)) run.resolvedIssueKeys.Add(key);
                        if (run.RetrySelection is not null)
                            foreach (var known in run.next.Where(pair => pair.Value.RelativePath.Equals(Path.GetRelativePath(run.Root, local), StringComparison.OrdinalIgnoreCase)))
                                run.retriedLocalIds.Add(known.Key);
                    }
                    catch (Exception ex) when (ex is TagLib.CorruptFileException or TagLib.UnsupportedFormatException)
                    { run.AddLocalIssue(local, $"„{Path.GetFileName(local)}“ ist keine lesbare Audiodatei. Die vorhandene Datei bleibt erhalten.", false); }
                    catch (Exception ex) when (ex is IOException or InvalidDataException or UnauthorizedAccessException or FirebaseWriteException or StorageWriteRejectedException or System.Net.Http.HttpRequestException or InvalidOperationException
                        || ex is OperationCanceledException && !run.Cancellation.IsCancellationRequested)
                    {
                        var prior = run.previousByPath.GetValueOrDefault(NormalizeRelativeFileName(Path.GetRelativePath(run.Root, local)));
                        if (prior.Value is not null && transfer.Hash.Length == 64 && transfer.Hash != prior.Value.Sha256
                            && run.next.GetValueOrDefault(prior.Key)?.HasPrivateChanges != true)
                            run.next[prior.Key] = prior.Value with { PrivateMetadata = true, PrivateAudio = true, PrivateRamp = true };
                        bool retry = ex is not FirebaseWriteException write || !write.IsPermanentFailure &&
                            (!write.IsPreconditionFailure || write.Code is "music_changed" or "audio_unavailable" or "tags_changed" or "ramp_changed");
                        run.AddLocalIssue(local, $"„{Path.GetFileName(local)}“: {SharedMusicSyncErrors.Describe(ex)}", retry, ex is System.Net.Http.HttpRequestException or InvalidOperationException or OperationCanceledException);
                        run.retryNeeded |= retry;
                    }
                    finally { try { run.localChecked++; run.Report(); } finally { run.FileLock.Release(); } }
                }
            });
            run.Save();
        }

        async Task PublishAsync(LocalTransfer transfer)
        {
            string local = transfer.Path;
            JsonElement? confirmation = null;
            void Confirmed(JsonElement document) => confirmation = document;
            async Task<MusicEntry> RefreshConfirmedAsync(string id)
            {
                var entry = await RefreshAsync(id, confirmation); confirmation = null; return entry;
            }
            var info = new FileInfo(local);
            if (info.Length <= 0 || info.Length > 5L * 1024 * 1024 * 1024) throw new IOException($"„{info.Name}“ ist leer oder größer als 5 GB.");
            string relative = NormalizeRelativeFileName(Path.GetRelativePath(run.Root, local));
            SafeSharedPath(run.Root, relative);
            var prior = run.previousByPath.GetValueOrDefault(relative);
            bool unchanged = !run.VerifyContent && run.ChangedLocalPaths?.Contains(local) != true && prior.Value is { } known
                && known.Size == info.Length && known.LastWriteUtcTicks == info.LastWriteTimeUtc.Ticks;
            string fileId = unchanged ? prior.Value!.FileId : LocalFileIdentity.Of(local);
            if (prior.Value is null && fileId.Length > 0) prior = run.previousByFileId.GetValueOrDefault(fileId);
            string hash = unchanged ? prior.Value!.Sha256 : transfer.Hash.Length > 0 && transfer.Size == info.Length && transfer.Ticks == info.LastWriteTimeUtc.Ticks
                ? transfer.Hash : await ComputeSha256Async(local, run.Cancellation);
            if (prior.Value is null)
            {
                var rename = run.State.ReadRenames(run.Root).FirstOrDefault(pair => pair.Value.RelativePath.Equals(relative, StringComparison.OrdinalIgnoreCase)
                    && pair.Value.Sha256 == hash).Key;
                if (rename is not null) prior = run.previous.FirstOrDefault(pair => pair.Value.RelativePath.Equals(rename, StringComparison.OrdinalIgnoreCase));
            }
            run.catalog.TryGetValue(prior.Key ?? "", out var existing);
            bool retainKnownId = run.authority && prior.Key is not null && !prior.Key.StartsWith("local-", StringComparison.Ordinal)
                && !run.catalog.ContainsKey(prior.Key);
            if (!retainKnownId) existing ??= run.catalog.Values.FirstOrDefault(entry => entry.HasDownload && entry.EffectiveSha256 == hash);
            if (existing is null && prior.Value is null)
            {
                var downloads = run.catalog.Values.Where(entry => entry.HasDownload && entry.DownloadSha256.Equals(hash, StringComparison.OrdinalIgnoreCase)).Take(2).ToArray();
                if (downloads.Length == 1) existing = downloads[0];
            }
            existing ??= run.catalog.Values.FirstOrDefault(entry => entry.IsRemoved && (entry.EffectiveSha256 == hash || entry.DocumentId == hash));
            if (existing is { IsRemoved: true })
            {
                if (prior.Value is not null && !prior.Value.HasPrivateChanges && hash == prior.Value.Sha256)
                { RecycleFile(local); run.next.Remove(existing.DocumentId); }
                else run.RememberPrivate(existing.DocumentId, local, relative, hash, prior.Value?.AudioSha256 ?? "", prior.Value, existing, true, true, true);
                return;
            }
            if (!run.authority && prior.Value is null && existing is { HasDownload: true }
                && (hash.Equals(existing.DownloadSha256, StringComparison.OrdinalIgnoreCase) || hash.Equals(existing.EffectiveSha256, StringComparison.OrdinalIgnoreCase)))
            {
                // Eine unveränderte frühere Clouddatei bleibt auch ohne
                // lokales Manifest Empfänger des neueren gemeinsamen Stands.
                run.next[existing.DocumentId] = new(relative, hash, info.Length, info.LastWriteTimeUtc.Ticks, fileId,
                    relative, hash, AudioHash(existing), LocalAddedAt: existing.AddedAt, CanonicalSha256: hash);
                return;
            }
            // Ein unveränderter alter Dateistand ist keine neue Bearbeitung.
            // Auch frühere Prüfbestätigungen dürfen den neueren Cloudstand
            // nicht als vermeintlichen lokalen Konflikt blockieren.
            if (prior.Value is { PrivateAudio: false, PrivateRamp: false } baseline && existing is { HasDownload: true } && hash == baseline.Sha256
                && (!baseline.PrivateMetadata || hash == baseline.SharedBaseSha256)
                && relative.Equals(baseline.RelativePath, StringComparison.Ordinal)
                && (SharedMusicConflictPolicy.SharedVersionChanged(baseline, existing)
                    || ProcessingEquivalent(run.Processing.Find(hash), existing.AudioMetadata?.Processing)
                    || existing.Tags is { } commonTags && (commonTags.Values.MetadataReviewed is null
                        ? run.Processing.Find(hash)?.MetadataReviewed != true : commonTags.Values.MetadataReviewed == run.Processing.Find(hash)?.MetadataReviewed)))
            { run.next[existing.DocumentId] = baseline with { PrivateMetadata = false }; return; }

            using var prepared = await SharedMusicPreparedFile.CreateAsync(local, hash, run.Cancellation);
            var names = ReadSharedTags(local);
            if (transfer.Names.Length > 0 && transfer.Names != NameKey(names))
                throw new IOException("Die Titelangaben wurden während der Übertragungsvorbereitung geändert. Die Datei bleibt erhalten.");
            bool introduced = prior.Value?.LocallyIntroduced ?? prior.Value is null;
            if (introduced && await run.TryDiscardDuplicateAsync(local, relative, hash, names, prepared, prior, existing)) return;
            if (existing is null && !retainKnownId && prepared.AudioHash.Length == 64)
            {
                var matches = run.catalog.Values.Where(entry => entry.HasDownload && AudioHash(entry) == prepared.AudioHash
                    && Recognition.Equal(entry.Title, names.Title) && Recognition.Equal(entry.Artist, names.Artist)).Take(2).ToArray();
                if (matches.Length == 1) existing = matches[0];
            }
            // Vergleich und Erhalt der gemeinsamen Tag-Hülle benötigen ihre vollständige Fassung.
            if (existing is not null) existing = await run.FullEntryAsync(existing);
            string id = existing?.DocumentId ?? (prior.Key?.StartsWith("local-", StringComparison.Ordinal) == false ? prior.Key : prepared.Hash) ?? prepared.Hash;
            bool newTitle = existing is null;
            string sharedAudioHash = existing is null ? "" : AudioHash(existing);
            if (sharedAudioHash.Length == 0 && prior.Value is { } audioBase && existing?.EffectiveSha256 == audioBase.SharedBaseSha256)
                sharedAudioHash = audioBase.AudioSha256;
            bool audioChanged = !newTitle && sharedAudioHash != prepared.AudioHash;
            bool canonicalChanged = prior.Value is null ? prepared.Hash != existing?.EffectiveSha256
                : prepared.Hash != (prior.Value.CanonicalSha256.Length > 0 ? prior.Value.CanonicalSha256 : prior.Value.SharedBaseSha256);
            bool tagHullChanged = prepared.Metadata is { } localMetadata && existing?.AudioMetadata is { } commonMetadata
                ? localMetadata.Prefix != commonMetadata.Prefix || localMetadata.Suffix != commonMetadata.Suffix : canonicalChanged && !audioChanged;
            bool metadataChanged = !newTitle && (prior.Value?.PrivateMetadata == true || tagHullChanged
                || names.Title != existing!.Title || names.Artist != existing.Artist
                || relative != (prior.Value?.RemoteFileName.Length > 0 ? prior.Value.RemoteFileName : existing.DownloadFileName)
                || existing.Tags is { } selectedTags && prepared.Tags is { } selectedValues && !selectedTags.Matches(selectedValues)
                || !ProcessingEquivalent(prepared.Processing, existing.AudioMetadata?.Processing));
            RampMetadata? localRamp = prepared.AudioHash.Length == 64 && Path.GetExtension(local).Equals(".mp3", StringComparison.OrdinalIgnoreCase)
                ? RampTagCodec.Read(local, prepared.AudioHash, true) : null;
            // Eine inzwischen gemeinsam korrigierte Marke gewinnt gegen veraltete Automatik.
            // Eine echte private manuelle Korrektur bleibt weiterhin geschützt.
            bool manualWins = localRamp?.Origin == "automatic" && existing?.Ramp is { Origin: "manual" } manual
                && manual.AudioSha256 == prepared.AudioHash;
            bool rampChanged = !manualWins && localRamp is not null && !RampTagCodec.SameContent(localRamp, existing?.Ramp)
                && !(existing is not null && localRamp.Scope == "shared" && localRamp.CatalogId == id && localRamp.Revision == prior.Value?.RampRevision && prior.Value?.PrivateRamp != true);
            // Die Freigabe wurde zu Laufbeginn gelesen; jeder Schreibvorgang
            // wird zusätzlich mit den aktuellen serverseitigen Rechten geprüft.
            bool canPublish = run.access.Receive && (newTitle ? run.access.Publish : !audioChanged || run.access.Audio);
            bool canMetadata = newTitle ? run.access.Publish : run.access.Metadata;
            bool patchMode = !newTitle && !audioChanged && prepared.Tags is not null && (prepared.Metadata is null || existing?.Tags is not null);
            bool otherTagsChanged = prior.Value?.OtherTagsHash.Length > 0 && prior.Value.OtherTagsHash != prepared.OtherTagsHash;
            bool shareableMetadataChanged = metadataChanged && (prepared.Metadata is not null || names.Title != existing?.Title
                || names.Artist != existing?.Artist || relative != existing?.DownloadFileName);
            bool privateMetadata = metadataChanged && !canMetadata || patchMode && otherTagsChanged, privateAudio = audioChanged && !run.access.Audio;
            // Auch bei einem nachfolgenden Netz-/CAS-Fehler schützt der Empfänger bereits die lokale Bearbeitung.
            string pendingId = canPublish ? id : newTitle ? prior.Key ?? "local-" + hash : id;
            run.RememberPrivate(pendingId, local, relative, hash, prepared.AudioHash, prior.Value, existing,
                newTitle || metadataChanged, newTitle || audioChanged, rampChanged, prepared.Hash, locallyIntroduced: introduced);
            if (canPublish)
            {
                run.next.Remove("local-" + hash);
                if (prior.Key?.StartsWith("local-", StringComparison.Ordinal) == true) run.next.Remove(prior.Key);
            }
            run.Save();
            if (audioChanged && prior.Value is { PrivateAudio: false } && prior.Value.AudioSha256 == prepared.AudioHash)
            {
                // Eine reine lokale Tag-/Ramp-Korrektur ist kein Auftrag,
                // eine inzwischen gemeinsam erneuerte Audiospur zurückzusetzen.
                if (run.access.Metadata || run.access.Audio)
                    run.AddLocalIssue(local, $"„{names.Title}“ besitzt inzwischen eine andere gemeinsame Audiospur. Die lokale Bearbeitung bleibt zur Prüfung erhalten.", false);
                run.next[pendingId] = run.next[pendingId] with { PrivateAudio = false };
                return;
            }
            if (!canPublish)
            {
                run.RememberPrivate(newTitle ? prior.Key ?? "local-" + hash : id, local, relative, hash, prepared.AudioHash, prior.Value, existing,
                    newTitle || metadataChanged, newTitle || audioChanged, rampChanged, prepared.Hash);
                return;
            }
            // Eine tatsächlich lokale Änderung wird mit ihrer jeweiligen Freigabe
            // auf den jetzt gelesenen gemeinsamen Stand übertragen. Alte lokale
            // Zähler sind keine Sperre; die Serverversion schützt jeden Write
            // weiterhin vor Änderungen während der laufenden Übertragung.
            if (patchMode && metadataChanged && canMetadata && prepared.Tags is { } tagValues && existing!.Tags?.Matches(tagValues) != true)
            {
                var patch = new SharedMusicTags(1, "shared", id, RampMetadataFormat.HashAlgorithm, prepared.AudioHash,
                    checked((existing.Tags?.Revision ?? 0) + 1), tagValues);
                if (await run.NetworkAsync(run.Cloud.SetTagsAsync(id, patch, run.versions[id], run.Cancellation, Confirmed)))
                { existing = await RefreshConfirmedAsync(id); run.metadataUpdated++; }
                else privateMetadata = true;
            }
            bool write = newTitle || audioChanged || (patchMode ? relative != existing!.DownloadFileName : shareableMetadataChanged) && canMetadata;
            if (write)
            {
                if (audioChanged && !canMetadata)
                {
                    string? oldCopy = null;
                    if (existing!.AudioMetadata is null)
                    {
                        oldCopy = prepared.NewTemporary(local);
                        await run.NetworkAsync(run.Cloud.DownloadAudioAsync(existing.DownloadObjectPath, oldCopy, run.Cancellation));
                        if (await ComputeSha256Async(oldCopy, run.Cancellation) != existing.DownloadSha256)
                            throw new InvalidDataException("Die gemeinsame Ausgangsfassung besitzt eine falsche Prüfsumme.");
                    }
                    await prepared.KeepSharedTagsAsync(local, existing!.AudioMetadata, oldCopy, run.Cancellation);
                }
                string objectPath = !newTitle && !audioChanged ? existing!.DownloadObjectPath : $"musikredaktion_downloads/{id}/{prepared.Hash}";
                if (await ComputeSha256Async(local, run.Cancellation) != hash) throw new IOException($"„{info.Name}“ wurde während des Abgleichs verändert. Die lokale Datei bleibt erhalten.");
                var entry = new MusicEntry
                {
                    DocumentId = id, Title = canMetadata ? names.Title : existing!.Title, Artist = canMetadata ? names.Artist : existing!.Artist,
                    Status = EntryStatus.Available, Location = existing?.Location ?? StorageLocation.MusicLibrary,
                    DownloadObjectPath = objectPath, DownloadSha256 = !newTitle && !audioChanged ? existing!.DownloadSha256 : prepared.Hash,
                    DownloadFileName = canMetadata ? relative : existing!.DownloadFileName,
                    DownloadSize = !newTitle && !audioChanged ? existing!.DownloadSize : prepared.Size,
                    AudioMetadata = patchMode ? existing!.AudioMetadata : prepared.Metadata, AudioState = (newTitle || audioChanged) && prepared.Processing is { } processing && prepared.AudioHash.Length == 64
                        ? new SharedAudioState(prepared.AudioHash, processing.GainRevision, prepared.Hash) : null
                };
                bool saved = false, uploadNeeded = newTitle;
                bool retireTags = existing?.Tags is not null && canMetadata && !patchMode && prepared.Metadata is not null;
                try { if (!uploadNeeded) saved = await run.NetworkAsync(run.Cloud.UpsertAsync(id, entry, run.versions.GetValueOrDefault(id), run.Cancellation, retireTags, Confirmed)); }
                catch (FirebaseWriteException ex) when ((newTitle || audioChanged) && ex.Code == "audio_unavailable") { uploadNeeded = true; }
                if (uploadNeeded)
                {
                    // Die persönliche Quelle darf während der Netzwerkwartezeit
                    // bearbeitet werden. Ausschließlich eine geprüfte Kopie senden.
                    string uploadSource = prepared.Path;
                    if (uploadSource.Equals(local, StringComparison.OrdinalIgnoreCase))
                    {
                        uploadSource = prepared.NewTemporary(local); File.Copy(local, uploadSource);
                        if (await ComputeSha256Async(uploadSource, run.Cancellation) != prepared.Hash)
                            throw new IOException("Die lokale Datei wurde während der Uploadvorbereitung geändert und bleibt erhalten.");
                    }
                    try { await run.NetworkAsync(run.Cloud.UploadAudioAsync(uploadSource, objectPath, prepared.Hash, run.Cancellation)); }
                    catch (StorageWriteRejectedException) { }
                    if (await ComputeSha256Async(local, run.Cancellation) != hash) throw new IOException("Die lokale Datei wurde während der Übertragung verändert und bleibt erhalten.");
                    saved = await run.NetworkAsync(run.Cloud.UpsertAsync(id, entry, run.versions.GetValueOrDefault(id), run.Cancellation, retireTags, Confirmed));
                }
                if (!saved)
                { run.RememberPrivate(pendingId, local, relative, hash, prepared.AudioHash, prior.Value, existing, newTitle || metadataChanged, newTitle || audioChanged, rampChanged, prepared.Hash, locallyIntroduced: introduced); return; }
                string oldObject = existing?.DownloadObjectPath ?? "";
                existing = await RefreshConfirmedAsync(id);
                if (run.access.Remove && oldObject.Length > 0 && oldObject != existing.DownloadObjectPath)
                    await run.NetworkAsync(run.Cloud.DeleteAudioAsync(oldObject, run.Cancellation));
                run.next.Remove("local-" + hash);
                if (newTitle || audioChanged) run.uploaded++; else run.metadataUpdated++;
                if (prior.Key is not null && prior.Key != id) run.next.Remove(prior.Key);
                if (!File.Exists(local))
                {
                    run.next[id] = new(relative, hash, info.Length, info.LastWriteTimeUtc.Ticks, fileId, existing.DownloadFileName,
                        existing.EffectiveSha256, prepared.AudioHash);
                    run.Save(); return;
                }
            }
            if (existing is null) throw new InvalidDataException("Die bestätigte Titelfassung fehlt.");
            if (newTitle && prepared.Metadata is null && prepared.Tags is { MetadataReviewed: true } initialTags && run.access.Metadata)
            {
                var patch = new SharedMusicTags(1, "shared", id, RampMetadataFormat.HashAlgorithm, prepared.AudioHash,
                    checked((existing.Tags?.Revision ?? 0) + 1), initialTags);
                if (await run.NetworkAsync(run.Cloud.SetTagsAsync(id, patch, run.versions[id], run.Cancellation, Confirmed)))
                { existing = await RefreshConfirmedAsync(id); run.metadataUpdated++; }
            }
            if (rampChanged && run.access.Metadata && localRamp is not null)
            {
                var sharedRamp = localRamp with { Scope = "shared", CatalogId = id, Revision = checked((existing.Ramp?.Revision ?? 0) + 1) };
                if (await run.NetworkAsync(run.Cloud.SetRampAsync(id, sharedRamp, run.versions[id], run.Cancellation, Confirmed)))
                { existing = await RefreshConfirmedAsync(id); rampChanged = false; run.metadataUpdated++; }
            }
            string finalHash = await ComputeSha256Async(local, run.Cancellation);
            if (finalHash != hash)
            {
                run.RememberPrivate(id, local, relative, finalHash, prepared.AudioHash, run.next.GetValueOrDefault(id) ?? prior.Value, existing,
                    true, true, true, prepared.Hash, confirmed: true, locallyIntroduced: introduced);
                run.Save();
                throw new IOException("Die lokale Datei wurde während der Serverbestätigung bearbeitet. Ihre Kennung und die neue Fassung bleiben erhalten.");
            }
            run.RememberPrivate(id, local, relative, hash, prepared.AudioHash, prior.Value, existing, privateMetadata, privateAudio, rampChanged, prepared.Hash, write, prepared.OtherTagsHash,
                introduced && prepared.Processing?.MetadataReviewed != true);
            run.localExclusions.Remove(id); run.Save(); run.Report(updated: existing);
        }
        async Task<MusicEntry> RefreshAsync(string id, JsonElement? confirmed = null)
        {
            var document = confirmed ?? await run.NetworkAsync(run.Cloud.ReadCatalogDocumentAsync(id, run.Cancellation)) ?? throw new InvalidDataException("Die bestätigte Titelfassung fehlt.");
            var entry = ParseCatalogEntry(document) ?? throw new InvalidDataException("Die bestätigte Titelfassung ist ungültig.");
            run.catalog[id] = entry; run.versions[id] = document.GetProperty("updateTime").GetString()!; return entry;
        }
        static string AudioHash(MusicEntry entry) => entry.AudioMetadata?.AudioHash ?? entry.AudioIdentitySha256;
        static bool ProcessingEquivalent(ProcessingStamp? local, ProcessingStamp? shared)
        {
            if (local is null) return true;
            return shared is not null && JsonSerializer.Serialize(local with { Hash = shared.Hash, Classification = shared.Classification }) == JsonSerializer.Serialize(shared);
        }
    }
}
