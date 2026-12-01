using System.IO;
using System.Net;
using System.Net.Http;
using System.Text.Json;
using MischWerk.MusikSchnitt.Ramp;
using MischWerk.Musikredaktion.Models;
using static MischWerk.Musikredaktion.Services.FirestoreMusicCodec;

namespace MischWerk.Musikredaktion.Services;

// Gemeinsame Schreibvorgänge ausschließlich über den geschützten Musikdienst syncSharedMusic.

internal sealed partial class FirebaseMusicCloudClient
{
    async Task<bool> SendSharedMusicWriteAsync(object body, string id, CancellationToken ct, Action<JsonElement>? confirmed = null)
    {
        string url = $"https://europe-west3-{options.ProjectId}.cloudfunctions.net/syncSharedMusic";
        using var response = await SendAuthenticatedAsync(HttpMethod.Post, url, body, ct);
        string json = await response.Content.ReadAsStringAsync(ct);
        JsonDocument parsed;
        try { parsed = JsonDocument.Parse(json); }
        catch (JsonException) { throw new InvalidDataException("Der Musikdienst hat keine gültige Bestätigung geliefert. Die lokale Bearbeitung bleibt erhalten."); }
        using var result = parsed;
        if (result.RootElement.ValueKind != JsonValueKind.Object)
            throw new InvalidDataException("Der Musikdienst hat keine gültige Bestätigung geliefert. Die lokale Bearbeitung bleibt erhalten.");
        if (!response.IsSuccessStatusCode)
        {
            string code = result.RootElement.TryGetProperty("error", out var error) && error.ValueKind == JsonValueKind.Object
                && error.TryGetProperty("code", out var value) && value.ValueKind == JsonValueKind.String ? value.GetString() ?? "" : "";
            // Eine absichtlich fehlende gemeinsame Freigabe ist kein lokaler Arbeitsfehler.
            if (response.StatusCode == HttpStatusCode.Forbidden && code == "permission_denied") return false;
            // Nur bekannte fachliche Antworten unterscheiden, keine fremden Rohtexte anzeigen.
            string message = result.RootElement.TryGetProperty("error", out var detail) && detail.ValueKind == JsonValueKind.Object
                && detail.TryGetProperty("message", out var messageValue) && messageValue.ValueKind == JsonValueKind.String
                    ? messageValue.GetString() ?? "" : "";
            if (response.StatusCode == HttpStatusCode.Conflict)
                throw new FirebaseWriteException(code switch
                {
                    "audio_changed" => "Die Audiospur wurde inzwischen geändert. Die lokale Bearbeitung bleibt erhalten.",
                    "audio_unavailable" => message switch
                    {
                        "Die gemeinsame Audiodatei ist noch nicht verfügbar." => "Der Musikdienst kann die hochgeladene Audiodatei noch nicht lesen. Die lokale Bearbeitung bleibt erhalten.",
                        "Die gemeinsame Audiodatei passt nicht zur Musikfassung." => "Größe, Prüfsumme oder Dateityp der Audiodatei passen nicht zur Kataloganfrage. Die lokale Bearbeitung bleibt erhalten.",
                        "Die Audiodatei wurde nicht vollständig gelesen." or "Die Audiodatei ist unvollständig." => "Der Musikdienst konnte die Audiodatei nicht vollständig prüfen. Die lokale Bearbeitung bleibt erhalten.",
                        "Die Audiodatei passt nicht zur Katalogfassung." => "Die geprüfte Audiodatei passt nicht zur Katalogfassung. Die lokale Bearbeitung bleibt erhalten.",
                        _ => "Die Audioübertragung wurde noch nicht bestätigt. Die lokale Bearbeitung bleibt erhalten."
                    },
                    "tags_changed" => "Die gemeinsame Tagfassung wurde abgelehnt. Die lokale Bearbeitung bleibt erhalten.",
                    "ramp_changed" => "Die gemeinsame Ramp-Fassung wurde inzwischen geändert. Die lokale Korrektur bleibt erhalten.",
                    "ramp_manual_protected" => "Die vorhandene manuelle Ramp-Korrektur bleibt erhalten.",
                    "music_removed" => "Der Titel wurde inzwischen gemeinsam entfernt. Die lokale Bearbeitung bleibt erhalten.",
                    _ => "Die gemeinsame Fassung wurde inzwischen geändert. Die lokale Bearbeitung bleibt erhalten."
                }, true, code);
            if (response.StatusCode == HttpStatusCode.BadRequest)
                throw new FirebaseWriteException(message switch
                {
                    "Die Taghülle enthält Daten außerhalb der unterstützten MP3-Taggrenzen." =>
                        "Der Musikdienst unterstützt die übertragenen MP3-Taggrenzen nicht. Die lokale Bearbeitung bleibt erhalten.",
                    _ => "Der Musikdienst hat die übertragenen Musikdaten abgelehnt. Bitte den Titel prüfen. Die lokale Bearbeitung bleibt erhalten."
                }, false, code, permanent: true);
            throw new FirebaseWriteException(response.StatusCode == HttpStatusCode.Unauthorized
                ? "Die Anmeldung konnte gerade nicht bestätigt werden. Die lokale Bearbeitung bleibt erhalten."
                : "Die gemeinsame Fassung konnte gerade nicht gespeichert werden. Die lokale Bearbeitung bleibt erhalten.", false, code);
        }
        if (!result.RootElement.TryGetProperty("saved", out var saved) || saved.ValueKind != JsonValueKind.True
            || !result.RootElement.TryGetProperty("documentId", out var confirmedId) || confirmedId.ValueKind != JsonValueKind.String || confirmedId.GetString() != id)
            throw new InvalidDataException("Der gemeinsame Schreibvorgang wurde nicht eindeutig bestätigt.");
        var document = await ReadCatalogDocumentAsync(id, ct) ?? throw new InvalidDataException("Die bestätigte gemeinsame Fassung ist nicht lesbar.");
        if (document.TryGetProperty("updateTime", out var updated))
            versions.RememberCommit(id, updated.GetString());
        confirmed?.Invoke(document);
        return true;
    }

