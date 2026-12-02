using System.Collections.Concurrent;
using System.Globalization;
using System.IO;
using System.Net;
using System.Net.Http;
using System.Text.Json;
using Aufbereitung;
using MischWerk.Musikredaktion.Models;
using MischWerk.Musikredaktion.Services;

internal static partial class Program
{
    // Ausschließlich ein In-Memory-Transport. Es existiert kein HTTP-Fallback ins Internet.
    private sealed partial class PreviewBackend
    {
        internal static readonly FirebaseOptions Configuration = new("preview-only", "preview-project", "(default)", "preview-bucket");
        internal readonly ConcurrentDictionary<string, JsonElement> Documents = new();
        internal readonly ConcurrentDictionary<string, byte[]> Objects = new();
        internal readonly ConcurrentQueue<string> Requests = new();
        internal readonly ConcurrentQueue<string> PasswordResetLocales = new();
        private readonly ConcurrentDictionary<string, (string Path, MemoryStream Data)> _uploads = new();
        internal bool CorruptDownloads;
        internal bool RejectSharedAudioConfirmation;
        internal bool DenyStorageReads;
        internal Task? BeforeStorageRead;
        internal Func<HttpRequestMessage, Task>? BeforeStorageTransfer;
        internal int PageSize = 1000;
        internal int Downloads;
        internal long UploadedAudioBytes, DownloadedAudioBytes;
        internal Action? BeforeCatalogWrite;
        long revision;
        internal int CatalogReads, ChangeQueries, CountQueries;
        internal bool FailCatalogList;

        internal PreviewBackend()
        {
            Profile("editor", "editor", "redaktion@example.invalid");
            Profile("requester", "requester", "wunsch@example.invalid");
            Profile("future", "presenter", "zukunft@example.invalid");
        }

        internal static FirebaseSession SessionFor(string uid) => new(uid, uid + "-id", uid + "-refresh",
            DateTimeOffset.UtcNow.AddHours(1), uid == "editor" ? "redaktion@example.invalid" : "wunsch@example.invalid");

        private void Profile(string uid, string role, string email)
        {
            Put("musikredaktion_userProfiles/" + uid, new { role = new { stringValue = role }, email = new { stringValue = email } });
            SetMusicAccess(uid, publish: true, metadata: true, audio: true);
        }

        internal void Put(string path, object fields) => Documents[path] = JsonSerializer.SerializeToElement(new
        { name = "projects/preview-project/databases/(default)/documents/" + path, fields, updateTime = DateTime.UnixEpoch.AddTicks(Interlocked.Increment(ref revision)).ToString("O") });

        internal FirebaseMusicRepository Repository(string uid, string folder, IMusicCatalogListener? listener = null) => new(Configuration, SessionFor(uid),
            CreateHandler(), new FirebaseSessionStore(Path.Combine(folder, "session.bin")), folder, catalogListener: listener);

        internal FirebaseIdentityClient Identity(string folder) => new(Configuration, CreateHandler(),
            new FirebaseSessionStore(Path.Combine(folder, "session.bin")));

        internal HttpMessageHandler CreateHandler() => new Handler(Reply);

        private static Dictionary<string, string> Query(Uri uri) => uri.Query.TrimStart('?').Split('&', StringSplitOptions.RemoveEmptyEntries)
            .Select(part => part.Split('=', 2)).ToDictionary(part => Uri.UnescapeDataString(part[0]), part => part.Length == 2 ? Uri.UnescapeDataString(part[1]) : "");

        static DateTimeOffset? UpdatedAt(JsonElement document) =>
            document.GetProperty("fields").TryGetProperty("updatedAt", out var field) && field.TryGetProperty("timestampValue", out var stamp)
                ? DateTimeOffset.Parse(stamp.GetString()!, CultureInfo.InvariantCulture) : null;

        private static HttpResponseMessage Error(string status, HttpStatusCode code) => Json(new { error = new { status, message = status } }, code);

