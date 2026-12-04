using System.IO;
using System.Security.Cryptography;

// BETREIBERWERKZEUG – keine synthetische Prüfung.
// Jeder Modus verwendet ausdrücklich die vorhandene persönliche Anmeldung und die
// Client-Verbindung des installierten Programms im produktiven Projekt radio-mischwerk.
// Aufrufe ausschließlich auf ausdrücklichen Auftrag; der gemeinsame Prüfweg und die CI
// starten dieses Programm nicht. Persönliche Musik wird nicht verändert.
internal static partial class Program
{
    static string _root = "";
    static int _checks;

    sealed record OperatorMode(string Switch, string Description, Func<string[], Task> Run);

    static readonly OperatorMode[] Modes =
    [
        new("--fingerprint-production", "Zentrale Klangsuche mit synthetischem Prüfton und vorhandener Anmeldung (schreibfrei).",
            _ => FingerprintProductionAuditAsync()),
        new("--live-katalogsignal", "Echter Katalog-Änderungsstream mit vorhandener Anmeldung (nur lesend).",
            _ => LiveCatalogFeedAuditAsync()),
        new("--live-shared-status", "Lesender Abgleichstatus eines Titels: --live-shared-status <Titelkennung>.",
            args => SharedMusicLiveStatusAsync(Argument(args, "--live-shared-status"))),
        new("--angleichung-liste", "Lesende Vorher-/Nachher-Liste: --musik, --daten (Kopie), --ziel, wahlweise --nur <Dateiliste>.", UnificationListAsync),
        new("--metadata-comparison", "Lesender Recherchevergleich an isolierten Kopien: --manifest, --output, --fpcalc oder --everyday.",
            MetadataComparisonAuditAsync),
    ];

    static string Argument(string[] args, string key)
    {
        int index = Array.IndexOf(args, key);
        return index >= 0 && index + 1 < args.Length ? args[index + 1] : throw new ArgumentException(key + " fehlt.");
    }

    [STAThread]
    static int Main(string[] args)
    {
        var mode = Modes.FirstOrDefault(candidate => args.Contains(candidate.Switch));
        if (mode is null)
        {
            Console.WriteLine("MischWerk Musikredaktion – Betreiberwerkzeug mit persönlicher Anmeldung. Verfügbare Modi:");
            foreach (var item in Modes) Console.WriteLine($"  {item.Switch}  {item.Description}");
            return 2;
        }
        try
        {
            _root = Path.Combine(OperatorPaths.BuildRoot, "betrieb", Guid.NewGuid().ToString("N"));
            Directory.CreateDirectory(_root);
            // Nur lesend: Solange das Programm den bisherigen Datenordner noch nicht übernommen hat, gilt dieser.
            if (!Directory.Exists(Aufbereitung.AppPaths.ProductDataRoot) && Directory.Exists(Aufbereitung.AppPaths.LegacyProductDataRoot))
                Aufbereitung.AppPaths.UseProductDataRoot(Aufbereitung.AppPaths.LegacyProductDataRoot);
            Aufbereitung.AppPaths.UseDataRoot(Path.Combine(_root, "Aufbereitung"));
            mode.Run(args).GetAwaiter().GetResult();
            Console.WriteLine($"{_checks} Betreiberprüfungen erfolgreich. Ausgaben: {_root}");
            return 0;
        }
        catch (Exception ex) { Console.Error.WriteLine(ex); return 1; }
    }

    static void Check(bool condition, string description)
    {
        if (!condition) throw new Exception(description);
        _checks++;
        Console.WriteLine("OK: " + description);
    }

    static string Sha(string path) => Convert.ToHexString(SHA256.HashData(File.ReadAllBytes(path))).ToLowerInvariant();

    static string TestAudio(string folder, string title, string artist)
    {
        Directory.CreateDirectory(folder);
        var path = Path.Combine(folder, title + ".mp3");
        var frame = new byte[417]; frame[0] = 0xff; frame[1] = 0xfb; frame[2] = 0x90;
        using (var stream = File.Create(path)) for (var i = 0; i < 200; i++) stream.Write(frame);
        using var tags = TagLib.File.Create(path);
        tags.GetTag(TagLib.TagTypes.Id3v2, true);
        tags.Tag.Title = title; tags.Tag.Performers = [artist]; tags.Tag.Genres = ["House"]; tags.Tag.Year = 1995;
        tags.Save();
        return path;
    }
}

// Pfadquelle des Betreiberwerkzeugs, unabhängig vom Aufrufverzeichnis.
internal static class OperatorPaths
{
    static readonly Lazy<string> Repository = new(() =>
    {
        for (var directory = new DirectoryInfo(AppContext.BaseDirectory); directory is not null; directory = directory.Parent)
            if (File.Exists(Path.Combine(directory.FullName, "project", "musikredaktion", "MischWerk.Musikredaktion.slnx")))
                return directory.FullName;
        throw new DirectoryNotFoundException("Der Repository-Stamm wurde vom Ort des Betreiberwerkzeugs aus nicht gefunden.");
    });
    internal static string BuildRoot => Path.Combine(Repository.Value, "build", "musikredaktion");
    internal static bool IsInBuild(string path) =>
        Path.GetFullPath(path).StartsWith(BuildRoot + Path.DirectorySeparatorChar, StringComparison.OrdinalIgnoreCase);
    // Installationsort der MSI ab 1.3; bis zum Update der Betreiberinstallation der bisherige benutzerbezogene Ort.
    internal static string InstalledProgram
    {
        get
        {
            var current = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles), "Solvex", "Musikredaktion");
            var previous = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "Programs", "MischWerk Musikredaktion");
            return Directory.Exists(current) || !Directory.Exists(previous) ? current : previous;
        }
    }
}
