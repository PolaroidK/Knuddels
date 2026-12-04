using System.IO;
using System.Net;
using System.Net.Http;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;

namespace MischWerk.Musikredaktion.Services;

internal sealed class FirebaseAuthenticatedTransport : IDisposable
{
    readonly FirebaseOptions _options;
    readonly HttpClient _httpClient;
    readonly FirebaseSessionStore _sessionStore;
    readonly SemaphoreSlim _tokenGate = new(1, 1);
    FirebaseSession _session;
    bool _disposed;
    internal FirebaseSession Session => _session;
    internal FirebaseAuthenticatedTransport(FirebaseOptions options, FirebaseSession session, HttpMessageHandler handler, FirebaseSessionStore store)
    { _options = options; _session = session; _sessionStore = store; _httpClient = new(handler) { Timeout = TimeSpan.FromMinutes(15) }; }
    internal Task<HttpResponseMessage> SendAuthenticatedAsync(
        HttpMethod method,
        string url,
        object? body,
        CancellationToken cancellationToken) =>
        SendAuthenticatedContentAsync(method, url,
            body is null ? null : () => JsonContent.Create(body), null, cancellationToken);

    internal async Task<HttpResponseMessage> SendAuthenticatedContentAsync(
        HttpMethod method,
        string url,
        Func<HttpContent?>? contentFactory,
        Action<HttpRequestMessage>? requestConfigurer,
        CancellationToken cancellationToken)
    {
        for (var attempt = 0; attempt < 2; attempt++)
        {
            await RefreshSessionIfNeededAsync(force: attempt > 0, cancellationToken);
            using var request = new HttpRequestMessage(method, url);
            request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", _session.IdToken);
            requestConfigurer?.Invoke(request);
            if (contentFactory is not null)
                request.Content = contentFactory();

            var response = await _httpClient.SendAsync(request, HttpCompletionOption.ResponseHeadersRead, cancellationToken);
            if (response.StatusCode != HttpStatusCode.Unauthorized || attempt > 0)
                return response;

            response.Dispose();
        }

        throw new InvalidOperationException("Die Firebase-Anmeldung ist abgelaufen. Melde dich erneut an.");
    }

    internal async Task RefreshSessionIfNeededAsync(bool force, CancellationToken cancellationToken)
    {
        if (!force && _session.ExpiresAt > DateTimeOffset.UtcNow.AddMinutes(2)) return;

        await _tokenGate.WaitAsync(cancellationToken);
        try
        {
            if (!force && _session.ExpiresAt > DateTimeOffset.UtcNow.AddMinutes(2)) return;

            using var request = new HttpRequestMessage(HttpMethod.Post,
                $"https://securetoken.googleapis.com/v1/token?key={Uri.EscapeDataString(_options.ApiKey)}")
            {
                Content = new FormUrlEncodedContent(new Dictionary<string, string>
                {
                    ["grant_type"] = "refresh_token",
                    ["refresh_token"] = _session.RefreshToken,
                })
            };

            using var response = await _httpClient.SendAsync(request, cancellationToken);
            var json = await response.Content.ReadAsStringAsync(cancellationToken);
            if (!response.IsSuccessStatusCode)
                throw new InvalidOperationException("Die Firebase-Anmeldung ist abgelaufen. Melde dich erneut an.");

            using var document = JsonDocument.Parse(json);
            var root = document.RootElement;
            var idToken = root.GetProperty("id_token").GetString();
            var refreshToken = root.GetProperty("refresh_token").GetString();
            var expiresInText = root.GetProperty("expires_in").GetString();
            var expiresIn = int.TryParse(expiresInText, out var seconds) ? seconds : 3600;
            if (string.IsNullOrWhiteSpace(idToken) || string.IsNullOrWhiteSpace(refreshToken))
                throw new InvalidDataException("Firebase hat keine gültige Sitzung zurückgegeben.");

            _session = _session with
            {
                IdToken = idToken,
                RefreshToken = refreshToken,
                ExpiresAt = DateTimeOffset.UtcNow.AddSeconds(expiresIn),
            };
            if (!_disposed) _sessionStore.Save(_options, _session);
        }
        finally
        {
            _tokenGate.Release();
        }
    }

    public void Dispose() { _disposed = true; _httpClient.Dispose(); }
}
