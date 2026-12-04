using System.Globalization;
using System.Text;
using System.Text.Json;
using System.Text.Json.Serialization;

namespace MischWerk.MusikSchnitt.Ramp;

public sealed record RampMetadata(int Schema, string Scope, string? CatalogId, string AudioHashAlgorithm, string AudioSha256,
    string State, long? RampMs, long DurationMs, long AnalyzedUntilMs, long? UncertaintyMs, string? Method,
    string? ModelSha256, string? AnalysisVersion, string Origin, int Revision, string UpdatedUtc)
{
    [JsonIgnore] public bool AllowsCountdown => RampMs is not null && State is "estimated" or "corrected";
}

public static class RampMetadataFormat
{
    public const string TagDescription = "MISCHWERK_RAMP";
    public const string HashAlgorithm = "mp3-audiobounds-sha256-v1";
    public const int MaximumBytes = 8192;
    static readonly JsonSerializerOptions Options = new()
    {
        PropertyNamingPolicy = JsonNamingPolicy.CamelCase,
        UnmappedMemberHandling = JsonUnmappedMemberHandling.Disallow
    };
    static readonly HashSet<string> Fields = typeof(RampMetadata).GetProperties()
        .Where(property => property.GetCustomAttributes(typeof(JsonIgnoreAttribute), false).Length == 0)
        .Select(property => JsonNamingPolicy.CamelCase.ConvertName(property.Name)).ToHashSet(StringComparer.Ordinal);

    public static RampMetadata Parse(string json)
    {
        if (json.Length == 0 || Encoding.UTF8.GetByteCount(json) > MaximumBytes) throw new InvalidDataException("Der Ramp-Datensatz ist leer oder zu groß.");
        try
        {
            using var document = JsonDocument.Parse(json);
            if (document.RootElement.ValueKind != JsonValueKind.Object) throw new InvalidDataException("Der Ramp-Datensatz ist kein Objekt.");
            var keys = document.RootElement.EnumerateObject().Select(property => property.Name).ToArray();
            if (keys.Length != Fields.Count || !Fields.SetEquals(keys)) throw new InvalidDataException("Der Ramp-Datensatz enthält doppelte, fehlende oder unbekannte Felder.");
            var value = JsonSerializer.Deserialize<RampMetadata>(json, Options) ?? throw new InvalidDataException("Der Ramp-Datensatz fehlt.");
            Validate(value); return value;
        }
        catch (JsonException ex) { throw new InvalidDataException("Der Ramp-Datensatz ist nicht lesbar.", ex); }
    }

    public static string Serialize(RampMetadata value)
    {
        Validate(value);
        string json = JsonSerializer.Serialize(value, Options);
        if (Encoding.UTF8.GetByteCount(json) > MaximumBytes) throw new InvalidDataException("Der Ramp-Datensatz ist zu groß.");
        return json;
    }

    public static void Validate(RampMetadata value)
    {
        static bool Hash(string? text) => text is { Length: 64 } && text.All(character => character is >= '0' and <= '9' or >= 'a' and <= 'f');
        // Gleiches Kennungsmuster wie Backend und Studio: ^[A-Za-z0-9][A-Za-z0-9_.-]{0,127}$
        static bool Identifier(string? text) => text is { Length: > 0 and <= 128 } && char.IsAsciiLetterOrDigit(text[0])
            && text.All(character => char.IsAsciiLetterOrDigit(character) || character is '-' or '_' or '.');
        bool marked = value.RampMs is not null;
        bool unavailable = value.State == "unavailable", corrected = value.State == "corrected";
        bool valid = value.Schema == 1 && value.Scope is "shared" or "local"
            && (value.Scope == "shared" ? Identifier(value.CatalogId) : value.CatalogId is null)
            && value.AudioHashAlgorithm == HashAlgorithm && Hash(value.AudioSha256)
            && value.State is "estimated" or "corrected" or "candidate" or "uncertain" or "not-detected-in-scan" or "unavailable"
            && value.DurationMs is > 0 and <= 604800000 && value.AnalyzedUntilMs >= 0 && value.AnalyzedUntilMs <= value.DurationMs
            && (!marked || value.RampMs >= 0 && value.RampMs <= value.AnalyzedUntilMs)
            && (marked ? value.UncertaintyMs >= 0 && value.UncertaintyMs <= value.DurationMs : value.UncertaintyMs is null)
            && (value.State is not ("estimated" or "corrected") || marked)
            && (value.State is not ("unavailable" or "not-detected-in-scan") || !marked)
            && value.Origin == (corrected ? "manual" : "automatic") && value.Revision > 0
            && value.UpdatedUtc is { Length: >= 20 and <= 28 } && value.UpdatedUtc.EndsWith('Z')
            && DateTimeOffset.TryParseExact(value.UpdatedUtc, ["yyyy-MM-dd'T'HH:mm:ss'Z'", "yyyy-MM-dd'T'HH:mm:ss.FFFFFFF'Z'"],
                CultureInfo.InvariantCulture, DateTimeStyles.AssumeUniversal, out _)
            && (unavailable ? value.Method is null && value.AnalysisVersion is null && value.ModelSha256 is null && value.AnalyzedUntilMs == 0
                : corrected ? value.Method == "manual" && value.AnalysisVersion == "manual-v1" && value.ModelSha256 is null
                : Identifier(value.Method) && Identifier(value.AnalysisVersion) && Hash(value.ModelSha256));
        if (!valid) throw new InvalidDataException("Der Ramp-Datensatz verletzt den gemeinsamen Schema-1-Vertrag.");
    }
}
