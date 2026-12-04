using static MischWerk.Musikredaktion.Services.FirebaseAudioStorage;
using System.IO;
using System.Net;
using System.Net.Http;
using System.Text.Json;
using System.Text.RegularExpressions;
using MischWerk.Musikredaktion.Models;

using static MischWerk.Musikredaktion.Services.FirestoreMusicCodec;

namespace MischWerk.Musikredaktion.Services;

// Gemeinsame Entfernung durch die Bibliotheksleitung und Aufräumen entfernter Storage-Fassungen.

internal sealed partial class FirebaseMusicCloudClient
{
    public async Task<bool> MarkRemovedAsync(string id, string? expectedVersion, CancellationToken ct)
    {
        string url = DatabaseDocumentsUrl() + "/" + CatalogCollection + "/" + Uri.EscapeDataString(id);
        Counters.TargetedRead();
        using var response = await SendAuthenticatedAsync(HttpMethod.Get, url, null, ct);
        string json = await response.Content.ReadAsStringAsync(ct);
        EnsureSuccess(response.StatusCode, json, "Der zu entfernende Titel konnte nicht erneut geprüft werden.");
        using var document = JsonDocument.Parse(json);
        if (!TryGetFields(document.RootElement, out var current) || !document.RootElement.TryGetProperty("updateTime", out var version))
            throw new InvalidDataException("Der zu entfernende Titel hat keine gültige Cloud-Fassung.");
        if (expectedVersion is not null && version.GetString() != expectedVersion)
            throw new IOException("Der zu entfernende Titel wurde inzwischen von einem anderen Konto geändert. Bitte erneut synchronisieren.");
        return await SendSharedMusicWriteAsync(new { operation = "remove", documentId = id, expectedUpdateTime = version.GetString() }, id, ct);
    }

    public async Task DeleteRemovedAudioAsync(MusicEntry entry, CancellationToken ct)
    {
        if (!entry.IsRemoved || !Regex.IsMatch(entry.DocumentId, "^[A-Za-z0-9_-]{1,128}$"))
            throw new InvalidDataException("Die entfernte Musikdatei hat eine ungültige Zuordnung.");
        string prefix = "musikredaktion_downloads/" + entry.DocumentId + "/";
        string? page = null;
        do
        {
            string url = $"https://firebasestorage.googleapis.com/v0/b/{Uri.EscapeDataString(options.ResolvedStorageBucket)}/o?prefix={Uri.EscapeDataString(prefix)}&maxResults=1000";
            if (page is not null) url += "&pageToken=" + Uri.EscapeDataString(page);
            Counters.StorageListing();
            using var response = await SendAuthenticatedAsync(HttpMethod.Get, url, null, ct);
            string json = await response.Content.ReadAsStringAsync(ct);
            EnsureStorageSuccess(response.StatusCode, json, "Die entfernten Cloud-Fassungen konnten nicht aufgeräumt werden.");
            using var document = JsonDocument.Parse(json);
            if (document.RootElement.TryGetProperty("items", out var items))
                foreach (var item in items.EnumerateArray())
                {
                    string name = item.GetProperty("name").GetString() ?? "";
                    if (!name.StartsWith(prefix, StringComparison.Ordinal) || !Regex.IsMatch(name[prefix.Length..], "^[a-f0-9]{64}$"))
                        throw new InvalidDataException("Eine Cloud-Fassung liegt außerhalb des zu entfernenden Titels.");
                    await DeleteAudioAsync(name, ct);
                }
            page = document.RootElement.TryGetProperty("nextPageToken", out var next) ? next.GetString() : null;
        } while (!string.IsNullOrEmpty(page));
    }

}
