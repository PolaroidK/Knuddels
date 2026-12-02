using System.Text.Json;

using static MischWerk.Musikredaktion.Services.FirestoreMusicCodec;

namespace MischWerk.Musikredaktion.Services;

internal enum CatalogReadMode { Full, Changes, Pending }

// Entscheidet, wie der gemeinsame Katalog für einen Abgleich gelesen wird, und hält
// dafür nur Kennungen, Versionsstempel und offene Änderungsmeldungen im Arbeitsspeicher.
// Die Katalogdokumente selbst liegen im dauerhaften SQLite-Speicher (MusicCatalogStore).
//
// - Full: vollständige Abfrage. Ohne bestätigten lokalen Stand, bei ausdrücklichem
//   Abgleich und spätestens FullInterval (ein Tag) nach der letzten vollständigen Abfrage.
//   Der Zeitpunkt der letzten vollständigen Abfrage liegt im SQLite-Speicher und rückt erst
//   nach erfolgreicher Übernahme vor; nach Offlinezeit oder Neustart holt der nächste Lauf
//   den Sicherheitsabgleich daher zuverlässig nach. Es gibt keinen eigenen Zeitgeber.
// - Changes: Änderungsabfrage über das serverseitig gesetzte updatedAt ab dem
//   gespeicherten Stand abzüglich ChangeOverlap, dazu eine Zählabfrage gegen harte
//   Löschungen. Nach Neustart, Offlinezeit, Unterbrechung oder Reset des Streams.
// - Pending: nur die vom ununterbrochen verbundenen Änderungsstream gemeldeten Titel
//   gezielt nachlesen, solange der letzte bestätigte Abgleich höchstens VerifyInterval zurückliegt.
internal sealed class MusicCatalogCache(MusicCatalogStore store)
{
    /// <summary>syncSharedMusic setzt updatedAt vor dem Commit und läuft höchstens 120 Sekunden;
    /// die Überlappung deckt verspätete Commits und Uhrabweichungen der Funktionsinstanzen ab.</summary>
    internal static readonly TimeSpan ChangeOverlap = TimeSpan.FromMinutes(10);

    readonly object _gate = new();
    Dictionary<string, long>? _versions;
    // Gemeldete, noch nicht nachgelesene Fassungen; 0 bedeutet „unbedingt nachlesen“.
    readonly Dictionary<string, long> _pending = new(StringComparer.Ordinal);
    bool _tracked, _connected, _resetPending;

    internal MusicCatalogStore LocalStore => store;
    /// <summary>Täglicher vollständiger Sicherheitsabgleich gegen Eingriffe am Musikdienst vorbei
    /// (Konsole, Import, Wiederherstellung, harte Löschung bei gleicher Dokumentanzahl).</summary>
    internal TimeSpan FullInterval { get; set; } = TimeSpan.FromDays(1);
    internal TimeSpan VerifyInterval { get; set; } = TimeSpan.FromHours(12);
    /// <summary>Ab so vielen offenen Einzelmeldungen ist eine Änderungsabfrage günstiger.</summary>
    internal int MaximumTargetedReads { get; set; } = 250;
    internal Func<DateTimeOffset> Clock { get; set; } = () => DateTimeOffset.UtcNow;

    internal CatalogReadMode Decide(bool full)
    {
        var state = store.Read();
        DateTimeOffset now = Clock();
        if (full || !state.Complete || now - state.FullAt >= FullInterval) return CatalogReadMode.Full;
        lock (_gate)
            return _tracked && _connected && !_resetPending && now - state.VerifiedAt < VerifyInterval && _pending.Count <= MaximumTargetedReads
                ? CatalogReadMode.Pending : CatalogReadMode.Changes;
    }

    /// <summary>Untergrenze für Änderungsabfrage und Änderungsstream; ohne bestätigten Stand keine.</summary>
    internal DateTimeOffset? ChangesSince()
    {
        var state = store.Read();
        if (!state.Complete) return null;
        return state.MaxUpdatedAt <= 0 ? DateTimeOffset.UnixEpoch : new DateTimeOffset(state.MaxUpdatedAt, TimeSpan.Zero) - ChangeOverlap;
    }

    internal void StartTracking() { lock (_gate) { _tracked = true; _connected = false; } }
    internal void StopTracking() { lock (_gate) { _tracked = false; _connected = false; } }

    internal void FeedState(MusicFeedState state)
    {
        lock (_gate)
        {
            if (state == MusicFeedState.Connected) _connected = true;
            // Während einer Unterbrechung können Meldungen fehlen: danach per Änderungsabfrage nachholen.
            else { _connected = false; _resetPending = true; }
        }
    }

    internal void Report(MusicCatalogChange change)
    {
        lock (_gate)
        {
            if (change.Reset) { _resetPending = true; return; }
            if (change.DocumentId.Length == 0) return;
            if (change.Deleted || change.Version == 0) { _pending[change.DocumentId] = 0; return; }
            if (KnownLocked().TryGetValue(change.DocumentId, out long known) && change.Version <= known) return;
            if (_pending.TryGetValue(change.DocumentId, out long reported) && (reported == 0 || reported >= change.Version)) return;
            _pending[change.DocumentId] = change.Version;
        }
    }

    /// <summary>Vollständige Abfrage übernehmen. Erst danach gilt der lokale Stand als vollständig.</summary>
    internal void Fill(IReadOnlyList<JsonElement> documents)
    {
        store.ReplaceAll(documents, Clock());
        lock (_gate)
        {
            _versions = null;
            // Offene Meldungen ohne passende Fassung bleiben erhalten: Ein während der seitenweisen
            // Abfrage neu angelegter Titel wird so gezielt nachgelesen.
            foreach (var document in documents) Settle(document);
            _resetPending = false;
        }
    }

    /// <summary>Änderungsabfrage übernehmen und den Änderungsstand vorrücken.</summary>
    internal void ApplyChanges(IReadOnlyList<JsonElement> documents)
    {
        store.ApplyChanges(documents, Clock());
        lock (_gate)
        {
            foreach (var document in documents) RememberLocked(document);
            _resetPending = false;
        }
    }

    internal void Store(JsonElement document)
    {
        store.Store(document);
        lock (_gate) RememberLocked(document);
    }

    internal void Remove(string id)
    {
        store.Delete(id);
        lock (_gate) { KnownLocked().Remove(id); _pending.Remove(id); }
    }

    internal IReadOnlyList<string> PendingIds() { lock (_gate) return _pending.Keys.ToArray(); }

    void RememberLocked(JsonElement document)
    {
        string id = ReadDocumentId(document);
        long version = Version(document);
        var known = KnownLocked();
        if (!known.TryGetValue(id, out long before) || version >= before) known[id] = version;
        Settle(document);
    }

    void Settle(JsonElement document)
    {
        string id = ReadDocumentId(document);
        if (_pending.TryGetValue(id, out long reported) && (reported == 0 || Version(document) >= reported)) _pending.Remove(id);
    }

    Dictionary<string, long> KnownLocked() => _versions ??= store.Versions();

    static long Version(JsonElement document) =>
        document.TryGetProperty("updateTime", out var value) ? MusicCatalogVersions.Parse(value.GetString()) : 0;
}
