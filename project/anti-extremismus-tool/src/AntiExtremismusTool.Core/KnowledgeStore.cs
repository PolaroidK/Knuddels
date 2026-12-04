using System.Security.Cryptography;
using System.Text;
using System.Text.Encodings.Web;
using System.Text.Json;

namespace AntiExtremismusTool.Core;

public sealed record KnowledgeSnapshot(IReadOnlyList<Rule> Rules, string Version);
public sealed class KnowledgeStore
{
    public string FilePath { get; }
    public string? LegacyFilePath { get; }
    public bool Migrated { get; private set; }
    /// <summary>Nach einer Übernahme: Altdatei (und ein dadurch leerer Altordner) wurde entfernt.</summary>
    public bool LegacyRemoved { get; private set; }
    private static readonly JsonSerializerOptions Options = new() { WriteIndented = true, Encoder = JavaScriptEncoder.UnsafeRelaxedJsonEscaping };
    public KnowledgeStore(string directory, string? legacyDirectory = null)
    {
        FilePath = Path.Combine(Path.GetFullPath(directory), "eigenes-wissen.json");
        LegacyFilePath = legacyDirectory is null ? null : Path.Combine(Path.GetFullPath(legacyDirectory), "eigenes-wissen.json");
    }
    public static KnowledgeStore ForCurrentUser()
    {
        var local = Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData);
        return ForBaseDirectory(local);
    }
    /// <summary>
    /// Wissensspeicher unter &lt;local&gt;\de.solvex.antiextremismustool. Als Altbestand gilt der erste frühere Ordner
    /// (AntiExtremismusTool, AntiExtremisTool, Knuddels-Aussage), an dessen Dateipfad etwas liegt; ein defekter
    /// neuerer Altbestand wird so nicht durch einen älteren verdeckt.
    /// </summary>
    public static KnowledgeStore ForBaseDirectory(string local)
    {
        string? legacy = null;
        foreach (var folder in AppIdentity.LegacyDataFolders)
        {
            var candidate = Path.Combine(local, folder);
            var file = Path.Combine(candidate, "eigenes-wissen.json");
            if (File.Exists(file) || Directory.Exists(file)) { legacy = candidate; break; }
        }
        return new(Path.Combine(local, AppIdentity.Id), legacy);
    }
    public KnowledgeSnapshot Load()
    {
        EnsureFilePath();
        if (!File.Exists(FilePath) && LegacyFilePath is not null && File.Exists(LegacyFilePath))
        {
            var original = Read(LegacyFilePath);
            _ = Decode(original);
            Directory.CreateDirectory(Path.GetDirectoryName(FilePath)!);
            var temporary = FilePath + ".migration-" + Guid.NewGuid().ToString("N");
            try
            {
                File.WriteAllBytes(temporary, original);
                try { File.Move(temporary, FilePath, overwrite: false); Migrated = true; }
                catch (IOException) when (File.Exists(FilePath)) { }
            }
            finally { if (File.Exists(temporary)) File.Delete(temporary); }
            if (Migrated) LegacyRemoved = RemoveLegacy(original);
        }
        if (!File.Exists(FilePath)) return new([], "absent");
        var data = Read(FilePath);
        return new(Decode(data), Hash(data));
    }
    public KnowledgeSnapshot Save(IEnumerable<Rule> rules, string expectedVersion)
    {
        EnsureFilePath();
        var items = rules.ToArray();
        RuleCatalog.Validate(items);
        var current = File.Exists(FilePath) ? Hash(Read(FilePath)) : "absent";
        if (current != expectedVersion) throw new IOException("Die Wissensdatei wurde zwischenzeitlich geändert. Bitte neu einlesen, bevor du speicherst.");
        var data = Encoding.UTF8.GetBytes(JsonSerializer.Serialize(items, Options));
        Directory.CreateDirectory(Path.GetDirectoryName(FilePath)!);
        var temporary = FilePath + ".write-" + Guid.NewGuid().ToString("N");
        try { File.WriteAllBytes(temporary, data); File.Move(temporary, FilePath, overwrite: true); }
        catch (Exception error) when (error is IOException or UnauthorizedAccessException)
        {
            throw new IOException("Die Wissensdatei konnte nicht gespeichert werden. Zugriffsrechte prüfen oder ein Programm schließen, das die Datei geöffnet hält. Der vorherige Dateistand bleibt erhalten.");
        }
        finally { if (File.Exists(temporary)) File.Delete(temporary); }
        return new(items, Hash(data));
    }
    /// <summary>
    /// Entfernt die Altdatei erst, nachdem die neue Datei bytegleich vorliegt, und den Altordner nur, wenn er danach
    /// leer ist. Fremde Dateien im Altordner bleiben erhalten; ein Fehler beim Aufräumen lässt die Übernahme gültig.
    /// </summary>
    private bool RemoveLegacy(byte[] original)
    {
        try
        {
            if (!original.AsSpan().SequenceEqual(File.ReadAllBytes(FilePath))) return false;
            File.Delete(LegacyFilePath!);
            var directory = Path.GetDirectoryName(LegacyFilePath!)!;
            if (!Directory.EnumerateFileSystemEntries(directory).Any()) Directory.Delete(directory);
            return true;
        }
        catch (Exception error) when (error is IOException or UnauthorizedAccessException) { return false; }
    }
    private void EnsureFilePath()
    {
        if (Directory.Exists(FilePath)) throw new InvalidDataException("Am Speicherort der Wissensdatei liegt ein Ordner. Bitte den Dateipfad prüfen; vorhandene Daten bleiben erhalten.");
    }
    private static byte[] Read(string path)
    {
        if (new FileInfo(path).Length > 8 * 1024 * 1024) throw new InvalidDataException("Die lokale Wissensdatei ist zu groß. Sie bleibt unverändert; bitte ihren Inhalt prüfen.");
        return File.ReadAllBytes(path);
    }
    private static IReadOnlyList<Rule> Decode(byte[] data)
    {
        try
        {
            var text = new UTF8Encoding(false, true).GetString(data).TrimStart('\uFEFF');
            var rules = JsonSerializer.Deserialize<List<Rule>>(text) ?? throw new JsonException();
            RuleCatalog.Validate(rules);
            return rules;
        }
        catch (Exception e) when (e is JsonException or DecoderFallbackException or InvalidDataException or ArgumentException)
        {
            throw new InvalidDataException("Die lokale Wissensdatei enthält ungültige Daten. Sie wurde nicht verändert; bitte die Datei prüfen.");
        }
    }
    private static string Hash(byte[] data) => Convert.ToHexStringLower(SHA256.HashData(data));
}
