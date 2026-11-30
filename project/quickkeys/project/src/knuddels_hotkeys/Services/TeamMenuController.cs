using System.Windows.Threading;
using KnuddelsHotkeys.Interop;

namespace KnuddelsHotkeys.Services;

/// <summary>Keeps the team template reference open only while VK_APPS is held.</summary>
public sealed class TeamMenuController : IDisposable
{
    private const int PollMilliseconds = 40;
    private readonly ITargetWindowService _targetWindows;
    private readonly IKeyState _keyState;
    private readonly Action _onReleased;
    private readonly TeamMenuWindow _window = new();
    private readonly DispatcherTimer _timer;

    public TeamMenuController(ITargetWindowService targetWindows, IKeyState keyState, Action onReleased)
    {
        _targetWindows = targetWindows;
        _keyState = keyState;
        _onReleased = onReleased;
        _timer = new DispatcherTimer(DispatcherPriority.Background)
        {
            Interval = TimeSpan.FromMilliseconds(PollMilliseconds),
        };
        _timer.Tick += Poll;
    }

    public void RequestShow()
    {
        if (!_timer.IsEnabled)
        {
            Poll(this, EventArgs.Empty);
            _timer.Start();
        }
    }

    public void Close()
    {
        _timer.Stop();
        _window.HideMenu();
        _onReleased();
    }

    public void Dispose()
    {
        Close();
        _window.Close();
    }

    private void Poll(object? sender, EventArgs eventArgs)
    {
        if (!_keyState.IsDown(NativeMethods.VkApps))
        {
            Close();
            return;
        }
        _window.ShowAt(_targetWindows.Current());
    }
}
