using System.Diagnostics;
using System.IO;
using System.Security.Cryptography;
using System.Text.Json;
using MischWerk.Musikredaktion.Models;
using MischWerk.Musikredaktion.Services;

using static MischWerk.Musikredaktion.Services.FirestoreMusicCodec;

// Messung mit einem repräsentativen synthetischen Katalog: 3.500 Titel mit Tag-Hüllen in
// der Größenordnung des produktiven Durchschnitts (rund 6,4 KB je Firestore-Dokument).
// Gemessen werden gehaltener verwalteter Speicher, Laufzeit, Dateigröße und Cloudabfragen.
internal static partial class Program
{
    static void SeedSyntheticCatalog(PreviewBackend backend, int count, int prefixBytes = 4200)
    {
        var random = new Random(4711);
        for (int index = 0; index < count; index++)
        {
            byte[] prefix = new byte[prefixBytes]; random.NextBytes(prefix);
            string hash = Convert.ToHexString(SHA256.HashData(BitConverter.GetBytes(index))).ToLowerInvariant();
            string fileHash = Convert.ToHexString(SHA256.HashData(BitConverter.GetBytes(-index - 1))).ToLowerInvariant();
            var metadata = new SharedAudioMetadata(1, hash, fileHash, 8_000_000 + index, Convert.ToBase64String(prefix), "", null);
            string id = Convert.ToHexString(SHA256.HashData(BitConverter.GetBytes(index * 7 + 3))).ToLowerInvariant();
            backend.Put("musikredaktion_catalog/" + id, new Dictionary<string, object>
            {
                ["title"] = new { stringValue = $"Messtitel {index:0000}" }, ["artist"] = new { stringValue = "Synthetischer Interpret" },
                ["storageLocation"] = new { stringValue = "musicLibrary" },
                ["downloadObject"] = new { stringValue = $"musikredaktion_downloads/{id}/{fileHash}" },
                ["downloadSha256"] = new { stringValue = fileHash }, ["downloadFileName"] = new { stringValue = $"Messtitel {index:0000}.mp3" },
                ["downloadSize"] = new { integerValue = (8_000_000 + index).ToString(System.Globalization.CultureInfo.InvariantCulture) },
                ["audioMetadata"] = new { stringValue = metadata.Serialize() }, ["removed"] = new { booleanValue = false },
                ["addedAt"] = new { timestampValue = DateTime.UtcNow.AddDays(-30).ToString("O") },
                ["updatedAt"] = new { timestampValue = DateTime.UtcNow.AddDays(-30).AddMinutes(index).ToString("O") },
            });
        }
    }

    static long Retained(Func<object> build, out object kept)
    {
        GC.Collect(); GC.WaitForPendingFinalizers(); GC.Collect();
        long before = GC.GetTotalMemory(true);
        kept = build();
        GC.Collect(); GC.WaitForPendingFinalizers(); GC.Collect();
        return GC.GetTotalMemory(true) - before;
    }

