using System.IO;
using System.Text.Json;
using System.Text.Json.Serialization;

namespace MischWerk.Musikredaktion.Services;

public sealed record MusicFolderSettings(
    string? MusicLibraryPath,
    string? AutoDjPath,
    IReadOnlyList<string> ManagedDocumentIds,
    string? DownloadFolderPath = null)
{
    public string? MusicFolderPath { get; init; }
    [JsonIgnore] public string MusicDirectory => Path.GetFullPath(MusicFolderPath ?? DefaultMusicFolderPath);
    [JsonIgnore] internal string? PersistencePath { get; init; }
    [JsonIgnore] public string? LoadError { get; init; }
    [JsonIgnore] public bool IsUsable => LoadError is null;
    static readonly string SettingsPath = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "MischWerk", "Musikredaktion", "music-folders.json");
    public static string DefaultMusicFolderPath
    {
        get
        {
            return Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.UserProfile), "Music");
        }
    }
    public static MusicFolderSettings Load(string? path = null)
    {
        try
        {
            MusicFolderSettings settings;
            try
            {
                settings = JsonSerializer.Deserialize<MusicFolderSettings>(File.ReadAllText(path ?? SettingsPath))
                    ?? throw new JsonException("Die Ordnereinstellungen sind leer.");
            }
            catch (FileNotFoundException) { settings = new(null, null, []); }
            catch (DirectoryNotFoundException) { settings = new(null, null, []); }
            if (!string.IsNullOrWhiteSpace(settings.MusicFolderPath) && !Path.IsPathFullyQualified(settings.MusicFolderPath))
                throw new ArgumentException("Der gespeicherte Musikordner ist kein vollständiger Pfad.");
            return settings with
            {
                PersistencePath = path,
                MusicFolderPath = string.IsNullOrWhiteSpace(settings.MusicFolderPath) ? DefaultMusicFolderPath : Path.GetFullPath(settings.MusicFolderPath),
            };
        }
        catch (Exception ex) when (ex is IOException or JsonException or UnauthorizedAccessException or ArgumentException)
        {
            return new(null, null, []) { PersistencePath = path,
                LoadError = "Die gespeicherten Ordnereinstellungen konnten nicht gelesen werden. Bitte den Musikordner ausdrücklich neu wählen. Der automatische Abgleich bleibt angehalten. " + ex.Message };
        }
    }
    public void Save(CancellationToken ct = default)
    {
        string path = PersistencePath ?? SettingsPath;
        Directory.CreateDirectory(Path.GetDirectoryName(path)!);
        // Historische Pfadfelder werden nach der Übernahme nicht weiter verwendet.
        var settings = this with { MusicLibraryPath = null, AutoDjPath = null, DownloadFolderPath = null, ManagedDocumentIds = [] };
        // Ein unlesbarer Altstand bleibt bei einer ausdrücklich gewählten Korrektur erhalten.
        if (LoadError is not null) File.Copy(path, path + ".unlesbar-" + Guid.NewGuid().ToString("N"), false);
        Aufbereitung.AtomicFileStore.WriteJson(path, settings, ct);
    }
}
