using System.Globalization;
using System.Text.Json;
using MischWerk.Musikredaktion.Models;
using MischWerk.MusikSchnitt.Ramp;

namespace MischWerk.Musikredaktion.Services;

internal static class FirestoreMusicCodec
{
    internal static Dictionary<string, object> CatalogFields(MusicEntry entry) => new()
    {
        ["removed"] = new { booleanValue = entry.IsRemoved },
        ["title"] = new { stringValue = entry.Title.Trim() },
        ["artist"] = new { stringValue = entry.Artist.Trim() },
        ["storageLocation"] = new { stringValue = ToFirestoreLocation(entry.Location) },
        ["downloadObject"] = new { stringValue = entry.DownloadObjectPath },
        ["downloadSha256"] = new { stringValue = entry.DownloadSha256 },
        ["downloadFileName"] = new { stringValue = entry.DownloadFileName },
        ["downloadSize"] = new { integerValue = entry.DownloadSize.ToString(CultureInfo.InvariantCulture) },
        ["audioMetadata"] = new { stringValue = entry.AudioMetadata?.Serialize() ?? "" },
        ["metadataAuthority"] = new { booleanValue = entry.MetadataAuthority },
        ["updatedAt"] = new { timestampValue = UtcTimestampNow() },
    };

    internal static string ToFirestoreLocation(StorageLocation location) => location switch
    {
        StorageLocation.MusicLibrary => "musicLibrary",
        StorageLocation.AutoDj => "autoDj",
        StorageLocation.MusicLibraryAndAutoDj => "musicLibraryAndAutoDj",
        _ => "unassigned",
    };

    internal static MusicEntry? ParseCatalogEntry(JsonElement document)
    {
        if (!TryGetFields(document, out var fields)
            || !TryReadString(fields, "title", out var title)
            || !TryReadString(fields, "artist", out var artist))
            return null;

        TryReadString(fields, "storageLocation", out var locationValue);
        var location = ParseLocation(locationValue);
        TryReadString(fields, "downloadObject", out var downloadObject);
        TryReadString(fields, "downloadSha256", out var downloadSha256);
        TryReadString(fields, "downloadFileName", out var downloadFileName);
        TryReadInt64(fields, "downloadSize", out var downloadSize);
        TryReadString(fields, "audioMetadata", out var audioMetadata);
        return new MusicEntry
        {
            IsRemoved = fields.TryGetProperty("removed", out var removed) && removed.TryGetProperty("booleanValue", out var removedValue) && removedValue.ValueKind == JsonValueKind.True,
            DocumentId = ReadDocumentId(document),
            Title = title,
            Artist = artist,
            Status = location == StorageLocation.Unassigned && string.IsNullOrWhiteSpace(downloadObject)
                ? EntryStatus.Unavailable : EntryStatus.Available,
            Location = location,
            DownloadObjectPath = downloadObject,
            DownloadSha256 = downloadSha256,
            DownloadFileName = downloadFileName,
            DownloadSize = downloadSize,
            // Die schlanke lokale Katalogfassung trägt Hashes und Bearbeitungsstand, aber keine Tag-Hülle.
            AudioMetadata = fields.TryGetProperty(MusicCatalogStore.EnvelopeOmittedField, out _)
                ? SharedAudioMetadata.Parse(audioMetadata)?.WithoutEnvelope() : SharedAudioMetadata.Parse(audioMetadata),
            MetadataAuthority = fields.TryGetProperty("metadataAuthority", out var owner) && owner.TryGetProperty("booleanValue", out var ownerValue) && ownerValue.ValueKind == JsonValueKind.True,
            Ramp = ReadRamp(fields),
            AudioIdentitySha256 = ReadAudioIdentity(fields, downloadSha256),
            AudioState = ReadAudioState(fields, downloadSha256),
            Tags = ReadTags(fields),
            UpdatedAt = TryReadTimestamp(fields, "updatedAt", out var updatedAt) ? updatedAt : DateTime.MinValue,
            AddedAt = TryReadTimestamp(fields, "addedAt", out var addedAt) ? addedAt : DateTime.MinValue,
        };
    }

    static string ReadAudioIdentity(JsonElement fields, string downloadHash)
    {
        if (!fields.TryGetProperty("audioIdentity", out var value) || !value.TryGetProperty("mapValue", out var map) || !map.TryGetProperty("fields", out var identity)) return "";
        TryReadString(identity, "algorithm", out var algorithm); TryReadString(identity, "downloadSha256", out var boundHash); TryReadString(identity, "sha256", out var hash);
        return algorithm == RampMetadataFormat.HashAlgorithm && boundHash == downloadHash && hash.Length == 64 && hash.All(Uri.IsHexDigit) ? hash.ToLowerInvariant() : "";
    }
    static SharedAudioState? ReadAudioState(JsonElement fields, string downloadHash)
    {
        if (!fields.TryGetProperty("audioState", out var value) || !value.TryGetProperty("mapValue", out var map) || !map.TryGetProperty("fields", out var state)) return null;
        TryReadString(state, "audioHashAlgorithm", out var algorithm); TryReadString(state, "downloadSha256", out var boundHash); TryReadString(state, "audioSha256", out var hash);
        TryReadInt64(state, "gainRevision", out var revision);
        return algorithm == RampMetadataFormat.HashAlgorithm && boundHash == downloadHash && hash.Length == 64 && hash.All(Uri.IsHexDigit)
            && revision is >= 0 and <= int.MaxValue ? new(hash.ToLowerInvariant(), (int)revision, boundHash) : null;
    }
    static RampMetadata? ReadRamp(JsonElement fields)
    {
        if (!fields.TryGetProperty("ramp", out var value)) return null;
        static object? Plain(JsonElement field)
        {
            if (field.TryGetProperty("nullValue", out _)) return null;
            if (field.TryGetProperty("stringValue", out var text)) return text.GetString();
            if (field.TryGetProperty("integerValue", out var integer)) return long.Parse(integer.GetString()!, CultureInfo.InvariantCulture);
            if (field.TryGetProperty("mapValue", out var map) && map.TryGetProperty("fields", out var children))
                return children.EnumerateObject().ToDictionary(property => property.Name, property => Plain(property.Value));
            throw new System.IO.InvalidDataException("Das Ramp-Datenformat wird nicht unterstützt.");
        }
        try { return RampMetadataFormat.Parse(JsonSerializer.Serialize(Plain(value))); }
        catch (Exception error) when (error is System.IO.InvalidDataException or FormatException or OverflowException or JsonException) { return null; }
    }

