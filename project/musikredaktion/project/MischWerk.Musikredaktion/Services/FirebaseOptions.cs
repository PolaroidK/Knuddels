using System.IO;
using System.Text.Json;

namespace MischWerk.Musikredaktion.Services;

public sealed record FirebaseOptions(string ApiKey, string ProjectId, string DatabaseId, string? StorageBucket = null)
{
    public string ResolvedStorageBucket => string.IsNullOrWhiteSpace(StorageBucket)
        ? $"{ProjectId}.firebasestorage.app"
        : StorageBucket.Trim();

    public static string LocalConfigPath => Path.Combine(
        Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
        "MischWerk", "Musikredaktion", "firebase-config.json");

    public static FirebaseOptions? LoadIfPresent() => LoadForApplication(LocalConfigPath, AppContext.BaseDirectory);

    internal static FirebaseOptions? LoadForApplication(string localConfigPath, string applicationDirectory)
    {
        string bundledPath = Path.Combine(applicationDirectory, "Einrichtung", "firebase-client.json");
        string path = File.Exists(localConfigPath) ? localConfigPath : bundledPath;
        return File.Exists(path) ? ReadConfiguration(path) : null;
    }

    private static FirebaseOptions ReadConfiguration(string path)
    {
        var options = JsonSerializer.Deserialize<FirebaseOptions>(File.ReadAllText(path),
            new JsonSerializerOptions { PropertyNameCaseInsensitive = true });
        if (options is null || string.IsNullOrWhiteSpace(options.ApiKey)
            || string.IsNullOrWhiteSpace(options.ProjectId) || string.IsNullOrWhiteSpace(options.DatabaseId))
            throw new InvalidDataException("Die Firebase-Verbindung ist unvollständig eingerichtet.");
        return options;
    }
}
