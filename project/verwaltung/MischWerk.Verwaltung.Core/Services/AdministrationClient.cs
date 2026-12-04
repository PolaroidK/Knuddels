using System.Globalization;
using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using MischWerk.Verwaltung.Core.Models;

namespace MischWerk.Verwaltung.Core.Services;

public sealed partial class AdministrationClient : IAdministrationClient
{
    readonly FirebaseOptions _options;
    readonly HttpClient _http;
    readonly SemaphoreSlim _tokenGate = new(1, 1);
    FirebaseSession? _session;
    readonly CancellationTokenSource _lifetime = new();
    public AdministrationClient(FirebaseOptions options, FirebaseSession session, HttpMessageHandler? handler = null)
    {
        _options = options; _session = session;
        _http = new HttpClient(handler ?? new HttpClientHandler()) { Timeout = TimeSpan.FromSeconds(30) };
    }
    async Task RequireOwnerAsync(CancellationToken ct)
    {
        if (!(await LoadOwnPermissionsAsync(ct)).CanManagePermissions)
            throw new UnauthorizedAccessException("Nur Alex’ festgelegtes Inhaberkonto darf die MischWerk Verwaltung verwenden.");
    }
    async Task<HttpResponseMessage> SendAuthenticatedAsync(HttpMethod method, string url, object? body, CancellationToken ct)
    {
        using var linked = CancellationTokenSource.CreateLinkedTokenSource(ct, _lifetime.Token);
        for (var attempt = 0; attempt < 2; attempt++)
        {
            var session = await RefreshAsync(attempt > 0, linked.Token);
            using var request = new HttpRequestMessage(method, url);
            request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", session.IdToken);
            if (body is not null) request.Content = JsonContent.Create(body);
            var response = await _http.SendAsync(request, linked.Token);
            if (response.StatusCode != HttpStatusCode.Unauthorized || attempt > 0) return response;
            response.Dispose();
        }
        throw new InvalidOperationException("Bitte melde dich erneut an.");
    }
    async Task<FirebaseSession> RefreshAsync(bool force, CancellationToken ct)
    {
        await _tokenGate.WaitAsync(ct);
        try
        {
            var session = _session ?? throw new UnauthorizedAccessException("Bitte melde dich erneut an.");
            if (!force && session.ExpiresAt > DateTimeOffset.UtcNow.AddMinutes(2)) return session;
            using var response = await _http.PostAsync($"https://securetoken.googleapis.com/v1/token?key={Uri.EscapeDataString(_options.ApiKey)}",
                new FormUrlEncodedContent(new Dictionary<string, string> { ["grant_type"] = "refresh_token", ["refresh_token"] = session.RefreshToken }), ct);
            if (!response.IsSuccessStatusCode) throw new UnauthorizedAccessException("Deine Sitzung ist abgelaufen. Bitte melde dich erneut an.");
            using var document = JsonDocument.Parse(await response.Content.ReadAsStringAsync(ct));
            var root = document.RootElement;
            var uid = root.GetProperty("user_id").GetString();
            var token = root.GetProperty("id_token").GetString();
            var refresh = root.GetProperty("refresh_token").GetString();
            if (uid != session.UserId || string.IsNullOrWhiteSpace(token) || string.IsNullOrWhiteSpace(refresh))
                throw new UnauthorizedAccessException("Die Sitzung konnte nicht sicher erneuert werden. Bitte melde dich erneut an.");
            ct.ThrowIfCancellationRequested();
            session = session with { IdToken = token, RefreshToken = refresh, ExpiresAt = DateTimeOffset.UtcNow.AddSeconds(int.Parse(root.GetProperty("expires_in").GetString()!, CultureInfo.InvariantCulture)) };
            _session = session;
            return session;
        }
        finally { _tokenGate.Release(); }
    }
    string DatabaseDocumentsUrl() => $"https://firestore.googleapis.com/v1/projects/{Uri.EscapeDataString(_options.ProjectId)}/databases/{Uri.EscapeDataString(_options.DatabaseId)}/documents";
    static string UtcTimestampNow() => DateTimeOffset.UtcNow.ToString("yyyy-MM-dd'T'HH:mm:ss.fff'Z'", CultureInfo.InvariantCulture);
    static bool TryReadString(JsonElement fields, string name, out string value)
    {
        value = "";
        if (!fields.TryGetProperty(name, out var field) || !field.TryGetProperty("stringValue", out var item) || item.ValueKind != JsonValueKind.String) return false;
        value = item.GetString() ?? ""; return true;
    }
    static bool TryReadInt64(JsonElement fields, string name, out long value)
    {
        value = 0;
        return fields.TryGetProperty(name, out var field) && field.TryGetProperty("integerValue", out var item) && item.ValueKind == JsonValueKind.String
            && long.TryParse(item.GetString(), NumberStyles.Integer, CultureInfo.InvariantCulture, out value);
    }
    static void EnsureSuccess(HttpStatusCode status, string json, string message)
    {
        if ((int)status is >= 200 and < 300) return;
        if (status is HttpStatusCode.Unauthorized or HttpStatusCode.Forbidden) throw new UnauthorizedAccessException("Die Sitzung besitzt keine Freigabe für diese Verwaltungsaktion. Bitte melde dich erneut an.");
        throw new InvalidOperationException(message + " Prüfe die Verbindung und lade den aktuellen Stand erneut.");
    }
    public void Dispose()
    {
        _lifetime.Cancel();
        _session = null;
        _privateNameRevisions.Clear();
        _http.Dispose();
        // Aktive Aufrufe können noch im finally den Token-Schutz freigeben.
    }
}
