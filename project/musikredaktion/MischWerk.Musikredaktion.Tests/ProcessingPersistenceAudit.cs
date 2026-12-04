using System.IO;
using System.Text.Json;
using Aufbereitung;

internal static partial class Program
{
    static async Task ProcessingPersistenceAuditAsync()
    {
        string root = Path.Combine(_root, "Dauerhafter-Bearbeitungsstand");
        await Task.Run(() =>
        {
            var cache = ProcessingCache.Load(root);
            var stamps = Enumerable.Range(1, 1100).Select(index => new ProcessingStamp(index.ToString("X64"),
                "Prüftitel " + index, "Prüfkünstler", ["House"], 180, 44100, 2,
                ProcessingStamp.CurrentCleanRevision, ProcessingStamp.CurrentGainRevision,
                ConfirmedRecording: new("Prüftitel " + index, "Prüfkünstler", 180, "synthetisch-" + index, 100)
                { Genres = ["House"], MetadataSources = ["Synthetischer Katalog"] }, MetadataReviewed: true)).ToArray();
            foreach (var stamp in stamps) cache.Remember(stamp);
            cache.Save();
            long written = AtomicFileStore.BytesWritten;
            var reloaded = ProcessingCache.Load(root);
            using (var lockedJournal = new FileStream(Path.Combine(root, "Bibliothek.journal"), FileMode.Open, FileAccess.Read, FileShare.None))
            {
                foreach (var stamp in stamps)
                    reloaded.Remember(JsonSerializer.Deserialize<ProcessingStamp>(JsonSerializer.Serialize(stamp))!);
                reloaded.Save();
            }
            Check(AtomicFileStore.BytesWritten == written,
                "1.100 unveränderte, aus JSON neu geladene Bearbeitungsstände erzeugen auch bei gesperrtem Journal keinerlei Schreibzugriff");
            var changed = stamps[0] with { ConfirmedRecording = stamps[0].ConfirmedRecording! with { MetadataSources = ["Neuer synthetischer Beleg"] } };
            reloaded.Remember(changed); reloaded.Save();
            Check(ProcessingCache.Load(root).Find(changed.Hash)!.ConfirmedRecording!.MetadataSources.SequenceEqual(["Neuer synthetischer Beleg"]),
                "Ein tatsächlich geänderter eingebetteter Recherchebeleg wird weiterhin dauerhaft gespeichert");
            reloaded.Remember(changed with { GainRevision = 0 });
            Check(reloaded.Find(changed.Hash)!.GainRevision == ProcessingStamp.CurrentGainRevision,
                "Das Auslassen unveränderter Schreibvorgänge erhält bereits angewendeten Gain");

            string failedRoot = Path.Combine(root, "Schreibfehler");
            Directory.CreateDirectory(Path.Combine(failedRoot, "Bibliothek.journal"));
            var failed = ProcessingCache.Load(failedRoot);
            bool rejected = false;
            try { failed.Remember(stamps[0]); } catch (IOException) { rejected = true; }
            Check(rejected && failed.Find(stamps[0].Hash) is null,
                "Ein fehlgeschlagener Journalschreibvorgang wird nicht als bestätigter Bearbeitungsstand ausgegeben");
            Directory.Move(Path.Combine(failedRoot, "Bibliothek.journal"), Path.Combine(failedRoot, "Aufgehobene-Prüfsperre"));
            failed.Remember(stamps[0]);
            Check(ProcessingCache.Load(failedRoot).Find(stamps[0].Hash)?.MetadataReviewed == true,
                "Erneutes Speichern nach einem Fehler schreibt denselben Stand tatsächlich und übersteht das Neuladen aus dem Journal");
        });
    }
}
