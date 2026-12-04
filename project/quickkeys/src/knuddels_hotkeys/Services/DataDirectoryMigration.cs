using System.IO;

namespace KnuddelsHotkeys.Services;

/// <summary>
/// Übernimmt den bisherigen Datenordner einmalig in den neuen Ordner der Solvex-Kennung. Übernommen wird nur, wenn
/// der neue Ordner fehlt oder leer ist. Die Kopie entsteht in einem Zwischenordner neben dem Ziel und wird erst
/// vollständig per Umbenennung eingesetzt; der alte Ordner wird erst danach entfernt.
/// </summary>
public static class DataDirectoryMigration
{
    public static MigrationResult Migrate(string legacyDirectory, string targetDirectory)
    {
        if (!Directory.Exists(legacyDirectory))
        {
            return MigrationResult.NothingToMigrate;
        }
        if (Directory.Exists(targetDirectory) && Directory.EnumerateFileSystemEntries(targetDirectory).Any())
        {
            // Der neue Ort ist bereits in Gebrauch; alte Daten bleiben unangetastet, damit nichts überschrieben wird.
            return MigrationResult.TargetInUse;
        }

        var staging = targetDirectory.TrimEnd(Path.DirectorySeparatorChar, Path.AltDirectorySeparatorChar) + ".migration";
        if (Directory.Exists(staging))
        {
            Directory.Delete(staging, recursive: true);
        }
        CopyDirectory(legacyDirectory, staging);
        if (Directory.Exists(targetDirectory))
        {
            Directory.Delete(targetDirectory);
        }
        Directory.Move(staging, targetDirectory);

        try
        {
            Directory.Delete(legacyDirectory, recursive: true);
        }
        catch (Exception exception) when (exception is IOException or UnauthorizedAccessException)
        {
            // Die Übernahme ist vollständig; ein gesperrter alter Rest schadet nicht und wird beim nächsten Start
            // nicht erneut übernommen, weil der neue Ort dann belegt ist.
            return MigrationResult.MigratedLegacyKept;
        }
        return MigrationResult.Migrated;
    }

    private static void CopyDirectory(string source, string destination)
    {
        Directory.CreateDirectory(destination);
        foreach (var file in Directory.EnumerateFiles(source))
        {
            File.Copy(file, Path.Combine(destination, Path.GetFileName(file)));
        }
        foreach (var directory in Directory.EnumerateDirectories(source))
        {
            CopyDirectory(directory, Path.Combine(destination, Path.GetFileName(directory)));
        }
    }
}

public enum MigrationResult
{
    NothingToMigrate,
    TargetInUse,
    Migrated,
    MigratedLegacyKept,
}
