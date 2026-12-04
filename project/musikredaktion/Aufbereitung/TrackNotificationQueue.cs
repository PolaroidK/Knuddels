using System.Runtime.CompilerServices;

namespace Aufbereitung;

// Bündelt Änderungsmeldungen der Titel für den jeweiligen Oberflächenkontext.
internal static class TrackNotificationQueue
{
    sealed class Queue(SynchronizationContext context)
    {
        readonly object gate = new();
        readonly Dictionary<Track, HashSet<string?>> pending = [];
        bool posted;

        public void Enqueue(Track track, string? propertyName)
        {
            bool schedule = false;
            lock (gate)
            {
                if (!pending.TryGetValue(track, out var names)) pending.Add(track, names = new(StringComparer.Ordinal));
                names.Add(propertyName);
                if (!posted) { posted = true; schedule = true; }
            }
            if (schedule)
            {
                // Ein echtes Zeitfenster bündelt auch versetzt eintreffende Dateien.
                _ = PostAfterInterval();
            }
        }

        async Task PostAfterInterval()
        {
            await Task.Delay(150).ConfigureAwait(false);
            context.Post(_ => Flush(), null);
        }

        void Flush()
        {
            KeyValuePair<Track, string?[]>[] changed;
            lock (gate)
            {
                changed = pending.Take(16).Select(pair => new KeyValuePair<Track, string?[]>(pair.Key, pair.Value.ToArray())).ToArray();
                foreach (var item in changed) pending.Remove(item.Key);
            }
            foreach (var item in changed) foreach (string? name in item.Value) item.Key.NotifyChanged(name);
            bool more;
            lock (gate) { more = pending.Count > 0; if (!more) posted = false; }
            if (more) context.Post(_ => Flush(), null);
        }
    }

    static readonly ConditionalWeakTable<SynchronizationContext, Queue> Queues = new();
    internal static void Enqueue(SynchronizationContext context, Track track, string? propertyName) => Queues.GetValue(context, c => new
        Queue(c)).Enqueue(track, propertyName);
}
