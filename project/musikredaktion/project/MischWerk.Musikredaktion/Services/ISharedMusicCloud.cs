using System.Text.Json;
using MischWerk.MusikSchnitt.Ramp;
using MischWerk.Musikredaktion.Models;

namespace MischWerk.Musikredaktion.Services;

// Datenzugriff des Musikabgleichs auf Firestore, Storage und den geschützten
// Musikdienst. Die Sync-Engine kennt ausschließlich diesen Vertrag.
internal interface ISharedMusicCloud
{
    Task<SharedMusicAccess> ReadAccessAsync(CancellationToken ct);
    /// <summary>Alle Katalogdokumente einschließlich Löschvermerken als Firestore-Rohdokumente.</summary>
    Task<IReadOnlyList<JsonElement>> LoadCatalogDocumentsAsync(CancellationToken ct);
    /// <summary>Aktive gemeinsame Titel mit Audiodatei, neueste zuerst.</summary>
    Task<IReadOnlyList<MusicEntry>> LoadSharedCatalogAsync(CancellationToken ct);
    Task<JsonElement?> ReadCatalogDocumentAsync(string id, CancellationToken ct);
    Task<bool> UpsertAsync(string id, MusicEntry entry, string? expectedVersion, CancellationToken ct, bool retireTags = false, Action<JsonElement>? confirmed = null);
    Task<bool> SetTagsAsync(string id, SharedMusicTags tags, string expectedVersion, CancellationToken ct, Action<JsonElement>? confirmed = null);
    Task<bool> SetRampAsync(string id, RampMetadata ramp, string expectedVersion, CancellationToken ct, Action<JsonElement>? confirmed = null);
    Task<bool> MarkRemovedAsync(string id, string? expectedVersion, CancellationToken ct);
    Task DeleteRemovedAudioAsync(MusicEntry entry, CancellationToken ct);
    Task UploadAudioAsync(string path, string objectPath, string hash, CancellationToken ct);
    Task DownloadAudioAsync(string objectPath, string target, CancellationToken ct);
    Task DeleteAudioAsync(string objectPath, CancellationToken ct);
}
