namespace KnuddelsHotkeys.Core;

/// <summary>Configuration for the non-activating quickkey reminder.</summary>
public sealed record OverlaySettings(
    bool Enabled = true,
    uint HoldModifier = HotkeyNotation.Alt,
    int DelayMilliseconds = 0)
{
    public uint NormalizedModifier => HoldModifier switch
    {
        HotkeyNotation.Control => HotkeyNotation.Control,
        HotkeyNotation.Shift => HotkeyNotation.Shift,
        HotkeyNotation.Windows => HotkeyNotation.Windows,
        _ => HotkeyNotation.Alt,
    };

    public int NormalizedDelayMilliseconds => Math.Max(0, DelayMilliseconds);
}
