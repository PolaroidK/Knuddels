using System.IO;
using System.Text.Json;
using MischWerk.Verwaltung.Core.Models;

namespace MischWerk.Verwaltung.Core.Services;

/// <summary>Private Zuordnung zwischen Konto und Teamprofil über manageAccountPermissions (getEditorialBinding/setEditorialBinding).</summary>
public sealed partial class AdministrationClient
{
    const string EditorialBindingLoadError = "Die Profilzuordnung konnte nicht vollständig geladen werden. Bitte lade sie erneut.";
    const string EditorialBindingSaveError = "Der Dienst hat die Profilzuordnung nicht vollständig bestätigt. Bitte lade sie neu, bevor du weiterarbeitest.";

    static string? EditorialBindingResponseError(string? operation) => operation switch
    {
        "getEditorialBinding" => EditorialBindingLoadError,
        "setEditorialBinding" => EditorialBindingSaveError,
        _ => null,
    };

    /// <summary>Prüft die Struktur der Zuordnungsantworten; Fehler führen zu einer verständlichen InvalidDataException.</summary>
    static void ValidateEditorialBindingResponse(JsonElement root, string operation)
    {
        static string RequiredText(JsonElement row, string key) =>
            row.GetProperty(key) is { ValueKind: JsonValueKind.String } value ? value.GetString()! : throw new JsonException();
        if (operation == "getEditorialBinding")
        {
            if (root.GetProperty("profileId").ValueKind is not (JsonValueKind.String or JsonValueKind.Null)) throw new JsonException();
            if (root.GetProperty("revision").GetInt64() < 0) throw new JsonException();
            _ = RequiredText(root, "nick");
            var ids = new HashSet<string>(StringComparer.Ordinal);
            foreach (var row in root.GetProperty("profiles").EnumerateArray())
            {
                var id = RequiredText(row, "id");
                if (string.IsNullOrWhiteSpace(id) || string.IsNullOrWhiteSpace(RequiredText(row, "nick")) || !ids.Add(id)) throw new JsonException();
            }
        }
        else
        {
            if (root.GetProperty("saved").ValueKind != JsonValueKind.True || root.GetProperty("revision").GetInt64() < 1) throw new JsonException();
        }
    }

    public async Task<EditorialBinding> LoadEditorialBindingAsync(string uid, CancellationToken ct = default)
    {
        using var response = await PermissionRequestAsync(new { operation = "getEditorialBinding", uid }, ct);
        var root = response.RootElement;
        var profiles = root.GetProperty("profiles").EnumerateArray()
            .Select(row => new EditorialProfile(row.GetProperty("id").GetString()!, row.GetProperty("nick").GetString()!)).ToArray();
        return new(root.GetProperty("profileId").GetString(), root.GetProperty("revision").GetInt64(), root.GetProperty("nick").GetString()!, profiles);
    }

    public async Task SaveEditorialBindingAsync(string uid, string? profileId, long revision, CancellationToken ct = default)
    {
        using var response = await PermissionRequestAsync(new { operation = "setEditorialBinding", uid, profileId, expectedRevision = revision }, ct);
        // Der Dienst erhöht die Revision bei jeder bestätigten Speicherung genau um eins.
        if (response.RootElement.GetProperty("revision").GetInt64() != revision + 1) throw new InvalidDataException(EditorialBindingSaveError);
    }
}
