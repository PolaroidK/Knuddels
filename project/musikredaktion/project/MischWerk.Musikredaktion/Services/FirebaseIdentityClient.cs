using System.Net.Http;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.IO;
using System.Text.Json;
using MischWerk.Musikredaktion.Models;

namespace MischWerk.Musikredaktion.Services;

public sealed record FirebaseSession(string UserId, string IdToken, string RefreshToken, DateTimeOffset ExpiresAt,
    string Email = "", string DisplayName = "");

public sealed class FirebaseIdentityClient : IDisposable
{
    private readonly FirebaseOptions _options;
    private readonly HttpClient _httpClient;
    private readonly FirebaseSessionStore _sessionStore;

    public FirebaseIdentityClient(FirebaseOptions options) : this(options, new HttpClientHandler(), FirebaseSessionStore.Default) { }

    internal FirebaseIdentityClient(FirebaseOptions options, HttpMessageHandler handler, FirebaseSessionStore store)
    {
        _options = options;
        _httpClient = new HttpClient(handler) { Timeout = TimeSpan.FromSeconds(30) };
        _sessionStore = store;
    }

    public async Task<(FirebaseSession Session, UserProfile Profile)> SignInAsync(
        string email, string password, CancellationToken cancellationToken = default)
    {
        var signInUrl = $"https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key={Uri.EscapeDataString(_options.ApiKey)}";
        using var signInResponse = await _httpClient.PostAsJsonAsync(signInUrl, new
        {
            email,
            password,
            returnSecureToken = true
        }, cancellationToken);

        var signInJson = await signInResponse.Content.ReadAsStringAsync(cancellationToken);
        if (!signInResponse.IsSuccessStatusCode)
            throw new InvalidOperationException(GetAuthenticationError(signInJson));

        using var signInDocument = JsonDocument.Parse(signInJson);
        var signInRoot = signInDocument.RootElement;
        var userId = signInRoot.GetProperty("localId").GetString()
            ?? throw new InvalidDataException("Firebase hat keine Konto-ID zurückgegeben.");
        var idToken = signInRoot.GetProperty("idToken").GetString()
            ?? throw new InvalidDataException("Firebase hat kein Sitzungstoken zurückgegeben.");
        var refreshToken = signInRoot.GetProperty("refreshToken").GetString() ?? "";
        var expiresIn = signInRoot.GetProperty("expiresIn").GetString();
        var expirySeconds = int.TryParse(expiresIn, out var seconds) ? seconds : 3600;
        var session = new FirebaseSession(userId, idToken, refreshToken, DateTimeOffset.UtcNow.AddSeconds(expirySeconds),
            signInRoot.TryGetProperty("email", out var emailValue) ? emailValue.GetString() ?? email : email,
            signInRoot.TryGetProperty("displayName", out var displayValue) ? displayValue.GetString() ?? "" : "");

        var profile = await GetProfileAsync(session, cancellationToken);
        _sessionStore.Save(_options, session);
        return (session, profile);
    }

    public async Task<(FirebaseSession Session, UserProfile Profile)?> RestoreSessionAsync(CancellationToken cancellationToken = default)
    {
        var saved = _sessionStore.Load(_options);
        if (saved is null) return null;
        using var response = await _httpClient.PostAsync(
            $"https://securetoken.googleapis.com/v1/token?key={Uri.EscapeDataString(_options.ApiKey)}",
            new FormUrlEncodedContent(new Dictionary<string, string>
            {
                ["grant_type"] = "refresh_token", ["refresh_token"] = saved.RefreshToken,
            }), cancellationToken);
        var json = await response.Content.ReadAsStringAsync(cancellationToken);
        if (!response.IsSuccessStatusCode)
        {
            if (GetAuthenticationErrorCode(json) is "TOKEN_EXPIRED" or "INVALID_REFRESH_TOKEN" or "USER_DISABLED" or "USER_NOT_FOUND" or "INVALID_GRANT")
            {
                _sessionStore.Clear();
                return null;
            }
            throw new InvalidOperationException("Die gespeicherte Anmeldung konnte gerade nicht wiederhergestellt werden. Sie bleibt für den nächsten Start erhalten.");
        }
        using var document = JsonDocument.Parse(json);
        var root = document.RootElement;
        var userId = root.GetProperty("user_id").GetString();
        var token = root.GetProperty("id_token").GetString();
        var refresh = root.GetProperty("refresh_token").GetString();
        if (userId != saved.UserId || string.IsNullOrWhiteSpace(token) || string.IsNullOrWhiteSpace(refresh))
            throw new InvalidDataException("Die gespeicherte Anmeldung konnte nicht sicher bestätigt werden.");
        var session = saved with
        {
            IdToken = token, RefreshToken = refresh,
            ExpiresAt = DateTimeOffset.UtcNow.AddSeconds(int.TryParse(root.GetProperty("expires_in").GetString(), out var seconds) ? seconds : 3600),
        };
        // Auch ein erneuertes Refresh-Token sofort sichern; Rollen werden bei jedem Start neu gelesen.
        _sessionStore.Save(_options, session);
        return (session, await GetProfileAsync(session, cancellationToken));
    }

