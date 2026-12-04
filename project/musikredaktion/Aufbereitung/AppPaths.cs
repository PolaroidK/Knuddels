namespace Aufbereitung;

// Ablageort der Aufbereitungszustände und Erkennung eigener Arbeitskopien.
public static class AppPaths
{
    public static bool IsWorkingFile(string path) => System.IO.Path.GetFileName(path)
        .StartsWith(".Aufbereitung-", StringComparison.OrdinalIgnoreCase);
    /// <summary>Kennung nach dem gemeinsamen Standard; benennt Datenordner, Registry-Schlüssel,
    /// Autostart-Wert und Prozesssperre der Musikredaktion.</summary>
    public const string ProductId = "de.solvex.musikredaktion";
    static string LocalAppData => Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData);
    /// <summary>Datenordner bis Version 1.2; wird beim ersten Start übernommen.</summary>
    public static string LegacyProductDataRoot => System.IO.Path.Combine(LocalAppData, "MischWerk", "Musikredaktion");
    static string? productDataRoot;
    /// <summary>Datenordner der Musikredaktion; Wechsel ausschließlich über <see cref="UseProductDataRoot"/>.</summary>
    public static string ProductDataRoot => Volatile.Read(ref productDataRoot) ?? System.IO.Path.Combine(LocalAppData, ProductId);
    /// <summary>Setzt den Datenordner ausdrücklich, etwa wenn die Übernahme des bisherigen Ordners noch aussteht.</summary>
    public static void UseProductDataRoot(string root)
    {
        if (string.IsNullOrWhiteSpace(root) || !System.IO.Path.IsPathFullyQualified(root))
            throw new ArgumentException("Der Datenordner der Musikredaktion muss ein vollständiger Pfad sein.", nameof(root));
        Volatile.Write(ref productDataRoot, System.IO.Path.GetFullPath(root));
    }
    static string? dataRoot;
    public static string DefaultDataRoot => System.IO.Path.Combine(ProductDataRoot, "Aufbereitung");
    /// <summary>Aktuelle Datenwurzel; Wechsel ausschließlich über <see cref="UseDataRoot"/>.</summary>
    public static string DataRoot => Volatile.Read(ref dataRoot) ?? DefaultDataRoot;
    /// <summary>Setzt die Datenwurzel ausdrücklich, etwa für ein isoliertes Prüfprofil.</summary>
    public static void UseDataRoot(string root)
    {
        if (string.IsNullOrWhiteSpace(root) || !System.IO.Path.IsPathFullyQualified(root))
            throw new ArgumentException("Die Datenwurzel der Aufbereitung muss ein vollständiger Pfad sein.", nameof(root));
        Volatile.Write(ref dataRoot, System.IO.Path.GetFullPath(root));
    }
}