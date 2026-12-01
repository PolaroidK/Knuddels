using System.Text.Json;

namespace Aufbereitung;

public sealed class AppSettings
{
    // Frühere Ordnerangaben der eigenständigen Aufbereitung bleiben beim Speichern
    // unverändert erhalten. Maßgeblich ist ausschließlich der gewählte Musikordner.
    public string LastMusicFolder { get; set; } = "";
    public string[] AnalyzedMusicFolders { get; set; } = [];
    public bool IncludeSubfolders { get; set; }=true;
    public bool RenameFiles { get; set; }=true;
    public bool NormalizeVolume { get; set; }=true;
    public bool OnlineSearch { get; set; } = true;
    // Ein früher lokal verschlüsselter eigener AcoustID-Schlüssel bleibt unverändert
    // gespeichert, wird aber nicht mehr verwendet. Die Klangsuche läuft ausschließlich
    // über den zentralen authentifizierten Zugang.
    public string ProtectedAcoustIdKey { get; set; } = "";
    public FileOrder FileOrder { get; set; }
    public static AppSettings Load()
    {
        try
        {
            string json=System.IO.File.ReadAllText(System.IO.Path.Combine(AppPaths.DataRoot,"Einstellungen.json"));
            var settings=JsonSerializer.Deserialize<AppSettings>(json)??new();
            if(!Enum.IsDefined(settings.FileOrder))settings.FileOrder=FileOrder.Automatic;
            return settings;
        }
        catch { return new(); }
    }
    public void Save()=>AtomicFileStore.WriteJson(System.IO.Path.Combine(AppPaths.DataRoot,"Einstellungen.json"),this);
}
