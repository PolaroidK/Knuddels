using System.Globalization;
using System.IO;
using System.Text;

namespace MischWerk.Musikredaktion.Services;

/// <summary>Kostenrelevante Cloudzugriffe eines Musikabgleichs. Enthält keine Titel, Konten oder Pfade.</summary>
public sealed record SharedMusicSyncMetrics(int CatalogDocuments, int FullCatalogLoads, int ListedDocuments, int CatalogPages,
    int ChangeQueries, int ChangedDocuments, int CountQueries, int TargetedReads, int EnvelopeLoads, int StorageListings, string Mode)
{
    internal string Describe() => string.Create(CultureInfo.InvariantCulture,
        $"modus={Mode} katalog={CatalogDocuments} vollabfragen={FullCatalogLoads} gelistet={ListedDocuments} seiten={CatalogPages} aenderungsabfragen={ChangeQueries} geaendert={ChangedDocuments} zaehlungen={CountQueries} einzeln={TargetedReads} huellen={EnvelopeLoads} storage-listen={StorageListings}");
}

// Laufende Zähler des Cloudzugriffs. Abgleiche laufen nacheinander; ein Lauf liest
// seine Werte als Differenz zweier Stände.
internal sealed class SharedMusicCloudCounters
{
    int _fullLoads, _listed, _pages, _targeted, _storageListings, _changeQueries, _changed, _counts, _envelopes;

    internal void FullLoad(int documents, int pages)
    { Interlocked.Increment(ref _fullLoads); Interlocked.Add(ref _listed, documents); Interlocked.Add(ref _pages, pages); }
    internal void TargetedRead() => Interlocked.Increment(ref _targeted);
    internal void StorageListing() => Interlocked.Increment(ref _storageListings);
    internal void ChangeQuery(int documents) { Interlocked.Increment(ref _changeQueries); Interlocked.Add(ref _changed, documents); }
    internal void CountQuery() => Interlocked.Increment(ref _counts);
    internal void EnvelopeLoad() => Interlocked.Increment(ref _envelopes);

    internal sealed record Snapshot(int FullLoads, int Listed, int Pages, int Targeted, int StorageListings, int ChangeQueries, int Changed, int Counts, int Envelopes);

    internal Snapshot Read() => new(Volatile.Read(ref _fullLoads), Volatile.Read(ref _listed), Volatile.Read(ref _pages), Volatile.Read(ref _targeted),
        Volatile.Read(ref _storageListings), Volatile.Read(ref _changeQueries), Volatile.Read(ref _changed), Volatile.Read(ref _counts), Volatile.Read(ref _envelopes));
}

// Begrenztes lokales Messprotokoll für den Vergleich vor und nach Änderungen.
// Eine Zeile je Abgleich mit Zeit und Zählerständen, höchstens MaximumLines Zeilen.
internal static class SharedMusicMetricsLog
{
    internal const int MaximumLines = 1000;
    internal const string FileName = "abgleich-messwerte.log";
    static readonly object Gate = new();

    internal static void Append(string directory, SharedMusicSyncMetrics metrics)
    {
        try
        {
            lock (Gate)
            {
                Directory.CreateDirectory(directory);
                string path = Path.Combine(directory, FileName), temporary = path + ".tmp";
                var lines = File.Exists(path) ? File.ReadAllLines(path, Encoding.UTF8).ToList() : [];
                lines.Add(DateTimeOffset.UtcNow.ToString("yyyy-MM-ddTHH:mm:ssZ", CultureInfo.InvariantCulture) + " " + metrics.Describe());
                if (lines.Count > MaximumLines) lines.RemoveRange(0, lines.Count - MaximumLines);
                File.WriteAllLines(temporary, lines, Encoding.UTF8); File.Move(temporary, path, true);
            }
        }
        // Ein Messprotokoll darf den Musikabgleich nie stören.
        catch (Exception ex) when (ex is IOException or UnauthorizedAccessException) { }
    }
}
