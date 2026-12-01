using System.IO;

// Einzige Pfadquelle des Prüfprogramms. Bereichswurzel und Repository-Stamm werden
// aus dem Ort der Testausgabe ermittelt und hängen nicht vom Aufrufverzeichnis ab.
internal static class TestPaths
{
    static readonly Lazy<string> Area = new(FindAreaRoot);

    /// <summary>Bereichswurzel <c>project/musikredaktion</c>.</summary>
    internal static string AreaRoot => Area.Value;
    /// <summary>Repository-Stamm mit <c>project/</c> und <c>build/</c>.</summary>
    internal static string RepositoryRoot => Path.GetFullPath(Path.Combine(AreaRoot, "..", ".."));
    /// <summary>Temporäre Ausgaben dieses Bereichs unter <c>build/musikredaktion</c>.</summary>
    internal static string BuildRoot => Path.Combine(RepositoryRoot, "build", "musikredaktion");
    internal static string BuildPath(params string[] parts) => Path.Combine([BuildRoot, .. parts]);
    internal static string Screenshots => Path.Combine(AreaRoot, "project", "docs", "screenshots");
    /// <summary>Gemeinsame Ramp-Testvektoren aller Bereiche.</summary>
    internal static string RampExamples => Path.Combine(RepositoryRoot, "project", "contracts", "ramp-v1.examples.json");
    /// <summary>Marker der Studio-Gegenstelle im gemeinsamen Ramp-Integrationstest.</summary>
    internal static string LiveStudioRampMarkers => Path.Combine(RepositoryRoot, "build", "live-studio", "test-work", "ramp-shared-integration");

    /// <summary>Liegt der Pfad innerhalb von <c>build/musikredaktion</c>?</summary>
    internal static bool IsInBuild(string path) =>
        Path.GetFullPath(path).StartsWith(BuildRoot + Path.DirectorySeparatorChar, StringComparison.OrdinalIgnoreCase);

    static string FindAreaRoot()
    {
        for (var directory = new DirectoryInfo(AppContext.BaseDirectory); directory is not null; directory = directory.Parent)
        {
            if (File.Exists(Path.Combine(directory.FullName, "project", "MischWerk.Musikredaktion.slnx"))
                && File.Exists(Path.Combine(directory.FullName, "global.json"))) return directory.FullName;
            string nested = Path.Combine(directory.FullName, "project", "musikredaktion");
            if (File.Exists(Path.Combine(nested, "project", "MischWerk.Musikredaktion.slnx"))) return nested;
        }
        throw new DirectoryNotFoundException("Die Bereichswurzel project/musikredaktion wurde vom Ort des Prüfprogramms aus nicht gefunden.");
    }
}
