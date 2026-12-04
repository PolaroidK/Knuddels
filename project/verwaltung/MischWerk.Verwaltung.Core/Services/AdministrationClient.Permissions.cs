using System.IO;
using System.Net.Http;
using System.Text.Json;
using MischWerk.Verwaltung.Core.Models;

namespace MischWerk.Verwaltung.Core.Services;

public sealed partial class AdministrationClient
{
    static readonly string[] ExpectedPermissionKeys = ["scheduleEdit", "scheduleOwnEdit", "scheduleDraft", "scheduleOwnDraft", "pageStartEdit", "pageTeamEdit", "pageWishEdit", "pageScheduleEdit", "pageHistoryEdit", "pageChartsEdit", "pageStartDraft", "pageTeamDraft", "pageWishDraft", "pageScheduleDraft", "pageHistoryDraft", "pageChartsDraft", "designManage", "teamProfilesEdit", "teamOwnEdit", "teamDraft", "teamOwnDraft", "chartsView", "chartsManage", "musicPublish", "musicMetadataEdit", "musicAudioEdit", "djBroadcast"];
    readonly Dictionary<string, long> _privateNameRevisions = new(StringComparer.Ordinal);
    private async Task<JsonDocument> PermissionRequestAsync(object input, CancellationToken ct = default)
    {
        var operation = JsonSerializer.SerializeToElement(input).GetProperty("operation").GetString();
        if (operation != "self") await RequireOwnerAsync(ct);
        try
        {
            var url = $"https://europe-west3-{Uri.EscapeDataString(_options.ProjectId)}.cloudfunctions.net/manageAccountPermissions";
            using var response = await SendAuthenticatedAsync(HttpMethod.Post, url, input, ct);
            var json = await response.Content.ReadAsStringAsync(ct);
            JsonDocument document;
            try { document = JsonDocument.Parse(json); }
            catch (JsonException) { throw new InvalidDataException("Die Berechtigungsverwaltung hat keine gültige Antwort geliefert."); }
            if (response.IsSuccessStatusCode)
            {
                try
                {
                    ValidatePermissionResponse(document.RootElement, operation);
                    return document;
                }
                catch (Exception ex) when (ex is JsonException or InvalidOperationException or KeyNotFoundException or FormatException or OverflowException or ArgumentOutOfRangeException)
                {
                    document.Dispose();
                    throw new InvalidDataException(EditorialBindingResponseError(operation)
                        ?? "Die Antwort der Berechtigungsverwaltung ist unvollständig. Bitte lade den Stand erneut.");
                }
            }
            var code = document.RootElement.TryGetProperty("error", out var error) && error.TryGetProperty("code", out var value) ? value.GetString() : null;
            document.Dispose();
            throw new InvalidOperationException(code switch
            {
                "unauthenticated" => "Bitte melde dich erneut an.",
                "permission_denied" => "Nur das festgelegte Verwaltungskonto darf Berechtigungen vergeben.",
                "permissions_changed" => "Die Berechtigungen wurden inzwischen geändert. Lade den Stand neu; deine Auswahl wurde nicht gespeichert.",
                "owner_protected" => "Deine eigenen Befugnisse bleiben unverändert und werden hier nicht neu vergeben.",
                "account_unavailable" => "Dieses Konto ist gesperrt oder nicht mehr verfügbar. Lade die Kontenliste neu.",
                "binding_changed" => "Die Zuordnung wurde inzwischen geändert. Bitte lade sie neu.",
                "profile_assigned" => "Das Profil ist bereits einem anderen Konto zugeordnet.",
                "profile_unavailable" => "Das Teamprofil ist nicht mehr verfügbar.",
                "nick_required" => "Bitte ordne zuerst einen bestätigten Moderationsnick zu.",
                "invalid_permissions" => "Die Auswahl enthält ungültige Berechtigungen. Bitte lade den aktuellen Stand neu.",
                _ => "Die Berechtigungen konnten gerade nicht verarbeitet werden. Bitte versuche es erneut."
            });
        }
        catch (HttpRequestException) { throw new InvalidOperationException("Die Berechtigungsverwaltung ist nicht erreichbar. Prüfe die Verbindung."); }
        catch (TaskCanceledException) when (!ct.IsCancellationRequested)
        { throw new InvalidOperationException("Die Berechtigungsverwaltung antwortet gerade nicht. Bitte versuche es erneut."); }
    }

