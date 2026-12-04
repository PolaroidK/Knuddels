using KnuddelsHotkeys.Interop;

namespace KnuddelsHotkeys.Services;

public interface IModifierReleaser
{
    void ReleaseHeldModifiers();
}

public sealed class ModifierReleaser(IKeyState keyState, IInputSink input) : IModifierReleaser
{
    public void ReleaseHeldModifiers()
    {
        if (keyState.IsDown(NativeMethods.VkMenu))
        {
            // A neutral key prevents Java/Swing and Chromium from activating their menu
            // bar when Alt is released by a registered hotkey.
            input.Send(InputSequences.Key(NativeMethods.VkF13));
        }

        var releases = new List<InputStroke>();
        foreach (var virtualKey in HeldModifierKeys)
        {
            if (keyState.IsDown(virtualKey))
            {
                releases.Add(new(InputStrokeKind.KeyUp, checked((ushort)virtualKey)));
            }
        }
        input.Send(releases);
    }

    private static readonly int[] HeldModifierKeys =
    [NativeMethods.VkControl, NativeMethods.VkMenu, NativeMethods.VkShift,
     NativeMethods.VkLWin, NativeMethods.VkRWin];
}
