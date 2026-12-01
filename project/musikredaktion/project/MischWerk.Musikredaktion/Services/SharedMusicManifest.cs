using System.IO;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;

namespace MischWerk.Musikredaktion.Services;

internal sealed record SharedLocalFile(string RelativePath, string Sha256, long Size, long LastWriteUtcTicks, string FileId = "", string RemoteFileName = "",
    string RemoteSha256 = "", string AudioSha256 = "", int RampRevision = 0, bool PrivateMetadata = false, bool PrivateAudio = false,
    bool PrivateRamp = false, string LocalTitle = "", string LocalArtist = "", DateTime LocalAddedAt = default,
    string CanonicalSha256 = "", string TagsJson = "", string OtherTagsHash = "", bool LocallyIntroduced = false)
{
    [System.Text.Json.Serialization.JsonIgnore] internal string SharedBaseSha256 => RemoteSha256.Length == 64 ? RemoteSha256 : Sha256;
    [System.Text.Json.Serialization.JsonIgnore] internal bool HasPrivateChanges => PrivateMetadata || PrivateAudio || PrivateRamp;
}

// Vertrag und Speicherformat bleiben mit bereits synchronisierten Bibliotheken kompatibel.
internal sealed class SharedMusicManifest(string path, Dictionary<string, SharedLocalFile> previous, HashSet<string> exclusions)
{
    internal Dictionary<string, SharedLocalFile> Previous { get; } = previous;
    internal Dictionary<string, SharedLocalFile> Next { get; } = new(previous, StringComparer.Ordinal);
    internal HashSet<string> Exclusions { get; } = exclusions;
    internal static async Task<SharedMusicManifest> LoadAsync(string root, string stateDirectory,
        Func<string, string, string> validatePath, CancellationToken ct)
    {
        string key = Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(root.ToUpperInvariant())))[..20];
        string path = Path.Combine(stateDirectory, $"shared-music-{key}.json");
        try
        {
            var previous = File.Exists(path)
                ? JsonSerializer.Deserialize<Dictionary<string, SharedLocalFile>>(await File.ReadAllTextAsync(path, ct))
                    ?? throw new JsonException("Die lokale Musikverwaltung ist leer.") : [];
            foreach (var file in previous.Values)
            {
                if (file is null || string.IsNullOrWhiteSpace(file.RelativePath) || string.IsNullOrWhiteSpace(file.Sha256)
                    || file.Size <= 0 || file.LastWriteUtcTicks <= 0)
                    throw new JsonException("Ein Eintrag der lokalen Musikverwaltung ist unvollständig.");
                validatePath(root, file.RelativePath);
            }
            string exclusionsPath = path + ".local-exclusions.json";
            var exclusions = File.Exists(exclusionsPath)
                ? JsonSerializer.Deserialize<HashSet<string>>(await File.ReadAllTextAsync(exclusionsPath, ct))
                    ?? throw new JsonException("Die lokalen Ausnahmen sind leer.") : [];
            return new(path, previous, exclusions);
        }
        catch (Exception ex) when (ex is JsonException or IOException or UnauthorizedAccessException or ArgumentException)
        { throw new InvalidDataException("Die lokale Musikverwaltung ist beschädigt. Der Ordner wurde nicht synchronisiert.", ex); }
    }
    internal void Save(CancellationToken ct)
    {
        Aufbereitung.AtomicFileStore.WriteJson(path, Next, ct);
        Aufbereitung.AtomicFileStore.WriteJson(path + ".local-exclusions.json", Exclusions, ct);
    }
}
