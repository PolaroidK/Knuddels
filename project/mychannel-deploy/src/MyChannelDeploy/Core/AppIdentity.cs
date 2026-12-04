using System.IO;
using System.Security.Cryptography;

namespace MyChannelDeploy.Core;

/// <summary>
/// Technische Kennung im gemeinsamen Kennungsraum de.solvex.&lt;name&gt;: Instanzsperre, Importsperre,
/// Autostart-Wert (Installer) und Programmdatenordner %LOCALAPPDATA%\de.solvex.mychanneldeploy.
/// Anzeigename bleibt „MyChannel Deploy“, Hersteller ist Solvex. Der Ablageort der UserApp-Freigaben
/// (&lt;Dokumente&gt;\Releases\Knuddels User Apps) gehört nicht zu dieser Kennung und bleibt unverändert.
/// </summary>
public static class AppIdentity
{
    public const string Id = "de.solvex.mychanneldeploy";
    public const string DisplayName = "MyChannel Deploy";

    /// <summary>Bis Version 1.1 verwendeter Datenordner unter %LOCALAPPDATA%.</summary>
    public const string LegacyDataFolderName = "MyChannel Deploy";

    /// <summary>Bis Version 1.1 verwendetes Präfix der Instanzsperre (gefolgt von der Benutzer-SID).</summary>
    public const string LegacyInstanceMutexPrefix = "Local\\MyChannelDeploy-";

    public const string InstanceMutexPrefix = "Local\\" + Id + ".instance-";

    public static string LocalApplicationData => Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData);

    /// <summary>Programmdaten je Windows-Benutzer.</summary>
    public static string DataDirectory => Path.Combine(LocalApplicationData, Id);

    public static string LegacyDataDirectory => Path.Combine(LocalApplicationData, LegacyDataFolderName);

    /// <summary>Sperre für das Zurückschreiben einer Importquelle, je Quelldatei.</summary>
    public static string ImportMutexName(string sourcePath) =>
        "Local\\" + Id + ".import-" + Convert.ToHexString(SHA256.HashData(System.Text.Encoding.UTF8.GetBytes(sourcePath.ToUpperInvariant())));
}

/// <summary>Ergebnis der einmaligen Übernahme des bisherigen Datenordners.</summary>
public enum LegacyDataMigrationResult
{
    /// <summary>Kein bisheriger Datenordner vorhanden.</summary>
    NothingToMigrate,
    /// <summary>Bisherige Daten wurden vollständig übernommen und der alte Ordner entfernt.</summary>
    Migrated,
    /// <summary>Der neue Ort enthält bereits Daten; der alte Ordner bleibt unangetastet.</summary>
    TargetAlreadyInUse,
}

/// <summary>
/// Übernimmt beim ersten Start den bisherigen Datenordner (%LOCALAPPDATA%\MyChannel Deploy) nach
/// %LOCALAPPDATA%\de.solvex.mychanneldeploy. Die DPAPI-geschützten Dateien sind an das Windows-Konto gebunden,
/// nicht an den Pfad, und bleiben daher lesbar. Ablauf: vollständige Kopie in einen Zwischenordner neben dem
/// Ziel, Prüfung jeder Datei per Größe und SHA-256, atomares Umbenennen zum Ziel und erst danach Löschen des
/// alten Ordners. Temporäre Übertragungskopien (transfers) werden nicht übernommen. Verknüpfungen im alten
/// Bestand brechen die Übernahme ab, ohne etwas zu löschen.
/// </summary>
public static class LegacyDataMigration
{
    private const string TransientFolder = "transfers";

    public static LegacyDataMigrationResult Run() => Run(AppIdentity.LegacyDataDirectory, AppIdentity.DataDirectory);