        private async Task<HttpResponseMessage> Reply(HttpRequestMessage request)
        {
            var uri = request.RequestUri!;
            Requests.Enqueue(request.Method + " " + uri.Host + uri.AbsolutePath);
            var body = request.Content is null ? "{}" : await request.Content.ReadAsStringAsync();
            var token = request.Headers.Authorization?.Parameter ?? "";
            var uid = token.EndsWith("-id", StringComparison.Ordinal) ? token[..^3] : "";
            var editor = uid == "editor";
            if (uri.AbsolutePath.EndsWith("/syncSharedMusic")) return SharedMusicReply(uid, body);
            if (uri.Host == "identitytoolkit.googleapis.com")
            {
                using var payload = JsonDocument.Parse(body);
                if (uri.AbsolutePath.EndsWith(":sendOobCode"))
                {
                    PasswordResetLocales.Enqueue(string.Join(',', request.Headers.GetValues("X-Firebase-Locale")));
                    return Json(new { });
                }
                if (uri.AbsolutePath.EndsWith(":signInWithPassword"))
                {
                    var email = payload.RootElement.GetProperty("email").GetString();
                    if (payload.RootElement.GetProperty("password").GetString() != "vorschau")
                        return Json(new { error = new { message = "INVALID_LOGIN_CREDENTIALS" } }, HttpStatusCode.BadRequest);
                    var account = email == "redaktion@example.invalid" ? "editor" : "requester";
                    return Json(new { localId = account, idToken = account + "-id", refreshToken = account + "-refresh", expiresIn = "3600", email });
                }
            }
            if (uri.Host == "securetoken.googleapis.com")
            {
                var account = body.Contains("editor-refresh", StringComparison.Ordinal) ? "editor" : "requester";
                return Json(new { user_id = account, id_token = account + "-id", refresh_token = account + "-refresh", expires_in = "3600" });
            }
            if (uri.Host == "firebasestorage.googleapis.com")
            {
                if (uid.Length == 0) return Error("UNAUTHENTICATED", HttpStatusCode.Unauthorized);
                if (BeforeStorageTransfer is { } transfer && (uri.AbsolutePath.StartsWith("/preview-upload/", StringComparison.Ordinal)
                    || request.Method == HttpMethod.Get && uri.Query.Contains("alt=media", StringComparison.Ordinal))) await transfer(request);
                if (request.Method == HttpMethod.Get && BeforeStorageRead is { } beforeRead) await beforeRead;
                if (DenyStorageReads && request.Method == HttpMethod.Get) return Error("PERMISSION_DENIED", HttpStatusCode.Forbidden);
                if (uri.AbsolutePath.StartsWith("/preview-upload/"))
                {
                    var upload = _uploads[uri.AbsolutePath];
                    var offset = long.Parse(request.Headers.GetValues("X-Goog-Upload-Offset").Single(), CultureInfo.InvariantCulture);
                    if (offset != upload.Data.Length) return Error("INVALID_ARGUMENT", HttpStatusCode.BadRequest);
                    byte[] chunk = await request.Content!.ReadAsByteArrayAsync();
                    Interlocked.Add(ref UploadedAudioBytes, chunk.Length); upload.Data.Write(chunk);
                    if (request.Headers.GetValues("X-Goog-Upload-Command").Single().Contains("finalize"))
                    {
                        Objects[upload.Path] = upload.Data.ToArray();
                        _uploads.TryRemove(uri.AbsolutePath, out _);
                        upload.Data.Dispose();
                    }
                    return Json(new { });
                }
                var query = Query(uri);
                if (request.Method == HttpMethod.Post)
                {
                    var path = query["name"];
                    var allowed = path.StartsWith("musikredaktion_downloads/")
                        || path.StartsWith("musikredaktion_incoming/" + uid + "/") && !editor;
                    if (!allowed) return Error("PERMISSION_DENIED", HttpStatusCode.Forbidden);
                    var uploadPath = "/preview-upload/" + Guid.NewGuid().ToString("N");
                    _uploads[uploadPath] = (path, new MemoryStream());
                    var response = Json(new { });
                    response.Headers.Add("X-Goog-Upload-URL", "https://firebasestorage.googleapis.com" + uploadPath);
                    return response;
                }
                if (request.Method == HttpMethod.Get && query.TryGetValue("prefix", out var prefix))
                {
                    return Json(new { items = Objects.Keys.Where(name => name.StartsWith(prefix, StringComparison.Ordinal)).Select(name => new { name }).ToArray() });
                }
                var objectPath = Uri.UnescapeDataString(uri.AbsolutePath[(uri.AbsolutePath.IndexOf("/o/", StringComparison.Ordinal) + 3)..]);
                if (!objectPath.StartsWith("musikredaktion_downloads/") && !objectPath.StartsWith("musikredaktion_incoming/"))
                    return Error("PERMISSION_DENIED", HttpStatusCode.Forbidden);
                if (request.Method == HttpMethod.Delete)
                {
                    Objects.TryRemove(objectPath, out _);
                    return Json(new { });
                }
                if (!Objects.TryGetValue(objectPath, out var data)) return Error("NOT_FOUND", HttpStatusCode.NotFound);
                if (request.Headers.Range?.Ranges.SingleOrDefault() is { From: not null, To: not null } range)
                {
                    int from = checked((int)range.From.Value), to = checked((int)range.To.Value);
                    if (from < 0 || to < from || to >= data.Length) return Error("INVALID_ARGUMENT", HttpStatusCode.RequestedRangeNotSatisfiable);
                    var partial = new HttpResponseMessage(HttpStatusCode.PartialContent) { Content = new ByteArrayContent(data[from..(to + 1)]) };
                    partial.Content.Headers.ContentRange = new System.Net.Http.Headers.ContentRangeHeaderValue(from, to, data.Length);
                    return partial;
                }
                Interlocked.Increment(ref Downloads);
                Interlocked.Add(ref DownloadedAudioBytes, data.Length);
                return new HttpResponseMessage(HttpStatusCode.OK) { Content = new ByteArrayContent(CorruptDownloads ? [1, 2, 3] : data) };
            }
            if (uri.Host == "firestore.googleapis.com")
            {
                if (uid.Length == 0) return Error("UNAUTHENTICATED", HttpStatusCode.Unauthorized);
                var marker = "/documents";
                var path = Uri.UnescapeDataString(uri.AbsolutePath[(uri.AbsolutePath.IndexOf(marker, StringComparison.Ordinal) + marker.Length)..]).TrimStart('/');
                if (path == ":runQuery")
                {
                    // Wie Firestore: Bereichsabfrage auf updatedAt, aufsteigend sortiert; Dokumente ohne Feld fehlen.
                    Interlocked.Increment(ref ChangeQueries);
                    using var payload = JsonDocument.Parse(body);
                    var query = payload.RootElement.GetProperty("structuredQuery");
                    string collection = query.GetProperty("from")[0].GetProperty("collectionId").GetString()!;
                    var filter = query.GetProperty("where").GetProperty("fieldFilter");
                    var since = DateTimeOffset.Parse(filter.GetProperty("value").GetProperty("timestampValue").GetString()!, CultureInfo.InvariantCulture);
                    string readTime = DateTime.UtcNow.ToString("O");
                    var matches = Documents.Where(pair => pair.Key.StartsWith(collection + "/", StringComparison.Ordinal) && pair.Key.Count(c => c == '/') == 1)
                        .Select(pair => (Document: pair.Value, Stamp: UpdatedAt(pair.Value))).Where(item => item.Stamp is { } stamp && stamp >= since)
                        .OrderBy(item => item.Stamp).Select(item => (object)new { document = item.Document, readTime }).ToList();
                    if (matches.Count == 0) matches.Add(new { readTime });
                    return Json(matches);
                }
                if (path == ":runAggregationQuery")
                {
                    Interlocked.Increment(ref CountQueries);
                    using var payload = JsonDocument.Parse(body);
                    var aggregation = payload.RootElement.GetProperty("structuredAggregationQuery");
                    string collection = aggregation.GetProperty("structuredQuery").GetProperty("from")[0].GetProperty("collectionId").GetString()!;
                    string alias = aggregation.GetProperty("aggregations")[0].GetProperty("alias").GetString()!;
                    int count = Documents.Keys.Count(key => key.StartsWith(collection + "/", StringComparison.Ordinal) && key.Count(c => c == '/') == 1);
                    return Json(new[] { new { result = new { aggregateFields = new Dictionary<string, object> { [alias] = new { integerValue = count.ToString(CultureInfo.InvariantCulture) } } },
                        readTime = DateTime.UtcNow.ToString("O") } });
                }
                if (path == ":commit")
                {
                    using var payload = JsonDocument.Parse(body);
                    var writes = payload.RootElement.GetProperty("writes").EnumerateArray().ToArray();
                    foreach (var write in writes)
                    {
                        var document = write.GetProperty("update");
                        var name = document.GetProperty("name").GetString()!;
                        if (!name.StartsWith("projects/preview-project/databases/(default)/documents/", StringComparison.Ordinal))
                            return Error("INVALID_ARGUMENT", HttpStatusCode.BadRequest);
                        var documentPath = name[(name.IndexOf("/documents/", StringComparison.Ordinal) + 11)..];
                        if (documentPath.StartsWith("musikredaktion_catalog/", StringComparison.Ordinal))
                            return Error("PERMISSION_DENIED", HttpStatusCode.Forbidden);
                        if (documentPath.StartsWith("musikredaktion_catalog/") && BeforeCatalogWrite is { } before)
                        { BeforeCatalogWrite = null; before(); }
                        if (write.GetProperty("currentDocument").TryGetProperty("updateTime", out var expected)
                            && (!Documents.TryGetValue(documentPath, out var current) || current.GetProperty("updateTime").GetString() != expected.GetString()))
                            return Error("FAILED_PRECONDITION", HttpStatusCode.Conflict);
                        if (!editor && !documentPath.StartsWith("musikredaktion_catalog/") && !documentPath.StartsWith("musikredaktion_wishes/") && !documentPath.StartsWith("musikredaktion_submissions/"))
                            return Error("PERMISSION_DENIED", HttpStatusCode.Forbidden);
                        var exists = write.GetProperty("currentDocument").TryGetProperty("exists", out var existsField) ? existsField.GetBoolean() : true;
                        if (exists != Documents.ContainsKey(documentPath)) return Error("FAILED_PRECONDITION", HttpStatusCode.Conflict);
                    }
                    foreach (var write in writes)
                    {
                        var document = write.GetProperty("update");
                        var name = document.GetProperty("name").GetString()!;
                        Put(name[(name.IndexOf("/documents/", StringComparison.Ordinal) + 11)..], document.GetProperty("fields"));
                    }
                    return Json(new { writeResults = writes.Select(write =>
                    {
                        string name = write.GetProperty("update").GetProperty("name").GetString()!;
                        string path = name[(name.IndexOf("/documents/", StringComparison.Ordinal) + 11)..];
                        return new { updateTime = Documents[path].GetProperty("updateTime").GetString() };
                    }).ToArray() });
                }
                if (request.Method == HttpMethod.Patch)
                {
                    if (!editor && !path.StartsWith("users/" + uid + "/")) return Error("PERMISSION_DENIED", HttpStatusCode.Forbidden);
                    using var payload = JsonDocument.Parse(body);
                    Put(path, payload.RootElement.GetProperty("fields"));
                    return Json(Documents[path]);
                }
                if (request.Method == HttpMethod.Delete)
                {
                    if (!editor) return Error("PERMISSION_DENIED", HttpStatusCode.Forbidden);
                    Documents.TryRemove(path, out _);
                    return Json(new { });
                }
                if (!path.Contains('/'))
                {
                    if (path == "musikredaktion_catalog") Interlocked.Increment(ref CatalogReads);
                    if (path == "musikredaktion_catalog" && FailCatalogList) return Error("UNAVAILABLE", HttpStatusCode.ServiceUnavailable);
                    if (!editor && path != "musikredaktion_catalog") return Error("PERMISSION_DENIED", HttpStatusCode.Forbidden);
                    var offset = Query(uri).TryGetValue("pageToken", out var page) ? int.Parse(page, CultureInfo.InvariantCulture) : 0;
                    var all = Documents.Where(pair => pair.Key.StartsWith(path + "/")).OrderBy(pair => pair.Key).Select(pair => pair.Value).ToArray();
                    return Json(new { documents = all.Skip(offset).Take(PageSize), nextPageToken = offset + PageSize < all.Length ? (offset + PageSize).ToString(CultureInfo.InvariantCulture) : null });
                }
                return Documents.TryGetValue(path, out var found) ? Json(found) : Error("NOT_FOUND", HttpStatusCode.NotFound);
            }
            throw new InvalidOperationException("Nicht simulierter Netzwerkaufruf: " + request.Method + " " + uri.Host + uri.AbsolutePath);
        }
    }
}
