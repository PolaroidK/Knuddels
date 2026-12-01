namespace MischWerk.Musikredaktion.Services;

// Änderungsstream von Katalog und eigener Freigabe sowie lokale Änderungserkennung.
public sealed partial class FirebaseMusicRepository
{
    readonly IMusicCatalogListener? _catalogListener;
    readonly IMusicCatalogListener? _accessListener;
    CancellationTokenSource? _catalogCancellation;
    Task? _catalogTask;
    internal event Action? FileProcessingFinished;

    async Task<(string Token, DateTimeOffset ExpiresAt)> MusicFeedTokenAsync(bool force, CancellationToken ct)
    {
        await _transport.RefreshSessionIfNeededAsync(force, ct);
        return (Session.IdToken, Session.ExpiresAt);
    }

    internal void StartMusicUpdates(Action<MusicCatalogChange> changed, Action<MusicFeedState> state)
    {
        _catalogCancellation?.Cancel();
        if (_catalogListener is null || _disposed) return;
        var cancellation = new CancellationTokenSource();
        _catalogCancellation = cancellation;
        _catalogTask = Task.Run(async () =>
        {
            try
            {
                Task accessTask = _accessListener?.RunAsync(change =>
                {
                    if (_versions.AcceptAccessChange(change)) changed(new("", 0, Reset: true));
                }, value => { if (value is MusicFeedState.AccessDenied or MusicFeedState.Reconnecting) state(value); }, cancellation.Token) ?? Task.CompletedTask;
                await Task.WhenAll(_catalogListener.RunAsync(changed, state, cancellation.Token), accessTask);
            }
            catch (OperationCanceledException) when (cancellation.IsCancellationRequested) { }
            catch (Exception) { if (!cancellation.IsCancellationRequested) state(MusicFeedState.Reconnecting); }
        });
    }

    internal bool NeedsCloudMusicUpdate(MusicCatalogChange change) => _versions.NeedsUpdate(change);

    // Nur tatsächlich gemeldete Dateien lesen; eigene Schreibereignisse werden am bestätigten Hash erkannt.
    internal Task<bool> HasLocalMusicChangesAsync(string musicDirectory, IReadOnlySet<string> paths, CancellationToken ct = default) =>
        _localChanges.HasChangesAsync(musicDirectory, paths, ct);
}
