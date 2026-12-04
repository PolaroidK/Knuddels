using KnuddelsHotkeys.Core;

namespace KnuddelsHotkeys.Services;

/// <summary>Liest einmalig Text und tippt ihn ohne Einfügebefehl, Zeilenwechsel oder Absenden.</summary>
public sealed class ClipboardTypingService(
    IInputSink input,
    IModifierReleaser modifiers,
    IClipboardService clipboard,
    Func<TimeSpan, CancellationToken, Task>? delay = null)
{
    private readonly Func<TimeSpan, CancellationToken, Task> _delay = delay ?? Task.Delay;
    private int _busy;
    public bool IsBusy => Volatile.Read(ref _busy) != 0;

    public async Task<SendResult> TypeAsync(ClipboardTypingSettings settings, Func<bool> canType,
        CancellationToken cancellationToken = default)
    {
        if (Interlocked.CompareExchange(ref _busy, 1, 0) != 0)
            return SendResult.Aborted("Der Tastaturhelfer tippt bereits.");
        try
        {
            if (!settings.Enabled) return SendResult.Aborted("Der Tastaturhelfer ist ausgeschaltet.");
            if (!settings.TryValidate([], out var error)) return SendResult.Aborted(error);
            if (!Allowed()) return Cancelled();
            if (!clipboard.TryRead(out var text))
                return SendResult.Aborted("Die Zwischenablage konnte nicht gelesen werden.");
            if (!ClipboardTypingText.TryValidate(text, out error)) return SendResult.Aborted(error);
            if (!Allowed()) return Cancelled();
            modifiers.ReleaseHeldModifiers();
            await _delay(TimeSpan.FromMilliseconds(150), cancellationToken);
            foreach (var unit in text)
            {
                if (!Allowed()) return Cancelled();
                // Jede UTF-16-Codeeinheit bleibt erhalten, auch KCode, Backslashes und Emoji.
                input.Send(InputSequences.Unicode(unit.ToString()));
                await _delay(TimeSpan.FromMilliseconds(settings.TypeDelayMilliseconds), cancellationToken);
            }
            return Allowed() ? SendResult.Success() : Cancelled();
        }
        catch (OperationCanceledException) { return Cancelled(); }
        catch (InputSendException exception) { return SendResult.Aborted(exception.Message); }
        finally { Volatile.Write(ref _busy, 0); }

        bool Allowed() => !cancellationToken.IsCancellationRequested && canType();
        static SendResult Cancelled() => SendResult.Aborted("Tippen abgebrochen. Bisherige Eingabe prüfen; es wurde kein Enter gesendet.");
    }
}

public static class ClipboardTypingTarget
{
    public static bool IsUnchanged(TargetWindow initial, TargetWindow current, uint ownProcessId) =>
        initial.Handle != nint.Zero && initial.FocusHandle != nint.Zero && initial.ProcessId != 0 && initial.ProcessId != ownProcessId &&
        current.Handle == initial.Handle && current.ProcessId == initial.ProcessId &&
        current.FocusHandle == initial.FocusHandle;
}
