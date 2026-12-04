using KnuddelsHotkeys.Core;

namespace KnuddelsHotkeys.Services;

public sealed class RepeatGuard(Func<long>? currentMilliseconds = null)
{
    private readonly Func<long> _currentMilliseconds = currentMilliseconds ?? (() => Environment.TickCount64);
    private string? _lastSnippet;
    private long _lastTriggeredAt;

    public bool ShouldSkip(Snippet snippet, int minimumIntervalMilliseconds)
    {
        if (minimumIntervalMilliseconds <= 0)
        {
            return false;
        }
        var identity = snippet.FixedId ?? $"{snippet.Modifiers}:{snippet.VirtualKey}";
        var now = _currentMilliseconds();
        var repeated = identity == _lastSnippet && now - _lastTriggeredAt < minimumIntervalMilliseconds;
        _lastSnippet = identity;
        _lastTriggeredAt = now;
        return repeated;
    }
}
