using System.IO;
using System.Text.Json;

namespace MischWerk.Musikredaktion.Services;

internal sealed record SharedMusicSyncJournalData(int Schema = 1, bool Suspended = false, bool RestoreMissing = false,
    bool VerifyContent = false, string[]? DownloadIds = null, SharedMusicSyncIssue[]? Issues = null,
    string[]? RetryKeys = null);

// Konto und Musikordner besitzen eine eigene Bedien- und Fehlerübersicht.
// Manifest, Musik, Ordnereinstellungen und Anmeldung werden hier nicht geschrieben.
internal sealed class SharedMusicSyncJournal(string path)
{
    readonly SemaphoreSlim writeGate = new(1, 1);
    bool preserveUnreadable;
    internal async Task<SharedMusicSyncJournalData> LoadAsync(CancellationToken ct)
    {
        if (!File.Exists(path)) return new();
        try
        {
            if (new FileInfo(path).Length > 32L * 1024 * 1024) throw new JsonException();
            var data = JsonSerializer.Deserialize<SharedMusicSyncJournalData>(await File.ReadAllTextAsync(path, ct))
                ?? throw new JsonException();
            if (data.Schema != 1 || data.DownloadIds?.Length > 50000 || data.Issues?.Length > 50000 || data.RetryKeys?.Length > 50000
                || data.Issues?.Any(issue => issue is null || string.IsNullOrWhiteSpace(issue.Key)
                    || issue.Title is null || issue.Message is null || issue.Message.Length > 16384 || issue.RelativePath is null) == true)
                throw new JsonException();
            foreach (var issue in data.Issues ?? [])
                if (issue.RelativePath.Length > 0) _ = MusicFileAccess.NormalizeRelativeFileName(issue.RelativePath);
            return data;
        }
        catch (Exception ex) when (ex is JsonException or InvalidDataException)
        {
            preserveUnreadable = true;
            return new(Suspended: true, Issues: [new("journal", "", "Abgleichübersicht", "",
                "Die gespeicherte Abgleichübersicht ist nicht lesbar. Der Cloudabgleich wurde angehalten. Fortsetzen baut die Übersicht neu auf; die unlesbare Datei bleibt erhalten. Musik, Anmeldung und Einstellungen bleiben unverändert.", false, false)]);
        }
    }
    internal async Task SaveAsync(SharedMusicSyncJournalData data, CancellationToken ct)
    {
        await writeGate.WaitAsync(ct);
        try
        {
            await Task.Run(() =>
            {
                if (preserveUnreadable)
                { File.Copy(path, path + ".unlesbar-" + Guid.NewGuid().ToString("N"), false); preserveUnreadable = false; }
                Aufbereitung.AtomicFileStore.WriteJson(path, data, ct);
            }, ct);
        }
        finally { writeGate.Release(); }
    }
}
