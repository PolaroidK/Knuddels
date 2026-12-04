namespace Aufbereitung;

public sealed partial class LibraryReviewQueue
{
    readonly SemaphoreSlim inventoryGate = new(1, 1);
    public IReadOnlySet<string> KnownPaths => entries.Values.Select(entry => Path.GetFullPath(Path.Combine(root, entry.RelativePath))).ToHashSet(StringComparer.OrdinalIgnoreCase);

    static LibraryReviewEntry ConfirmedEntry(LibraryReviewEntry entry, Track track) => entry with
    {
        Title = track.Title, Artist = track.Artist, Genre = track.Genre, Year = track.YearSelection,
        FileHash = track.OriginalHash, MetadataConfirmed = true, SourceUnavailable = false,
        NamesVerified = entry.NamesVerified && entry.Title == track.Title && entry.Artist == track.Artist,
        GenreVerified = entry.GenreVerified && entry.Genre == track.Genre,
        YearVerified = entry.YearVerified && entry.Year == track.YearSelection,
        Status = "Geprüft"
    };

    // Bereits importierte gemeinsame Bestätigungen benötigen weder einen
    // erneuten Dateiscan noch eine Anfrage an eine Recherchequelle.
    public void RefreshKnownConfirmations()
    {
        bool changed = false;
        foreach (var entry in Entries.Where(entry => !entry.Confirmed && entry.FileHash.Length == 64))
            if (ProcessingCache.Current.Find(entry.FileHash)?.MetadataReviewed == true)
            { Update(entry with { MetadataConfirmed = true }, notify: false); changed = true; }
        if (changed) Changed?.Invoke();
    }

    public async Task RefreshFilesAsync(IEnumerable<string> paths, bool removeMissing = false)
    {
        await inventoryGate.WaitAsync(lifetime.Token).ConfigureAwait(false);
        try
        {
            await Task.Run(() =>
            {
                var byPath = entries.Values.ToDictionary(entry => entry.RelativePath, StringComparer.OrdinalIgnoreCase);
                int nextId = entries.Keys.DefaultIfEmpty(-1).Max() + 1;
                foreach (string path in paths.Select(Path.GetFullPath).Distinct(StringComparer.OrdinalIgnoreCase))
                {
                    lifetime.Token.ThrowIfCancellationRequested();
                    if (AppPaths.IsWorkingFile(path)) continue;
                    string relative = Path.GetRelativePath(root, path); SafePath(relative);
                    if (!File.Exists(path)) continue;
                    byPath.TryGetValue(relative, out var previous);
                    var entry = previous ?? new LibraryReviewEntry(nextId++, relative, Path.GetFileNameWithoutExtension(path));
                    var track = Cleaner.Read(path, requireGain: true, requireRename: true, token: lifetime.Token);
                    if (PreparationConfirmation.TryConfirmCompleted(track)) FileChanged?.Invoke(path);
                    if (track.Failed || track.TransientFailure)
                    { if (previous is null) Update(entry, refreshFile: true, notify: false); continue; }
                    LibraryReviewEntry updated;
                    if (track.MetadataReviewed) updated = ConfirmedEntry(entry, track);
                    else if (entry.FileHash.Length == 0 || entry.FileHash.Equals(track.OriginalHash, StringComparison.OrdinalIgnoreCase))
                        updated = entry with { Title = track.Title, Artist = track.Artist, Genre = track.Genre, Year = track.YearSelection, FileHash = track.OriginalHash };
                    else updated = new(entry.Id, relative, track.Title, track.Artist, track.Genre, track.YearSelection, FileHash: track.OriginalHash);
                    if (previous is null || updated != previous) Update(updated, refreshFile: true, notify: false);
                    byPath[relative] = updated;
                }
                if (removeMissing) foreach (var entry in Entries)
                    if (!File.Exists(SafePath(entry.RelativePath))) entries.TryRemove(entry.Id, out _);
                RefreshKnownConfirmations(); Save();
            }, lifetime.Token).ConfigureAwait(false);
        }
        finally { inventoryGate.Release(); }
        Changed?.Invoke();
    }
}
