using System.Windows;
using System.Windows.Controls;
using System.Windows.Input;
using KnuddelsHotkeys.Core;

namespace KnuddelsHotkeys;

/// <summary>Darstellung und Erfassung der eigenen Tastaturhelfer-Belegung.</summary>
public partial class ClipboardTypingView : System.Windows.Controls.UserControl
{
    private ClipboardTypingSettings _settings = new();
    public event EventHandler? SaveRequested;

    public ClipboardTypingView() => InitializeComponent();

    public void LoadSettings(ClipboardTypingSettings settings)
    {
        _settings = settings;
        HelperEnabled.IsChecked = settings.Enabled;
        HotkeyBox.Text = settings.Hotkey;
        DelayBox.Text = settings.TypeDelayMilliseconds.ToString();
    }

    public bool TryReadSettings(IEnumerable<Snippet> snippets, out ClipboardTypingSettings settings, out string error)
    {
        settings = _settings with { Enabled = HelperEnabled.IsChecked == true };
        if (!int.TryParse(DelayBox.Text, out var delay))
        {
            error = "Die Tippverzögerung des Tastaturhelfers muss eine ganze Zahl zwischen 1 und 100 ms sein.";
            return false;
        }
        settings = settings with { TypeDelayMilliseconds = delay };
        return settings.TryValidate(snippets, out error);
    }

    private void CaptureHotkey(object sender, System.Windows.Input.KeyEventArgs e)
    {
        if (e.Key == Key.Tab && Keyboard.Modifiers == ModifierKeys.None) return;
        e.Handled = true;
        var key = e.Key == Key.System ? e.SystemKey : e.Key;
        if (key is Key.Escape or Key.LeftAlt or Key.RightAlt or Key.LeftCtrl or Key.RightCtrl or
            Key.LeftShift or Key.RightShift or Key.LWin or Key.RWin) return;
        var modifiers = Keyboard.Modifiers;
        var value = (modifiers.HasFlag(ModifierKeys.Alt) ? HotkeyNotation.Alt : 0) |
                    (modifiers.HasFlag(ModifierKeys.Control) ? HotkeyNotation.Control : 0) |
                    (modifiers.HasFlag(ModifierKeys.Shift) ? HotkeyNotation.Shift : 0) |
                    (modifiers.HasFlag(ModifierKeys.Windows) ? HotkeyNotation.Windows : 0);
        var candidate = _settings with { Modifiers = value, VirtualKey = (uint)KeyInterop.VirtualKeyFromKey(key) };
        if (!(candidate with { Enabled = false, TypeDelayMilliseconds = 10 }).TryValidate([], out _)) return;
        _settings = candidate;
        HotkeyBox.Text = candidate.Hotkey;
    }

    private void Save_Click(object sender, RoutedEventArgs e) => SaveRequested?.Invoke(this, EventArgs.Empty);
}
