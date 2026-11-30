using KnuddelsHotkeys.Interop;

namespace KnuddelsHotkeys.Services;

public enum InputStrokeKind
{
    KeyDown,
    KeyUp,
    UnicodeDown,
    UnicodeUp,
}

public readonly record struct InputStroke(InputStrokeKind Kind, ushort Value, bool Extended = false);

public interface IInputSink
{
    void Send(IReadOnlyList<InputStroke> strokes);
}

public sealed class InputSendException(string message) : Exception(message);

public interface IKeyState
{
    bool IsDown(int virtualKey);
}

public sealed class Win32KeyState : IKeyState
{
    public bool IsDown(int virtualKey) => (NativeMethods.GetAsyncKeyState(virtualKey) & 0x8000) != 0;
}

public sealed class Win32InputSink : IInputSink
{
    public void Send(IReadOnlyList<InputStroke> strokes)
    {
        if (strokes.Count == 0)
        {
            return;
        }

        var inputs = strokes.Select(ToNativeInput).ToArray();
        var sent = NativeMethods.SendInput((uint)inputs.Length, inputs, System.Runtime.InteropServices.Marshal.SizeOf<NativeMethods.Input>());
        if (sent != inputs.Length)
            throw new InputSendException("Windows hat die Tastatureingabe nicht vollständig übernommen. Eingabe prüfen; nicht automatisch erneut senden.");
    }

    private static NativeMethods.Input ToNativeInput(InputStroke stroke)
    {
        var flags = stroke.Kind switch
        {
            InputStrokeKind.KeyDown => 0u,
            InputStrokeKind.KeyUp => NativeMethods.KeyeventfKeyUp,
            InputStrokeKind.UnicodeDown => NativeMethods.KeyeventfUnicode,
            InputStrokeKind.UnicodeUp => NativeMethods.KeyeventfUnicode | NativeMethods.KeyeventfKeyUp,
            _ => throw new ArgumentOutOfRangeException(nameof(stroke)),
        };
        if (stroke.Extended)
        {
            flags |= NativeMethods.KeyeventfExtendedKey;
        }

        return new NativeMethods.Input
        {
            Type = NativeMethods.InputKeyboard,
            Data = new NativeMethods.InputUnion
            {
                Keyboard = new NativeMethods.KeyboardInput
                {
                    VirtualKey = stroke.Kind is InputStrokeKind.UnicodeDown or InputStrokeKind.UnicodeUp ? (ushort)0 : stroke.Value,
                    ScanCode = stroke.Kind is InputStrokeKind.UnicodeDown or InputStrokeKind.UnicodeUp ? stroke.Value : (ushort)0,
                    Flags = flags,
                },
            },
        };
    }
}

public static class InputSequences
{
    public static IReadOnlyList<InputStroke> Key(uint virtualKey, bool extended = false) =>
        [new(InputStrokeKind.KeyDown, checked((ushort)virtualKey), extended),
         new(InputStrokeKind.KeyUp, checked((ushort)virtualKey), extended)];

    public static IReadOnlyList<InputStroke> Unicode(string text)
    {
        var strokes = new List<InputStroke>(text.Length * 2);
        // foreach over char deliberately preserves UTF-16 code units, including surrogate pairs.
        foreach (var unit in text)
        {
            strokes.Add(new(InputStrokeKind.UnicodeDown, unit));
            strokes.Add(new(InputStrokeKind.UnicodeUp, unit));
        }
        return strokes;
    }
}
