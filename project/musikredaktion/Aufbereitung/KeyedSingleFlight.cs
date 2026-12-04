namespace Aufbereitung;

// Gleichzeitige identische MusicBrainz-Anfragen teilen sich eine laufende Aufgabe.
internal sealed class KeyedSingleFlight<T>
{
    sealed class Flight(CancellationTokenSource source)
    {
        public CancellationTokenSource Source { get; } = source;
        public Task<T> Work { get; set; } = Task.FromException<T>(new InvalidOperationException("Single-flight wurde nicht gestartet."));
        public int Waiters { get; set; }
    }
    readonly object sync = new();
    readonly Dictionary<string, Flight> flights = new(StringComparer.Ordinal);

    public async Task<T> Run(string key, Func<CancellationToken, Task<T>> operation, CancellationToken token)
    {
        token.ThrowIfCancellationRequested(); Flight flight;
        lock (sync)
        {
            if (!flights.TryGetValue(key, out flight!))
            {
                flight = new(new CancellationTokenSource()); flights.Add(key, flight);
                flight.Work = Execute(operation, flight.Source.Token);
            }
            flight.Waiters++;
        }
        try { return await flight.Work.WaitAsync(token); }
        finally
        {
            lock (sync)
            {
                if (--flight.Waiters == 0)
                {
                    if (flights.TryGetValue(key, out var current) && ReferenceEquals(current, flight)) flights.Remove(key);
                    if (!flight.Work.IsCompleted)
                    {
                        flight.Source.Cancel();
                        _ = flight.Work.ContinueWith(completed => { _ = completed.Exception; flight.Source.Dispose(); }, CancellationToken.None,
                            TaskContinuationOptions.ExecuteSynchronously, TaskScheduler.Default);
                    }
                    else flight.Source.Dispose();
                }
            }
        }
    }

    static async Task<T> Execute(Func<CancellationToken, Task<T>> operation, CancellationToken token) => await operation(token);
}
