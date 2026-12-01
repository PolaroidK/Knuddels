namespace MischWerk.Musikredaktion.Services;

internal sealed class SingleInstanceService : IDisposable
{
    private readonly Mutex _mutex;
    private readonly EventWaitHandle _show;
    private RegisteredWaitHandle? _wait;
    private bool _ownsMutex;

    internal SingleInstanceService(string instanceName = "MischWerk.Musikredaktion")
    {
        _mutex = new Mutex(false, @"Local\" + instanceName);
        _show = new EventWaitHandle(false, EventResetMode.AutoReset, @"Local\" + instanceName + ".Show");
    }

    internal bool TryStart(Action showWindow)
    {
        try { _ownsMutex = _mutex.WaitOne(0); }
        catch (AbandonedMutexException) { _ownsMutex = true; }
        if (!_ownsMutex) { _show.Set(); return false; }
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
