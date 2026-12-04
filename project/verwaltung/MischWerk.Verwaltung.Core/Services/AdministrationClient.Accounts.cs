using System.Net.Http.Json;
using System.Text.Json;
using MischWerk.Verwaltung.Core.Models;

namespace MischWerk.Verwaltung.Core.Services;

/// <summary>Kontenerstellung und Passwort-E-Mail für neue Konten.</summary>
public sealed partial class AdministrationClient
{
    public async Task<CreatedAccount> CreateFirebaseAccountAsync(string email, CancellationToken cancellationToken = default)
    {
        await RequireOwnerAsync(cancellationToken);
        var normalizedEmail = email.Trim().ToLowerInvariant();
        if (normalizedEmail.Length > 254 || !System.Net.Mail.MailAddress.TryCreate(normalizedEmail, out var parsedEmail) || parsedEmail.Address != normalizedEmail)
            throw new InvalidDataException("Gib eine gültige E-Mail-Adresse ein.");

        var functionUrl = $"https://europe-west3-{Uri.EscapeDataString(_options.ProjectId)}.cloudfunctions.net/createMusikredaktionAccount";
        using var response = await SendAuthenticatedAsync(HttpMethod.Post, functionUrl, new { email = normalizedEmail }, cancellationToken);
        var json = await response.Content.ReadAsStringAsync(cancellationToken);
        if (!response.IsSuccessStatusCode)
        {
            var code = "";
            try
            {
                using var errorDocument = JsonDocument.Parse(json);
                if (errorDocument.RootElement.TryGetProperty("error", out var error))
                    code = error.TryGetProperty("code", out var codeValue) ? codeValue.GetString() ?? "" : "";
            }
            catch (JsonException) { }
            throw new InvalidOperationException(code switch
            {
                "email-already-exists" => "Für diese E-Mail-Adresse gibt es bereits ein Firebase-Konto.",
                "invalid-email" => "Die E-Mail-Adresse ist ungültig.",
                "permission-denied" => "Nur das festgelegte Verwaltungskonto darf neue Konten anlegen.",
                _ => "Das Firebase-Konto konnte nicht angelegt werden. Prüfe die Verbindung und den Firebase-Dienst.",
            });
        }

        using var result = JsonDocument.Parse(json);
        var root = result.RootElement;
        if (!root.TryGetProperty("uid", out var uidValue) || string.IsNullOrWhiteSpace(uidValue.GetString()))
            throw new InvalidDataException("Der Firebase-Dienst hat keine UID für das neue Konto zurückgegeben.");
        var role = root.TryGetProperty("role", out var roleValue) ? roleValue.GetString() : null;
        if (role != "" || !root.TryGetProperty("needsPermissionAssignment", out var needsAssignment) || needsAssignment.ValueKind != JsonValueKind.True)
            throw new InvalidDataException("Der Dienst hat das neue Konto nicht zur ausdrücklichen Berechtigungsvergabe bereitgestellt.");
        return new CreatedAccount(uidValue.GetString()!, normalizedEmail);
    }

    public async Task RequestPasswordResetEmailAsync(string email, CancellationToken ct = default)
    {
        await RequireOwnerAsync(ct);
        using var linked = CancellationTokenSource.CreateLinkedTokenSource(ct, _lifetime.Token);
        using var request = new HttpRequestMessage(HttpMethod.Post, $"https://identitytoolkit.googleapis.com/v1/accounts:sendOobCode?key={Uri.EscapeDataString(_options.ApiKey)}")
        { Content = JsonContent.Create(new { requestType = "PASSWORD_RESET", email = email.Trim() }) };
        request.Headers.TryAddWithoutValidation("X-Firebase-Locale", "de");
        using var response = await _http.SendAsync(request, linked.Token);
        if (!response.IsSuccessStatusCode) throw new InvalidOperationException("Die Passwort-E-Mail konnte nicht angefordert werden. Bitte versuche es erneut.");
    }
}
