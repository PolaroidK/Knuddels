namespace MischWerk.Verwaltung.Core.Services;

// Kennung nach dem gemeinsamen Standard und Übernahme des Datenordners bis Version 1.1.
public static class ProductIdentity
{
    /// <summary>Kennung der Verwaltung; benennt den lokalen Datenordner.</summary>
    public const string ProductId = "de.solvex.verwaltung";
    static string LocalAppData => Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData);
    /// <summary>Datenordner bis Version 1.1; wird beim ersten Start übernommen.</summary>
    public static string LegacyDataRoot => Path.Combine(LocalAppData, "MischWerk", "Verwaltung");
    static string? dataRoot;
    /// <summary>Gültiger Datenordner; nach <see cref="MigrateLegacyData"/> gegebenenfalls noch der bisherige Ort.</summary>
    public static string DataRoot => Volatile.Read(ref dataRoot) ?? Path.Combine(LocalAppData, ProductId);

    /// <summary>Übernimmt den bisherigen Datenordner des angemeldeten Windows-Kontos.</summary>
    public static void MigrateLegacyData() => Volatile.Write(ref dataRoot, MoveDataDirectory(LegacyDataRoot, DataRoot));

    /// <summary>
    /// Benennt den bisherigen Datenordner in einem Schritt um und liefert den für diesen Start gültigen
    /// Ordner. Ein belegter neuer Ort bleibt maßgeblich und der alte unberührt. Scheitert das Umbenennen
    /// (etwa durch geöffnete Dateien), gilt für diesen Start der bisherige Ordner; der nächste Start
    /// versucht es erneut. Ein danach leerer Herstellerordner wird entfernt.
    /// </summary>
    public static string MoveDataDirectory(string legacy, string target)
    {
        if (!Directory.Exists(legacy)) return target;
        try
        {
            if (Directory.Exists(target))
            {
                if (Directory.EnumerateFileSystemEntries(target).Any()) return target;
                Directory.Delete(target);
            }
            Directory.CreateDirectory(Path.GetDirectoryName(target)!);
            Directory.Move(legacy, target);
        }
        catch (Exception ex) when (ex is IOException or UnauthorizedAccessException)
        {
            return Directory.Exists(legacy) ? legacy : target;
        }
        try
        {
            string parent = Path.GetDirectoryName(legacy)!;
            if (Directory.Exists(parent) && !Directory.EnumerateFileSystemEntries(parent).Any()) Directory.Delete(parent);
        }
        catch (Exception ex) when (ex is IOException or UnauthorizedAccessException) { }
        return target;
    }
}