    public async Task<bool> UpsertAsync(string id, MusicEntry entry, string? expectedVersion, CancellationToken ct, bool retireTags = false, Action<JsonElement>? confirmed = null)
    {
        var body = new Dictionary<string, object?>
        {
            ["operation"] = "upsert", ["documentId"] = id, ["expectedUpdateTime"] = expectedVersion,
            ["entry"] = new
            {
                title = entry.Title, artist = entry.Artist, storageLocation = ToFirestoreLocation(entry.Location),
                downloadObject = entry.DownloadObjectPath, downloadSha256 = entry.DownloadSha256,
                downloadFileName = entry.DownloadFileName, downloadSize = entry.DownloadSize,
                audioMetadata = entry.AudioMetadata?.Serialize() ?? ""
            }
        };
        if (entry.AudioState is { } state)
            body["audioState"] = new { audioSha256 = state.AudioSha256, gainRevision = state.GainRevision };
        if (retireTags) body["retireTags"] = true;
        return await SendSharedMusicWriteAsync(body, id, ct, confirmed);
    }

    public Task<bool> SetTagsAsync(string id, SharedMusicTags tags, string expectedVersion, CancellationToken ct, Action<JsonElement>? confirmed = null) =>
        SendSharedMusicWriteAsync(new { operation = "setTags", documentId = id, expectedUpdateTime = expectedVersion,
            tags = JsonSerializer.Deserialize<JsonElement>(tags.Serialize()) }, id, ct, confirmed);

    public Task<bool> SetRampAsync(string id, RampMetadata ramp, string expectedVersion, CancellationToken ct, Action<JsonElement>? confirmed = null)
    {
        RampMetadataFormat.Validate(ramp);
        return SendSharedMusicWriteAsync(new { operation = "setRamp", documentId = id, expectedUpdateTime = expectedVersion,
            ramp = JsonSerializer.Deserialize<JsonElement>(RampMetadataFormat.Serialize(ramp)) }, id, ct, confirmed);
    }
}
