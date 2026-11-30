namespace KnuddelsHotkeys.Core;

public sealed record SendSettings(
    int TypeDelayMilliseconds = 0,
    int PreTypeDelayMilliseconds = 150,
    int PreEnterDelayMilliseconds = 50,
    NewlineMode NewlineMode = NewlineMode.Enter,
    bool RestoreClipboard = true,
    bool AppendSpace = true)
{
    public SendSettings Normalize() => this with
    {
        TypeDelayMilliseconds = Math.Max(0, TypeDelayMilliseconds),
        PreTypeDelayMilliseconds = Math.Max(0, PreTypeDelayMilliseconds),
        PreEnterDelayMilliseconds = Math.Max(0, PreEnterDelayMilliseconds),
    };
}

public enum NewlineMode
{
    Enter,
    ShiftEnter,
    Space,
}
