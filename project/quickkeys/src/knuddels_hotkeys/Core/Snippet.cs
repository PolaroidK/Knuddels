namespace KnuddelsHotkeys.Core;

public sealed record Snippet(
    string Label,
    uint Modifiers,
    uint VirtualKey,
    string Text,
    bool SendEnter,
    SendMethod Method,
    string? FixedId = null)
{
    public bool IsNumericHotkey =>
        (VirtualKey is >= (uint)'0' and <= (uint)'9') ||
        (VirtualKey is >= 0x60 and <= 0x69);
}

public enum SendMethod
{
    Type,
    Paste,
}
