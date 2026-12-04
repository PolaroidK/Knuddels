namespace KnuddelsHotkeys.Core;

/// <summary>Pure delay policy for the quickkey reminder.</summary>
public sealed class OverlayHoldTrigger
{
    private long? _heldSince;

    public bool Update(long nowMilliseconds, bool modifierHeld, bool allowed, int delayMilliseconds)
    {
        if (!modifierHeld || !allowed)
        {
            Reset();
            return false;
        }

        _heldSince ??= nowMilliseconds;
        return nowMilliseconds - _heldSince >= Math.Max(0, delayMilliseconds);
    }

    public void Reset() => _heldSince = null;
}

public sealed record OverlayRow(string Hotkey, string Label);

public static class OverlayRows
{
    public const int MaximumRows = 16;

    public static IReadOnlyList<OverlayRow> Create(IEnumerable<Snippet> snippets)
    {
        return snippets
            .Where(snippet => snippet.Modifiers != 0 && snippet.VirtualKey != 0)
            .Take(MaximumRows)
            .Select(snippet => new OverlayRow(
                HotkeyNotation.Format(snippet.Modifiers, snippet.VirtualKey),
                string.IsNullOrWhiteSpace(snippet.Label) ? "(ohne Namen)" : snippet.Label.Trim()))
            .ToArray();
    }
}
