using KnuddelsHotkeys.Core;

namespace KnuddelsHotkeys.Services;

/// <summary>Besitzt die aktiven Windows-Anbindungen einer regulären App-Sitzung.</summary>
internal sealed class DesktopSession : IDisposable
{
    public ConfigurationStore Store { get; }
    public ITargetWindowService TargetWindows { get; } = new TargetWindowService();
    public IAutostartService Autostart { get; } = new WindowsAutostartService();
    public GlobalHotkeyService Hotkeys { get; } = new();
    public RepeatGuard RepeatGuard { get; } = new();
    public TextSender Sender { get; }
    public ClipboardTypingService ClipboardTyping { get; }
    public IKeyState KeyState { get; } = new Win32KeyState();
    public TrayService Tray { get; }
    public OverlayController Overlay { get; }
    public TeamMenuController TeamMenu { get; }

    public DesktopSession(ConfigurationStore store, Action show, Action toggle, Action restart, Action exit,
        Func<AppConfiguration> configuration)
    {
        Store = store;
        var input = new Win32InputSink();
        var modifiers = new ModifierReleaser(KeyState, input);
        var clipboard = new WpfClipboardService();
        Sender = new TextSender(input, modifiers, clipboard, new ThreadWaiter());
        ClipboardTyping = new ClipboardTypingService(input, modifiers, clipboard);
        Tray = new TrayService(show, toggle, restart, exit);
        TeamMenu = new TeamMenuController(TargetWindows, new Win32KeyState(), Hotkeys.CloseTeamSelection);
        Overlay = new OverlayController(TargetWindows, new Win32KeyState(), configuration);
    }

    public void Dispose()
    {
        Hotkeys.Dispose();
        TeamMenu.Dispose();
        Overlay.Dispose();
        Tray.Dispose();
    }
}
