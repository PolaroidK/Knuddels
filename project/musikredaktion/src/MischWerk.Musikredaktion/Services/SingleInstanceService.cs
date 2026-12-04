namespace MischWerk.Musikredaktion.Services;

internal sealed class SingleInstanceService : IDisposable
{
    private readonly Mutex _mutex;
    private readonly EventWaitHandle _show;
    private RegisteredWaitHandle? _wait;
    private readonly string? _legacyInstanceName;
    private bool _ownsMutex;

    internal SingleInstanceService(string instanceName = Aufbereitung.AppPaths.ProductId,
        string? legacyInstanceName = null)
    {
        _legacyInstanceName = legacyInstanceName;
        _mutex = new Mutex(false, @"Local\" + instanceName);
        _show = new EventWaitHandle(false, EventResetMode.AutoReset, @"Local\" + instanceName + ".Show");
    }

    internal bool TryStart(Action showWindow)
    {
        try { _ownsMutex = _mutex.WaitOne(0); }
        catch (AbandonedMutexException) { _ownsMutex = true; }
        if (!_ownsMutex) { _show.Set(); return false; }
        // Eine noch laufende Version bis 1.2 nutzt die bisherige Sperre; sie wird nach vorn geholt.
        if (_legacyInstanceName is not null && Mutex.TryOpenExisting(@"Local\" + _legacyInstanceName, out var legacy))
        {
            legacy.Dispose();
            if (EventWaitHandle.TryOpenExisting(@"Local\" + _legacyInstanceName + ".Show", out var legacyShow))
                using (legacyShow) legacyShow.Set();
            return false;
        }
        _wait = ThreadPool.RegisterWaitForSingleObject(_show, (_, _) => showWindow(), null, Timeout.Infinite, false);
        return true;
    }

    public void Dispose()
    {
        _wait?.Unregister(null);
        _show.Dispose();
        if (_ownsMutex) _mutex.ReleaseMutex();
        _mutex.Dispose();
    }
}
