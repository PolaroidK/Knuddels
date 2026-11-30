using System.Windows.Threading;
using KnuddelsHotkeys.Core;
using KnuddelsHotkeys.Interop;

namespace KnuddelsHotkeys.Services;

/// <summary>Polls only from the WPF thread and owns the non-activating reminder window.</summary>
public sealed class OverlayController : IDisposable
{
    private const int PollMilliseconds = 40;
    private readonly ITargetWindowService _targetWindows;
    private readonly IKeyState _keyState;
    private readonly Func<AppConfiguration> _configuration;
    private readonly QuickkeyOverlayWindow _window = new();
    private readonly OverlayHoldTrigger _trigger = new();
    private readonly DispatcherTimer _timer;
    private TargetWindow? _lastEligibleTarget;

    public OverlayController(
        ITargetWindowService targetWindows,
        IKeyState keyState,
        Func<AppConfiguration> configuration)
    {
        _targetWindows = targetWindows;
        _keyState = keyState;
        _configuration = configuration;
        _timer = new DispatcherTimer(DispatcherPriority.Background)
        {
            Interval = TimeSpan.FromMilliseconds(PollMilliseconds),
        };
        _timer.Tick += Poll;
    }

    public void Start() => _timer.Start();

    public void Dispose()
    {
        _timer.Stop();
        _window.HideOverlay();
        _window.Close();
    }

    private void Poll(object? sender, EventArgs eventArgs)
    {
        var configuration = _configuration();
        if (!configuration.Enabled || !configuration.Overlay.Enabled)
        {
            _trigger.Reset();
            _lastEligibleTarget = null;
            _window.HideOverlay();
            return;
        }

        var modifierHeld = IsModifierHeld(configuration.Overlay.NormalizedModifier);
        TargetWindow? target = modifierHeld ? _targetWindows.Current() : null;
        if (target is not null && IsEligibleTarget(target, checked((uint)Environment.ProcessId)))
        {
            _lastEligibleTarget = target;
        }
        var allowed = modifierHeld && (_window.IsVisible || _lastEligibleTarget is not null);
        var visible = _trigger.Update(
            Environment.TickCount64,
            modifierHeld,
            allowed,
            configuration.Overlay.NormalizedDelayMilliseconds);
        if (visible && _lastEligibleTarget is not null)
        {
            _window.ShowRows(_lastEligibleTarget, OverlayRows.Create(configuration.Snippets));
            return;
        }
        if (!modifierHeld)
        {
            _lastEligibleTarget = null;
        }
        _window.HideOverlay();
    }

    internal static bool IsEligibleTarget(TargetWindow target, uint ownProcessId)
    {
        return target.Handle != nint.Zero && target.ProcessId != ownProcessId;
    }

    private bool IsModifierHeld(uint modifier) => ModifierHoldState.IsHeld(modifier, _keyState);
}
