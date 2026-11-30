using System.ComponentModel;
using System.Windows;
using System.Windows.Threading;
using KnuddelsHotkeys.Core;
using KnuddelsHotkeys.Services;

namespace KnuddelsHotkeys;

public partial class MainWindow
{
    private void LoadConfiguration(bool? autostartEnabled = null)
    {
        EnabledCheckBox.IsChecked = _configuration.Enabled;
        AlwaysOnTopCheckBox.IsChecked = Topmost;
        _autostartEnabled = autostartEnabled ?? _autostart.IsEnabled();
        AutostartCheckBox.IsChecked = _autostartEnabled;
        TypeDelayTextBox.Text = _configuration.SendSettings.TypeDelayMilliseconds.ToString();
        PreTypeDelayTextBox.Text = _configuration.SendSettings.PreTypeDelayMilliseconds.ToString();
        PreEnterDelayTextBox.Text = _configuration.SendSettings.PreEnterDelayMilliseconds.ToString();
        RepeatGuardTextBox.Text = _configuration.RepeatGuardMilliseconds.ToString();
        NewlineModeComboBox.SelectedIndex = (int)_configuration.SendSettings.NewlineMode;
        AppendSpaceCheckBox.IsChecked = _configuration.SendSettings.AppendSpace;
        RestoreClipboardCheckBox.IsChecked = _configuration.SendSettings.RestoreClipboard;
        OverlayEnabledCheckBox.IsChecked = _configuration.Overlay.Enabled;
        OverlayModifierComboBox.SelectedIndex = ModifierIndex(_configuration.Overlay.NormalizedModifier);
        OverlayDelayTextBox.Text = _configuration.Overlay.NormalizedDelayMilliseconds.ToString();
        ClipboardTypingPanel.LoadSettings(_configuration.ClipboardTyping);
        RefreshSnippetRows();
        SetStatus($"{_catalog.Items.Count} Textbausteine geladen");
    }

    private void Save_Click(object sender, RoutedEventArgs e) => SaveConfiguration();

    private bool SaveConfiguration()
    {
        if (!TryReadConfiguration(out var updated, out var error))
        {
            SetStatus(error);
            return false;
        }
        if (AutostartCheckBox.IsChecked == true != _autostartEnabled)
        {
            try
            {
                _autostart.SetEnabled(AutostartCheckBox.IsChecked == true);
                _autostartEnabled = AutostartCheckBox.IsChecked == true;
            }
            catch (InvalidOperationException exception)
            {
                AutostartCheckBox.IsChecked = _autostartEnabled;
                SetStatus(exception.Message);
                return false;
            }
        }
        if (!_catalog.TrySetFixedModifier(updated.Overlay.NormalizedModifier, out var modifierError))
        {
            SetStatus(modifierError);
            return false;
        }
        _configuration = updated with { Snippets = _catalog.Items.ToArray() };
        _store.Save(_configuration);
        ApplyHotkeys();
        _tray.SetHotkeysActive(_configuration.Enabled);
        RefreshSnippetRows();
        SetStatus(_hotkeys.LastRegistrationFailure ?? "Gespeichert und übernommen");
        return true;
    }

    private void Export_Click(object sender, RoutedEventArgs e)
    {
        if (!SaveConfiguration())
        {
            return;
        }
        var dialog = new Microsoft.Win32.SaveFileDialog
        {
            Title = "QuickKeys sichern",
            FileName = $"knuddels-hotkeys-{DateTime.Today:yyyy-MM-dd}.json",
            DefaultExt = ".json",
            Filter = "JSON-Datei|*.json",
        };
        if (dialog.ShowDialog(this) != true)
        {
            SetStatus("Sicherung abgebrochen");
            return;
        }
        SetStatus(_store.TryExport(dialog.FileName, _configuration, out var error)
            ? $"Gesichert nach {dialog.FileName}"
            : error);
    }

