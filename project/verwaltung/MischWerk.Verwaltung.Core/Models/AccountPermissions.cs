namespace MischWerk.Verwaltung.Core.Models;

public sealed record PermissionDefinition(string Key, string Label, string Description);
public sealed record PermissionAccount(string Uid, string Email, string DisplayName, bool Enabled,
    bool AccountDisabled, bool IsOwner, long Revision, long NameRevision, IReadOnlyDictionary<string, bool> Permissions)
{
    public string Label => string.IsNullOrWhiteSpace(DisplayName) ? Email : $"{DisplayName} · {Email}";
    public override string ToString() => Label;
}
public sealed record PermissionSelf(bool CanManagePermissions, IReadOnlyList<PermissionDefinition> Catalog);

/// <summary>Eine vom Server bestätigte Rechteänderung; die Darstellung übernimmt die Oberfläche.</summary>
public sealed record PermissionHistoryChange(string Label, bool Granted);
/// <summary>Ein Verlaufseintrag ohne private Namenswerte; nur die Tatsache einer Namensänderung bleibt erhalten.</summary>
public sealed record PermissionHistoryEntry(DateTimeOffset ChangedAt, IReadOnlyList<PermissionHistoryChange> Changes,
    bool EnabledBefore, bool EnabledAfter, bool NameChanged);
