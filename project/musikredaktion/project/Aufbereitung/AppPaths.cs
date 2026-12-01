namespace Aufbereitung;

// Ablageort der Aufbereitungszustände und Erkennung eigener Arbeitskopien.
public static class AppPaths
{
    public static bool IsWorkingFile(string path) => System.IO.Path.GetFileName(path)
        .StartsWith(".Aufbereitung-", StringComparison.OrdinalIgnoreCase);
    static string dataRoot = DefaultDataRoot;
    public static string DefaultDataRoot => System.IO.Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
        "MischWerk", "Musikredaktion", "Aufbereitung");
    /// <summary>Aktuelle Datenwurzel; Wechsel ausschließlich über <see cref="UseDataRoot"/>.</summary>
    public static string DataRoot => Volatile.Read(ref dataRoot);
    /// <summary>Setzt die Datenwurzel ausdrücklich, etwa für ein isoliertes Prüfprofil.</summary>
    public static void UseDataRoot(string root)
    {
        if (string.IsNullOrWhiteSpace(root) || !System.IO.Path.IsPathFullyQualified(root))
            throw new ArgumentException("Die Datenwurzel der Aufbereitung muss ein vollständiger Pfad sein.", nameof(root));
        Volatile.Write(ref dataRoot, System.IO.Path.GetFullPath(root));
    }
}