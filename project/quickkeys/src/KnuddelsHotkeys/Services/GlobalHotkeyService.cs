using System.Windows.Interop;
using KnuddelsHotkeys.Core;
using KnuddelsHotkeys.Interop;

namespace KnuddelsHotkeys.Services;

/// <summary>Owns RegisterHotKey and its message window on the WPF UI thread.</summary>
public sealed class GlobalHotkeyService : IDisposable
{
    private const int WmHotkey = 0x0312;
    private const int TeamMenuHotkeyId = 10_000;
    private const int TeamSelectionHotkeyId = 10_100;
    private const int ClipboardTypingHotkeyId = 10_050;
    private readonly HwndSource _messageWindow;
    private readonly Dictionary<int, Snippet> _registered = [];
    private readonly Dictionary<int, TeamCommand> _teamSelections = [];

    public GlobalHotkeyService()
    {
        var parameters = new HwndSourceParameters("KnuddelsHotkeysMessageWindow")
        {
            Width = 0,
            Height = 0,
            WindowStyle = 0,
        };
        _messageWindow = new HwndSource(parameters);
        _messageWindow.AddHook(WindowProcedure);
    }

    public event Action<Snippet>? Activated;
    public event Action<string>? RegistrationFailed;
    public event Action? TeamMenuRequested;
    public event Action<TeamCommand>? TeamCommandActivated;
    public event Action? ClipboardTypingRequested;

    public int ActiveQuickkeyCount { get; private set; }
    public string? LastRegistrationFailure { get; private set; }
    public bool ClipboardTypingActive { get; private set; }

    public void RegisterAll(IEnumerable<Snippet> snippets, ClipboardTypingSettings? clipboardTyping = null)
    {
        UnregisterAll();
        LastRegistrationFailure = null;
        var registeredQuickkeys = new HashSet<Snippet>();
        var id = 1;
        foreach (var registration in HotkeyRegistrations.Expand(snippets))
        {
            if (registration.Modifiers == 0 || registration.VirtualKey == 0)
            {
                continue;
            }
            if (NativeMethods.RegisterHotKey(
                    _messageWindow.Handle, id,
                    registration.Modifiers | NativeMethods.ModNoRepeat, registration.VirtualKey))
            {
                _registered.Add(id, registration.Snippet);
                if (registration.Modifiers == registration.Snippet.Modifiers &&
                    registration.VirtualKey == registration.Snippet.VirtualKey)
                {
                    registeredQuickkeys.Add(registration.Snippet);
                }
            }
            else
            {
                ReportRegistrationFailure($"Hotkey nicht registrierbar: {FormatHotkey(registration.Snippet)}");
            }
            id++;
        }
        if (NativeMethods.RegisterHotKey(
                _messageWindow.Handle, TeamMenuHotkeyId, NativeMethods.ModNoRepeat, NativeMethods.VkApps))
        {
            _registered.Add(TeamMenuHotkeyId, default!);
        }
        else
        {
            ReportRegistrationFailure("Hotkey nicht registrierbar: Teamleiter-Menü (Kontextmenü-Taste)");
        }
        ActiveQuickkeyCount = registeredQuickkeys.Count;
        if (clipboardTyping?.Enabled == true)
        {
            if (!clipboardTyping.TryValidate([], out var error)) ReportRegistrationFailure(error);
            else if (NativeMethods.RegisterHotKey(_messageWindow.Handle, ClipboardTypingHotkeyId,
                         clipboardTyping.Modifiers | NativeMethods.ModNoRepeat, clipboardTyping.VirtualKey))
            {
                _registered.Add(ClipboardTypingHotkeyId, default!);
                ClipboardTypingActive = true;
            }
            else ReportRegistrationFailure($"Hotkey nicht registrierbar: Tastaturhelfer ({clipboardTyping.Hotkey})");
        }
    }

    public void Trigger(Snippet snippet) => Activated?.Invoke(snippet);

    public void CloseTeamSelection() => UnregisterTeamSelection();

    public void Dispose()
    {
        UnregisterAll();
        _messageWindow.RemoveHook(WindowProcedure);
        _messageWindow.Dispose();
    }

    private nint WindowProcedure(nint handle, int message, nint wordParameter, nint longParameter, ref bool handled)
    {
        if (message != WmHotkey)
        {
            return nint.Zero;
        }
        var id = wordParameter.ToInt32();
        if (id == ClipboardTypingHotkeyId && ClipboardTypingActive)
        {
            handled = true;
            ClipboardTypingRequested?.Invoke();
            return nint.Zero;
        }
        if (id == TeamMenuHotkeyId)
        {
            if (RegisterTeamSelection())
            {
                TeamMenuRequested?.Invoke();
            }
            handled = true;
            return nint.Zero;
        }
        if (_teamSelections.TryGetValue(id, out var command))
        {
            UnregisterTeamSelection();
            TeamCommandActivated?.Invoke(command);
            handled = true;
            return nint.Zero;
        }
        if (_registered.TryGetValue(id, out var snippet) && snippet is not null)
        {
            handled = true;
            Activated?.Invoke(snippet);
        }
        return nint.Zero;
    }

    private void UnregisterAll()
    {
        UnregisterTeamSelection();
        foreach (var id in _registered.Keys)
        {
            NativeMethods.UnregisterHotKey(_messageWindow.Handle, id);
        }
        _registered.Clear();
        ActiveQuickkeyCount = 0;
        ClipboardTypingActive = false;
    }

    private bool RegisterTeamSelection()
    {
        if (_teamSelections.Count > 0)
        {
            return true;
        }
        foreach (var (command, offset) in TeamCommands.All.Select((command, offset) => (command, offset)))
        {
            var id = TeamSelectionHotkeyId + offset;
            if (NativeMethods.RegisterHotKey(_messageWindow.Handle, id, NativeMethods.ModNoRepeat, command.VirtualKey))
            {
                _teamSelections.Add(id, command);
                continue;
            }
            UnregisterTeamSelection();
            ReportRegistrationFailure($"Teamleiter-Auswahl nicht registrierbar: {command.Text}");
            return false;
        }
        return true;
    }

    private void UnregisterTeamSelection()
    {
        foreach (var id in _teamSelections.Keys)
        {
            NativeMethods.UnregisterHotKey(_messageWindow.Handle, id);
        }
        _teamSelections.Clear();
    }

    private void ReportRegistrationFailure(string text)
    {
        LastRegistrationFailure ??= text;
        RegistrationFailed?.Invoke(text);
    }

    public static string FormatHotkey(Snippet snippet)
    {
        return HotkeyNotation.Format(snippet.Modifiers, snippet.VirtualKey);
    }
}
