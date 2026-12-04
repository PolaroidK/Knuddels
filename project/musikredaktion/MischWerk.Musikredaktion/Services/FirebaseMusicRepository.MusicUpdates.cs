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
        // Der Katalogspeicher erfährt jede Meldung vor der Ablaufsteuerung; so kann kein Abgleich
        // eine gemeldete, aber noch nicht nachgelesene Fassung übersehen.
        var catalog = _cloud.Catalog;
        catalog.StartTracking();
        void CatalogChanged(MusicCatalogChange change) { catalog.Report(change); changed(change); }
        void CatalogState(MusicFeedState value) { catalog.FeedState(value); state(value); }
        _catalogTask = Task.Run(async () =>
        {
            try
            {
                Task accessTask = _accessListener?.RunAsync(change =>
                {
                    if (_versions.AcceptAccessChange(change)) CatalogChanged(new("", 0, Reset: true));
                }, value => { if (value is MusicFeedState.AccessDenied or MusicFeedState.Reconnecting) state(value); }, cancellation.Token) ?? Task.CompletedTask;
                await Task.WhenAll(_catalogListener.RunAsync(CatalogChanged, CatalogState, cancellation.Token), accessTask);
            }
            catch (OperationCanceledException) when (cancellation.IsCancellationRequested) { }
            catch (Exception) { if (!cancellation.IsCancellationRequested) CatalogState(MusicFeedState.Reconnecting); }
            finally { if (ReferenceEquals(_catalogCancellation, cancellation)) catalog.StopTracking(); }
        });
    }

    internal bool NeedsCloudMusicUpdate(MusicCatalogChange change) => _versions.NeedsUpdate(change);
    /// <summary>Vom Änderungsstream gesicherter Katalog; für Prüfungen der Kostengrenzen sichtbar.</summary>
    internal MusicCatalogCache CatalogCache => _cloud.Catalog;
    /// <summary>Cloudzugriff für Mess- und Kostenprüfungen.</summary>
    internal FirebaseMusicCloudClient CloudClient => _cloud;

    // Nur tatsächlich gemeldete Dateien lesen; eigene Schreibereignisse werden am bestätigten Hash erkannt.
    internal Task<bool> HasLocalMusicChangesAsync(string musicDirectory, IReadOnlySet<string> paths, CancellationToken ct = default) =>
        _localChanges.HasChangesAsync(musicDirectory, paths, ct);
}
