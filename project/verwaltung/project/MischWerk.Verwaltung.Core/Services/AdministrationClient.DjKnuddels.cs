using System.IO;
using System.Net;
using System.Net.Http;
using System.Text;
using System.Text.Json;

namespace MischWerk.Verwaltung.Core.Services;

public sealed partial class AdministrationClient
{
    private static JsonDocument ParseDjLinkResponse(string json)
    {
        try { return JsonDocument.Parse(json); }
        catch (JsonException) { throw new InvalidDataException("Der Dienst hat eine ungültige Antwort zur Knuddels-Zuordnung geliefert."); }
    }

    private async Task<HttpResponseMessage> SendDjLinkRequestAsync(HttpMethod method, string url, object? body, CancellationToken cancellationToken)
    {
        try { return await SendAuthenticatedAsync(method, url, body, cancellationToken); }
        catch (HttpRequestException) { throw new InvalidOperationException("Die Knuddels-Zuordnung ist gerade nicht erreichbar. Prüfe die Verbindung."); }
        catch (TaskCanceledException) when (!cancellationToken.IsCancellationRequested)
        { throw new InvalidOperationException("Der Abruf der Knuddels-Zuordnung hat zu lange gedauert. Bitte versuche es erneut."); }
    }

    private static void ValidateDjLinkUid(string uid)
    {
        if (string.IsNullOrWhiteSpace(uid) || uid.Length > 128 || uid.Contains('/') || uid.Any(char.IsControl))
            throw new InvalidDataException("Bitte wähle ein gültiges DJ-Konto.");
    }

    public async Task<string> LoadDjKnuddelsNickAsync(string targetUid, CancellationToken cancellationToken = default)
    {
        await RequireOwnerAsync(cancellationToken);
        ValidateDjLinkUid(targetUid);
        var url = $"{DatabaseDocumentsUrl()}/djKnuddelsLinks/{Uri.EscapeDataString(targetUid)}";
        using var response = await SendDjLinkRequestAsync(HttpMethod.Get, url, null, cancellationToken);
        var json = await response.Content.ReadAsStringAsync(cancellationToken);
        if (response.StatusCode == HttpStatusCode.NotFound) return "";
        EnsureSuccess(response.StatusCode, json, "Die Knuddels-Zuordnung konnte nicht geladen werden.");
        using var document = ParseDjLinkResponse(json);
        if (!document.RootElement.TryGetProperty("fields", out var fields)
            || !TryReadString(fields, "nick", out var nick) || string.IsNullOrWhiteSpace(nick)
            || nick.Length > 50 || nick.Any(char.IsControl))
            throw new InvalidDataException("Die gespeicherte Knuddels-Zuordnung ist ungültig.");
        return nick;
    }

    public async Task<string> SaveDjKnuddelsNickAsync(string targetUid, string nickname, CancellationToken cancellationToken = default)
    {
        await RequireOwnerAsync(cancellationToken);
        ValidateDjLinkUid(targetUid);
        string nick;
        try { nick = nickname.Trim().Normalize(NormalizationForm.FormC); }
        catch (ArgumentException) { throw new InvalidDataException("Der Knuddels-Nick enthält ungültige Zeichen."); }
        if (nick.Length > 50 || nick.Any(char.IsControl))
            throw new InvalidDataException("Der Knuddels-Nick darf höchstens 50 Zeichen und keine Steuerzeichen enthalten.");
        var url = $"https://europe-west3-{Uri.EscapeDataString(_options.ProjectId)}.cloudfunctions.net/studioWishAction";
        using var response = await SendDjLinkRequestAsync(HttpMethod.Post, url,
            new { operation = "setDjKnuddelsLink", uid = targetUid, knuddelsNick = nick }, cancellationToken);
        var json = await response.Content.ReadAsStringAsync(cancellationToken);
        using var document = ParseDjLinkResponse(json);
        var root = document.RootElement;
        if (!response.IsSuccessStatusCode)
        {
            var code = root.TryGetProperty("error", out var error) && error.TryGetProperty("code", out var value) ? value.GetString() : null;
            throw new InvalidOperationException(code switch
            {
                "nickname_already_linked" => "Dieser Knuddels-Nick ist bereits einem anderen DJ-Konto zugeordnet.",
                "editor_required" => "Nur das festgelegte Verwaltungskonto darf die Knuddels-Zuordnung ändern.",
                "dj_access_required" => "Speichere zuerst einen gültigen DJ-Zugang für dieses Konto.",
                "dj_account_unavailable" => "Das ausgewählte DJ-Konto ist nicht mehr verfügbar.",
                "invalid_knuddels_nick" => "Bitte prüfe den Knuddels-Nick. Er darf höchstens 50 Zeichen und keine Steuerzeichen enthalten.",
                "unauthenticated" => "Bitte melde dich erneut an.",
                _ => "Die Knuddels-Zuordnung konnte nicht gespeichert werden. Prüfe die Verbindung und versuche es erneut."
            });
        }
        if (!root.TryGetProperty("saved", out var saved) || saved.ValueKind != JsonValueKind.True
            || !root.TryGetProperty("knuddelsNick", out var confirmed) || confirmed.GetString() != nick)
            throw new InvalidDataException("Der Dienst hat die Knuddels-Zuordnung nicht vollständig bestätigt.");
        return nick;
    }
}
