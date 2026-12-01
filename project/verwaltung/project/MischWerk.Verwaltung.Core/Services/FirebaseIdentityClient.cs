using System.Net.Http.Json;
using System.Text.Json;
using MischWerk.Verwaltung.Core.Models;

namespace MischWerk.Verwaltung.Core.Services;

public sealed class FirebaseIdentityClient : IDisposable
{
    readonly FirebaseOptions _options;
    readonly HttpClient _http;
    public FirebaseIdentityClient(FirebaseOptions options, HttpMessageHandler? handler = null)
    {
        _options = options;
        _http = new HttpClient(handler ?? new HttpClientHandler()) { Timeout = TimeSpan.FromSeconds(30) };
    }
    public async Task<FirebaseSession> SignInAsync(string email, string password, CancellationToken ct = default)
    {
        using var response = await _http.PostAsJsonAsync($"https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key={Uri.EscapeDataString(_options.ApiKey)}",
            new { email = email.Trim(), password, returnSecureToken = true }, ct);
        if (!response.IsSuccessStatusCode) throw new InvalidOperationException("Die Anmeldung ist fehlgeschlagen. Prüfe E-Mail-Adresse und Passwort.");
        try
        {
            using var document = JsonDocument.Parse(await response.Content.ReadAsStringAsync(ct));
            var row = document.RootElement;
            var uid = row.GetProperty("localId").GetString();
            var token = row.GetProperty("idToken").GetString();
            var refresh = row.GetProperty("refreshToken").GetString();
            if (string.IsNullOrWhiteSpace(uid) || string.IsNullOrWhiteSpace(token) || string.IsNullOrWhiteSpace(refresh)) throw new JsonException();
            return new(uid, token, refresh, DateTimeOffset.UtcNow.AddSeconds(int.Parse(row.GetProperty("expiresIn").GetString()!, System.Globalization.CultureInfo.InvariantCulture)), row.GetProperty("email").GetString() ?? email.Trim());
        }
        catch (Exception ex) when (ex is JsonException or KeyNotFoundException or InvalidOperationException or FormatException or OverflowException)
        { throw new InvalidDataException("Der Anmeldedienst hat keine vollständige Sitzung bestätigt."); }
    }
    public void Dispose() => _http.Dispose();
}
