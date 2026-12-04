using System.Diagnostics;
using System.IO;
using System.Text.Json;
using System.Windows.Controls;
using MischWerk.Musikredaktion;
using MischWerk.Musikredaktion.Models;
using MischWerk.Musikredaktion.Services;

using static MischWerk.Musikredaktion.Services.FirestoreMusicCodec;

// Gesamtspeicher und Bedienlast des tatsächlichen Hauptfensters mit synthetischen Katalogen.
// Gemessen wird im Prüfprozess (gleiche Programmbibliotheken plus Prüfcode), nicht in einer
// installierten Musikredaktion; Werte sind deshalb Näherungen des Programmprozesses.
internal static partial class Program
{
    static List<MusicEntry> SyntheticEntries(int count, int prefixBytes, bool light)
    {
        var backend = new PreviewBackend();
        SeedSyntheticCatalog(backend, count, prefixBytes);
        return backend.Documents.Where(pair => pair.Key.StartsWith("musikredaktion_catalog/", StringComparison.Ordinal))
            .Select(pair => light ? JsonDocument.Parse(MusicCatalogStore.Light(pair.Value)).RootElement.Clone() : pair.Value)
            .Select(ParseCatalogEntry).OfType<MusicEntry>().ToList();
    }

    static (double Managed, double Private, double WorkingSet) ProcessMemory()
    {
        GC.Collect(); GC.WaitForPendingFinalizers(); GC.Collect();
        using var process = Process.GetCurrentProcess();
        process.Refresh();
        return (GC.GetTotalMemory(true) / 1048576.0, process.PrivateMemorySize64 / 1048576.0, process.WorkingSet64 / 1048576.0);
    }

    static void ProcessMemoryAudit()
    {
        var backend = new PreviewBackend();
        string root = Path.Combine(_root, "Gesamtspeicher");
        var window = PreviewWindow(backend, "future", root);
        ShowOffscreen(window);
        PumpUntil(() => window.IsLoaded && window.MusicSync.IsBusy is false, "Die Messansicht lädt nicht.");
        Click(window, "InventoryNavButton"); window.UpdateLayout(); MusicQuietPeriod(1);
        var host = (IMusicSyncHost)window;
        var idle = ProcessMemory();
        Console.WriteLine($"Prozess ohne Katalog (Hauptfenster, Musikbestand): verwaltet {idle.Managed:0.0} MB, privat {idle.Private:0.0} MB, Arbeitssatz {idle.WorkingSet:0.0} MB");

        void Measure(string label, Func<List<MusicEntry>> build)
        {
            var before = ProcessMemory();
            var entries = build();
            var cpu = Process.GetCurrentProcess().TotalProcessorTime; var watch = Stopwatch.StartNew();
            host.ReplaceCatalog(entries); window.UpdateLayout(); entries = null!;
            long replaceMs = watch.ElapsedMilliseconds;
            var search = Control<TextBox>(window, "SearchInput");
            watch.Restart(); search.Text = "12"; window.UpdateLayout(); long searchMs = watch.ElapsedMilliseconds;
            search.Text = ""; window.UpdateLayout();
            double cpuMs = (Process.GetCurrentProcess().TotalProcessorTime - cpu).TotalMilliseconds;
            var after = ProcessMemory();
            Console.WriteLine($"{label}: verwaltet +{after.Managed - before.Managed:0.0} MB (gesamt {after.Managed:0.0} MB), privat {after.Private:0.0} MB, Arbeitssatz {after.WorkingSet:0.0} MB; "
                + $"Übernahme in die Anzeige {replaceMs} ms, Suche {searchMs} ms, CPU-Zeit {cpuMs:0} ms");
            host.ReplaceCatalog([]); window.UpdateLayout();
        }

        Measure("3.500 Titel wie Version 1.1 (mit Tag-Hülle)", () => SyntheticEntries(3500, 4200, light: false));
        Measure("3.500 Titel schlank (Version 1.2)", () => SyntheticEntries(3500, 4200, light: true));
        Measure("35.000 Titel schlank (zehnfacher Bestand)", () => SyntheticEntries(35000, 16, light: true));
        var empty = ProcessMemory();
        Console.WriteLine($"Nach dem Leeren: verwaltet {empty.Managed:0.0} MB, privat {empty.Private:0.0} MB");
        window.Close();
    }
}
