namespace KnuddelsHotkeys.Core;

public sealed record SendResult(bool Sent, string? Error = null)
{
    public static SendResult Success() => new(true);

    public static SendResult Aborted(string error) => new(false, error);
}