    public static LegacyDataMigrationResult Run(string legacyDirectory, string targetDirectory)
    {
        legacyDirectory = Path.GetFullPath(legacyDirectory);
        targetDirectory = Path.GetFullPath(targetDirectory);
        if (!Directory.Exists(legacyDirectory)) return LegacyDataMigrationResult.NothingToMigrate;
        if (Directory.Exists(targetDirectory) && Directory.EnumerateFileSystemEntries(targetDirectory).Any())
            return LegacyDataMigrationResult.TargetAlreadyInUse;
        if (new DirectoryInfo(legacyDirectory).Attributes.HasFlag(FileAttributes.ReparsePoint))
            throw new IOException("Der bisherige Datenordner ist eine Verknüpfung und wird nicht übernommen.");

        var parent = Path.GetDirectoryName(targetDirectory) ?? throw new InvalidOperationException("Ungültiger Datenordner.");
        Directory.CreateDirectory(parent);
        var staging = Path.Combine(parent, AppIdentity.Id + ".uebernahme-" + Guid.NewGuid().ToString("N"));
        Directory.CreateDirectory(staging);
        try
        {
            CopyVerified(legacyDirectory, staging, isRoot: true);
            // Ein leerer neuer Ordner (etwa vom Installer oder einem abgebrochenen Start) wird ersetzt.
            if (Directory.Exists(targetDirectory)) Directory.Delete(targetDirectory);
            Directory.Move(staging, targetDirectory);
        }
        catch
        {
            if (Directory.Exists(staging)) DeleteTree(staging);
            throw;
        }

        // Alte Daten erst nach erfolgreicher, geprüfter Übernahme entfernen.
        DeleteTree(legacyDirectory);
        return LegacyDataMigrationResult.Migrated;
    }

    private static void CopyVerified(string source, string target, bool isRoot)
    {
        foreach (var directory in Directory.EnumerateDirectories(source))
        {
            if (new DirectoryInfo(directory).Attributes.HasFlag(FileAttributes.ReparsePoint))
                throw new IOException("Der bisherige Datenordner enthält eine Verknüpfung und wird nicht übernommen.");
            var name = Path.GetFileName(directory);
            if (isRoot && name.Equals(TransientFolder, StringComparison.OrdinalIgnoreCase)) continue;
            var child = Path.Combine(target, name);
            Directory.CreateDirectory(child);
            CopyVerified(directory, child, isRoot: false);
        }

        foreach (var file in Directory.EnumerateFiles(source))
        {
            var info = new FileInfo(file);
            if (info.Attributes.HasFlag(FileAttributes.ReparsePoint))
                throw new IOException("Der bisherige Datenordner enthält eine Verknüpfung und wird nicht übernommen.");
            var destination = Path.Combine(target, info.Name);
            byte[] expected;
            using (var input = new FileStream(file, FileMode.Open, FileAccess.Read, FileShare.Read))
            using (var output = new FileStream(destination, FileMode.CreateNew, FileAccess.Write, FileShare.None))
            {
                input.CopyTo(output);
                output.Flush(flushToDisk: true);
                input.Position = 0;
                expected = SHA256.HashData(input);
            }

            using var copied = File.OpenRead(destination);
            if (copied.Length != info.Length || !SHA256.HashData(copied).AsSpan().SequenceEqual(expected))
                throw new IOException("Eine übernommene Datei stimmt nicht mit dem bisherigen Bestand überein.");
        }
    }

    private static void DeleteTree(string path)
    {
        // Verknüpfungen werden nur selbst entfernt, nie verfolgt; schreibgeschützte Übertragungskopien vor dem
        // direkten Löschen freigeben.
        foreach (var directory in Directory.EnumerateDirectories(path))
        {
            if (new DirectoryInfo(directory).Attributes.HasFlag(FileAttributes.ReparsePoint)) Directory.Delete(directory);
            else DeleteTree(directory);
        }
        foreach (var file in Directory.EnumerateFiles(path))
        {
            File.SetAttributes(file, FileAttributes.Normal);
            File.Delete(file);
        }
        Directory.Delete(path);
    }
}
