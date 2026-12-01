using MischWerk.Verwaltung.Core.Models;

namespace MischWerk.Verwaltung.Core.Services;

/// <summary>Bereits berechtigte Lesestände einer Anmeldung; Änderungen gehen immer zum geschützten Client.</summary>
public sealed class AdministrationSession : IAdministrationClient, ISessionReads
{
    sealed record ReadEntry(Task<object?> Task, long StartedAt, TimeSpan Lifetime);
    readonly IAdministrationClient _inner;
    readonly TimeProvider _clock;
    readonly object _gate = new();
    readonly Dictionary<string, ReadEntry> _reads = new(StringComparer.Ordinal);
    readonly CancellationTokenSource _lifetime = new();
    bool _disposed;
    static readonly TimeSpan MetadataLifetime = TimeSpan.FromMinutes(1);
    static readonly TimeSpan AccessLifetime = TimeSpan.FromSeconds(30);

    public AdministrationSession(IAdministrationClient inner, TimeProvider? clock = null)
    { _inner = inner; _clock = clock ?? TimeProvider.System; }

    public static async Task<AdministrationSession> OpenAsync(IAdministrationClient inner, CancellationToken ct = default)
    {
        // Die Kontenliste besitzt ihre eigene serverseitige Verwaltungsprüfung.
        var selfTask = inner.LoadOwnPermissionsAsync(ct);
        var accountsTask = inner.LoadPermissionAccountsAsync(ct);
        await Task.WhenAll(selfTask, accountsTask);
        if (!selfTask.Result.CanManagePermissions) throw new UnauthorizedAccessException("Dieses Konto darf die Verwaltung nicht öffnen.");
        var session = new AdministrationSession(inner);
        session.Seed("self", selfTask.Result);
        session.Seed("accounts", accountsTask.Result);
        return session;
    }

    void Seed<T>(string key, T value)
    {
        lock (_gate) _reads[key] = new(Task.FromResult<object?>(value), _clock.GetTimestamp(), MetadataLifetime);
    }

    async Task<T> ReadAsync<T>(string key, Func<CancellationToken, Task<T>> load, TimeSpan lifetime, CancellationToken ct)
    {
        ct.ThrowIfCancellationRequested();
        Task<object?> task;
        lock (_gate)
        {
            ObjectDisposedException.ThrowIf(_disposed, this);
            foreach (var stale in _reads.Where(pair => pair.Value.Task.IsCompleted &&
                (pair.Value.Task.IsFaulted || pair.Value.Task.IsCanceled || _clock.GetElapsedTime(pair.Value.StartedAt) >= pair.Value.Lifetime)).Select(pair => pair.Key).ToArray())
                _reads.Remove(stale);
            if (!_reads.TryGetValue(key, out var entry))
            {
                async Task<object?> FetchAsync() => await load(_lifetime.Token).ConfigureAwait(false);
                entry = new(FetchAsync(), _clock.GetTimestamp(), lifetime);
                _reads.Add(key, entry);
            }
            task = entry.Task;
        }
        // Ein abgebrochener Aufrufer beendet nicht den gemeinsamen Abruf anderer Ansichten.
        var value = await task.WaitAsync(ct).ConfigureAwait(false);
        lock (_gate) ObjectDisposedException.ThrowIf(_disposed, this);
        return (T)value!;
    }

    public void InvalidateReads() { lock (_gate) _reads.Clear(); }

    async Task ChangeAsync(Func<Task> change)
    {
        lock (_gate) ObjectDisposedException.ThrowIf(_disposed, this);
        InvalidateReads();
        try { await change().ConfigureAwait(false); }
        finally { InvalidateReads(); }
    }

