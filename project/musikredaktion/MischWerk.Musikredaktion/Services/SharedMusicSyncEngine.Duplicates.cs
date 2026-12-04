using System.IO;
using Aufbereitung;
using Aufbereitung.Audio;
using MischWerk.Musikredaktion.Models;
using MischWerk.MusikSchnitt.Ramp;
using static MischWerk.Musikredaktion.Services.MusicFileAccess;

namespace MischWerk.Musikredaktion.Services;

internal sealed partial class SharedMusicSyncEngine
{
    readonly Dictionary<string, FrameStats?> duplicateFrames = new(StringComparer.Ordinal);

    FrameStats? DuplicateFrames(string path, string hash)
    {
        if (duplicateFrames.TryGetValue(hash, out var known)) return known;
        try { return duplicateFrames[hash] = Mp3Frames.Visit(path, token: ct); }
        catch (InvalidDataException) { return duplicateFrames[hash] = null; }
    }

    async Task<bool> TryDiscardDuplicateAsync(string local, string relative, string hash, (string Title, string Artist) names,
        SharedMusicPreparedFile prepared, KeyValuePair<string, SharedLocalFile> prior, MusicEntry? sourceEntry)
    {
        if (!Path.GetExtension(local).Equals(".mp3", StringComparison.OrdinalIgnoreCase)) return false;
        // Nur gegen bestehende zugeordnete Fassungen vergleichen. Alte Bestände
        // und absichtlich vorhandene verschiedene Versionen bleiben unangetastet.
        var possible = next.Where(pair => pair.Key != prior.Key && (!pair.Value.LocallyIntroduced || pair.Value.Sha256 == hash) && !pair.Value.HasPrivateChanges
            && catalog.TryGetValue(pair.Key, out var entry) && entry.HasDownload
            && Recognition.Equal(entry.Title, names.Title) && Recognition.Equal(entry.Artist, names.Artist)
            && !pair.Value.RelativePath.Equals(relative, StringComparison.OrdinalIgnoreCase)).ToArray();
        if (possible.Length == 0) return false;
        var sourceFrames = DuplicateFrames(local, hash);
        if (sourceFrames is null) return false;
        var matches = new List<(string Id, SharedLocalFile File, string Path)>();
        foreach (var (id, file) in possible)
        {
            string path = SafeSharedPath(root, file.RelativePath);
            if (!File.Exists(path) || !Path.GetExtension(path).Equals(".mp3", StringComparison.OrdinalIgnoreCase)
                || File.GetAttributes(path).HasFlag(FileAttributes.ReparsePoint)) continue;
            if (await ComputeSha256Async(path, ct) != file.Sha256) continue;
            var other = DuplicateFrames(path, file.Sha256);
            if (other is not null && other.Count == sourceFrames.Count && other.PayloadHash == sourceFrames.PayloadHash)
                matches.Add((id, file, path));
        }
        if (matches.Count == 0) return false;

        void KeepForReview()
        {
            string id = prior.Key ?? "local-" + hash;
            RememberPrivate(id, local, relative, hash, prepared.AudioHash, prior.Value, sourceEntry,
                true, true, true, prepared.Hash, otherTagsHash: prepared.OtherTagsHash, locallyIntroduced: true);
            duplicateCandidates++;
        }
        if (matches.Count != 1) { KeepForReview(); return true; }
        var canonical = matches[0];
        var canonicalTags = SharedMusicTagCodec.Read(canonical.Path, canonical.File.Sha256);
        var values = prepared.Tags;
        bool conflictingTags = values is not null && (values.Genres is { Length: > 0 }
                && !(canonicalTags.Values.Genres ?? []).SequenceEqual(values.Genres, StringComparer.OrdinalIgnoreCase)
            || values.Year is > 0 && values.Year != canonicalTags.Values.Year);
        var localRamp = RampTagCodec.Read(local, prepared.AudioHash, true);
        var sharedRamp = catalog[canonical.Id].Ramp;
        bool conflictingRamp = localRamp?.Origin == "manual" && (sharedRamp is null
            || localRamp.RampMs != sharedRamp.RampMs || localRamp.State != sharedRamp.State);
        bool canonicalReviewed = processing.Find(canonical.File.Sha256)?.MetadataReviewed == true
            || catalog[canonical.Id].Tags?.Values.MetadataReviewed == true
            || catalog[canonical.Id].AudioMetadata?.Processing?.MetadataReviewed == true;
        if (hash != canonical.File.Sha256 && (!canonicalReviewed || conflictingTags || conflictingRamp
            || prepared.OtherTagsHash != canonicalTags.OtherHash)) { KeepForReview(); return true; }

        // Eine schon veröffentlichte neue Kopie ausschließlich über den
        // bestehenden Inhaber-/Versionsvertrag gemeinsam stilllegen.
        if (sourceEntry is { HasDownload: true } && sourceEntry.DocumentId != canonical.Id)
        {
            if (!authority || prior.Value is null || !prior.Value.LocallyIntroduced
                || SharedMusicConflictPolicy.SharedVersionChanged(prior.Value, sourceEntry)
                || (sourceEntry.Ramp?.Revision ?? 0) != prior.Value.RampRevision)
            { KeepForReview(); return true; }
            if (!await cloud.MarkRemovedAsync(sourceEntry.DocumentId, versions.GetValueOrDefault(sourceEntry.DocumentId), ct))
            { KeepForReview(); return true; }
            await RememberRemovalAsync(sourceEntry.DocumentId); removed++;
        }
        // Beide gelesenen Fassungen unmittelbar vor dem Papierkorb erneut
        // absichern. Niemals eine inzwischen geänderte Quelle verwerfen.
        if (await ComputeSha256Async(local, ct) != hash || await ComputeSha256Async(canonical.Path, ct) != canonical.File.Sha256)
            throw new IOException("Eine Dublettenfassung wurde inzwischen verändert. Die zusätzliche lokale Datei bleibt erhalten.");
        ct.ThrowIfCancellationRequested();
        RecycleFile(local);
        if (prior.Key is not null && prior.Key != canonical.Id) next.Remove(prior.Key);
        next.Remove("local-" + hash);
        localExclusions.Remove(canonical.Id);
        duplicatesRemoved++; Save();
        return true;
    }
}
