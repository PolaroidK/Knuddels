using KnuddelsHotkeys.Core;
using KnuddelsHotkeys.Interop;
using KnuddelsHotkeys.Services;

namespace KnuddelsHotkeys;

public partial class MainWindow
{
    private CancellationTokenSource? _clipboardTypingCancellation;

    private void ClipboardTypingSave_Click(object? sender, EventArgs e) => SaveConfiguration();

    private async void TypeClipboard()
    {
        if (!_configuration.Enabled || !_configuration.ClipboardTyping.Enabled || Desktop.ClipboardTyping.IsBusy)
            return;
        var target = _targetWindows.Current();
        if (!ClipboardTypingTarget.IsUnchanged(target, target, (uint)Environment.ProcessId))
        {
            SetStatus("Tastaturhelfer: zuerst ein fremdes Eingabefeld anklicken.");
            return;
        }
        _pendingTestTimer?.Stop();
        _pendingTestTimer = null;
        _teamMenu.Close();
        using var cancellation = new CancellationTokenSource();
        _clipboardTypingCancellation = cancellation;
        SetStatus("Makro wird getippt – Escape bricht ab. Kein automatisches Absenden.");
        try
        {
            var result = await Desktop.ClipboardTyping.TypeAsync(_configuration.ClipboardTyping, () =>
                !_exitRequested && _configuration.Enabled &&
                !Desktop.KeyState.IsDown(NativeMethods.VkEscape) &&
                ClipboardTypingTarget.IsUnchanged(target, _targetWindows.Current(), (uint)Environment.ProcessId),
                cancellation.Token);
            var status = result.Sent ? "Tippen abgeschlossen. Bitte Text prüfen und selbst absenden." : result.Error ?? "Tippen abgebrochen.";
            SetStatus(status);
            if (!result.Sent && !IsVisible && !_exitRequested) _tray.ShowInfo(status);
        }
        finally
        {
            if (ReferenceEquals(_clipboardTypingCancellation, cancellation)) _clipboardTypingCancellation = null;
        }
    }
}
