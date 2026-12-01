using System.Text.Json;

namespace MischWerk.Verwaltung.Core.Services;

public sealed record FirebaseOptions(string ApiKey, string ProjectId, string DatabaseId, string? StorageBucket = null)
{
    public static string LocalConfigPath => Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "MischWerk", "Verwaltung", "firebase-config.json");
    public static FirebaseOptions? LoadIfPresent()
    {
        var bundled = Path.Combine(AppContext.BaseDirectory, "Einrichtung", "firebase-client.json");
        var path = File.Exists(LocalConfigPath) ? LocalConfigPath : bundled;
        return File.Exists(path) ? ReadConfiguration(path) : null;
    }
    public static FirebaseOptions ReadConfiguration(string path)
    {
        var options = JsonSerializer.Deserialize<FirebaseOptions>(File.ReadAllText(path), new JsonSerializerOptions { PropertyNameCaseInsensitive = true });
        if (options is null || string.IsNullOrWhiteSpace(options.ApiKey) || options.ApiKey.StartsWith("DEIN", StringComparison.Ordinal)
            || options.ProjectId != "radio-mischwerk" || options.DatabaseId != "(default)")
            throw new InvalidDataException("Bitte richte die freigegebene Firebase-Clientverbindung für radio-mischwerk ein.");
        return options;
    }
}
