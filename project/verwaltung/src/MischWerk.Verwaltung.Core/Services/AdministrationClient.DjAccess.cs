using System.Globalization;
using System.Net;
using System.Text.Json;
using MischWerk.Verwaltung.Core.Models;

namespace MischWerk.Verwaltung.Core.Services;

/// <summary>DJ-Serverzugang je Konto unter users/{uid}/profiles/account/djAccess/server.</summary>
public sealed partial class AdministrationClient
{
    public async Task<DjServerAccess?> LoadDjServerAccessAsync(string targetUid, CancellationToken cancellationToken = default)
    {
        ValidateDjLinkUid(targetUid);
        await RequireOwnerAsync(cancellationToken);
        var url = DjAccessDocumentUrl(targetUid);
        using var response = await SendAuthenticatedAsync(HttpMethod.Get, url, null, cancellationToken);
        var json = await response.Content.ReadAsStringAsync(cancellationToken);
        if (response.StatusCode == HttpStatusCode.NotFound) return null;
        EnsureSuccess(response.StatusCode, json, "Die DJ-Zugangsdaten konnten nicht geladen werden.");

        using var document = JsonDocument.Parse(json);
        if (!document.RootElement.TryGetProperty("fields", out var fields)
            || !TryReadString(fields, "host", out var host)
            || !TryReadString(fields, "mountpoint", out var mountpoint)
            || !TryReadString(fields, "moderatorId", out var moderatorId)
            || !TryReadString(fields, "username", out var username)
            || !TryReadString(fields, "password", out var password)
            || !TryReadInt64(fields, "port", out var port)
            || !fields.TryGetProperty("tls", out var tlsField)
            || !tlsField.TryGetProperty("booleanValue", out var tlsValue)
            || !fields.TryGetProperty("isPublic", out var publicField)
            || !publicField.TryGetProperty("booleanValue", out var publicValue)
            || port is < 1 or > 65535)
            throw new InvalidDataException("Das DJ-Zugangsprofil ist unvollständig oder ungültig.");

        return new DjServerAccess(host, (int)port, mountpoint, moderatorId, username, password, tlsValue.GetBoolean(), publicValue.GetBoolean());
    }

    public async Task SaveDjServerAccessAsync(string targetUid, DjServerAccess access, CancellationToken cancellationToken = default)
    {
        ValidateDjLinkUid(targetUid);
        await RequireOwnerAsync(cancellationToken);
        var host = access.Host.Trim();
        var moderatorId = access.ModeratorId.Trim();
        var username = access.Username.Trim();
        var mountpoint = access.Mountpoint.Trim();
        var expectedMountpoint = FormatModeratorMountpoint(moderatorId);
        if (string.IsNullOrWhiteSpace(targetUid) || targetUid.Length > 128
            || string.IsNullOrWhiteSpace(host) || host.Length > 253 || host.Any(char.IsWhiteSpace) || host.Contains("://") || host.IndexOfAny(['/', '?', '#', '@', '\\']) >= 0
            || access.Port is < 1 or > 65535
            || moderatorId.Length is < 1 or > 15 || !moderatorId.All(char.IsAsciiDigit) || moderatorId.All(character => character == '0')
            || string.IsNullOrWhiteSpace(username) || username.Length > 128
            || string.IsNullOrEmpty(access.Password) || access.Password.Length > 1024
            || mountpoint != expectedMountpoint)
            throw new InvalidDataException("Bitte prüfe Serveradresse, Port, Moderator-ID, Mountpoint, Benutzername und Passwort.");

        var fields = new Dictionary<string, object>
        {
            ["host"] = new { stringValue = host },
            ["port"] = new { integerValue = access.Port.ToString(CultureInfo.InvariantCulture) },
            ["mountpoint"] = new { stringValue = mountpoint },
            ["moderatorId"] = new { stringValue = moderatorId },
            ["username"] = new { stringValue = username },
            ["password"] = new { stringValue = access.Password },
            ["tls"] = new { booleanValue = access.Tls },
            ["isPublic"] = new { booleanValue = access.IsPublic },
            ["updatedAt"] = new { timestampValue = UtcTimestampNow() },
        };

        var mask = string.Join("&", fields.Keys.Select(key => "updateMask.fieldPaths=" + Uri.EscapeDataString(key)));
        using var response = await SendAuthenticatedAsync(HttpMethod.Patch, DjAccessDocumentUrl(targetUid) + "?" + mask, new { fields }, cancellationToken);
        var json = await response.Content.ReadAsStringAsync(cancellationToken);
        EnsureSuccess(response.StatusCode, json, "Die DJ-Zugangsdaten konnten nicht gespeichert werden.");
        try
        {
            using var confirmation = JsonDocument.Parse(json);
            var root = confirmation.RootElement;
            var expectedName = $"projects/{_options.ProjectId}/databases/{_options.DatabaseId}/documents/users/{targetUid}/profiles/account/djAccess/server";
            if (root.GetProperty("name").GetString() != expectedName || string.IsNullOrWhiteSpace(root.GetProperty("updateTime").GetString())) throw new JsonException();
            var confirmedFields = root.GetProperty("fields");
            foreach (var field in JsonSerializer.SerializeToElement(fields).EnumerateObject())
                if (!confirmedFields.TryGetProperty(field.Name, out var confirmed) || !JsonElement.DeepEquals(field.Value, confirmed)) throw new JsonException();
        }
        catch (Exception ex) when (ex is JsonException or KeyNotFoundException or InvalidOperationException)
        { throw new InvalidDataException("Der DJ-Zugang wurde vom Dienst nicht vollständig bestätigt. Bitte lade ihn erneut, bevor du weiterarbeitest."); }
    }

    private string DjAccessDocumentUrl(string targetUid)
    {
        var path = string.Join('/',
            "users", Uri.EscapeDataString(targetUid),
            "profiles", "account", "djAccess", "server");
        return $"{DatabaseDocumentsUrl()}/{path}";
    }

    private static string FormatModeratorMountpoint(string moderatorId) =>
        long.TryParse(moderatorId, NumberStyles.None, CultureInfo.InvariantCulture, out var numericId) && numericId > 0
            ? $"/dj{numericId.ToString("00", CultureInfo.InvariantCulture)}"
            : "";
}