    static void ValidatePermissionResponse(JsonElement root, string? operation)
    {
        static void Text(JsonElement row, string key) { if (row.GetProperty(key).ValueKind != JsonValueKind.String) throw new JsonException(); }
        if (operation == "self")
        {
            _ = root.GetProperty("canManagePermissions").GetBoolean();
            foreach (var item in root.GetProperty("catalog").EnumerateArray()) { Text(item,"key"); Text(item,"label"); Text(item,"description"); }
        }
        else if (operation == "list")
        {
            foreach (var row in root.GetProperty("accounts").EnumerateArray())
            {
                Text(row,"uid"); Text(row,"email"); Text(row,"displayName");
                _ = row.GetProperty("enabled").GetBoolean(); _ = row.GetProperty("accountDisabled").GetBoolean(); _ = row.GetProperty("isOwner").GetBoolean();
                _ = row.GetProperty("revision").GetInt64(); _ = row.GetProperty("nameRevision").GetInt64();
                foreach (var value in row.GetProperty("permissions").EnumerateObject()) _ = value.Value.GetBoolean();
            }
            if (root.GetProperty("nextPageToken").ValueKind is not (JsonValueKind.Null or JsonValueKind.String)) throw new JsonException();
        }
        else if (operation is "save" or "setName")
        {
            _ = root.GetProperty("saved").GetBoolean();
            _ = root.GetProperty(operation == "save" ? "revision" : "nameRevision").GetInt64();
        }
        else if (operation == "history")
            foreach (var row in root.GetProperty("entries").EnumerateArray())
            {
                _ = DateTimeOffset.FromUnixTimeMilliseconds(row.GetProperty("changedAt").GetInt64()); _ = row.GetProperty("enabledBefore").GetBoolean(); _ = row.GetProperty("enabledAfter").GetBoolean();
                Text(row,"nameBefore"); Text(row,"nameAfter");
                foreach (var change in row.GetProperty("changes").EnumerateArray()) { Text(change,"label"); _ = change.GetProperty("granted").GetBoolean(); }
            }
        else if (operation is "getEditorialBinding" or "setEditorialBinding")
            ValidateEditorialBindingResponse(root, operation);
    }

    public async Task<PermissionSelf> LoadOwnPermissionsAsync(CancellationToken ct = default)
    {
        using var response = await PermissionRequestAsync(new { operation = "self", schemaVersion = 3 }, ct);
        var root = response.RootElement;
        var catalog = root.GetProperty("catalog").EnumerateArray().Select(item => new PermissionDefinition(
            item.GetProperty("key").GetString()!, item.GetProperty("label").GetString()!, item.GetProperty("description").GetString()!)).ToArray();
        if (catalog.Length != ExpectedPermissionKeys.Length || !catalog.Select(item => item.Key).ToHashSet(StringComparer.Ordinal).SetEquals(ExpectedPermissionKeys)
            || catalog.Any(item => string.IsNullOrWhiteSpace(item.Label)))
            throw new InvalidDataException("Die Berechtigungsverwaltung verwendet noch einen anderen Rechtekatalog. Bitte gleiche Programm und Backendstand ab; es wurden keine Rechte geändert.");
        return new(root.GetProperty("canManagePermissions").GetBoolean(), catalog);
    }

