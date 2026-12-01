using MischWerk.Verwaltung.Core.Models;

namespace MischWerk.Verwaltung.Core.Services;

public interface IAdministrationClient : IDisposable
{
    Task<PermissionSelf> LoadOwnPermissionsAsync(CancellationToken ct = default);
    Task<IReadOnlyList<PermissionAccount>> LoadPermissionAccountsAsync(CancellationToken ct = default);
    Task SavePermissionsAsync(PermissionAccount account, bool enabled, string name, IReadOnlyDictionary<string, bool> permissions, CancellationToken ct = default);
    Task SavePrivateAccountNameAsync(string uid, string name, CancellationToken ct = default, long? nameRevision = null);
    Task<IReadOnlyList<PermissionHistoryEntry>> LoadPermissionHistoryAsync(string uid, CancellationToken ct = default);
    Task<EditorialBinding> LoadEditorialBindingAsync(string uid, CancellationToken ct = default);
    Task SaveEditorialBindingAsync(string uid, string? profileId, long revision, CancellationToken ct = default);
    Task<CreatedAccount> CreateFirebaseAccountAsync(string email, CancellationToken cancellationToken = default);
    Task RequestPasswordResetEmailAsync(string email, CancellationToken ct = default);
    Task<DjServerAccess?> LoadDjServerAccessAsync(string targetUid, CancellationToken cancellationToken = default);
    Task SaveDjServerAccessAsync(string targetUid, DjServerAccess access, CancellationToken cancellationToken = default);
    Task<string> LoadDjKnuddelsNickAsync(string targetUid, CancellationToken cancellationToken = default);
    Task<string> SaveDjKnuddelsNickAsync(string targetUid, string nickname, CancellationToken cancellationToken = default);
}
