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
    FirebaseAudioStorage audioStorage, MusicCatalogVersions versions, MusicCatalogStore store) : ISharedMusicCloud
{
    internal const string CatalogCollection = "musikredaktion_catalog";

    FirebaseSession Session => transport.Session;
    /// <summary>Dauerhafter lokaler Katalog und Entscheidung über vollständige, Änderungs- oder Einzelabfragen.</summary>
    internal MusicCatalogCache Catalog { get; } = new(store);
    public SharedMusicCloudCounters Counters { get; } = new();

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

    public async Task<CatalogSnapshot> CatalogDocumentsAsync(bool full, CancellationToken ct)
    {
        CatalogReadMode mode;
        try { mode = await SynchronizeStoreAsync(full, ct); }
        catch (Microsoft.Data.Sqlite.SqliteException)
        {
            // Ein unbrauchbarer lokaler Speicher wird verworfen und vollständig neu aufgebaut.
            Catalog.LocalStore.Reset();
            mode = await SynchronizeStoreAsync(true, ct);
        }
        var documents = Catalog.LocalStore.LightDocuments().ToList();
        versions.RememberRead(documents);
        return new(documents, mode);
    }

    public async Task<CatalogRefresh> RefreshCatalogAsync(CancellationToken ct)
    {
        switch (Catalog.Decide(false))
        {
            case CatalogReadMode.Pending:
                var (pending, missing) = await RefreshPendingAsync(ct);
                return new(false, pending, missing);
            case CatalogReadMode.Changes when await LoadChangesAsync(ct) is { } changed:
                var (more, gone) = await RefreshPendingAsync(ct);
                return new(false, [.. changed, .. more], gone);
            default:
                await LoadCatalogDocumentsAsync(ct);
                return new(true, Catalog.LocalStore.LightDocuments().ToList(), []);
        }
    }

    async Task<CatalogReadMode> SynchronizeStoreAsync(bool full, CancellationToken ct)
    {
        var mode = Catalog.Decide(full);
        if (mode == CatalogReadMode.Changes && await LoadChangesAsync(ct) is null) mode = CatalogReadMode.Full;
        if (mode == CatalogReadMode.Full) await LoadCatalogDocumentsAsync(ct);
        await RefreshPendingAsync(ct);
        return mode;
    }

    /// <summary>Alle seit dem gespeicherten Stand geänderten Dokumente über das serverseitige updatedAt.
    /// Eine Zählabfrage erkennt harte Löschungen und fehlende Dokumente; dann null für eine vollständige Abfrage.</summary>
    async Task<IReadOnlyList<JsonElement>?> LoadChangesAsync(CancellationToken ct)
    {
        if (Catalog.ChangesSince() is not { } since) return null;
        var query = new
        {
            structuredQuery = new
            {
                from = new[] { new { collectionId = CatalogCollection } },
                where = new { fieldFilter = new { field = new { fieldPath = "updatedAt" }, op = "GREATER_THAN_OR_EQUAL",
                    value = new { timestampValue = since.UtcDateTime.ToString("yyyy-MM-dd'T'HH:mm:ss.fffffff'Z'", System.Globalization.CultureInfo.InvariantCulture) } } },
                orderBy = new[] { new { field = new { fieldPath = "updatedAt" }, direction = "ASCENDING" } }
            }
        };
        using var response = await SendAuthenticatedAsync(HttpMethod.Post, DatabaseDocumentsUrl() + ":runQuery", query, ct);
        string json = await response.Content.ReadAsStringAsync(ct);
        EnsureSuccess(response.StatusCode, json, "Die Änderungen der Titelliste konnten nicht geladen werden.");
        var documents = new List<JsonElement>();
        using (var result = JsonDocument.Parse(json))
            foreach (var item in result.RootElement.EnumerateArray())
                if (item.TryGetProperty("document", out var document)) documents.Add(document.Clone());
        Catalog.ApplyChanges(documents);
        versions.RememberChanges(documents);
        Counters.ChangeQuery(documents.Count);
        long serverCount = await CountCatalogAsync(ct);
        return serverCount == Catalog.LocalStore.Read().Count ? documents : null;
    }

    async Task<long> CountCatalogAsync(CancellationToken ct)
    {
        var query = new
        {
            structuredAggregationQuery = new
            {
                structuredQuery = new { from = new[] { new { collectionId = CatalogCollection } } },
                aggregations = new[] { new { alias = "anzahl", count = new { } } }
            }
        };
        using var response = await SendAuthenticatedAsync(HttpMethod.Post, DatabaseDocumentsUrl() + ":runAggregationQuery", query, ct);
        string json = await response.Content.ReadAsStringAsync(ct);
        EnsureSuccess(response.StatusCode, json, "Der Umfang der Titelliste konnte nicht geprüft werden.");
        Counters.CountQuery();
        using var result = JsonDocument.Parse(json);
        foreach (var item in result.RootElement.EnumerateArray())
            if (item.TryGetProperty("result", out var aggregate) && aggregate.GetProperty("aggregateFields").GetProperty("anzahl").TryGetProperty("integerValue", out var count))
                return long.Parse(count.GetString()!, System.Globalization.CultureInfo.InvariantCulture);
        throw new InvalidDataException("Der Umfang der Titelliste ist nicht lesbar.");
    }

    /// <summary>Vollständige Fassung einschließlich Tag-Hülle: zuerst aus dem lokalen Katalog, sonst gezielt aus Firestore.</summary>
    public async Task<JsonElement?> FullCatalogDocumentAsync(string id, CancellationToken ct)
    {
        Counters.EnvelopeLoad();
        return Catalog.LocalStore.FullDocument(id) ?? await ReadCatalogDocumentAsync(id, ct);
    }

    async Task<(List<JsonElement> Documents, List<string> Missing)> RefreshPendingAsync(CancellationToken ct)
    {
        var documents = new List<JsonElement>(); var missing = new List<string>();
        foreach (string id in Catalog.PendingIds())
        {
            if (await ReadCatalogDocumentAsync(id, ct) is { } document) documents.Add(document);
            else missing.Add(id);
        }
        return (documents, missing);
    }

    public async Task<IReadOnlyList<MusicEntry>> LoadSharedCatalogAsync(CancellationToken ct) =>
        (await LoadCatalogDocumentsAsync(ct)).Select(ParseCatalogEntry).OfType<MusicEntry>()
            .Where(e => e.HasDownload && !Aufbereitung.AppPaths.IsWorkingFile(e.DownloadFileName)).OrderByDescending(e => e.AddedAtLocal).ToArray();

    public async Task<JsonElement?> ReadCatalogDocumentAsync(string id, CancellationToken ct)
    {
        Counters.TargetedRead();
        using var response = await SendAuthenticatedAsync(HttpMethod.Get,
            DatabaseDocumentsUrl() + "/" + CatalogCollection + "/" + Uri.EscapeDataString(id), null, ct);
        if (response.StatusCode == HttpStatusCode.NotFound) { Catalog.Remove(id); return null; }
        string json = await response.Content.ReadAsStringAsync(ct);
        EnsureSuccess(response.StatusCode, json, "Die gemeinsame Titelfassung konnte gerade nicht geladen werden.");
        try
        {
            using var document = JsonDocument.Parse(json);
            if (document.RootElement.ValueKind != JsonValueKind.Object) throw new JsonException();
            var confirmed = document.RootElement.Clone();
            Catalog.Store(confirmed);
            return confirmed;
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
        int pages = 0;
        do
        {
            pages++;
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

        if (collection == CatalogCollection)
        {
            versions.RememberRead(documents);
            Catalog.Fill(documents);
            Counters.FullLoad(documents.Count, pages);
        }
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
            throw new FirebaseAccessDeniedException("Firebase hat den Zugriff verweigert. Prüfe die Rolle und die freigegebenen Datenbankregeln.");

        throw new InvalidOperationException(errorMessage);
    }
}