    public async Task SendPasswordResetEmailAsync(string email, CancellationToken cancellationToken = default)
    {
        var url = $"https://identitytoolkit.googleapis.com/v1/accounts:sendOobCode?key={Uri.EscapeDataString(_options.ApiKey)}";
        using var request = new HttpRequestMessage(HttpMethod.Post, url)
        {
            Content = JsonContent.Create(new { requestType = "PASSWORD_RESET", email }),
        };
        request.Headers.TryAddWithoutValidation("X-Firebase-Locale", "de");

        using var response = await _httpClient.SendAsync(request, cancellationToken);
        var json = await response.Content.ReadAsStringAsync(cancellationToken);
        if (response.IsSuccessStatusCode) return;

        var errorCode = GetAuthenticationErrorCode(json);
        if (errorCode == "EMAIL_NOT_FOUND") return;

        throw new InvalidOperationException(errorCode switch
        {
            "API_KEY_INVALID" => "Der Firebase-Web-API-Schlüssel in der lokalen Konfiguration ist ungültig.",
            "OPERATION_NOT_ALLOWED" => "Die E-Mail- und Passwortanmeldung ist in Firebase nicht aktiviert.",
            "TOO_MANY_ATTEMPTS_TRY_LATER" => "Es wurden zu viele Zurücksetzungs-E-Mails angefordert. Bitte versuche es später erneut.",
            _ => "Die Anfrage zum Zurücksetzen des Passworts ist fehlgeschlagen. Prüfe die Firebase-Einstellungen und versuche es später erneut.",
        });
    }

    private async Task<UserProfile> GetProfileAsync(FirebaseSession session, CancellationToken cancellationToken)
    {
        var documentPath = string.Join('/',
            "projects", Uri.EscapeDataString(_options.ProjectId),
            "databases", Uri.EscapeDataString(_options.DatabaseId),
            "documents", "accountPermissions", Uri.EscapeDataString(session.UserId));
        var url = $"https://firestore.googleapis.com/v1/{documentPath}";

        using var request = new HttpRequestMessage(HttpMethod.Get, url);
        request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", session.IdToken);
        using var response = await _httpClient.SendAsync(request, cancellationToken);
        var json = await response.Content.ReadAsStringAsync(cancellationToken);

        if (response.StatusCode == System.Net.HttpStatusCode.NotFound)
            throw new InvalidOperationException("Für diesen Zugang ist noch kein aktives Arbeitskonto eingerichtet.");
        if (!response.IsSuccessStatusCode)
            throw new InvalidOperationException("Das Arbeitskonto konnte gerade nicht geladen werden. Bitte versuche es erneut.");

        using var document = JsonDocument.Parse(json);
        var access = SharedMusicAccess.Parse(document.RootElement);
        if (!access.Receive) throw new InvalidOperationException("Dieses Arbeitskonto ist zurzeit nicht aktiv.");
        return new UserProfile(session.UserId, access.Remove ? UserRole.Editor : UserRole.Member);
    }

    private static string GetAuthenticationError(string responseJson)
    {
        var errorCode = GetAuthenticationErrorCode(responseJson);
        return errorCode switch
        {
            "EMAIL_EXISTS" => "Für diese E-Mail-Adresse gibt es bereits ein Firebase-Konto.",
            "EMAIL_NOT_FOUND" or "INVALID_PASSWORD" or "INVALID_LOGIN_CREDENTIALS" or "USER_DISABLED" =>
                "Die Anmeldung ist fehlgeschlagen. Prüfe E-Mail-Adresse und Passwort.",
            "API_KEY_INVALID" => "Der Firebase-Web-API-Schlüssel in der lokalen Konfiguration ist ungültig.",
            "OPERATION_NOT_ALLOWED" => "Die E-Mail- und Passwortanmeldung ist in Firebase nicht aktiviert.",
            _ => "Die Firebase-Anmeldung ist fehlgeschlagen. Prüfe die lokale Konfiguration und den Firebase-Status."
        };
    }

    private static string GetAuthenticationErrorCode(string responseJson)
    {
        try
        {
            using var document = JsonDocument.Parse(responseJson);
            return document.RootElement.GetProperty("error").GetProperty("message").GetString() ?? "";
        }
        catch (JsonException)
        {
            return "";
        }
    }

    public void Dispose() => _httpClient.Dispose();
}