    public async Task PreloadAsync(CancellationToken ct = default)
    {
        var accounts = await LoadPermissionAccountsAsync(ct).ConfigureAwait(false);
        var permissionAccount = accounts.FirstOrDefault(a => !a.IsOwner && !a.AccountDisabled) ?? accounts.FirstOrDefault();
        var djAccount = accounts.FirstOrDefault(a => !a.AccountDisabled);
        List<Task> tasks = [];
        if (permissionAccount is not null) tasks.Add(LoadPermissionHistoryAsync(permissionAccount.Uid, ct));
        if (djAccount is not null)
        {
            tasks.Add(LoadDjServerAccessAsync(djAccount.Uid, ct));
            tasks.Add(LoadDjKnuddelsNickAsync(djAccount.Uid, ct));
        }
        await Task.WhenAll(tasks).ConfigureAwait(false);
    }

    public Task<PermissionSelf> LoadOwnPermissionsAsync(CancellationToken ct = default) => ReadAsync("self", _inner.LoadOwnPermissionsAsync, MetadataLifetime, ct);
    public Task<IReadOnlyList<PermissionAccount>> LoadPermissionAccountsAsync(CancellationToken ct = default) => ReadAsync("accounts", _inner.LoadPermissionAccountsAsync, MetadataLifetime, ct);
    public Task<IReadOnlyList<PermissionHistoryEntry>> LoadPermissionHistoryAsync(string uid, CancellationToken ct = default) => ReadAsync("history:" + uid, token => _inner.LoadPermissionHistoryAsync(uid, token), MetadataLifetime, ct);
    public Task<EditorialBinding> LoadEditorialBindingAsync(string uid, CancellationToken ct = default) => _inner.LoadEditorialBindingAsync(uid, ct);
    public Task SaveEditorialBindingAsync(string uid, string? profileId, long revision, CancellationToken ct = default) => ChangeAsync(() => _inner.SaveEditorialBindingAsync(uid, profileId, revision, ct));
    public Task<DjServerAccess?> LoadDjServerAccessAsync(string targetUid, CancellationToken cancellationToken = default) => ReadAsync("access:" + targetUid, token => _inner.LoadDjServerAccessAsync(targetUid, token), AccessLifetime, cancellationToken);
    public Task<string> LoadDjKnuddelsNickAsync(string targetUid, CancellationToken cancellationToken = default) => ReadAsync("nick:" + targetUid, token => _inner.LoadDjKnuddelsNickAsync(targetUid, token), AccessLifetime, cancellationToken);
    public Task SavePermissionsAsync(PermissionAccount account, bool enabled, string name, IReadOnlyDictionary<string, bool> permissions, CancellationToken ct = default) => ChangeAsync(() => _inner.SavePermissionsAsync(account, enabled, name, permissions, ct));
    public Task SavePrivateAccountNameAsync(string uid, string name, CancellationToken ct = default, long? nameRevision = null) => ChangeAsync(() => _inner.SavePrivateAccountNameAsync(uid, name, ct, nameRevision));
    public Task SaveDjServerAccessAsync(string targetUid, DjServerAccess access, CancellationToken cancellationToken = default) => ChangeAsync(() => _inner.SaveDjServerAccessAsync(targetUid, access, cancellationToken));
    public async Task<string> SaveDjKnuddelsNickAsync(string targetUid, string nickname, CancellationToken cancellationToken = default)
    {
        string result = "";
        await ChangeAsync(async () => result = await _inner.SaveDjKnuddelsNickAsync(targetUid, nickname, cancellationToken));
        return result;
    }
    public async Task<CreatedAccount> CreateFirebaseAccountAsync(string email, CancellationToken cancellationToken = default)
    {
        CreatedAccount? result = null;
        await ChangeAsync(async () => result = await _inner.CreateFirebaseAccountAsync(email, cancellationToken));
        return result!;
    }
    public Task RequestPasswordResetEmailAsync(string email, CancellationToken ct = default) => ChangeAsync(() => _inner.RequestPasswordResetEmailAsync(email, ct));
    public void Dispose()
    {
        lock (_gate) { if (_disposed) return; _disposed = true; _reads.Clear(); }
        _lifetime.Cancel(); _inner.Dispose();
    }
}