    static async Task CatalogMemoryAuditAsync()
    {
        const int count = 3500;
        string root = Path.Combine(_root, "Katalogmessung");
        var backend = new PreviewBackend();
        SeedSyntheticCatalog(backend, count);
        long bytes = backend.Documents.Where(pair => pair.Key.StartsWith("musikredaktion_catalog/", StringComparison.Ordinal))
            .Sum(pair => (long)pair.Value.GetRawText().Length);
        using var repository = backend.Repository("requester", Path.Combine(root, "Profil"));
        var client = repository.CloudClient;

        // Bisher 1.1: Anzeige hielt alle Einträge mit Tag-Hülle; die Zwischenlösung zusätzlich alle Rohdokumente.
        var watch = Stopwatch.StartNew();
        var raw = await client.LoadCatalogDocumentsAsync(CancellationToken.None);
        long fullLoadMs = watch.ElapsedMilliseconds;
        long fullEntries = Retained(() => raw.Select(ParseCatalogEntry).OfType<MusicEntry>().ToList(), out var keptFull);
        long rawDocuments = Retained(() => raw.Select(document => { using var copy = JsonDocument.Parse(document.GetRawText()); return copy.RootElement.Clone(); }).ToList(), out var keptRaw);
        GC.KeepAlive(keptFull); GC.KeepAlive(keptRaw); raw = null!; keptFull = null!; keptRaw = null!;

        // SQLite: lokaler Katalog auf der Festplatte, im Arbeitsspeicher nur schlanke Einträge.
        watch.Restart();
        var snapshot = await client.CatalogDocumentsAsync(false, CancellationToken.None);
        long startupMs = watch.ElapsedMilliseconds;
        long lightEntries = Retained(() => client.Catalog.LocalStore.LightDocuments().Select(ParseCatalogEntry).OfType<MusicEntry>().ToList(), out var keptLight);
        var light = (List<MusicEntry>)keptLight;
        watch.Restart();
        int hits = light.Count(entry => entry.Title.Contains("12", StringComparison.CurrentCultureIgnoreCase) || entry.Artist.Contains("12", StringComparison.CurrentCultureIgnoreCase));
        long searchMicro = watch.Elapsed.Ticks / 10;
        long database = Directory.GetFiles(Path.Combine(root, "Profil"), "musikkatalog-*").Sum(file => new FileInfo(file).Length);

        // Neustart ohne und mit Offline-Änderungen: Änderungsabfrage und Zählprüfung statt vollständiger Abfrage.
        int changes = backend.ChangeQueries, counts = backend.CountQueries, pages = backend.CatalogReads;
        var unchanged = await client.CatalogDocumentsAsync(false, CancellationToken.None);
        int quietChanges = backend.ChangeQueries - changes, quietCounts = backend.CountQueries - counts, quietPages = backend.CatalogReads - pages;
        foreach (var entry in light.Take(20)) RewriteCatalogDocument(backend, entry.DocumentId);
        var before = client.Counters.Read();
        watch.Restart();
        await client.CatalogDocumentsAsync(false, CancellationToken.None);
        long deltaMs = watch.ElapsedMilliseconds;
        var after = client.Counters.Read();

        Console.WriteLine($"Katalogmessung mit {count} synthetischen Titeln, {bytes / 1024.0 / count:0.0} KB je Dokument, {bytes / 1048576.0:0.0} MB gesamt:");
        Console.WriteLine($"  Arbeitsspeicher Anzeige bisher (Einträge mit Tag-Hülle): {fullEntries / 1048576.0:0.0} MB");
        Console.WriteLine($"  Arbeitsspeicher Zwischenlösung zusätzlich (Rohdokumente): {rawDocuments / 1048576.0:0.0} MB");
        Console.WriteLine($"  Arbeitsspeicher SQLite-Lösung (schlanke Einträge): {lightEntries / 1048576.0:0.0} MB");
        Console.WriteLine($"  Vollständige Abfrage inkl. Speichern in SQLite: {fullLoadMs} ms; Start aus lokalem Katalog: {startupMs} ms; Neustart mit 20 Änderungen: {deltaMs} ms");
        Console.WriteLine($"  Suche über alle Titel im Arbeitsspeicher: {searchMicro} µs ({hits} Treffer); SQLite-Datei: {database / 1048576.0:0.0} MB");
        Console.WriteLine($"  Neustart ohne Änderung: {quietChanges} Änderungsabfrage, {quietCounts} Zählung, {quietPages} Listenseiten");
        Console.WriteLine($"  Neustart mit 20 Änderungen: {after.Changed - before.Changed} gelesene geänderte Dokumente, {after.FullLoads - before.FullLoads} vollständige Abfragen");
        Check(lightEntries * 4 < fullEntries && snapshot.Documents.Count == count && unchanged.Mode == CatalogReadMode.Changes
            && after.FullLoads == before.FullLoads && after.Changed - before.Changed is >= 20 and < 40 && backend.CatalogReads == pages,
            "Der lokale Katalog hält höchstens ein Viertel des bisherigen Arbeitsspeichers und liest nach einem Neustart nur geänderte Dokumente");
        GC.KeepAlive(light);
    }
}
