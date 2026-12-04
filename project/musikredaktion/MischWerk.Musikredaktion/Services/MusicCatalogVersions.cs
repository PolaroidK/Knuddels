using System.Collections.Concurrent;
using System.Globalization;
using System.Text.Json;

using static MischWerk.Musikredaktion.Services.FirestoreMusicCodec;

namespace MischWerk.Musikredaktion.Services;

// Bestätigte Versionsstempel von Katalog und eigener Freigabe. Eigene bestätigte
// Fassungen und der Anfangssnapshot lösen dadurch keinen Folgeabgleich aus.
internal sealed class MusicCatalogVersions
{
    readonly ConcurrentDictionary<string, long> catalog = new(StringComparer.Ordinal);
    long access;

    internal static long Parse(string? value) => DateTimeOffset.TryParse(value, CultureInfo.InvariantCulture,
        DateTimeStyles.AssumeUniversal | DateTimeStyles.AdjustToUniversal, out var timestamp) ? timestamp.UtcTicks : 0;

    internal void RememberAccess(string? updateTime) => Interlocked.Exchange(ref access, Parse(updateTime));

    /// <summary>Übernimmt eine Freigabeänderung und meldet, ob sie neu war.</summary>
    internal bool AcceptAccessChange(MusicCatalogChange change)
    {
        if (!change.Reset && !change.Deleted && change.Version <= Interlocked.Read(ref access)) return false;
        Interlocked.Exchange(ref access, change.Version);
        return true;
    }

    internal bool NeedsUpdate(MusicCatalogChange change) => change.Reset
        || (change.Deleted ? catalog.ContainsKey(change.DocumentId)
            : !catalog.TryGetValue(change.DocumentId, out var known) || change.Version == 0 || change.Version > known);

    internal void RememberRead(IReadOnlyList<JsonElement> documents)
    {
        var ids = new HashSet<string>(StringComparer.Ordinal);
        foreach (var document in documents)
        {
            string id = ReadDocumentId(document); ids.Add(id);
            long version = document.TryGetProperty("updateTime", out var value) ? Parse(value.GetString()) : 0;
            if (version > 0) catalog.AddOrUpdate(id, version, (_, before) => Math.Max(before, version));
        }
        foreach (string id in catalog.Keys) if (!ids.Contains(id)) catalog.TryRemove(id, out _);
    }

    internal void RememberChanges(IReadOnlyList<JsonElement> documents)
    {
        foreach (var document in documents)
            RememberCommit(ReadDocumentId(document), document.TryGetProperty("updateTime", out var value) ? value.GetString() : null);
    }

    internal void RememberCommit(string id, string? updateTime)
    {
        long version = Parse(updateTime);
        if (version > 0) catalog.AddOrUpdate(id, version, (_, before) => Math.Max(before, version));
    }
}
