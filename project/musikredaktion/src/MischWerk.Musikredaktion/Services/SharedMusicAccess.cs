using System.Globalization;
using System.IO;
using System.Text.Json;

namespace MischWerk.Musikredaktion.Services;

internal sealed record SharedMusicAccess(bool Receive, bool Publish, bool Metadata, bool Audio, bool Remove, long Revision)
{
    internal static readonly SharedMusicAccess None = new(false, false, false, false, false, 0);
    internal static SharedMusicAccess Parse(JsonElement document)
    {
        if (document.ValueKind != JsonValueKind.Object || !document.TryGetProperty("fields", out var fields) || fields.ValueKind != JsonValueKind.Object)
            throw new InvalidDataException("Die Arbeitsfreigabe ist unvollständig.");
        static bool Flag(JsonElement map, string name) => map.TryGetProperty(name, out var value)
            && value.TryGetProperty("booleanValue", out var boolean) && boolean.ValueKind == JsonValueKind.True;
        static long Number(JsonElement map, string name) => map.TryGetProperty(name, out var value)
            && value.TryGetProperty("integerValue", out var number) && long.TryParse(number.GetString(), NumberStyles.Integer, CultureInfo.InvariantCulture, out var result) ? result : 0;
        long revision = Number(fields, "revision");
        if (Number(fields, "version") != 1 || revision < 1) throw new InvalidDataException("Die Arbeitsfreigabe besitzt ein nicht unterstütztes Format.");
        if (!Flag(fields, "enabled")) return None with { Revision = revision };
        bool owner = Flag(fields, "ownerProtected");
        JsonElement permissions = fields.TryGetProperty("permissions", out var map) && map.TryGetProperty("mapValue", out var mapValue)
            && mapValue.TryGetProperty("fields", out var entries) ? entries : default;
        bool Granted(string key) => owner || permissions.ValueKind == JsonValueKind.Object && Flag(permissions, key);
        return new(true, Granted("musicPublish"), Granted("musicMetadataEdit"), Granted("musicAudioEdit"), owner, revision);
    }
}