    private void Import_Click(object sender, RoutedEventArgs e)
    {
        var dialog = new Microsoft.Win32.OpenFileDialog
        {
            Title = "QuickKeys wiederherstellen",
            Filter = "JSON-Datei|*.json|Alle Dateien|*.*",
        };
        if (dialog.ShowDialog(this) != true)
        {
            return;
        }
        if (System.Windows.MessageBox.Show(this,
                "Die aktuellen QuickKeys werden durch die Sicherung ersetzt. Die bisherige Fassung bleibt als .bak erhalten.",
                "QuickKeys wiederherstellen", MessageBoxButton.YesNo, MessageBoxImage.Warning) != MessageBoxResult.Yes)
        {
            return;
        }
        if (!_store.TryImport(dialog.FileName, out var imported, out var error))
        {
            SetStatus(error);
            return;
        }
        _configuration = imported;
        _catalog = new SnippetCatalog(imported.Snippets);
        LoadConfiguration();
        ApplyHotkeys();
        _tray.SetHotkeysActive(_configuration.Enabled);
        SetStatus(_hotkeys.LastRegistrationFailure ?? $"{_catalog.Items.Count} QuickKey(s) wiederhergestellt");
    }

    private bool TryReadConfiguration(out AppConfiguration configuration, out string error)
    {
        if (!TryReadMilliseconds(TypeDelayTextBox.Text, "Tippverzögerung", out var typeDelay, out error) ||
            !TryReadMilliseconds(PreTypeDelayTextBox.Text, "Vorlauf", out var preTypeDelay, out error) ||
            !TryReadMilliseconds(PreEnterDelayTextBox.Text, "Pause vor Enter", out var preEnterDelay, out error) ||
            !TryReadMilliseconds(RepeatGuardTextBox.Text, "Doppelanschlag", out var repeatGuard, out error) ||
            !TryReadMilliseconds(OverlayDelayTextBox.Text, "Einblendverzögerung", out var overlayDelay, out error))
        {
            configuration = _configuration;
            return false;
        }
        var modifier = ModifierAt(OverlayModifierComboBox.SelectedIndex);
        var projectedSnippets = _catalog.Items.Select(snippet => snippet.FixedId is null ? snippet : snippet with { Modifiers = modifier });
        if (!ClipboardTypingPanel.TryReadSettings(projectedSnippets, out var clipboardTyping, out error))
        {
            configuration = _configuration;
            return false;
        }
        configuration = _configuration with
        {
            Enabled = EnabledCheckBox.IsChecked == true,
            // This legacy value is preserved for existing configuration files.
            // It still protects the separate Teamleiter commands; QuickKeys
            // themselves intentionally target every active application.
            GuardEnabled = _configuration.GuardEnabled,
            GuardKeywords = [],
            SendSettings = new SendSettings(typeDelay, preTypeDelay, preEnterDelay,
                (NewlineMode)Math.Clamp(NewlineModeComboBox.SelectedIndex, 0, 2),
                RestoreClipboardCheckBox.IsChecked == true,
                AppendSpaceCheckBox.IsChecked == true),
            RepeatGuardMilliseconds = repeatGuard,
            Overlay = new OverlaySettings(
                OverlayEnabledCheckBox.IsChecked == true,
                ModifierAt(OverlayModifierComboBox.SelectedIndex),
                overlayDelay),
            Snippets = _catalog.Items.ToArray(),
            ClipboardTyping = clipboardTyping,
        };
        error = string.Empty;
        return true;
    }

    private static bool TryReadMilliseconds(string text, string label, out int milliseconds, out string error)
    {
        if (int.TryParse(text, out milliseconds) && milliseconds >= 0)
        {
            error = string.Empty;
            return true;
        }
        milliseconds = 0;
        error = $"{label} muss eine ganze Zahl ab 0 sein.";
        return false;
    }

    private static uint ModifierAt(int index) => index switch
    {
        1 => HotkeyNotation.Control,
        2 => HotkeyNotation.Shift,
        3 => HotkeyNotation.Windows,
        _ => HotkeyNotation.Alt,
    };

    private static int ModifierIndex(uint modifier) => modifier switch
    {
        HotkeyNotation.Control => 1,
        HotkeyNotation.Shift => 2,
        HotkeyNotation.Windows => 3,
        _ => 0,
    };

}
