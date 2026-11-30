using KnuddelsHotkeys.Core;
using KnuddelsHotkeys.Interop;

namespace KnuddelsHotkeys.Services;

/// <summary>Reads generic and sided virtual keys so either physical modifier reliably opens the reminder.</summary>
public static class ModifierHoldState
{
    public static bool IsHeld(uint modifier, IKeyState keyState) => modifier switch
    {
        HotkeyNotation.Control => IsAnyDown(keyState, NativeMethods.VkControl,
            NativeMethods.VkLControl, NativeMethods.VkRControl),
        HotkeyNotation.Shift => IsAnyDown(keyState, NativeMethods.VkShift,
            NativeMethods.VkLShift, NativeMethods.VkRShift),
        HotkeyNotation.Windows => IsAnyDown(keyState, NativeMethods.VkLWin,
            NativeMethods.VkRWin),
        _ => IsAnyDown(keyState, NativeMethods.VkMenu,
            NativeMethods.VkLMenu, NativeMethods.VkRMenu),
    };

    private static bool IsAnyDown(IKeyState keyState, params int[] virtualKeys) =>
        virtualKeys.Any(keyState.IsDown);
}
