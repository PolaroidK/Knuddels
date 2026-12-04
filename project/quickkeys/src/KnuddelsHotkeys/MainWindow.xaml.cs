using System.ComponentModel;
using System.Windows;
using System.Windows.Threading;
using KnuddelsHotkeys.Core;
using KnuddelsHotkeys.Services;

namespace KnuddelsHotkeys;

public partial class MainWindow : Window
{
    private readonly DesktopSession? _desktop;
    private DesktopSession Desktop => _desktop ?? throw new InvalidOperationException("In der isolierten Vorschau ist keine Windows-Integration aktiv.");
    private ConfigurationStore _store => Desktop.Store;
    private ITargetWindowService _targetWindows => Desktop.TargetWindows;
    private IAutostartService _autostart => Desktop.Autostart;
    private GlobalHotkeyService _hotkeys => Desktop.Hotkeys;
    private TextSender _sender => Desktop.Sender;
    private TrayService _tray => Desktop.Tray;
    private RepeatGuard _repeatGuard => Desktop.RepeatGuard;
    private OverlayController _overlay => Desktop.Overlay;
    private TeamMenuController _teamMenu => Desktop.TeamMenu;
    private SnippetCatalog _catalog;
    private DispatcherTimer? _pendingTestTimer;
    private AppConfiguration _configuration;
    private bool _exitRequested;
    private bool _autostartEnabled;

    private MainWindow(AppConfiguration configuration)
    {
        InitializeComponent();
        _configuration = configuration;
        _catalog = new SnippetCatalog(configuration.Snippets);
        LoadConfiguration(autostartEnabled: false);
    }

    internal static MainWindow CreatePreview() => new(AppConfiguration.Default with { Enabled = false });
    internal bool HasDesktopIntegration => _desktop is not null;

    public MainWindow(string dataDirectory) : this(AppConfiguration.Default)
    {
        var store = new ConfigurationStore(dataDirectory);
        _configuration = store.Load();
        _catalog = new SnippetCatalog(_configuration.Snippets);
        _desktop = new DesktopSession(store, ShowFromTray, ToggleHotkeys, RequestRestart, RequestExit, () => _configuration);
        _hotkeys.Activated += SendSnippet;
        _hotkeys.ClipboardTypingRequested += TypeClipboard;
        _hotkeys.RegistrationFailed += SetStatus;
        _hotkeys.TeamMenuRequested += () =>
        {
            if (Desktop.ClipboardTyping.IsBusy) _hotkeys.CloseTeamSelection();
            else _teamMenu.RequestShow();
        };
        _hotkeys.TeamCommandActivated += SendTeamCommand;
        LoadConfiguration();
        ApplyHotkeys();
        _tray.SetHotkeysActive(_configuration.Enabled);
        _overlay.Start();
    }

    private void SendSelected_Click(object sender, RoutedEventArgs e)
    {
        if (SnippetGrid.SelectedItem is not SnippetRow row)
        {
            SetStatus("Bitte zuerst einen Textbaustein auswählen.");
            return;
        }

        _pendingTestTimer?.Stop();
        var timer = new DispatcherTimer { Interval = TimeSpan.FromSeconds(3) };
        timer.Tick += (_, _) =>
        {
            timer.Stop();
            if (ReferenceEquals(_pendingTestTimer, timer))
            {
                _pendingTestTimer = null;
            }
            _hotkeys.Trigger(row.Snippet);
        };
        _pendingTestTimer = timer;
        timer.Start();
        SetStatus("Test in 3 Sekunden – jetzt Knuddels anklicken.");
    }

    protected override void OnClosing(CancelEventArgs e)
    {
        _clipboardTypingCancellation?.Cancel();
        if (!_exitRequested && _desktop is not null)
        {
            e.Cancel = true;
            Hide();
            _tray.ShowInfo("Knuddels QuickKeys läuft weiter im Infobereich.");
            return;
        }
        _pendingTestTimer?.Stop();
        _desktop?.Dispose();
        base.OnClosing(e);
    }

