using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using System.IO;

namespace MyChannelDeploy.Core;

/// <summary>
/// Reads and writes the existing versioned, base64 encoded DPAPI envelope.
/// It intentionally uses CurrentUser protection, so copied profile files are
/// not usable by another Windows account.
/// </summary>
public static class DpapiJsonFile
{
    private const string Protection = "windows-dpapi";
    // Lower camel case keeps newly written envelopes readable by the current
    // Python release during the parallel migration.
    private static readonly JsonSerializerOptions SerializerOptions = new()
    {
        PropertyNameCaseInsensitive = true,
        PropertyNamingPolicy = JsonNamingPolicy.CamelCase,
    };

    public static T Read<T>(string path, Func<T> missingValue, params int[] acceptedVersions)
    {
        ArgumentException.ThrowIfNullOrWhiteSpace(path);
        ArgumentNullException.ThrowIfNull(missingValue);
        if (!File.Exists(path))
        {
            return missingValue();
        }

        try
        {
            var envelope = JsonSerializer.Deserialize<Envelope>(File.ReadAllText(path, Encoding.UTF8), SerializerOptions)
                ?? throw new InvalidDataException("Ungültiges Dateiformat.");
            if (envelope.Protection != Protection || !acceptedVersions.Contains(envelope.Version) || string.IsNullOrWhiteSpace(envelope.Data))
            {
                throw new InvalidDataException("Ungültiges Dateiformat.");
            }

            var encrypted = Convert.FromBase64String(envelope.Data);
            var plaintext = ProtectedData.Unprotect(encrypted, optionalEntropy: null, DataProtectionScope.CurrentUser);
            try { return JsonSerializer.Deserialize<T>(plaintext, SerializerOptions)
                ?? throw new InvalidDataException("Ungültiger geschützter Inhalt."); }
            finally { CryptographicOperations.ZeroMemory(plaintext); }
        }
        catch (Exception exception) when (exception is IOException or UnauthorizedAccessException or CryptographicException or FormatException or JsonException)
        {
            throw new InvalidDataException($"Geschützte Einstellungen können nicht gelesen werden: {exception.Message}", exception);
        }
    }

    public static void Write<T>(string path, T value, int version)
    {
        ArgumentException.ThrowIfNullOrWhiteSpace(path);
        var plaintext = JsonSerializer.SerializeToUtf8Bytes(value, SerializerOptions);
        byte[] encrypted;
        try { encrypted = ProtectedData.Protect(plaintext, optionalEntropy: null, DataProtectionScope.CurrentUser); }
        finally { CryptographicOperations.ZeroMemory(plaintext); }
        var envelope = new Envelope(version, Protection, Convert.ToBase64String(encrypted));
        var directory = Path.GetDirectoryName(path) ?? throw new InvalidOperationException("Ungültiger Speicherpfad.");
        Directory.CreateDirectory(directory);

        var temporaryPath = path + "." + Guid.NewGuid().ToString("N") + ".tmp";
        try
        {
            using (var stream = new FileStream(temporaryPath, FileMode.CreateNew, FileAccess.Write, FileShare.None))
            { JsonSerializer.Serialize(stream, envelope, SerializerOptions); stream.Flush(flushToDisk: true); }
            if (File.Exists(path)) File.Replace(temporaryPath, path, null); else File.Move(temporaryPath, path);
        }
        finally { if (File.Exists(temporaryPath)) File.Delete(temporaryPath); }
    }

    private sealed record Envelope(int Version, string Protection, string Data);
}
