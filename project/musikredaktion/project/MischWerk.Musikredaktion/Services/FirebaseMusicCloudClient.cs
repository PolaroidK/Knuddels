using System.IO;
using System.Net;
using System.Net.Http;
using System.Text.Json;
using MischWerk.Musikredaktion.Models;

using static MischWerk.Musikredaktion.Services.FirestoreMusicCodec;

namespace MischWerk.Musikredaktion.Services;

// Firestore-, Storage- und Musikdienstzugriff des gemeinsamen Musikbestands.
// Enthält keine Abgleichsentscheidungen und keinen lokalen Dateizustand.
internal sealed partial class FirebaseMusicCloudClient(FirebaseOptions options, FirebaseAuthenticatedTransport transport,
    FirebaseAudioStorage audioStorage, MusicCatalogVersions versions) : ISharedMusicCloud
{
    internal const string CatalogCollection = "musikredaktion_catalog";

    FirebaseSession Session => transport.Session;

    internal void EnsureAuthenticated()
    {
        if (Session.UserId.Length == 0) throw new InvalidOperationException("Melde dich zuerst an.");
    }

    internal void EnsureStorageConfigured()
    {
        EnsureAuthenticated();
        if (string.IsNullOrWhiteSpace(options.ResolvedStorageBucket)) throw new InvalidDataException("Der gemeinsame Musikspeicher ist nicht eingerichtet.");
    }

    public async Task<SharedMusicAccess> ReadAccessAsync(CancellationToken ct)
    {
        using var response = await SendAuthenticatedAsync(HttpMethod.Get,
            DatabaseDocumentsUrl() + "/accountPermissions/" + Uri.EscapeDataString(Session.UserId), null, ct);
        if (response.StatusCode == HttpStatusCode.NotFound) return SharedMusicAccess.None;
        string json = await response.Content.ReadAsStringAsync(ct);
        EnsureSuccess(response.StatusCode, json, "Der gemeinsame Arbeitsstand konnte gerade nicht geladen werden.");
        using var document = JsonDocument.Parse(json);
        if (document.RootElement.TryGetProperty("updateTime", out var version))
            versions.RememberAccess(version.GetString());
        return SharedMusicAccess.Parse(document.RootElement);
    }

    public Task<IReadOnlyList<JsonElement>> LoadCatalogDocumentsAsync(CancellationToken ct) => LoadCollectionAsync(CatalogCollection, ct);

    public async Task<IReadOnlyList<MusicEntry>> LoadSharedCatalogAsync(CancellationToken ct) =>
        (await LoadCatalogDocumentsAsync(ct)).Select(ParseCatalogEntry).OfType<MusicEntry>()
            .Where(e => e.HasDownload && !Aufbereitung.AppPaths.IsWorkingFile(e.DownloadFileName)).OrderByDescending(e => e.AddedAtLocal).ToArray();

    public async Task<JsonElement?> ReadCatalogDocumentAsync(string id, CancellationToken ct)
    {
        using var response = await SendAuthenticatedAsync(HttpMethod.Get,
            DatabaseDocumentsUrl() + "/" + CatalogCollection + "/" + Uri.EscapeDataString(id), null, ct);
        if (response.StatusCode == HttpStatusCode.NotFound) return null;
        string json = await response.Content.ReadAsStringAsync(ct);
        EnsureSuccess(response.StatusCode, json, "Die gemeinsame Titelfassung konnte gerade nicht geladen werden.");
        try
        {
            using var document = JsonDocument.Parse(json);
            if (document.RootElement.ValueKind != JsonValueKind.Object) throw new JsonException();
            return document.RootElement.Clone();
        }
        catch (JsonException) { throw new InvalidDataException("Die bestätigte gemeinsame Titelfassung ist gerade nicht lesbar."); }
    }

    public Task UploadAudioAsync(string path, string objectPath, string hash, CancellationToken ct) => audioStorage.UploadStorageFileAsync(path, objectPath, hash, ct);
    public Task DownloadAudioAsync(string objectPath, string target, CancellationToken ct) => audioStorage.DownloadStorageFileAsync(objectPath, target, ct);
    public Task DeleteAudioAsync(string objectPath, CancellationToken ct) => audioStorage.DeleteStorageObjectAsync(objectPath, ct);

    async Task<IReadOnlyList<JsonElement>> LoadCollectionAsync(string collection, CancellationToken cancellationToken)
    {
        var documents = new List<JsonElement>();
        string? pageToken = null;
        do
        {
            var url = $"{DatabaseDocumentsUrl()}/{Uri.EscapeDataString(collection)}?pageSize=1000";
            if (!string.IsNullOrEmpty(pageToken))
                url += $"&pageToken={Uri.EscapeDataString(pageToken)}";

            using var response = await SendAuthenticatedAsync(HttpMethod.Get, url, null, cancellationToken);
            var json = await response.Content.ReadAsStringAsync(cancellationToken);
            EnsureSuccess(response.StatusCode, json, "Die Titelliste konnte nicht geladen werden.");

            using var result = JsonDocument.Parse(json);
            if (result.RootElement.TryGetProperty("documents", out var page) && page.ValueKind == JsonValueKind.Array)
                documents.AddRange(page.EnumerateArray().Select(document => document.Clone()));

            pageToken = result.RootElement.TryGetProperty("nextPageToken", out var nextPage) ? nextPage.GetString() : null;
        }
        while (!string.IsNullOrEmpty(pageToken));

        if (collection == CatalogCollection) versions.RememberRead(documents);
        return documents;
    }

    Task<HttpResponseMessage> SendAuthenticatedAsync(HttpMethod method, string url, object? body, CancellationToken ct) =>
        transport.SendAuthenticatedAsync(method, url, body, ct);
    Task<HttpResponseMessage> SendAuthenticatedContentAsync(HttpMethod method, string url, Func<HttpContent?>? content,
        Action<HttpRequestMessage>? configure, CancellationToken ct) => transport.SendAuthenticatedContentAsync(method, url, content, configure, ct);

    string DatabaseDocumentsUrl() =>
        $"https://firestore.googleapis.com/v1/projects/{Uri.EscapeDataString(options.ProjectId)}/databases/{Uri.EscapeDataString(options.DatabaseId)}/documents";

    internal static void EnsureSuccess(HttpStatusCode statusCode, string responseJson, string userMessage)
    {
        if ((int)statusCode is >= 200 and < 300) return;

        string status = "";
        try
        {
            using var document = JsonDocument.Parse(responseJson);
            if (document.RootElement.ValueKind == JsonValueKind.Object
                && document.RootElement.TryGetProperty("error", out var error) && error.ValueKind == JsonValueKind.Object)
            {
                if (error.TryGetProperty("status", out var statusElement) && statusElement.ValueKind == JsonValueKind.String)
                    status = statusElement.GetString() ?? "";
            }
        }
        catch (JsonException)
        {
        }

        var reason = status switch
        {
            "RESOURCE_EXHAUSTED" => "Das Firebase-Limit wurde erreicht. Versuche den Abgleich später erneut und prüfe bei Bedarf das Kontingent im Firebase-Projekt.",
            "UNAVAILABLE" or "DEADLINE_EXCEEDED" => "Firebase ist vorübergehend nicht erreichbar. Bitte versuche es erneut.",
            "INVALID_ARGUMENT" => "Firebase hat die übermittelten Bestandsdaten abgelehnt.",
            "NOT_FOUND" => "Ein benötigter Firebase-Eintrag wurde nicht gefunden.",
            "ALREADY_EXISTS" => "Der Eintrag ist bereits vorhanden. Bitte aktualisiere den Bestand.",
            "FAILED_PRECONDITION" => "Der Eintrag wurde inzwischen geändert. Bitte lade den Bestand erneut.",
            _ => statusCode switch
            {
                HttpStatusCode.TooManyRequests => "Das Firebase-Limit wurde erreicht. Bitte versuche es später erneut.",
                HttpStatusCode.ServiceUnavailable or HttpStatusCode.GatewayTimeout => "Firebase ist vorübergehend nicht erreichbar. Bitte versuche es erneut.",
                _ => "Firebase konnte die Anfrage nicht verarbeiten. Bitte versuche es erneut und prüfe bei Bedarf die Verbindung.",
            },
        };
        // Fremde Rohantworten können englische Texte, interne Pfade oder vertrauliche Werte enthalten.
        var errorMessage = $"{userMessage} {reason}";

        if (status is "FAILED_PRECONDITION" or "ALREADY_EXISTS" || statusCode == HttpStatusCode.Conflict)
            throw new FirebaseWriteException(errorMessage, isPreconditionFailure: true);
        if (statusCode == HttpStatusCode.Unauthorized || status == "UNAUTHENTICATED")
            throw new InvalidOperationException("Die Firebase-Anmeldung ist abgelaufen. Melde dich erneut an.");
        if (status == "PERMISSION_DENIED" || statusCode == HttpStatusCode.Forbidden)
            throw new InvalidOperationException("Firebase hat den Zugriff verweigert. Prüfe die Rolle und die freigegebenen Datenbankregeln.");

        throw new InvalidOperationException(errorMessage);
    }
}