    public async Task<IReadOnlyList<PermissionAccount>> LoadPermissionAccountsAsync(CancellationToken ct = default)
    {
        List<PermissionAccount> result = [];
        string? pageToken = null;
        HashSet<string> pages = new(StringComparer.Ordinal);
        do
        {
            object request = pageToken is null ? new { operation = "list", schemaVersion = 3 } : new { operation = "list", pageToken, schemaVersion = 3 };
            using var response = await PermissionRequestAsync(request, ct);
            var root = response.RootElement;
            foreach (var row in root.GetProperty("accounts").EnumerateArray())
                result.Add(new(row.GetProperty("uid").GetString()!, row.GetProperty("email").GetString()!,
                    row.GetProperty("displayName").GetString() ?? "", row.GetProperty("enabled").GetBoolean(),
                    row.GetProperty("accountDisabled").GetBoolean(), row.GetProperty("isOwner").GetBoolean(),
                    row.GetProperty("revision").GetInt64(), row.GetProperty("nameRevision").GetInt64(), row.GetProperty("permissions").EnumerateObject().ToDictionary(p => p.Name, p => p.Value.GetBoolean())));
            pageToken = root.GetProperty("nextPageToken").GetString();
            if (pageToken is not null && !pages.Add(pageToken)) throw new InvalidDataException("Die Kontenliste konnte nicht vollständig geladen werden.");
        } while (pageToken is not null);
        if (result.Select(a => a.Uid).Distinct(StringComparer.Ordinal).Count() != result.Count
            || result.Any(a => string.IsNullOrWhiteSpace(a.Uid) || string.IsNullOrWhiteSpace(a.Email) || a.Revision < 0 || a.NameRevision < 0
                || a.Permissions.Count != ExpectedPermissionKeys.Length || !a.Permissions.Keys.ToHashSet(StringComparer.Ordinal).SetEquals(ExpectedPermissionKeys)))
            throw new InvalidDataException("Die Kontenliste enthält ungültige oder doppelte Konten. Bitte lade sie erneut.");
        foreach (var account in result) _privateNameRevisions[account.Uid] = account.NameRevision;
        return result.OrderByDescending(item => item.IsOwner).ThenBy(item => item.Label, StringComparer.CurrentCultureIgnoreCase).ToArray();
    }

    public async Task SavePermissionsAsync(PermissionAccount account, bool enabled, string name,
        IReadOnlyDictionary<string, bool> permissions, CancellationToken ct = default)
    {
        if (permissions.Count != ExpectedPermissionKeys.Length || !permissions.Keys.ToHashSet(StringComparer.Ordinal).SetEquals(ExpectedPermissionKeys))
            throw new InvalidDataException("Die Auswahl enthält nicht den aktuellen vollständigen Rechtekatalog. Bitte lade den Stand neu.");
        using var response = await PermissionRequestAsync(new { operation = "save", schemaVersion = 3, uid = account.Uid,
            expectedRevision = account.Revision, expectedNameRevision = account.NameRevision, enabled, displayName = name, permissions }, ct);
        if (!response.RootElement.TryGetProperty("saved", out var saved) || saved.ValueKind != JsonValueKind.True)
            throw new InvalidDataException("Die Berechtigungen wurden nicht ausdrücklich bestätigt.");
    }

    public async Task SavePrivateAccountNameAsync(string uid, string name, CancellationToken ct = default, long? nameRevision = null)
    {
        if (!_privateNameRevisions.ContainsKey(uid)) await LoadPermissionAccountsAsync(ct);
        if (!_privateNameRevisions.TryGetValue(uid, out var cachedRevision)) throw new InvalidDataException("Bitte lade das ausgewählte Konto erneut.");
        var revision = nameRevision ?? cachedRevision;
        using var response = await PermissionRequestAsync(new { operation = "setName", uid, name, expectedNameRevision = revision }, ct);
        if (!response.RootElement.GetProperty("saved").GetBoolean()) throw new InvalidDataException("Der interne Name wurde nicht bestätigt.");
        _privateNameRevisions[uid] = response.RootElement.GetProperty("nameRevision").GetInt64();
    }

    public async Task<IReadOnlyList<PermissionHistoryEntry>> LoadPermissionHistoryAsync(string uid, CancellationToken ct = default)
    {
        using var response = await PermissionRequestAsync(new { operation = "history", uid }, ct);
        // Die Antwort ist bereits vollständig validiert; die Formatierung übernimmt die Oberfläche.
        return response.RootElement.GetProperty("entries").EnumerateArray().Select(row => new PermissionHistoryEntry(
            DateTimeOffset.FromUnixTimeMilliseconds(row.GetProperty("changedAt").GetInt64()),
            row.GetProperty("changes").EnumerateArray().Select(item => new PermissionHistoryChange(
                item.GetProperty("label").GetString()!, item.GetProperty("granted").GetBoolean())).ToArray(),
            row.GetProperty("enabledBefore").GetBoolean(), row.GetProperty("enabledAfter").GetBoolean(),
            row.GetProperty("nameBefore").GetString() != row.GetProperty("nameAfter").GetString())).ToArray();
    }
}
