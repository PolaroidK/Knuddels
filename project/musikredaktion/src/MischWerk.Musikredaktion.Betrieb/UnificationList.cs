using System.IO;
using System.Text;
using Aufbereitung;

internal static partial class Program
{
    // Liest persönliche Musik ausschließlich; Bearbeitungsstände kommen aus einer Kopie.
    static async Task UnificationListAsync(string[] args)
    {
        string music = Path.GetFullPath(Argument(args, "--musik")), data = Path.GetFullPath(Argument(args, "--daten")), target = Path.GetFullPath(Argument(args, "--ziel"));
        if (new[] { AppPaths.ProductDataRoot, AppPaths.LegacyProductDataRoot }.Any(personal =>
                (data + Path.DirectorySeparatorChar).StartsWith(personal + Path.DirectorySeparatorChar, StringComparison.OrdinalIgnoreCase)))
            throw new ArgumentException("--daten muss eine Kopie sein.");
        AppPaths.UseDataRoot(data);
        using var research = new SongResearch(DiscogsIndex.Current);
        var files = args.Contains("--nur") ? File.ReadAllLines(Argument(args, "--nur")).Select(line => Path.Combine(music, line)).ToArray()
            : Directory.GetFiles(music, "*.mp3", SearchOption.AllDirectories).Where(path => !AppPaths.IsWorkingFile(path)).ToArray();
        using var run = new MetadataUnification(music, data, "Liste", args.Contains("--ohne-netz")
            ? (tracks, _) => Task.FromResult(tracks.Select(track => new SongEvidence { Discogs = DiscogsIndex.Current?.Genres(track.Title, track.Artist) ?? [] }).ToArray()) : research.Research, DiscogsIndex.Current);
        run.Start(files);
        while (run.Running)
        {
            await Task.Delay(TimeSpan.FromSeconds(args.Contains("--ohne-netz") ? 2 : 30));
            File.WriteAllText(target, MetadataUnification.Table(run.Entries), new UTF8Encoding(true));
            Console.WriteLine($"{DateTime.Now:HH:mm} {run.Status}");
        }
        File.WriteAllText(target, MetadataUnification.Table(run.Entries), new UTF8Encoding(true));
        Console.WriteLine(run.Status);
    }
}
