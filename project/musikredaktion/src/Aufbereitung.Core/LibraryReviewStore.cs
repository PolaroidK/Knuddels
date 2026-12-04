using System.Text.Json;
using System.Text.Json.Serialization;

namespace Aufbereitung;

public sealed record LibraryReviewEntry(int Id, string RelativePath, string Title = "", string Artist = "", string Genre = "", int? Year = null,
    string Status = "Wartet", string FileHash = "", string RecordingId = "", bool NamesVerified = false, bool GenreVerified = false,
    bool YearVerified = false, bool Changed = false, int Attempts = 0, string[]? GenreProposal = null, int? YearProposal = null,
    bool SourceUnavailable = false, bool MetadataConfirmed = false)
{
    [JsonIgnore] public bool FullyVerified => NamesVerified && GenreVerified && YearVerified;
    [JsonIgnore] public bool Confirmed => MetadataConfirmed || FullyVerified;
    [JsonIgnore] public bool NeedsSourceRetry => SourceUnavailable && !Confirmed && Attempts < 3;
    public string Evidence => MetadataConfirmed && !FullyVerified ? "Gespeicherte Bestätigung übernommen. Keine erneute Recherche erforderlich." : "Genre: " + (GenreVerified ? "neu belegt" : GenreProposal is { Length: > 0 } ? "abweichender Vorschlag „" + string.Join("; ", GenreProposal) + "“"
            : string.IsNullOrWhiteSpace(Genre) ? "fehlt" : "vorhanden, nicht neu belegt")
        + " · Jahr: " + (YearVerified ? "neu belegt" : YearProposal is { } year ? "abweichender Vorschlag " + year : Year is null ? "fehlt" : "vorhanden, nicht neu belegt")
        + (SourceUnavailable && !FullyVerified ? " · Recherche teilweise nicht verfügbar" : "");

    // Auch ältere Laufstände werden anhand ihrer Feldbelege eingeordnet.
    // Ein fehlgeschlagener zusätzlicher Suchweg entwertet keinen Erfolg.
    internal LibraryReviewEntry NormalizeResult()
    {
        if (Confirmed) return this with { Status = Changed ? "Korrigiert" : "Geprüft", SourceUnavailable = false };
        bool unavailable = SourceUnavailable || Status == "Quelle pausiert";
        if (Status is "Wartet" or "Recherche läuft" or "Datei belegt · erneut versuchen" || Status.StartsWith("Nicht abgeschlossen", StringComparison.Ordinal))
            return this with { SourceUnavailable = unavailable };
        string result = !NamesVerified ? unavailable ? "Recherche pausiert" : "Zuordnung prüfen"
            : !GenreVerified && !YearVerified ? "Genre und Jahr prüfen"
            : !GenreVerified ? "Genre prüfen" : "Jahr prüfen";
        return this with { Status = result, SourceUnavailable = unavailable };
    }
}
internal sealed record LibraryReviewRun(int Schema, string Root, DateTime StartedUtc, bool Paused, LibraryReviewEntry[] Entries, long Generation = 0);
internal sealed record LibraryReviewUpdate(long Generation, LibraryReviewEntry Entry);

// Ein Startsnapshot und kleine Ergebnisse im Journal: kein vollständiges
// Neuschreiben des gesamten Bibliotheksstands nach jedem einzelnen Titel.
internal sealed class LibraryReviewStore(string path)
{
    long generation;
    internal LibraryReviewRun? Load()
    {
        if (!File.Exists(path)) return null;
        LibraryReviewRun run;
        try
        {
            run = JsonSerializer.Deserialize<LibraryReviewRun>(File.ReadAllText(path)) ?? throw new InvalidDataException("Der Prüflauf fehlt.");
            generation = run.Generation;
            if (run.Schema != 1 || !Path.IsPathFullyQualified(run.Root) || run.Entries.Length > 100000
                || run.Entries.Select(entry => entry.Id).Distinct().Count() != run.Entries.Length) throw new InvalidDataException("Der gespeicherte Prüflauf ist ungültig.");
            var entries = run.Entries.ToDictionary(entry => entry.Id);
            if (File.Exists(path + ".journal")) foreach (string line in File.ReadLines(path + ".journal"))
                try
                {
                    var update = JsonSerializer.Deserialize<LibraryReviewUpdate>(line);
                    if (update is { Entry: { } entry } && update.Generation == generation && entries.ContainsKey(entry.Id)) entries[entry.Id] = entry;
                }
                catch (JsonException) { /* Ein unvollständiges letztes Ergebnis bleibt offen. */ }
            return run with { Entries = entries.Values.OrderBy(entry => entry.Id).ToArray() };
        }
        catch (JsonException error) { throw new InvalidDataException("Der Laufstand der Bibliotheksprüfung ist beschädigt. Musikdateien bleiben erhalten.", error); }
    }
    internal void Save(LibraryReviewRun run)
    {
        generation = Math.Max(generation + 1, DateTime.UtcNow.Ticks);
        AtomicFileStore.WriteJson(path, run with { Generation = generation });
        if (File.Exists(path + ".journal")) File.Delete(path + ".journal");
    }
    internal void Append(LibraryReviewEntry entry) => AtomicFileStore.AppendJsonLine(path + ".journal", new LibraryReviewUpdate(generation, entry));
}
