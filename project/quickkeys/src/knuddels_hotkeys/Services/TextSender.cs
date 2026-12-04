using KnuddelsHotkeys.Core;
using KnuddelsHotkeys.Interop;

namespace KnuddelsHotkeys.Services;

/// <summary>
/// Sends a snippet without knowing about hotkeys, the tray, or WPF controls.
/// The injected interfaces make the event order testable without real input.
/// </summary>
public sealed class TextSender(
    IInputSink input,
    IModifierReleaser modifierReleaser,
    IClipboardService clipboard,
    IWaiter waiter)
{
    private static readonly TimeSpan EnterSettle = TimeSpan.FromMilliseconds(120);
    private static readonly TimeSpan LinebreakSettle = TimeSpan.FromMilliseconds(30);
    private static readonly TimeSpan PasteLead = TimeSpan.FromMilliseconds(50);
    // Browsers need a noticeable interval to consume Ctrl+V before restoration.
    private static readonly TimeSpan PasteSettle = TimeSpan.FromMilliseconds(450);

    public SendResult Send(
        string text,
        bool sendEnter,
        SendMethod method,
        SendSettings settings,
        Func<bool> canSend)
    {
        if (string.IsNullOrEmpty(text))
        {
            return SendResult.Aborted("Leerer Text wird nicht gesendet.");
        }

        try
        {
            CheckTarget(canSend);
            modifierReleaser.ReleaseHeldModifiers();
            GoToEnd(canSend);
            waiter.Wait(TimeSpan.FromMilliseconds(settings.Normalize().PreTypeDelayMilliseconds));
            CheckTarget(canSend);

            var separated = Separate(text, settings.AppendSpace);
            if (method == SendMethod.Paste)
            {
                Paste(separated, settings, canSend);
            }
            else
            {
                Type(separated, settings.Normalize(), canSend);
            }

            if (sendEnter)
            {
                waiter.Wait(TimeSpan.FromMilliseconds(settings.Normalize().PreEnterDelayMilliseconds));
                Emit(InputSequences.Key(NativeMethods.VkReturn), canSend);
            }
            return SendResult.Success();
        }
        catch (SendAbortedException exception)
        {
            return SendResult.Aborted(exception.Message);
        }
        catch (InputSendException exception)
        {
            return SendResult.Aborted(exception.Message);
        }
    }

    public static string Separate(string text, bool appendSpace) =>
        !appendSpace || text.StartsWith("/", StringComparison.Ordinal) ||
        text.StartsWith(' ') || text.StartsWith('\n') ? text : $" {text}";

    private void GoToEnd(Func<bool> canSend)
    {
        Emit(
        [new(InputStrokeKind.KeyDown, NativeMethods.VkControl),
         new(InputStrokeKind.KeyDown, NativeMethods.VkEnd, Extended: true),
         new(InputStrokeKind.KeyUp, NativeMethods.VkEnd, Extended: true),
         new(InputStrokeKind.KeyUp, NativeMethods.VkControl)], canSend);
    }

    private void Type(string text, SendSettings settings, Func<bool> canSend)
    {
        foreach (var (line, lineNumber) in Lines(text))
        {
            if (lineNumber > 0)
            {
                SendLineBreak(settings.NewlineMode, canSend);
            }
            if (line.Length == 0)
            {
                continue;
            }

            if (settings.TypeDelayMilliseconds == 0)
            {
                Emit(InputSequences.Unicode(line), canSend);
                continue;
            }
            foreach (var character in line)
            {
                Emit(InputSequences.Unicode(character.ToString()), canSend);
                waiter.Wait(TimeSpan.FromMilliseconds(settings.TypeDelayMilliseconds));
            }
        }
    }

    private void SendLineBreak(NewlineMode mode, Func<bool> canSend)
    {
        switch (mode)
        {
            case NewlineMode.Space:
                Emit(InputSequences.Unicode(" "), canSend);
                return;
            case NewlineMode.ShiftEnter:
                Emit(
                [new(InputStrokeKind.KeyDown, NativeMethods.VkShift),
                 new(InputStrokeKind.KeyDown, NativeMethods.VkReturn),
                 new(InputStrokeKind.KeyUp, NativeMethods.VkReturn),
                 new(InputStrokeKind.KeyUp, NativeMethods.VkShift)], canSend);
                waiter.Wait(LinebreakSettle);
                return;
            case NewlineMode.Enter:
                Emit(InputSequences.Key(NativeMethods.VkReturn), canSend);
                waiter.Wait(EnterSettle);
                return;
            default:
                throw new ArgumentOutOfRangeException(nameof(mode));
        }
    }

    private void Paste(string text, SendSettings settings, Func<bool> canSend)
    {
        if (settings.NewlineMode == NewlineMode.Space)
        {
            text = text.Replace("\n", " ", StringComparison.Ordinal);
        }
        var previous = string.Empty;
        var restore = settings.RestoreClipboard && clipboard.TryRead(out previous);
        CheckTarget(canSend);
        if (!clipboard.TryWrite(text))
        {
            throw new SendAbortedException("Zwischenablage konnte nicht beschrieben werden.");
        }

        try
        {
            waiter.Wait(PasteLead);
            Emit(
            [new(InputStrokeKind.KeyDown, NativeMethods.VkControl),
             new(InputStrokeKind.KeyDown, NativeMethods.VkV),
             new(InputStrokeKind.KeyUp, NativeMethods.VkV),
             new(InputStrokeKind.KeyUp, NativeMethods.VkControl)], canSend);
            waiter.Wait(PasteSettle);
        }
        finally
        {
            if (restore && !clipboard.TryWrite(previous))
            {
                throw new SendAbortedException("Zwischenablage konnte nicht wiederhergestellt werden.");
            }
        }
    }

    private void Emit(IReadOnlyList<InputStroke> strokes, Func<bool> canSend)
    {
        CheckTarget(canSend);
        input.Send(strokes);
    }

    private static void CheckTarget(Func<bool> canSend)
    {
        if (!canSend())
        {
            throw new SendAbortedException("Senden abgebrochen: Zielfenster gewechselt oder gesperrt.");
        }
    }

    private static IEnumerable<(string Line, int LineNumber)> Lines(string text)
    {
        return text.Split('\n').Select((line, index) => (line, index));
    }

    private sealed class SendAbortedException(string message) : Exception(message);
}
