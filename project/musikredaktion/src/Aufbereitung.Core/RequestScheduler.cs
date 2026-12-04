using System.Net;
using System.Net.Http;

namespace Aufbereitung;

internal sealed class ProviderPauseException(string provider, DateTimeOffset retryAt)
    : HttpRequestException(provider + " ist vorübergehend nicht erreichbar. Andere Quellen werden weiter geprüft.")
{
    public DateTimeOffset RetryAt { get; } = retryAt;
    public static ProviderPauseException FromResponse(string provider, HttpResponseMessage response)
    {
        var now = DateTimeOffset.UtcNow;
        var retry = response.Headers.RetryAfter;
        var until = retry?.Date ?? now + (retry?.Delta ?? TimeSpan.FromSeconds(30));
        if (until < now.AddSeconds(30)) until = now.AddSeconds(30);
        return new(provider, until);
    }
}

internal enum RequestHealth { Success, Failure, Neutral }

// Startabstände und gleichzeitig offene Antworten sind getrennte Grenzen.
// Eine langsame Antwort darf den nächsten zulässigen Aufruf nicht aufhalten.
internal sealed class RequestScheduler(string provider, TimeSpan interval, int concurrency = 4,
    TimeSpan? cooldown = null, Func<DateTimeOffset>? clock = null)
{
    readonly ProviderQueue queue = new(concurrency);
    readonly SemaphoreSlim slots = new(concurrency, concurrency), starts = new(1, 1);
    readonly object health = new();
    readonly Func<DateTimeOffset> now = clock ?? (() => DateTimeOffset.UtcNow);
    readonly TimeSpan pause = cooldown ?? TimeSpan.FromSeconds(30);
    DateTimeOffset nextStart, unavailableUntil, serverPauseUntil;
    int failures;
    TaskCompletionSource<bool> healthChanged = NewSignal();
    static TaskCompletionSource<bool> NewSignal() => new(TaskCreationOptions.RunContinuationsAsynchronously);

    void WakeWaiters() { healthChanged.TrySetResult(true); healthChanged = NewSignal(); }

    void Available()
    {
        lock (health)
        {
            var until = unavailableUntil > serverPauseUntil ? unavailableUntil : serverPauseUntil;
            if (until > now()) throw new ProviderPauseException(provider, until);
        }
    }
    public void ReportSuccess()
    {
        lock (health) { failures = 0; unavailableUntil = default; }
    }
    public void ReportFailure(DateTimeOffset? retryAt = null)
    {
        lock (health)
        {
            if (retryAt is DateTimeOffset until && until > serverPauseUntil) serverPauseUntil = until;
            if (++failures >= 3) { unavailableUntil = now() + pause; failures = 0; }
            if (unavailableUntil > now() || serverPauseUntil > now()) WakeWaiters();
        }
    }
    public void PauseUntil(DateTimeOffset retryAt)
    {
        lock (health) if (retryAt > serverPauseUntil) { serverPauseUntil = retryAt; WakeWaiters(); }
    }
    public Task<T> Run<T>(Func<Task<T>> send, CancellationToken token, Func<T, RequestHealth>? classify = null)
    {
        token.ThrowIfCancellationRequested();
        // Auch bereits wartende Aufrufer prüfen den Unterbrecher unmittelbar.
        try { Available(); }
        catch (ProviderPauseException ex) { return Task.FromException<T>(ex); }
        return queue.Run(() => RunCore(send, token, classify), token);
    }
    async Task<T> RunCore<T>(Func<Task<T>> send, CancellationToken token, Func<T, RequestHealth>? classify)
    {
        token.ThrowIfCancellationRequested(); Available();
        await slots.WaitAsync(token);
        try
        {
            await starts.WaitAsync(token);
            try
            {
                while (true)
                {
                    token.ThrowIfCancellationRequested(); Available();
                    var wait = nextStart - now();
                    if (wait <= TimeSpan.Zero) break;
                    Task changed; lock (health) changed = healthChanged.Task;
                    Available();
                    await Task.WhenAny(Task.Delay(wait, token), changed);
                }
                token.ThrowIfCancellationRequested(); Available(); nextStart = now() + interval;
            }
            finally { starts.Release(); }
            try
            {
                using var timing = PerformanceTrace.Measure(provider + ".Netz");
                var value = await send(); token.ThrowIfCancellationRequested();
                switch (classify?.Invoke(value) ?? RequestHealth.Success)
                {
                    case RequestHealth.Success: ReportSuccess(); break;
                    case RequestHealth.Failure: ReportFailure(); break;
                }
                return value;
            }
            catch (ProviderPauseException ex)
            {
                PauseUntil(ex.RetryAt);
                throw;
            }
            catch (Exception ex) when (ex is HttpRequestException { StatusCode: null or HttpStatusCode.RequestTimeout or HttpStatusCode.TooManyRequests or
                HttpStatusCode.InternalServerError or HttpStatusCode.BadGateway or HttpStatusCode.ServiceUnavailable or HttpStatusCode.GatewayTimeout } ||
                ex is OperationCanceledException && !token.IsCancellationRequested)
            {
                ReportFailure();
                throw;
            }
        }
        finally { slots.Release(); }
    }
}
