using System.IO;
using System.Net.Http;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using Aufbereitung;
using MischWerk.Musikredaktion.Models;

namespace MischWerk.Musikredaktion.Services;

// Einstieg der Oberfläche in den gemeinsamen Musikbestand. Verbindet Datenzugriff
// (FirebaseMusicCloudClient), Sync-Engine, lokale Zustandsablage, Dateisperre und
// Änderungsstream; enthält selbst keine Abgleichs- oder Firestore-Logik.
public sealed partial class FirebaseMusicRepository : IDisposable
{
    readonly FirebaseAuthenticatedTransport _transport;
    readonly FirebaseMusicCloudClient _cloud;
    readonly FirebaseFingerprintLookup _fingerprint;
    readonly SharedMusicLocalState _localState;
    readonly MusicFileLock _fileLock = new();
    readonly LocalMusicChangeDetector _localChanges;
    readonly MusicCatalogVersions _versions = new();
    readonly SemaphoreSlim _syncGate = new(1, 1);
    bool _disposed;

    public FirebaseMusicRepository(FirebaseOptions options, FirebaseSession session)
        : this(options, session, new HttpClientHandler(), enableRealtime: true)
    {
    }

    internal FirebaseMusicRepository(FirebaseOptions options, FirebaseSession session, HttpMessageHandler handler,
        FirebaseSessionStore? store = null, string? localStateDirectory = null,
        IMusicCatalogListener? catalogListener = null, bool enableRealtime = false)
    {
        _localState = new(localStateDirectory ?? Path.Combine(
            Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "MischWerk", "Musikredaktion"));
        _transport = new(options, session, handler, store ?? FirebaseSessionStore.Default);
        _cloud = new(options, _transport, new FirebaseAudioStorage(options, _transport), _versions, MusicCatalogStore.For(_localState.Directory, options));
        _fingerprint = new(options, _transport);
        _localChanges = new(_fileLock);
        _fileLock.ProcessingFinished += () => FileProcessingFinished?.Invoke();
        // Der Stream beginnt beim gespeicherten Änderungsstand statt mit allen Katalogdokumenten.
        _catalogListener = catalogListener ?? (enableRealtime ? new FirestoreCatalogListener(options, MusicFeedTokenAsync, since: () => _cloud.Catalog.ChangesSince()) : null);
        _accessListener = enableRealtime ? new FirestoreCatalogListener(options, MusicFeedTokenAsync, documentPath: "accountPermissions/" + session.UserId) : null;
    }

    FirebaseSession Session => _transport.Session;

    public static string CreateDocumentId(string title, string artist)
    {
        var key = TitleKey.Create(title, artist);
        return Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(key))).ToLowerInvariant();
    }

    public Task<IReadOnlyList<MusicEntry>> LoadSharedCatalogAsync(CancellationToken ct = default) => _cloud.LoadSharedCatalogAsync(ct);

    public Task<SharedMusicSyncResult> SynchronizeMusicAsync(string musicDirectory, CancellationToken ct = default, bool verifyContent = true,
        IProgress<SharedMusicSyncProgress>? progress = null, IReadOnlySet<string>? requestedDownloadIds = null,
        IReadOnlySet<string>? changedLocalPaths = null, bool restoreMissingDownloads = false,
        SharedMusicSyncControl? control = null, SharedMusicRetrySelection? retrySelection = null, bool fullCatalog = true)
    {
        // Auch bereits erfüllte awaits dürfen Datei- und Journalarbeit nicht auf den UI-Thread ziehen.
        var downloads = requestedDownloadIds?.ToHashSet(StringComparer.Ordinal);
        var paths = changedLocalPaths?.ToHashSet(StringComparer.OrdinalIgnoreCase);
        var retry = retrySelection is null ? null : new SharedMusicRetrySelection(
            retrySelection.LocalPaths.ToHashSet(StringComparer.OrdinalIgnoreCase), retrySelection.DownloadIds.ToHashSet(StringComparer.Ordinal));
        return Task.Run(() => SynchronizeMusicCoreAsync(musicDirectory, ct, verifyContent, progress, downloads, paths, restoreMissingDownloads, control, retry, fullCatalog), ct);
    }

    async Task<SharedMusicSyncResult> SynchronizeMusicCoreAsync(string musicDirectory, CancellationToken ct, bool verifyContent,
        IProgress<SharedMusicSyncProgress>? progress, IReadOnlySet<string>? requestedDownloadIds, IReadOnlySet<string>? changedLocalPaths, bool restoreMissingDownloads,
        SharedMusicSyncControl? control, SharedMusicRetrySelection? retrySelection, bool fullCatalog)
    {
        _cloud.EnsureStorageConfigured();
        await _syncGate.WaitAsync(ct);
        try
        {
            // Der Bearbeitungsstand der aktuellen Datenwurzel wird je Lauf ausdrücklich übergeben.
            var engine = new SharedMusicSyncEngine(_cloud, _localState, _fileLock, _localChanges, ProcessingCache.For(AppPaths.DataRoot),
                Path.GetFullPath(musicDirectory), ct, verifyContent, progress, requestedDownloadIds, changedLocalPaths, restoreMissingDownloads, control, retrySelection, fullCatalog);
            var result = await engine.RunAsync();
            if (result.Metrics is { } metrics) SharedMusicMetricsLog.Append(_localState.Directory, metrics);
            return result;
        }
        finally { _syncGate.Release(); }
    }

    // Nur Fingerabdruck und Dauer verlassen den PC. Der Anwendungsschlüssel bleibt im Dienst.
    public Task<List<Recording>> IdentifyMusicAsync(Track track, CancellationToken ct, Action<string>? status = null) =>
        _fingerprint.IdentifyMusicAsync(track, ct, status);
    internal Task<List<Recording>> LookupMusicFingerprintAsync(AudioFingerprint fingerprint, CancellationToken ct) =>
        _fingerprint.LookupMusicFingerprintAsync(fingerprint, ct);

    public Task<IDisposable> AcquireFileProcessingAsync(CancellationToken ct = default) => _fileLock.AcquireProcessingAsync(ct);
    public void RememberLocalRenames(string root, IReadOnlyDictionary<string, string> changes) => _localState.RememberRenames(root, changes);
    internal SharedMusicSyncJournal CreateSyncJournal(string root) => _localState.CreateSyncJournal(Session.UserId, root);

    /// <summary>Lesende eigene Rechteauskunft aus <c>accountPermissions/{uid}</c>.</summary>
    internal Task<SharedMusicAccess> ReadSharedMusicAccessAsync(CancellationToken ct) => _cloud.ReadAccessAsync(ct);
    internal Task<JsonElement?> ReadCatalogDocumentAsync(string id, CancellationToken ct) => _cloud.ReadCatalogDocumentAsync(id, ct);

    public void Dispose()
    {
        if (_disposed) return;
        _disposed = true;
        _catalogCancellation?.Cancel();
        if (_catalogTask is not null && _catalogCancellation is { } cancellation)
            _ = _catalogTask.ContinueWith(_ => cancellation.Dispose(), TaskScheduler.Default);
        _transport.Dispose();
    }
}
