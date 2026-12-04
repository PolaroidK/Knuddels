using System.IO;
using MischWerk.Musikredaktion.Models;
using static MischWerk.Musikredaktion.Services.MusicFileAccess;

namespace MischWerk.Musikredaktion.Services;

internal sealed partial class SharedMusicSyncEngine
{
    IReadOnlyList<MusicEntry> Presentation(IReadOnlyList<MusicEntry> shared)
    {
        var entries = shared.ToDictionary(entry => entry.DocumentId, StringComparer.Ordinal);
        foreach (var (id, local) in next)
        {
            if (Aufbereitung.AppPaths.IsWorkingFile(local.RelativePath) || !local.HasPrivateChanges || !File.Exists(SafeSharedPath(Root, local.RelativePath))) continue;
            entries.TryGetValue(id, out var remote);
            entries[id] = new MusicEntry
            {
                DocumentId = id, Title = local.LocalTitle.Length > 0 ? local.LocalTitle : remote?.Title ?? Path.GetFileNameWithoutExtension(local.RelativePath),
                Artist = local.LocalArtist.Length > 0 ? local.LocalArtist : remote?.Artist ?? "",
                Status = EntryStatus.Available, Location = StorageLocation.MusicLibrary,
                DownloadObjectPath = remote?.DownloadObjectPath ?? "", DownloadSha256 = remote?.DownloadSha256 ?? "",
                DownloadFileName = remote?.DownloadFileName ?? local.RelativePath, DownloadSize = remote?.DownloadSize ?? 0,
                // Anzeige und Suche halten keine Tag-Hülle; sie bleibt im lokalen Katalog.
                AudioMetadata = remote?.AudioMetadata?.WithoutEnvelope(), MetadataAuthority = remote?.MetadataAuthority ?? false,
                Ramp = remote?.Ramp, AudioIdentitySha256 = remote?.AudioIdentitySha256 ?? "", AudioState = remote?.AudioState,
                Tags = remote?.Tags,
                UpdatedAt = remote?.UpdatedAt ?? local.LocalAddedAt, AddedAt = remote?.AddedAt ?? local.LocalAddedAt
            };
        }
        return entries.Values.OrderByDescending(entry => entry.AddedAt).ToArray();
    }

    void RememberPrivate(string id, string path, string relative, string hash, string audioHash, SharedLocalFile? previous,
        MusicEntry? remote, bool privateMetadata, bool privateAudio, bool privateRamp, string canonicalHash = "", bool confirmed = false, string otherTagsHash = "", bool? locallyIntroduced = null)
    {
        var info = new FileInfo(path);
        var names = MusicFileAccess.ReadSharedTags(path);
        next[id] = new(relative, hash, info.Length, info.LastWriteTimeUtc.Ticks, LocalFileIdentity.Of(path), remote?.DownloadFileName ?? relative,
            confirmed ? remote?.EffectiveSha256 ?? "" : previous?.SharedBaseSha256 ?? remote?.EffectiveSha256 ?? "", audioHash, previous?.RampRevision ?? 0, privateMetadata, privateAudio, privateRamp,
            names.Title, names.Artist, previous?.LocalAddedAt is { } added && added != DateTime.MinValue ? added : DateTime.UtcNow, canonicalHash,
            previous?.TagsJson ?? "", privateMetadata && previous?.OtherTagsHash.Length > 0 ? previous.OtherTagsHash
                : otherTagsHash.Length > 0 ? otherTagsHash : previous?.OtherTagsHash ?? "",
            locallyIntroduced ?? (previous?.LocallyIntroduced == true || next.GetValueOrDefault(id)?.LocallyIntroduced == true));
    }
}
