using System.IO;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;

namespace MischWerk.Musikredaktion.Services;

internal sealed class FirebaseSessionStore
{
    private readonly string _path;
    internal static FirebaseSessionStore Default { get; } = new(Path.Combine(
        Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
        "MischWerk", "Musikredaktion", "session.bin"));

    internal FirebaseSessionStore(string path) => _path = path;

    private static byte[] Entropy(FirebaseOptions options) => Encoding.UTF8.GetBytes(
        $"MischWerk.Musikredaktion:{options.ProjectId}:{options.DatabaseId}");

    internal FirebaseSession? Load(FirebaseOptions options)
    {
        try
        {
            if (!File.Exists(_path)) return null;
            var json = ProtectedData.Unprotect(File.ReadAllBytes(_path), Entropy(options), DataProtectionScope.CurrentUser);
            var saved = JsonSerializer.Deserialize<FirebaseSession>(json);
            return saved is { UserId.Length: > 0, RefreshToken.Length: > 0 }
                ? saved with { IdToken = "", ExpiresAt = DateTimeOffset.MinValue } : null;
        }
        catch (Exception ex) when (ex is IOException or UnauthorizedAccessException or CryptographicException or JsonException)
        {
            return null;
        }
    }

    internal void Save(FirebaseOptions options, FirebaseSession session)
    {
        var json = JsonSerializer.SerializeToUtf8Bytes(session with { IdToken = "", ExpiresAt = DateTimeOffset.MinValue });
        var encrypted = ProtectedData.Protect(json, Entropy(options), DataProtectionScope.CurrentUser);
        Directory.CreateDirectory(Path.GetDirectoryName(_path)!);
        var temporary = _path + ".tmp";
        File.WriteAllBytes(temporary, encrypted);
        File.Move(temporary, _path, overwrite: true);
    }

    internal void Clear() => File.Delete(_path);
}