    static SharedMusicTags? ReadTags(JsonElement fields)
    {
        if (!fields.TryGetProperty("tags", out var value) || value.TryGetProperty("nullValue", out _)) return null;
        static object? Plain(JsonElement field)
        {
            if (field.TryGetProperty("nullValue", out _)) return null;
            if (field.TryGetProperty("stringValue", out var text)) return text.GetString();
            if (field.TryGetProperty("integerValue", out var integer)) return long.Parse(integer.GetString()!, CultureInfo.InvariantCulture);
            if (field.TryGetProperty("booleanValue", out var boolean)) return boolean.GetBoolean();
            if (field.TryGetProperty("arrayValue", out var array)) return array.TryGetProperty("values", out var items) ? items.EnumerateArray().Select(Plain).ToArray() : [];
            if (field.TryGetProperty("mapValue", out var map) && map.TryGetProperty("fields", out var children))
                return children.EnumerateObject().ToDictionary(property => property.Name, property => Plain(property.Value));
            throw new System.IO.InvalidDataException("Die gemeinsamen Tagangaben werden nicht unterstützt.");
        }
        try { return SharedMusicTags.Parse(JsonSerializer.Serialize(Plain(value))); }
        catch (Exception error) when (error is System.IO.InvalidDataException or FormatException or OverflowException or JsonException) { return null; }
    }

    internal static MusicEntry? ParseWishEntry(JsonElement document)
    {
        if (!TryGetFields(document, out var fields)
            || !TryReadString(fields, "title", out var title)
            || !TryReadString(fields, "artist", out var artist)
            || !TryReadString(fields, "status", out var status)
            || status != "open")
            return null;

        TryReadString(fields, "requesterUid", out var requesterUid);
        return new MusicEntry
        {
            DocumentId = ReadDocumentId(document),
            RequesterUid = requesterUid,
            Title = title,
            Artist = artist,
            RequestedBy = "Titelwunsch",
            Status = EntryStatus.Requested,
            UpdatedAt = TryReadTimestamp(fields, "createdAt", out var createdAt) ? createdAt : DateTime.MinValue,
        };
    }

    internal static bool TryGetFields(JsonElement document, out JsonElement fields) =>
        document.TryGetProperty("fields", out fields) && fields.ValueKind == JsonValueKind.Object;

    internal static bool TryReadString(JsonElement fields, string name, out string value)
    {
        value = "";
        if (!fields.TryGetProperty(name, out var field)
            || !field.TryGetProperty("stringValue", out var valueElement))
            return false;

        value = valueElement.GetString() ?? "";
        return true;
    }

    internal static bool TryReadInt64(JsonElement fields, string name, out long value)
    {
        value = 0;
        return fields.TryGetProperty(name, out var field)
            && field.TryGetProperty("integerValue", out var valueElement)
            && long.TryParse(valueElement.GetString(), NumberStyles.Integer, CultureInfo.InvariantCulture, out value);
    }

    internal static bool TryReadTimestamp(JsonElement fields, string name, out DateTime value)
    {
        value = DateTime.MinValue;
        return fields.TryGetProperty(name, out var field)
            && field.TryGetProperty("timestampValue", out var valueElement)
            && DateTime.TryParse(valueElement.GetString(), CultureInfo.InvariantCulture,
                DateTimeStyles.AssumeUniversal | DateTimeStyles.AdjustToUniversal, out value);
    }

    internal static string ReadDocumentId(JsonElement document)
    {
        if (!document.TryGetProperty("name", out var nameElement)) return "";
        var name = nameElement.GetString() ?? "";
        return name[(name.LastIndexOf('/') + 1)..];
    }

    internal static StorageLocation ParseLocation(string? value) => value switch
    {
        "musicLibrary" => StorageLocation.MusicLibrary,
        "autoDj" => StorageLocation.AutoDj,
        "musicLibraryAndAutoDj" => StorageLocation.MusicLibraryAndAutoDj,
        _ => StorageLocation.Unassigned,
    };

    internal static string UtcTimestampNow() => ToUtcTimestamp(DateTime.UtcNow);

    internal static string ToUtcTimestamp(DateTime value) =>
        new DateTimeOffset(DateTime.SpecifyKind(value, DateTimeKind.Utc))
            .ToString("yyyy-MM-dd'T'HH:mm:ss.fff'Z'", CultureInfo.InvariantCulture);

}
