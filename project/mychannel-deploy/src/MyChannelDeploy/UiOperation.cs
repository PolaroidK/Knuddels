using System.Windows;

namespace MyChannelDeploy;

/// <summary>Hält den Dispatcher frei und schließt erst nach sicherem Ende einer laufenden Änderung.</summary>
internal sealed class UiOperation
{
    private readonly Window _window;
    private readonly Action<bool> _busy;
    private readonly Action<Exception> _error;
    private CancellationTokenSource? _cancellation;
    private bool _closeRequested;
    private Task _cancelling = Task.CompletedTask;
    internal Task Pending { get; private set; } = Task.CompletedTask;
    internal bool Running => _cancellation is not null;

    internal UiOperation(Window window, Action<bool> busy, Action<Exception> error)
    {
        _window = window; _busy = busy; _error = error;
        window.Closing += (_, e) =>
        {
            if (!Running) return;
            e.Cancel = true; _closeRequested = true; _cancelling = _cancellation!.CancelAsync();
            window.Title = "Vorgang wird abgebrochen …";
        };
    }

    internal void Run(Func<CancellationToken, Task> work, Action? success = null)
    {
        if (Running) return;
        _cancellation = new(); _busy(true);
        var cancellation = _cancellation;
        Pending = _window.Dispatcher.InvokeAsync(() => ExecuteAsync(work, success, cancellation)).Task.Unwrap();
    }

    private async Task ExecuteAsync(Func<CancellationToken, Task> work, Action? success, CancellationTokenSource cancellation)
    {
        var completed = false;
        try { cancellation.Token.ThrowIfCancellationRequested(); await work(cancellation.Token); completed = !cancellation.IsCancellationRequested; }
        catch (OperationCanceledException) when (cancellation.IsCancellationRequested) { }
        catch (Exception error) { _error(error); }
        finally
        {
            try { await _cancelling; }
            catch (Exception error) { _error(error); }
            finally { _cancellation = null; cancellation.Dispose(); _busy(false); }
        }
        if (_closeRequested) _window.Close();
        else if (completed) success?.Invoke();
    }
}