    private void ApplyHotkeys()
    {
        _clipboardTypingCancellation?.Cancel();
        _hotkeys.RegisterAll(_configuration.Enabled ? _configuration.Snippets : [],
            _configuration.Enabled ? _configuration.ClipboardTyping : null);
        if (!_configuration.Enabled)
        {
            SetStatus("Hotkeys pausiert");
            return;
        }
        SetStatus(_hotkeys.LastRegistrationFailure ??
            $"{_hotkeys.ActiveQuickkeyCount} QuickKeys aktiv" +
            (_hotkeys.ClipboardTypingActive ? $" · Tastaturhelfer: {_configuration.ClipboardTyping.Hotkey}" : string.Empty));
    }

    public void ShowFromTray()
    {
        if (!IsVisible)
        {
            Show();
        }
        WindowState = WindowState.Normal;
        Activate();
    }

    private void ToggleHotkeys()
    {
        _configuration = _configuration with { Enabled = !_configuration.Enabled };
        EnabledCheckBox.IsChecked = _configuration.Enabled;
        _store.Save(_configuration);
        ApplyHotkeys();
        _tray.SetHotkeysActive(_configuration.Enabled);
        SetStatus(_hotkeys.LastRegistrationFailure ?? (_configuration.Enabled ? "Hotkeys aktiviert" : "Hotkeys pausiert"));
    }

    private void RequestExit()
    {
        _exitRequested = true;
        Close();
        System.Windows.Application.Current.Shutdown();
    }

    private void Restart_Click(object sender, RoutedEventArgs e) => RequestRestart();

    private void AlwaysOnTop_Changed(object sender, RoutedEventArgs e) =>
        Topmost = AlwaysOnTopCheckBox.IsChecked == true;

    private void RequestRestart()
    {
        if (!SaveConfiguration())
        {
            return;
        }
        _exitRequested = true;
        Close();
        ((App)System.Windows.Application.Current).RequestRestart();
    }

    private void SendSnippet(Snippet snippet)
    {
        if (Desktop.ClipboardTyping.IsBusy) { SetStatus("Tastaturhelfer läuft – Escape bricht ab."); return; }
        if (_repeatGuard.ShouldSkip(snippet, _configuration.RepeatGuardMilliseconds))
        {
            SetStatus("Doppelter Tastendruck übersprungen");
            return;
        }
        var target = _targetWindows.Current();
        if (target.Handle == nint.Zero)
        {
            SetStatus("Nicht gesendet – kein aktives Fenster");
            return;
        }
        var result = _sender.Send(snippet.Text, snippet.SendEnter, snippet.Method,
            _configuration.SendSettings, () =>
            {
                var current = _targetWindows.Current();
                return current.Handle == target.Handle;
            });
        SetStatus(result.Sent ? $"Gesendet: {snippet.Label}" : result.Error ?? "Nicht gesendet");
    }

    private void SendTeamCommand(TeamCommand command)
    {
        if (Desktop.ClipboardTyping.IsBusy) { SetStatus("Tastaturhelfer läuft – Escape bricht ab."); return; }
        _teamMenu.Close();
        var target = _targetWindows.Current();
        if (target.Handle == nint.Zero)
        {
            SetStatus("Nicht gesendet – kein aktives Fenster");
            return;
        }
        if (!WindowGuard.IsAllowed(target, enabled: true))
        {
            ReportBlockedTarget(target.Title);
            return;
        }
        var result = _sender.Send(command.Text, sendEnter: false, SendMethod.Type,
            _configuration.SendSettings, () =>
            {
                var current = _targetWindows.Current();
                return current.Handle == target.Handle && WindowGuard.IsAllowed(
                    current, enabled: true);
            });
        SetStatus(result.Sent ? $"Gesendet: {command.Text}" : result.Error ?? "Nicht gesendet");
    }

    private void SetStatus(string text)
    {
        StatusTextBlock.Text = text;
    }

    private void ReportBlockedTarget(string title)
    {
        var message = $"Nicht gesendet – aktives Fenster: {title}";
        SetStatus(message);
        if (!IsVisible)
        {
            _tray.ShowInfo(message);
        }
    }

    private sealed record SnippetRow(Snippet Snippet)
    {
        public string Hotkey => GlobalHotkeyService.FormatHotkey(Snippet);
        public string Label => Snippet.Label;
        public string Text => Snippet.Text;
        public bool SendEnter => Snippet.SendEnter;
        public string Method => Snippet.Method == SendMethod.Paste ? "Einfügen" : "Tippen";
    }
}
